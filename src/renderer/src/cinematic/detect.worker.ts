import { detect, type ProxyFrame } from '../../../shared/cinematic/vision'
self.onmessage = (e: MessageEvent<ProxyFrame>) => self.postMessage(detect(e.data))
