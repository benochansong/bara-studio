import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { useLabel } from '../components/engine/state'
import { useProjectStore } from '../stores/editor'
import {
  type Params,
  type Tool,
  blank,
  families,
  fits,
  modes,
  presets,
  providers,
  quality,
  sizes
} from '../../../shared/imageGen/model'
import { cloud } from '../../../shared/imageGen/workflow'
import { ui, settings, set, write, data, inspect, safe, ask, project, toggle } from './state'
import { Pick, Num, Dims, size } from './ui'
export function source(id: string, tool: Tool, parent = '') {
  const file = project().mediaAssets.find((m) => m.id === id),
    w = file?.metadata.width,
    h = file?.metadata.height,
    u = ui.getState()
  const mask = w && h && ['Inpaint', 'Outpaint'].includes(tool) ? blank(w, h) : undefined
  const dims = mask
    ? tool === 'Outpaint'
      ? { width: Math.ceil((mask.width * 1.2) / 8) * 8, height: Math.ceil((mask.height * 1.2) / 8) * 8 }
      : { width: mask.width, height: mask.height }
    : {}
  const resize = tool === 'Resize',
    provider = resize ? 'Resize' : 'ComfyUI'
  const model = resize
    ? 'FFmpeg'
    : tool === 'Upscale'
      ? (u.status?.models.UpscaleModelLoader?.[0] ?? '')
      : u.p.provider === 'ComfyUI' && u.p.tool !== 'Upscale'
        ? u.p.model
        : (u.status?.models.CheckpointLoaderSimple?.[0] ?? '')
  set({
    ref: id,
    mask,
    parent,
    tab: 'Edit',
    p: { ...u.p, ...dims, provider, model, tool, workflow: '', control: '', loras: [] }
  })
}
export function Controls() {
  const u = ui(),
    { p, status: s } = u,
    l = useLabel(),
    advanced = u.mode !== 'Beginner',
    paid = cloud(p),
    resize = p.provider === 'Resize',
    models =
      s?.models[
        p.tool === 'Upscale'
          ? 'UpscaleModelLoader'
          : p.family === 'FLUX'
            ? 'UNETLoader'
            : 'CheckpointLoaderSimple'
      ] ?? [],
    files = useProjectStore((s) => s.project.mediaAssets).filter((m) => m.type === 'image')
  function provider(provider: Params['provider']) {
    set({ ref: '', mask: undefined, parent: '' })
    settings({
      provider,
      tool: provider === 'Resize' ? 'Resize' : u.tab === 'Character' ? 'Character' : 'Generate',
      model:
        provider === 'OpenAI'
          ? 'gpt-image-2.6-flare'
          : provider === 'Gemini'
            ? 'gemini-3.1-flash-image'
            : provider === 'Resize'
              ? 'FFmpeg'
              : (s?.models.CheckpointLoaderSimple?.[0] ?? ''),
      control: '',
      workflow: '',
      loras: [],
      ...(provider === 'OpenAI' || provider === 'Gemini' ? { width: 1536, height: 864 } : {})
    })
    set({ ref: '', parent: '', mask: undefined })
  }
  return (
    <>
      <Pick
        items={['Beginner', 'Standard', 'Advanced', 'Expert'] as const}
        value={u.mode}
        on={(mode) => set({ mode })}
        title={l(...ui55.imageGen.uiControls)}
      />
      <Pick items={providers} value={p.provider} on={provider} title={l(...ui55.imageGen.uiProvider)} />
      {!paid && !resize && (
        <>
          <button data-testid="ig-inspect" onClick={() => safe(inspect)}>
            {l(...ui55.imageGen.uiConnectRefresh)}
          </button>
          <Pick
            items={families}
            value={p.family}
            on={(family) => settings({ family, model: '', ...quality(family, 1) })}
            title={l(...ui55.imageGen.uiFamily)}
          />
          <label>
            {l(...ui55.common.uiModel)}
            <select
              data-testid="ig-model"
              value={p.model}
              onChange={(e) => settings({ model: e.target.value })}
            >
              <option value="">{l(...ui55.imageGen.uiChoose)}</option>
              {models.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          {!models.length && <small>{l(...ui55.imageGen.uiRefreshOrInstallTheMatchingModel)}</small>}
          {p.family === 'FLUX' && <p>{l(...ui55.imageGen.uiRequiresAVerifiedCustomAPIGraph)}</p>}
        </>
      )}
      {paid && (
        <>
          <p>{p.model}</p>
          <Pick items={modes} value={p.mode} on={(mode) => settings({ mode })} />
          <Num
            title={l(...ui55.imageGen.uiVerifiedUSDImage)}
            n={p.unit}
            on={(unit) => settings({ unit })}
            max={500}
            step={0.0001}
          />
          <Num
            title={l(...ui55.imageGen.uiImageCap)}
            n={p.ceiling}
            on={(ceiling) => settings({ ceiling })}
            max={500}
            step={0.0001}
          />
          <Num
            title={l(...ui55.imageGen.uiBatchCap)}
            n={p.budget}
            on={(budget) => settings({ budget })}
            step={0.01}
            max={100000}
          />
          <small>{l(...ui55.imageGen.uiTextOnlyCloudCredentialsAndShared)}</small>
        </>
      )}
      {!paid && u.tab !== 'Character' && (
        <label>
          {l(...ui55.imageGen.uiInputImage)}
          <select
            value={u.ref}
            onChange={(e) => source(e.target.value, p.tool === 'Generate' ? 'Variation' : p.tool)}
          >
            <option value="">—</option>
            {files.map((m) => (
              <option value={m.id} key={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <Num
        title={l(...ui55.imageGen.uiImages)}
        n={u.count}
        on={(count) => set({ count })}
        min={1}
        max={100}
      />
      {!paid && !resize && p.tool !== 'Upscale' && (
        <Pick
          items={presets}
          value={u.profile}
          on={(profile) => {
            set({ profile })
            if (profile !== 'Custom')
              settings({
                ...quality(
                  p.family,
                  presets.findIndex((x) => x === profile),
                  p.width < p.height
                ),
                ...(u.mask ? { width: p.width, height: p.height } : {})
              })
            if (profile === 'Low VRAM') set({ parallel: 1 })
          }}
          title={l(...ui55.imageGen.uiQualityPreset)}
        />
      )}
      {paid ? (
        <>
          <Pick
            items={['1536x864', '864x1536', '1024x1024']}
            value={p.width + 'x' + p.height}
            on={(k) => {
              const [width, height] = k.split('x').map(Number)
              settings({ width, height })
            }}
          />
          {p.provider === 'OpenAI' && (
            <Pick
              items={['low', 'medium', 'high', 'auto'] as const}
              value={p.quality}
              on={(quality) => settings({ quality })}
            />
          )}
        </>
      ) : (
        <>
          <div className="vp-bar">
            {['16:9', '9:16', '1:1'].map((a, i) => (
              <button
                key={a}
                disabled={p.tool === 'Inpaint' || p.tool === 'Upscale'}
                onClick={() =>
                  settings(
                    i === 2
                      ? { width: 512, height: 512 }
                      : i
                        ? { width: 432, height: 768 }
                        : { width: 768, height: 432 }
                  )
                }
              >
                {a}
              </button>
            ))}
          </div>
          {advanced && p.tool !== 'Upscale' && <Dims {...p} />}
          {p.tool === 'Upscale' && <small>{l(...ui55.imageGen.uiTheInstalledModelSetsTheNative)}</small>}
          {resize && (
            <>
              <select
                value=""
                onChange={(e) => {
                  const [width, height] = sizes[e.target.value as keyof typeof sizes]
                  settings({ width, height })
                }}
              >
                <option value="" disabled>
                  {l(...ui55.imageGen.uiOutputSize)}
                </option>
                {Object.keys(sizes).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <div className="vp-bar">
                {[1.5, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    onClick={() => {
                      const x = files.find((x) => x.id === u.ref)
                      if (x?.metadata.width && x.metadata.height)
                        settings({
                          width: Math.round((n * x.metadata.width) / 2) * 2,
                          height: Math.round((n * x.metadata.height) / 2) * 2
                        })
                    }}
                  >
                    ×{n}
                  </button>
                ))}
              </div>
              <Pick
                items={['lanczos', 'bicubic'] as const}
                value={p.method}
                on={(method) => settings({ method })}
              />
              <Num
                title={l(...ui55.imageGen.uiSharpen)}
                n={p.sharp}
                on={(sharp) => settings({ sharp })}
                step={0.05}
                max={1}
              />
              <Num
                title={l(...ui55.imageGen.uiDenoise)}
                n={p.smooth}
                on={(smooth) => settings({ smooth })}
                step={0.05}
                max={1}
              />
            </>
          )}
          {u.ref && (
            <>
              <Pick
                items={fits}
                value={p.fit}
                on={(fit) => settings({ fit })}
                title={l(...ui55.imageGen.uiFraming)}
              />
              {(['x', 'y'] as const).map((k) => (
                <Num
                  key={k}
                  title={l(...ui55.common.uiAnchor) + k}
                  n={p[k]}
                  on={(v) => settings({ [k]: v })}
                  step={0.05}
                  max={1}
                />
              ))}
              {['Crop', 'Fill'].includes(p.fit) && (
                <p className="vp-warn">{l(...ui55.imageGen.uiEdgesMayBeCropped)}</p>
              )}
            </>
          )}
          {!resize && p.tool !== 'Upscale' && advanced && (
            <>
              <Num
                title={l(...ui55.imageGen.uiSeed1Random)}
                min={-1}
                max={4294967295}
                n={p.seed}
                on={(seed) => settings({ seed })}
              />
              <Num
                title={l(...ui55.imageGen.uiSamplingSteps)}
                min={1}
                max={150}
                n={p.steps}
                on={(steps) => settings({ steps })}
              />
              <Num
                title={l(...ui55.imageGen.uiGuidance)}
                max={30}
                step={0.1}
                n={p.cfg}
                on={(cfg) => settings({ cfg })}
              />
              {u.ref && (
                <>
                  <Num
                    title={l(...ui55.imageGen.uiDenoise2)}
                    max={1}
                    step={0.01}
                    n={p.denoise}
                    on={(denoise) => settings({ denoise })}
                  />
                  <small>{l(...ui55.imageGen.uiHigherChangesMoreOfTheOriginal)}</small>
                </>
              )}
              <Pick
                items={s?.samplers ?? [p.sampler]}
                value={p.sampler}
                on={(sampler) => settings({ sampler })}
                title={l(...ui55.imageGen.uiSampler)}
              />
              <Pick
                items={s?.schedulers ?? [p.scheduler]}
                value={p.scheduler}
                on={(scheduler) => settings({ scheduler })}
                title={l(...ui55.imageGen.uiScheduler)}
              />
              {u.mode === 'Expert' && (
                <Num
                  title={l(...ui55.imageGen.uiClipSkip)}
                  max={12}
                  n={p.clipSkip}
                  on={(clipSkip) => settings({ clipSkip })}
                />
              )}
            </>
          )}
        </>
      )}
      <Pick
        items={['png', 'jpeg', 'webp'] as const}
        value={p.format}
        on={(format) => settings({ format })}
        title={l(...ui55.imageGen.uiFileFormat)}
      />
    </>
  )
}
export function Models() {
  const { status: s, p } = ui(),
    l = useLabel(),
    [filter, search] = useState(''),
    lib = data()
  return (
    <>
      <div className="vp-bar">
        <Pick
          items={['127.0.0.1', 'localhost', '[::1]'] as const}
          value={p.server.host}
          on={(host) => settings({ server: { ...p.server, host } })}
        />
        <Num
          title={l(...ui55.imageGen.uiPort)}
          min={1024}
          max={65535}
          n={p.server.port}
          on={(port) => settings({ server: { ...p.server, port } })}
        />
        <button onClick={() => safe(inspect)}>{l(...ui55.common.uiRefresh)}</button>
      </div>
      {s && (
        <>
          <p>
            ComfyUI {s.version} · {s.device} · {s.backend} · {s.nodes.length} {l(...ui55.imageGen.uiNodes)}
          </p>
          <p>
            VRAM {size(s.available)} / {size(s.total)} · RAM {size(s.free)} / {size(s.ram)} · {s.running} +{' '}
            {s.pending} {l(...ui55.imageGen.uiServerJobs)}
          </p>
          <input
            placeholder={l(...ui55.common.uiSearchModels)}
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
          {Object.entries(s.models).map(([k, list]) => (
            <section key={k}>
              <b>
                {k} · {list.length}
              </b>
              {list
                .filter((m) => m.toLowerCase().includes(filter.toLowerCase()))
                .map((m) => (
                  <div className="vp-bar" key={m}>
                    <button
                      onClick={() => safe(() => write({ ...lib, favorites: toggle(lib.favorites, m) }))}
                    >
                      {lib.favorites.includes(m) ? '★' : '☆'}
                    </button>
                    <span>{m}</span>
                    {k === 'CheckpointLoaderSimple' && (
                      <button onClick={() => settings({ model: m })}>{l(...ui55.imageGen.uiChoose)}</button>
                    )}
                  </div>
                ))}
            </section>
          ))}
          <small>{l(...ui55.imageGen.uiLicenseCompatibilityPrecisionAndFileSize)}</small>
        </>
      )}
    </>
  )
}
export function Settings() {
  const uiText55 = useLocaleText()

  const { p, status: s, parallel } = ui(),
    l = useLabel(),
    [name, rename] = useState(''),
    lib = data()
  return (
    <>
      <Pick items={modes} value={p.mode} on={(mode) => settings({ mode })} />
      <Num
        title={l(...ui55.imageGen.uiLocalConcurrencyWatchVRAM)}
        min={1}
        max={4}
        n={parallel}
        on={(parallel) => set({ parallel })}
      />
      <p>{l(...ui55.imageGen.uiRenderingSpeechAndOtherAITasks)}</p>
      <button onClick={() => safe(() => write({ ...lib, settings: p }))}>
        {l(...ui55.imageGen.uiSaveProjectDefaults)}
      </button>
      <input
        value={name}
        placeholder={l(...ui55.common.uiPresetName)}
        onChange={(e) => rename(e.target.value)}
      />
      <button
        disabled={!name.trim()}
        onClick={() => safe(() => write({ ...lib, templates: [...lib.templates, { name, value: p }] }))}
      >
        {l(...ui55.common.uiSavePreset)}
      </button>
      {lib.templates.map((x, i) => (
        <button key={i} onClick={() => set({ p: x.value, status: undefined })}>
          {x.name}
        </button>
      ))}
      <h3>API Workflow JSON</h3>
      <button
        onClick={() =>
          safe(async () => {
            const { workflow } = await ask({ action: 'workflow' })
            if (workflow) settings({ mode: 'Custom Workflow', workflow })
          })
        }
      >
        {l(...ui55.imageGen.uiImportAPIGraph)}
      </button>
      <textarea
        rows={5}
        placeholder={'{"nodes":{…},"bind":{"prompt":["6","text"],"negative":["7","text"]}}'}
        value={p.workflow}
        onChange={(e) => settings({ workflow: e.target.value })}
      />
      <h3>LoRA · {l(...ui55.imageGen.uiConfirmLicenseAndFamily)}</h3>
      <select
        disabled={!s?.models.LoraLoader?.length}
        value=""
        onChange={(e) =>
          settings({
            loras: [
              ...p.loras,
              { name: e.target.value, strength: 0.7, family: p.family, trigger: '', license: '' }
            ]
          })
        }
      >
        <option value="" disabled>
          {l(...ui55.imageGen.uiAddInstalledLoRA)}
        </option>
        {s?.models.LoraLoader?.map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      {p.loras.map((a, i) => (
        <div className="vp-bar" key={i}>
          {a.name} · {a.family}
          <Num
            title={l(...ui55.common.uiStrength)}
            min={-2}
            max={2}
            step={0.1}
            n={a.strength}
            on={(strength) => settings({ loras: p.loras.map((x) => (x === a ? { ...a, strength } : x)) })}
          />
          {(['trigger', 'license'] as const).map((k) => (
            <input
              key={k}
              placeholder={l(k, k === 'trigger' ? '트리거 단어' : '라이선스 미확인')}
              value={a[k]}
              onChange={(e) =>
                settings({ loras: p.loras.map((x) => (x === a ? { ...a, [k]: e.target.value } : x)) })
              }
            />
          ))}
          <button
            aria-label={uiText55('aRemove')}
            onClick={() => settings({ loras: p.loras.filter((x) => x !== a) })}
          >
            ×
          </button>
        </div>
      ))}
      <h3>ControlNet</h3>
      <select
        value={p.control}
        disabled={!s?.models.ControlNetLoader?.length}
        onChange={(e) => settings({ control: e.target.value })}
      >
        <option value="">{l(...ui55.imageGen.uiNone)}</option>
        {s?.models.ControlNetLoader?.map((m) => (
          <option key={m}>{m}</option>
        ))}
      </select>
      {p.control &&
        (['strength', 'from', 'to'] as const).map((k, i) => (
          <Num
            key={k}
            title={l(k, ['강도', '시작', '종료'][i])}
            max={i ? 1 : 2}
            step={0.05}
            n={p[k]}
            on={(n) => settings({ [k]: n })}
          />
        ))}
      <p>{l(...ui55.imageGen.uiOnlyInstalledModelsAreSelectableSupply)}</p>
    </>
  )
}
