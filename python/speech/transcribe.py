"""Keep all times relative to the original extracted PCM, including VAD gaps."""
import hashlib
import json
import os
from pathlib import Path
import re
import time
import wave
import numpy as np
import psutil
from faster_whisper.vad import get_speech_timestamps, VadOptions
from models import inventory, model_id, load


def same(a, b):
    def key(s):
        return re.sub(r'\W', '', s.casefold())
    return (key(a['text']) == key(b['text']) and
            min(a['end'], b['end']) - max(a['start'], b['start']) >
            0.35 * min(a['end']-a['start'], b['end']-b['start']))


def stitch(out, parts, left, right, shift, final):
    for row in parts:
        words = []
        for part in row['words'] or [row]:
            piece = dict(part, start=shift+part['start'], end=shift+part['end'])
            mid = (piece['start'] + piece['end']) / 2
            if piece['end'] <= piece['start'] or mid < left or (mid >= right and not final):
                continue
            last = (words[-1] if words else
                    (out[-1]['words'] or [out[-1]])[-1] if out else None)
            if last and last['end'] > piece['start']:
                if same(last, piece):
                    continue
                piece['start'] = last['end']
            piece['end'] = min(piece['end'], right if final else right + 10)
            if piece['start'] < piece['end']:
                words.append(piece)
        if not words:
            continue
        data = dict(row, start=words[0]['start'], end=words[-1]['end'],
                    text=''.join(w['text'] for w in words).strip(),
                    words=words if row['words'] else [])
        if (out and abs(out[-1]['end'] - left) < 1 and
                data['start'] - out[-1]['end'] < .45 and
                not re.search(r'[.!?。！？]$', out[-1]['text'])):
            prev = out[-1]
            prev.update(text=prev['text']+' '+data['text'], end=data['end'],
                        words=prev['words']+data['words'], log=None, silence=None)
        else:
            out.append(data)


def canonical(obj):
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, allow_nan=False).encode()


def digest(obj):
    return hashlib.sha256(canonical(obj)).hexdigest()


def cached(path):
    try:
        rec = json.loads(path.read_bytes())
        if digest(rec['data']) == rec['checksum']:
            return rec['data']
    except (KeyError, OSError, ValueError, TypeError):
        pass


def analyze(q, emit):
    started = time.monotonic()
    o, root = q['options'], q['root']
    info = inventory()
    device = o['device']
    if device == 'auto':
        device = 'cuda' if 'cuda' in info['devices'] else 'cpu'
    precision = o['precision']
    supported = info['devices'].get(device, [])
    if precision == 'auto':
        precision = next((k for k in ('int8_float16','int8','float16','float32') if k in supported), '')
    if precision not in supported:
        raise ValueError('device')
    identity = model_id(root)
    if identity != q['identity']:
        raise ValueError('model')
    proc = psutil.Process()
    model, load_time, hits, peak = None, 0, 0, 0
    parts, spans, votes = [], [], {}
    with wave.open(q['input'], 'rb') as f:
        if (f.getframerate(), f.getsampwidth(), f.getnchannels()) != (16000, 2, 1):
            raise ValueError("audio")
        duration = f.getnframes()/16000
        chunk, overlap = o['chunk'], o['overlap']
        count = (f.getnframes()+chunk*16000-1)//(chunk*16000)
        if not count:
            raise ValueError('audio')
        for i in range(count):
            left, right = i*chunk, min((i+1)*chunk, duration)
            start, end = max(0, left-overlap), min(duration, right+overlap)
            f.setpos(round(start*16000))
            raw = f.readframes(round((end-start)*16000))
            key = digest([2, q['mapping'], identity, info['version'], device, precision, o,
                          start, end, hashlib.sha256(raw).hexdigest()])
            path = Path(q['cache']) / (key+'.json')
            result = None if q.get('force') else cached(path)

            def progress(stage, pos=left):
                emit(dict(stage=stage, done=pos, duration=duration, device=device,
                          index=i+1, total=count, elapsed=time.monotonic()-started, hits=hits))
            if result is None:
                if model is None:
                    progress('loading')
                    before = time.monotonic()
                    model = load(root, device, precision)
                    load_time = time.monotonic()-before
                audio = np.frombuffer(raw, np.int16).astype(np.float32)/32768
                vad = VadOptions(threshold=o['threshold'], min_silence_duration_ms=o['silence'],
                                 speech_pad_ms=o['pad'], min_speech_duration_ms=100)
                regions = get_speech_timestamps(audio, vad)
                result = dict(parts=[], spans=[[s['start']/16000, s['end']/16000] for s in regions])
                if regions or not o['vad']:
                    for retry in range(2):
                        try:
                            progress('detecting' if not o['language'] else 'transcribing')
                            rows, meta = model.transcribe(audio, language=o['language'] or None,
                                beam_size=o['beam'], temperature=o['temperature'],
                                word_timestamps=o['words'], vad_filter=o['vad'], vad_parameters=vad,
                                initial_prompt=o['prompt'] or None,
                                condition_on_previous_text=o['previous'])
                            result.update(language=meta.language, probability=meta.language_probability)
                            result['parts'] = []
                            progress('transcribing')
                            for s in rows:
                                if s.text.strip() and s.end > s.start:
                                    result['parts'].append(dict(start=s.start, end=s.end, text=s.text,
                                        log=s.avg_logprob, silence=s.no_speech_prob,
                                        words=[dict(text=w.word,start=w.start,end=w.end,confidence=w.probability)
                                               for w in s.words or [] if w.end>w.start and w.word.strip()]))
                                progress('transcribing', min(right, max(left, start+s.end)))
                            break
                        except RuntimeError:
                            if retry:
                                raise
                tmp = path.with_suffix('.part')
                tmp.write_bytes(canonical(dict(data=result, checksum=digest(result))))
                os.replace(tmp, path)
            else:
                hits += 1
            if 'language' in result:
                lang = result['language']
                votes.setdefault(lang, []).append(result['probability'])
            for a,b in result['spans']:
                lo, hi = max(left, start+a), min(right,start+b)
                if hi>lo:
                    if spans and lo <= spans[-1][1]:
                        spans[-1][1] = hi
                    else:
                        spans.append([lo,hi])
            stitch(parts, result['parts'], left, right, start, i==count-1)
            peak = max(peak, proc.memory_info().rss)
            progress('words', right)
    lang = max(votes, key=lambda k: len(votes[k])) if votes else o['language']
    probs = votes.get(lang, [])
    cpu = proc.cpu_times()
    return dict(parts=parts, spans=spans, language=lang,
                probability=sum(probs)/len(probs) if probs and not o['language'] else None,
                duration=duration, identity=identity, version=info['version'],
                metrics=dict(device=device, precision=precision, hits=hits, total=count, load=load_time,
                             seconds=time.monotonic()-started, cpu=cpu.user+cpu.system,
                             peak=getattr(proc.memory_info(), 'peak_wset', peak)))
