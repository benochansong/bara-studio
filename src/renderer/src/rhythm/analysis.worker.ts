import { analyzeBlock, type Block } from '../../../shared/rhythm/signal'
self.onmessage = (e: MessageEvent<Block>) => self.postMessage(analyzeBlock(e.data))
