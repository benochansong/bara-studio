import { library as director } from '../director/model'
import { production } from '../production/model'
import { book as stock } from '../stock/model'
import { library as images } from '../imageGen/model'
import { library as prompts } from '../visualPrompt/model'
import { board } from '../storyboard/model'
import { library } from '../research/model'
import { notebook } from '../script/model'
import { workflow } from './cloud'
import { z } from 'zod'
import { route, format, id, ref, task, options } from './tasks'
export const version = z.strictObject({
  id: z.uuid(),
  requestId: z.uuid(),
  task,
  model: ref,
  template: id.optional(),
  sourceRevision: z.int().nonnegative(),
  sequenceId: id,
  settings: options,
  created: z.int(),
  text: z.string().trim().min(1).max(512000),
  format,
  status: z.enum(['draft', 'generated', 'review', 'approved', 'rejected', 'applied', 'superseded']),
  sceneIds: z.array(id).max(2000),
  sourceIds: z.array(id).max(2000)
})
export type Version = z.infer<typeof version>
export const aiProject = z
  .strictObject({
    v: z.literal(1),
    writer: notebook.optional(),
    research: library.optional(),
    storyboard: board.optional(),
    visualPrompts: prompts.optional(),
    images: images.optional(),
    stock: stock.optional(),
    production: production.optional(),
    director: director.optional(),
    workflows: z.array(workflow).max(64).optional(),
    routes: z.array(route).max(64),
    versions: z.array(version).max(250)
  })
  .refine(
    (p) =>
      new Set(p.versions.map((v) => v.requestId)).size === p.versions.length &&
      new Set(p.routes.map((v) => v.task)).size === p.routes.length
  )
export const empty = (): z.infer<typeof aiProject> => ({ v: 1, routes: [], versions: [] })
