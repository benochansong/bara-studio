import enai from './locales/en-US/ai.json'
import koai from './locales/ko-KR/ai.json'
import enanimation from './locales/en-US/animation.json'
import koanimation from './locales/ko-KR/animation.json'
import enaudio from './locales/en-US/audio.json'
import koaudio from './locales/ko-KR/audio.json'
import encamera from './locales/en-US/camera.json'
import kocamera from './locales/ko-KR/camera.json'
import encinematic from './locales/en-US/cinematic.json'
import kocinematic from './locales/ko-KR/cinematic.json'
import encolor from './locales/en-US/color.json'
import kocolor from './locales/ko-KR/color.json'
import encommon from './locales/en-US/common.json'
import kocommon from './locales/ko-KR/common.json'
import endirector from './locales/en-US/director.json'
import kodirector from './locales/ko-KR/director.json'
import enduck from './locales/en-US/duck.json'
import koduck from './locales/ko-KR/duck.json'
import enengine from './locales/en-US/engine.json'
import koengine from './locales/ko-KR/engine.json'
import enfx from './locales/en-US/fx.json'
import kofx from './locales/ko-KR/fx.json'
import engraphics from './locales/en-US/graphics.json'
import kographics from './locales/ko-KR/graphics.json'
import enimageGen from './locales/en-US/imageGen.json'
import koimageGen from './locales/ko-KR/imageGen.json'
import enkorean from './locales/en-US/korean.json'
import kokorean from './locales/ko-KR/korean.json'
import enlarge from './locales/en-US/large.json'
import kolarge from './locales/ko-KR/large.json'
import enlayout from './locales/en-US/layout.json'
import kolayout from './locales/ko-KR/layout.json'
import enlibrary from './locales/en-US/library.json'
import kolibrary from './locales/ko-KR/library.json'
import enmedia from './locales/en-US/media.json'
import komedia from './locales/ko-KR/media.json'
import enmixer from './locales/en-US/mixer.json'
import komixer from './locales/ko-KR/mixer.json'
import enoneclick from './locales/en-US/oneclick.json'
import kooneclick from './locales/ko-KR/oneclick.json'
import enperformance from './locales/en-US/performance.json'
import koperformance from './locales/ko-KR/performance.json'
import enproduction from './locales/en-US/production.json'
import koproduction from './locales/ko-KR/production.json'
import enproxy from './locales/en-US/proxy.json'
import koproxy from './locales/ko-KR/proxy.json'
import enranking from './locales/en-US/ranking.json'
import koranking from './locales/ko-KR/ranking.json'
import enresearch from './locales/en-US/research.json'
import koresearch from './locales/ko-KR/research.json'
import enrhythm from './locales/en-US/rhythm.json'
import korhythm from './locales/ko-KR/rhythm.json'
import enscript from './locales/en-US/script.json'
import koscript from './locales/ko-KR/script.json'
import enshorts from './locales/en-US/shorts.json'
import koshorts from './locales/ko-KR/shorts.json'
import enspeech from './locales/en-US/speech.json'
import kospeech from './locales/ko-KR/speech.json'
import enstock from './locales/en-US/stock.json'
import kostock from './locales/ko-KR/stock.json'
import enstoryboard from './locales/en-US/storyboard.json'
import kostoryboard from './locales/ko-KR/storyboard.json'
import ensubtitles from './locales/en-US/subtitles.json'
import kosubtitles from './locales/ko-KR/subtitles.json'
import ensync from './locales/en-US/sync.json'
import kosync from './locales/ko-KR/sync.json'
import enthumbnail from './locales/en-US/thumbnail.json'
import kothumbnail from './locales/ko-KR/thumbnail.json'
import entime from './locales/en-US/time.json'
import kotime from './locales/ko-KR/time.json'
import entitles from './locales/en-US/titles.json'
import kotitles from './locales/ko-KR/titles.json'
import entransform from './locales/en-US/transform.json'
import kotransform from './locales/ko-KR/transform.json'
import entransitions from './locales/en-US/transitions.json'
import kotransitions from './locales/ko-KR/transitions.json'
import entts from './locales/en-US/tts.json'
import kotts from './locales/ko-KR/tts.json'
import envisualPrompt from './locales/en-US/visualPrompt.json'
import kovisualPrompt from './locales/ko-KR/visualPrompt.json'
import envisualization from './locales/en-US/visualization.json'
import kovisualization from './locales/ko-KR/visualization.json'
import { pseudo, pseudoEnabled } from './message'
function labels<K extends string>(english: Record<K, string>, korean: Record<NoInfer<K>, string>) {
  const map = {} as Record<K, [string, string]>
  for (const key of Object.keys(english) as K[]) {
    const en = english[key],
      ko = korean[key]?.trim() ? korean[key] : en
    Object.defineProperty(map, key, {
      enumerable: true,
      get: () => (pseudoEnabled() ? [pseudo(en), pseudo(ko)] : [en, ko])
    })
  }
  return map
}
export const ui55 = {
  ai: labels(enai, koai),
  animation: labels(enanimation, koanimation),
  audio: labels(enaudio, koaudio),
  camera: labels(encamera, kocamera),
  cinematic: labels(encinematic, kocinematic),
  color: labels(encolor, kocolor),
  common: labels(encommon, kocommon),
  director: labels(endirector, kodirector),
  duck: labels(enduck, koduck),
  engine: labels(enengine, koengine),
  fx: labels(enfx, kofx),
  graphics: labels(engraphics, kographics),
  imageGen: labels(enimageGen, koimageGen),
  korean: labels(enkorean, kokorean),
  large: labels(enlarge, kolarge),
  layout: labels(enlayout, kolayout),
  library: labels(enlibrary, kolibrary),
  media: labels(enmedia, komedia),
  mixer: labels(enmixer, komixer),
  oneclick: labels(enoneclick, kooneclick),
  performance: labels(enperformance, koperformance),
  production: labels(enproduction, koproduction),
  proxy: labels(enproxy, koproxy),
  ranking: labels(enranking, koranking),
  research: labels(enresearch, koresearch),
  rhythm: labels(enrhythm, korhythm),
  script: labels(enscript, koscript),
  shorts: labels(enshorts, koshorts),
  speech: labels(enspeech, kospeech),
  stock: labels(enstock, kostock),
  storyboard: labels(enstoryboard, kostoryboard),
  subtitles: labels(ensubtitles, kosubtitles),
  sync: labels(ensync, kosync),
  thumbnail: labels(enthumbnail, kothumbnail),
  time: labels(entime, kotime),
  titles: labels(entitles, kotitles),
  transform: labels(entransform, kotransform),
  transitions: labels(entransitions, kotransitions),
  tts: labels(entts, kotts),
  visualPrompt: labels(envisualPrompt, kovisualPrompt),
  visualization: labels(envisualization, kovisualization)
}
