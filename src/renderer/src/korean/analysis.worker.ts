import { createPronunciationPlan } from '../../../shared/korean/plan'
self.onmessage = (event: MessageEvent<Parameters<typeof createPronunciationPlan>>) => {
  try {
    self.postMessage({ plan: createPronunciationPlan(...event.data) })
  } catch {
    self.postMessage({ error: true })
  }
}
