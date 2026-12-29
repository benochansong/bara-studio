import { create } from 'zustand'
const types = {
  ai: ['AI generation', 'AI 생성'],
  tts: ['Voice generation', '음성 생성'],
  recognition: ['Speech recognition', '음성 인식'],
  subtitle: ['Subtitle worker', '자막 처리'],
  duck: ['Auto ducking', '자동 덕킹'],
  sync: ['Auto Sync', '자동 동기화'],
  wave: ['Waveform cache', '파형 캐시'],
  noise: ['Effect analysis', '효과 분석'],
  analysis: ['Audio analysis', '오디오 분석'],
  loudness: ['Loudness', '음량 측정'],
  master: ['Master analysis', '마스터링 분석'],
  model: ['Speech model', '음성 모델']
} as const
const states = {
  waiting: ['Waiting', '대기'],
  running: ['Running', '진행 중'],
  paused: ['Paused', '일시정지'],
  completed: ['Completed', '완료'],
  cancelled: ['Cancelled', '취소됨'],
  failed: ['Failed', '실패']
} as const
export const workNames = { types, states }
export type Kind = keyof typeof types
type Row = {
  id: string
  kind: Kind
  start: number
  end?: number
  status: keyof typeof states
  progress?: number
  detail?: string
  cancel?: () => void
  pause?: (v: boolean) => void
}
export const useWork = create(() => ({ rows: [] as Row[] }))
export const clearWork = () => useWork.setState((s) => ({ rows: s.rows.filter((x) => !x.end) }))
export function begin(kind: Kind, cancel: () => void, pause?: (v: boolean) => void) {
  const id = crypto.randomUUID()
  const row: Row = { id, kind, start: Date.now(), status: 'running', cancel, pause }
  useWork.setState(({ rows }) => ({ rows: [row, ...rows.filter((r, i) => !r.end || i < 39)] }))
  function patch(update: Partial<Row>) {
    useWork.setState(({ rows }) => ({
      rows: rows.map((x) => (x.id === id && !x.end ? { ...x, ...update } : x))
    }))
  }
  return {
    update(progress?: number, detail?: string, status: Row['status'] = 'running') {
      patch({ progress: progress == null ? undefined : Math.max(0, Math.min(progress, 100)), detail, status })
    },
    finish(status: 'completed' | 'cancelled' | 'failed', detail?: string) {
      patch({
        status,
        end: Date.now(),
        cancel: undefined,
        pause: undefined,
        detail,
        ...(status === 'completed' ? { progress: 100 } : {})
      })
    }
  }
}
