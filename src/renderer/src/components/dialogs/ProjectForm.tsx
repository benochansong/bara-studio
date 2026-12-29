import { format as format55 } from '../../i18n/runtime'
import { ContentForm } from '../../i18n/Region'
import { content, type ContentLanguageSettings } from '../../../../shared/i18n/model'
import { imeActive } from '../../i18n/runtime'
import { useState } from 'react'
import { FolderOpen } from 'lucide-react'
import { broadcast, fps, rational } from '../../features/time'
import { defaults, newProject, rates, validName, type ProjectSettings } from '../../../../shared/project'
import { useT, type Key } from '../../i18n'
import { usePreferencesStore } from '../../stores/preferences'
import { modify, openDialog, useProjectStore, stop } from '../../stores/editor'
import { api, createOnDisk, useFiles } from '../../features/projects'
import { Button } from '../common/UI'

import { starter } from '../../../../shared/starters'
import { useLabel } from '../engine/state'
const resolutions = [
  [1280, 720],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
  [1080, 1920],
  [1080, 1080]
]
const aspects = ['16:9', '9:16', '1:1', '4:5']
const presets = {
  games60: [1920, 1080, 60],
  report60: [1920, 1080, 30],
  news60: [1920, 1080, 30],
  lesson60: [1920, 1080, 30],
  children60: [1920, 1080, 30],
  model60: [1920, 1080, 30],
  ytHD: [1920, 1080, 30],
  yt4K: [3840, 2160, 30],
  cinematic: [1920, 1080, 24],
  shorts: [1080, 1920, 30],
  fast: [1080, 1920, 60],
  instagram: [1080, 1080, 30],
  portrait: [1080, 1350, 30],
  hd: [1280, 720, 30]
}
export function ProjectForm({ editing }: { editing: boolean }) {
  const t = useT(),
    l = useLabel()
  const { project, path } = useProjectStore()
  const location = useFiles((s) => s.location),
    pending = useFiles((s) => s.pending)
  const [languages, setLanguages] = useState<ContentLanguageSettings>(() =>
    editing ? content(project) : usePreferencesStore.getState().region.defaults
  )
  const [chosen, choose] = useState('')
  const [flags, flag] = useState({ folder: false, subfolders: false, remember: true })
  const [metadata, meta] = useState(project.metadata)
  const [name, setName] = useState(editing ? project.name : t('untitled'))
  const [settings, set] = useState<ProjectSettings>(
    editing
      ? project.settings
      : {
          ...defaults,
          width: usePreferencesStore.getState().defaultWidth,
          height: (usePreferencesStore.getState().defaultWidth * 9) / 16,
          frameRate: { num: usePreferencesStore.getState().frameRate, den: 1 }
        }
  )
  const { width, height, frameRate, background, sampleRate, channels } = settings
  const [preset, pick] = useState<Key>(
    editing
      ? 'custom'
      : ((Object.entries(presets).find(
          ([id, [w, h, f]]) =>
            !id.endsWith('60') && w === width && h === height && f === frameRate.num / frameRate.den
        )?.[0] as Key | undefined) ?? 'custom')
  )
  const [custom, setCustom] = useState(false)
  const [tab, select] = useState<Key>('general')
  const rateLocked =
    editing &&
    (project.scriptScenes.length > 0 ||
      project.sequences.some((s) => s.markers.length || s.tracks.some((tr) => tr.clips.length)))
  const update = (patch: Partial<ProjectSettings>) => {
    set({ ...settings, ...patch })
    pick('custom')
  }
  const aspect =
    aspects.find((a) => {
      const [x, y] = a.split(':').map(Number)
      return width * y === height * x
    }) ?? ''
  const valid = validName(name) && width >= 1 && height >= 1 && width <= 16384 && height <= 16384
  return (
    <form
      className="projectForm"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid || pending || imeActive()) return
        if (!editing) {
          void createOnDisk(
            starter(
              { ...newProject(name, settings), contentLanguages: languages },
              preset,
              usePreferencesStore.getState().lang === 'ko'
            ),
            { ...flags, location: chosen || location }
          )
          return
        }
        if (
          JSON.stringify(languages) !== JSON.stringify(content(project)) ||
          name !== project.name ||
          JSON.stringify(settings) !== JSON.stringify(project.settings) ||
          JSON.stringify(metadata) !== JSON.stringify(project.metadata)
        ) {
          if (
            !modify(() => ({
              name,
              settings,
              metadata,
              ...(JSON.stringify(languages) !== JSON.stringify(content(project))
                ? { contentLanguages: languages }
                : {})
            }))
          )
            return
          stop()
        }
        openDialog(null)
      }}
    >
      {
        <div className="inline sectionTabs">
          {(
            (editing
              ? ['general', 'video', 'audio', 'project', 'locContent']
              : ['general', 'locContent']) as Key[]
          ).map((k) => (
            <Button key={k} label={k} active={k === tab} onClick={() => select(k)} />
          ))}
        </div>
      }
      <fieldset disabled={pending} className="form">
        {tab === 'locContent' && <ContentForm value={languages} set={setLanguages} />}
        {tab === 'general' && (
          <>
            <label className="field">
              {t('name')}
              <input
                autoFocus
                required
                value={name}
                onFocus={(e) => e.target.select()}
                maxLength={120}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            {!validName(name) && <small className="warn">{t('invalidName')}</small>}
            <div className="field">
              {t('location')}
              <div className="inline path">
                <span data-tip={editing ? path : chosen || location}>
                  {editing ? path || t('notSaved') : chosen || location}
                </span>
                {!editing && (
                  <Button
                    label="browse"
                    className="secondary"
                    onClick={async () => {
                      const r = await api({ op: 'browse' })
                      if (r.location) choose(r.location)
                    }}
                  >
                    <FolderOpen />
                    {t('browse')}
                  </Button>
                )}
              </div>
            </div>
            {editing ? (
              <>
                <p>{t('renameHint')}</p>
                <label className="field">
                  {t('description')}
                  <textarea
                    value={metadata.description}
                    maxLength={4000}
                    onChange={(e) => meta({ ...metadata, description: e.target.value })}
                  />
                </label>
                {(['createdAt', 'updatedAt'] as const).map((k) => (
                  <div className="field" key={k}>
                    {t(k)}
                    <span>{format55().dateTime(project[k])}</span>
                  </div>
                ))}
              </>
            ) : (
              <label className="field">
                {t('preset')}
                <select
                  data-testid="preset60"
                  value={preset}
                  onChange={(e) => {
                    const k = e.target.value as keyof typeof presets
                    pick(k)
                    setCustom((k as string) === 'custom')
                    if (presets[k]) {
                      const [width, height, num] = presets[k]
                      set({ ...defaults, width, height, frameRate: { num, den: 1 } })
                    }
                  }}
                >
                  {[...Object.keys(presets), 'custom'].map((k) => (
                    <option key={k} value={k}>
                      {t(k as Key)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {preset === 'model60' && (
              <small>
                {l(
                  'Add a rendered video or import a model from 3D Studio.',
                  '렌더 영상이나 3D Studio에서 모델을 가져오세요.'
                )}
              </small>
            )}
            {preset === 'news60' && (
              <small>
                {l(
                  'Replace the example value and add your chart from Graphics.',
                  '예제 값을 교체하고 그래픽에서 차트를 추가하세요.'
                )}
              </small>
            )}
          </>
        )}
        {((!editing && tab === 'general') || tab === 'video') && (
          <>
            <label className="field">
              {t('resolution')}
              <select
                value={custom ? -1 : resolutions.findIndex(([w, h]) => width === w && height === h)}
                onChange={(e) => {
                  const size = resolutions[Number(e.target.value)]
                  setCustom(!size)
                  pick('custom')
                  if (size) update({ width: size[0], height: size[1] })
                }}
              >
                {resolutions.map(([w, h], i) => (
                  <option value={i} key={i}>
                    {['HD', 'Full HD', 'QHD', '4K UHD', t('vertical'), t('square')][i]} {w} × {h}
                  </option>
                ))}
                <option value={-1}>{t('custom')}</option>
              </select>
            </label>
            {(custom || !resolutions.some(([w, h]) => w === width && h === height)) &&
              (['width', 'height'] as const).map((k) => (
                <label className="field" key={k}>
                  {t(k)}
                  <input
                    type="number"
                    required
                    min={1}
                    max={16384}
                    value={settings[k] || ''}
                    onChange={(e) => {
                      setCustom(true)
                      update({ [k]: Number(e.target.value) })
                    }}
                  />
                </label>
              ))}
            <label className="field">
              {t('aspect')}
              <select
                value={aspect}
                onChange={(e) => {
                  const [w, h] = e.target.value.split(':').map(Number)
                  const n = Math.max(
                    1,
                    Math.floor(Math.min(Math.min(width, height) / Math.min(w, h), 16384 / Math.max(w, h)))
                  )
                  update({ width: w * n, height: h * n })
                  setCustom(false)
                }}
              >
                {aspects.map((a) => (
                  <option key={a}>{a}</option>
                ))}
                <option disabled value="">
                  {t('custom')}
                </option>
              </select>
            </label>
            <label className="field">
              {t('rate')}
              <select
                disabled={rateLocked}
                value={frameRate.num / frameRate.den}
                onChange={(e) => update({ frameRate: rational(Number(e.target.value)) })}
              >
                {Array.from(new Set([...rates, ...broadcast.map(fps), fps(frameRate)])).map((n) => (
                  <option key={n} value={n}>
                    {+n.toFixed(3)} {t('fps')}
                  </option>
                ))}
              </select>
            </label>
            {rateLocked && <small>{t('rateHint')}</small>}
            <label className="field">
              {t('projectColor')}
              <select
                value={settings.colorSpace ?? 'auto'}
                onChange={(e) => update({ colorSpace: e.target.value === 'rec709' ? 'rec709' : 'auto' })}
              >
                <option value="auto">{t('projectAuto')}</option>
                <option value="rec709">SDR · Rec.709</option>
              </select>
            </label>
            <label className="field">
              {t('background')}
              <input
                type="color"
                value={background}
                onChange={(e) => update({ background: e.target.value })}
              />
            </label>
          </>
        )}
        {((!editing && tab === 'general') || tab === 'audio') && (
          <label className="field">
            {t('sampleRate')}
            <select
              value={sampleRate}
              onChange={(e) =>
                update({ sampleRate: Number(e.target.value) as ProjectSettings['sampleRate'] })
              }
            >
              {[44100, 48000, 96000].map((n) => (
                <option key={n} value={n}>
                  {n} Hz
                </option>
              ))}
            </select>
          </label>
        )}
        {editing && tab === 'audio' && (
          <label className="field">
            {t('channels')}
            <select
              value={channels}
              onChange={(e) => update({ channels: e.target.value as ProjectSettings['channels'] })}
            >
              {(['mono', 'stereo', 'surround'] as const).map((k) => (
                <option key={k} value={k}>
                  {t(k)}
                </option>
              ))}
            </select>
          </label>
        )}
        {tab === 'project' &&
          (['mediaFolder', 'exportFolder', 'backupFolder'] as const).map((k) => (
            <label key={k} className="field">
              {t(k)}
              <input
                readOnly={k === 'backupFolder'}
                value={metadata[k]}
                onChange={(e) => meta({ ...metadata, [k]: e.target.value })}
              />
            </label>
          ))}
        {!editing && tab === 'general' && (
          <div className="options">
            {(['folder', 'subfolders', 'remember'] as const).map((k) => (
              <label className="inline" key={k}>
                <input
                  type="checkbox"
                  checked={flags[k]}
                  onChange={(e) => flag({ ...flags, [k]: e.target.checked })}
                />
                {t(k === 'folder' ? 'folderOption' : k)}
              </label>
            ))}
          </div>
        )}
      </fieldset>
      <div className="actions">
        <Button className="secondary" label="cancel" onClick={() => openDialog(null)} />
        <button className="btn primary" disabled={!valid || pending || (!editing && !chosen && !location)}>
          {t(editing ? 'apply' : 'create')}
        </button>
      </div>
    </form>
  )
}
