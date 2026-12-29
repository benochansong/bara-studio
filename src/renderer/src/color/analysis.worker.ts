import { analyze, type Frame, type Area } from '../../../shared/color/analysis'
self.onmessage = ({ data }: { data: { f: Frame; bars: boolean; area: Area } }) => {
  self.postMessage(analyze(data.f, data.bars, data.area).stats)
}
