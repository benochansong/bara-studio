"""Explicit integration run with local audio and a local Small model."""
from pathlib import Path
import subprocess as sp
import json
import sys
import time

root = Path('.tools/speech')
ff = Path('resources/ffmpeg/win32-x64/ffmpeg.exe')
cache = root/'test-cache'
cache.mkdir(exist_ok=True)
rel = 'test-output/'
options = dict(model='small', device='cpu', precision='int8', language='ko', words=True,
               chunk=60, overlap=2, threshold=.45, silence=450, pad=250, beam=3,
               prompt='', vad=True, temperature=0, previous=False)


def call(q, stop=False):
    cmd = [sys.executable, '-I', '-X', 'utf8', '-u', '-B', 'python/speech/worker.py']
    with sp.Popen(cmd, stdin=sp.PIPE, stdout=sp.PIPE) as p:
        p.stdin.write(json.dumps(q).encode())
        p.stdin.close()
        for line in p.stdout:
            res = json.loads(line)
            if 'stage' in res:
                if res['stage'] == 'words':
                    print(res, flush=True)
                    if stop:
                        p.kill()
                        p.wait()
                        return
            elif 'error' in res:
                raise RuntimeError(res)
            else:
                return res
        raise RuntimeError(p.wait())


def run(name, source, duration, lang, cancel=False):
    started = time.monotonic()
    pcm = root/(name+'.wav')
    sp.run([ff,'-loglevel','error','-nostdin','-y','-i',rel+source,'-t',str(duration),'-vn',
            '-ar','16000','-ac','1','-c:a','pcm_s16le',pcm],check=True)
    extraction = time.monotonic()-started
    model = str(root/'models/small')
    identity = call(dict(op='verify',root=model))['identity']
    q = dict(op='run', root=model, identity=identity, options=dict(options, language=lang),
             mapping=name, input=str(pcm), cache=str(cache))
    if cancel:
        call(dict(q, force=True), True)
    for attempt in range(2 if cancel else 1):
        t = time.monotonic()
        res = call(q)['result']
        res['metrics'].update(extraction=extraction, wall=time.monotonic()-t)
        print(name, len(res['parts']), res['metrics'], flush=True)
        (root/(name+('-cached' if attempt else '')+'.json')).write_text(
            json.dumps(res,ensure_ascii=False),encoding='utf8')


if __name__ == '__main__':
    run('long','BARA_KOREAN_LONGFORM_TEST/Exports/Korean_Narration_Full.wav',1200,'ko',True)
    run('short','BARA_KOREAN_NARRATION_DEMO/Exports/BARA_KOREAN_NARRATION_DEMO.mp4',180,'')
    run('english','BARA_AI_NARRATION_DEMO/Exports/English_Narration.wav',180,'')
