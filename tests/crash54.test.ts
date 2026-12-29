import { test, expect } from 'vitest'
import { fork } from 'node:child_process'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { writeFile, readFile, mkdtemp, rename, readdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { defaults, type Internal, type Save } from '../src/shared/recovery/model'
import { newProject } from '../src/shared/project'
import { location, file } from '../src/main/recovery/disk'
import { execute } from '../src/main/recovery/operations'
import { restore, save } from '../src/main/recovery/vault'
test('isolated process death at partial write, sync, and commit boundaries', async () => {
  const rows = []
  for (const journal of [false, true])
    for (const stage of ['partial', 'synced', 'committed']) {
      const home = await mkdtemp(join(tmpdir(), 'bara54-isolated-'))
      const { root } = await location(home)
      const ctx: Internal = {
        q: { op: 'list', init: true },
        time: Date.now(),
        unclean: [],
        live: [],
        instance: randomUUID(),
        jobs: [],
        original: ''
      }
      const project = newProject('Before')
      const q: Save = {
        op: 'store',
        project,
        kind: 'auto',
        session: randomUUID(),
        settings: defaults,
        changes: {
          state: randomUUID(),
          last: null,
          full: true,
          revision: 1,
          dirtyEntities: [],
          dirtyRanges: [],
          dirtySequences: []
        }
      }
      const x = await save(root, q, ctx)
      const old = await readFile(file(root, x.id))
      const y = await save(
        root,
        {
          ...q,
          changes: { ...q.changes, revision: 2, state: randomUUID() },
          ...(journal
            ? { project: undefined, delta: [{ path: ['name'], value: 'After' }], base: x.id }
            : { project: { ...project, name: 'After' } })
        },
        ctx
      )
      const input = join(home, 'input.brp')
      await rename(file(root, y.id), input)
      const temp = join(root, '.bara-' + randomUUID() + '.tmp')
      const child = fork(resolve('tests/fixtures/interrupt54.mjs'), [input, temp, file(root, y.id), stage], {
        silent: true,
        execArgv: []
      })
      await new Promise<void>((ok, bad) => {
        let done = false,
          errors = ''
        child.stderr?.on('data', (buf) => {
          errors += String(buf)
        })
        child.on('error', bad)
        child.once('message', (m) => {
          if (m === stage) {
            done = true
            child.kill('SIGKILL')
          }
        })
        child.once('close', (code) =>
          done ? ok() : bad(Error(`fixture exited ${code} at ${stage}, journal=${journal} ${errors}`))
        )
      })
      ctx.unclean = [ctx.instance]
      const r = await execute(home, ctx)
      const latest = r.items!.find((i) => !i.broken)!
      const recovered = await restore(root, latest.id)
      expect(recovered.project.name).toBe(stage === 'partial' ? 'Before' : 'After')
      expect(await readFile(file(root, x.id))).toEqual(old)
      expect((await readdir(root)).includes(temp.split(/[\\/]/).at(-1)!)).toBe(stage === 'partial')
      rows.push({ stage, journal, revision: latest.revision, temporary: r.health?.temporary })
    }
  await writeFile('reports/recovery-interruptions.json', JSON.stringify(rows, null, 2))
}, 120000)
