import { type Provider } from './model'
export const docs = {
  Pexels: 'https://www.pexels.com/api/documentation/',
  Pixabay: 'https://pixabay.com/api/docs/',
  Unsplash: 'https://unsplash.com/documentation',
  Local: 'Media Library',
  Catalog: 'Project catalog'
}
export function capabilities(p: Provider) {
  const px = p === 'Pixabay',
    pex = p === 'Pexels',
    u = p === 'Unsplash',
    local = !px && !pex && !u
  return {
    source: docs[p],
    checked: '2026-12-27',
    photoSearch: true,
    videoSearch: !u,
    keywordSearch: true,
    languageFilter: px || pex,
    orientationFilter: true,
    resolutionFilter: local || px || pex,
    durationFilter: local,
    colorFilter: !local,
    categoryFilter: px,
    pagination: !local,
    preview: true,
    directDownload: px || pex,
    localStorage: !u,
    batchDownload: false,
    downloadTracking: u,
    attributionRequired: u ? true : local ? 'Unknown' : 'Display source',
    authenticationRequired: !local
  }
}
