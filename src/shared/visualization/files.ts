import { z } from 'zod'
import { dataset, type VisualizationDataset } from './model'
export const query = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('open') }),
  z.strictObject({ op: z.literal('save'), format: z.enum(['csv', 'xlsx', 'json']), data: dataset })
])
export type DataRequest = z.infer<typeof query>
export type DataReply = 'cancelled' | 'failed' | 'limit' | 'saved' | { bytes: Uint8Array; name: string }
export function csv(d: VisualizationDataset) {
  return (
    '\ufeff' +
    [d.columns.map((c) => c.name), ...d.rows]
      .map((r) =>
        r
          .map((s) => {
            const safe =
              /^(?:[\t\r\n]|\s*[=+@＝＋＠－-])/u.test(s) && !/^[-+]?\d+(\.\d+)?$/.test(s) ? "'" + s : s
            return '"' + safe.replaceAll('"', '""') + '"'
          })
          .join(',')
      )
      .join('\r\n')
  )
}
