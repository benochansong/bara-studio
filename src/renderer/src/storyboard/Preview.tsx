import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useEffect, useRef } from 'react'
import { assetUrl } from '../../../shared/media'
import { active, type Project } from '../../../shared/project'
import { frame, seconds } from '../../../shared/subtitles/timing'
import { type Board, narration } from '../../../shared/storyboard/model'
import { type Report } from '../../../shared/storyboard/requirements'
import { at } from '../../../shared/storyboard/generate'
import { ui, set } from './state'
import { useLabel } from '../components/engine/state'
import { useWord } from './labels'
export function Preview({ p, b, r }: { p: Project; b: Board; r: Report }) {
  const uiText55 = useLocaleText()

  const { playing, loop, frame: f, ids } = ui(),
    l = useLabel(),
    w = useWord(),
    s = at(b, f) ?? b.scenes[0],
    v = r.byScene.get(s.id)!.find((x) => x.start <= f && x.end > f) ?? r.byScene.get(s.id)![0],
    file = p.mediaAssets.find((a) => a.id === v.h.asset)
  const selected = b.scenes.filter((x) => ids.includes(x.id)),
    lo = loop ? (selected[0]?.start ?? 0) : 0,
    hi = loop ? (selected.at(-1)?.end ?? b.total) : b.total
  const voice = b.warnings.some((v) => ['order', 'resync'].includes(v))
      ? undefined
      : b.lines.find((v) => v.asset && v.start <= seconds(f, b.rate) && v.end > seconds(f, b.rate)),
    audio = useRef<HTMLAudioElement>(null),
    video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    if (!playing) return
    let id = 0,
      base = performance.now(),
      start = ui.getState().frame
    if (start >= hi || start < lo) start = lo
    function tick() {
      const now = performance.now()
      let n = start + frame((now - base) / 1000, b.rate)
      if (n >= hi) {
        if (!loop) {
          set({ playing: false, frame: hi - 1 })
          return
        }
        n = lo
        start = lo
        base = now
      }
      if (ui.getState().frame !== n) set({ frame: n })
      id = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(id)
  }, [playing, lo, hi, loop, b])
  useEffect(() => {
    function sync(el: HTMLMediaElement | null, t: number) {
      if (!el) return
      if (Math.abs(el.currentTime - t) > 0.16 || !playing) el.currentTime = Math.max(0, t)
      if (playing && el.paused)
        void el.play().catch((e) => {
          if (e.name !== 'AbortError') set({ error: 'offline', playing: false })
        })
      if (!playing) el.pause()
    }
    const clip = voice?.clip
      ? active(p)
          .tracks.flatMap((t) => t.clips)
          .find((v) => v.id === voice.clip)
      : undefined
    sync(
      audio.current,
      clip
        ? seconds(f - clip.startFrame, b.rate) * (clip.playbackRate ?? 1) +
            seconds(clip.sourceInFrame, clip.sourceRate ?? b.rate)
        : seconds(f, b.rate) - (voice?.start ?? 0)
    )
    sync(video.current, seconds(f - v.start, b.rate))
  }, [f, p, playing, b, voice, v])
  return (
    <div className="sb-player">
      <div>
        {v.ready && file ? (
          file.type === 'image' ? (
            <img alt={uiText55('aPreview')} src={assetUrl(file.id, null)} />
          ) : (
            <video muted ref={video} src={assetUrl(file.id, null)} />
          )
        ) : (
          <div>
            <strong>{w(v.h.visual)}</strong>
            <p>{v.h.description}</p>
            <small>{l(...ui55.storyboard.uiPlanningCardMissingMedia)}</small>
          </div>
        )}
      </div>
      {voice && <audio ref={audio} src={assetUrl(voice.asset, null)} />}
      <b>
        {v.number + 1} · {s.title}
      </b>
      <progress value={Math.max(0, f - s.start)} max={s.end - s.start} />
      <p>{narration(r.map, s)}</p>
      <label>
        <input
          type="checkbox"
          checked={loop}
          onChange={(e) => set({ loop: e.target.checked, playing: false })}
        />
        {l(...ui55.storyboard.uiLoopSelectionRange)}
      </label>
    </div>
  )
}
