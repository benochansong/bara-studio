import { z } from 'zod'
import { fresh, type Remote, type Candidate, type Find, type Rendition } from '../../shared/stock/model'
export const domain = { Pexels: 'api.pexels.com', Pixabay: 'pixabay.com', Unsplash: 'api.unsplash.com' }
const cdn: Record<Remote, string[]> = {
  Pexels: [
    'images.pexels.com',
    'videos.pexels.com',
    'static-videos.pexels.com',
    'player.vimeo.com',
    'vod-progressive.akamaized.net',
    'vod-adaptive-ak.vimeocdn.com'
  ],
  Pixabay: ['pixabay.com', 'cdn.pixabay.com'],
  Unsplash: ['images.unsplash.com']
}
export function urlFor(provider: Remote, value: string, kind: 'page' | 'media' | 'track') {
  const u = new URL(value)
  if (u.protocol !== 'https:' || u.username || u.password || u.port || value.length > 4096 || u.hash)
    throw Error('address')
  if (kind === 'page') {
    const host = { Pexels: 'pexels.com', Pixabay: 'pixabay.com', Unsplash: 'unsplash.com' }[provider]
    if (u.hostname !== host && u.hostname !== 'www.' + host) throw Error('address')
    u.search = ''
    if (provider === 'Unsplash') {
      u.searchParams.set('utm_source', 'bara_studio')
      u.searchParams.set('utm_medium', 'referral')
    }
  } else if (kind === 'track') {
    if (
      provider !== 'Unsplash' ||
      u.hostname !== domain.Unsplash ||
      !/^\/photos\/[A-Za-z0-9_-]+\/download$/.test(u.pathname)
    )
      throw Error('address')
  } else if (!cdn[provider].includes(u.hostname)) throw Error('address')
  return u
}
export type Route = { url: URL; headers: Record<string, string>; video: boolean }
export function routes(q: Find, secret: string) {
  const { query, filter: f, provider: p, page } = q
  const kinds = f.kind === 'All' ? [false, true] : [f.kind === 'Video' || f.kind === 'Animation']
  const list: Route[] = []
  for (const video of kinds) {
    if (
      (p === 'Unsplash' && video) ||
      f.kind === 'AI' ||
      (p !== 'Pixabay' && ['Illustration', 'Vector', 'Animation'].includes(f.kind))
    )
      continue
    const path =
      p === 'Pexels'
        ? video
          ? '/v1/videos/search'
          : '/v1/search'
        : p === 'Pixabay'
          ? video
            ? '/api/videos/'
            : '/api/'
          : '/search/photos'
    const url = new URL('https://' + domain[p] + path),
      headers: Record<string, string> = {}
    const a: Record<string, string | number | boolean> = { page, per_page: 20 }
    const orient = f.direction.toLowerCase()
    if (p === 'Pixabay') {
      Object.assign(a, {
        q: query,
        key: secret,
        lang: f.lang,
        safesearch: f.safe,
        order: f.sort === 'Latest' ? 'latest' : 'popular',
        min_width: f.width,
        min_height: f.height
      })
      if (f.category) a.category = f.category
      if (video) a.video_type = f.kind === 'Animation' ? 'animation' : f.kind === 'Video' ? 'film' : 'all'
      else {
        a.image_type = f.kind.toLowerCase()
        if (f.direction === 'Landscape' || f.direction === 'Portrait')
          a.orientation = orient === 'landscape' ? 'horizontal' : 'vertical'
        if (f.color) a.colors = f.color
      }
    } else {
      a.query = query
      if (f.direction !== 'Any') a.orientation = p === 'Unsplash' && orient === 'square' ? 'squarish' : orient
      if (f.color && !video) a.color = f.color
      if (p === 'Pexels') {
        headers.Authorization = secret
        a.locale = { ko: 'ko-KR', ja: 'ja-JP', zh: 'zh-CN', en: 'en-US' }[f.lang]
        if (video && f.width >= 1280)
          a.size = f.width >= 3840 ? 'large' : f.width >= 1920 ? 'medium' : 'small'
      } else {
        headers.Authorization = 'Client-ID ' + secret
        headers['Accept-Version'] = 'v1'
        a.order_by = f.sort === 'Latest' ? 'latest' : 'relevant'
        a.content_filter = f.safe ? 'high' : 'low'
      }
    }
    for (const [k, v] of Object.entries(a)) url.searchParams.set(k, String(v))
    list.push({ url, headers, video })
  }
  return list
}
const obj = (x: unknown) => z.record(z.string(), z.unknown()).safeParse(x).data ?? {}
const str = (x: unknown) => (typeof x === 'string' ? x.slice(0, 1024) : '')
const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : undefined)
export type Entry = Candidate & { track?: string }
export function normalize(p: Remote, raw: unknown, video: boolean, query: string, at = Date.now()) {
  const data = obj(raw),
    rows = p === 'Pixabay' ? data.hits : p === 'Unsplash' ? data.results : video ? data.videos : data.photos
  if (!Array.isArray(rows) || rows.length > 100) throw Error('response')
  const entries: Entry[] = []
  const link = (value: unknown, kind: 'page' | 'media' | 'track' = 'media') => {
    try {
      return typeof value === 'string' ? urlFor(p, value, kind).href : ''
    } catch {
      return ''
    }
  }
  for (const raw of rows) {
    const x = obj(raw),
      user = obj(x.user),
      links = obj(x.links),
      urls = obj(x.urls),
      src = obj(x.src)
    const externalId = String(x.id ?? '')
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(externalId)) continue
    const id = p + '-' + externalId,
      files: Rendition[] = []
    const add = (
      quality: string,
      href: unknown,
      width?: unknown,
      height?: unknown,
      options: Partial<Rendition> = {}
    ) => {
      const url = link(href)
      if (url)
        files.push({
          quality,
          id: quality + '-' + files.length,
          width: num(width),
          height: num(height),
          url,
          ...options
        })
    }
    const page = link(x.pageURL ?? links.html ?? x.url, 'page')
    if (!page) continue
    let thumbnail = '',
      preview = '',
      author = '',
      creator = '',
      title = '',
      track = '',
      description = '',
      tags: string[] = []
    if (p === 'Pexels') {
      creator = str(x.photographer ?? user.name)
      author = link(x.photographer_url ?? user.url, 'page')
      title = str(x.alt)
      thumbnail = link(x.image ?? src.small)
      preview = link(x.image ?? src.large)
      if (video) {
        for (const a of Array.isArray(x.video_files) ? x.video_files.slice(0, 80) : []) {
          const r = obj(a)
          if (r.file_type === 'video/mp4')
            add(str(r.quality), r.link, r.width, r.height, {
              format: 'video/mp4',
              id: String(r.id ?? files.length),
              fps: num(r.fps)
            })
        }
      } else
        for (const k of ['original', 'large2x', 'large', 'medium'])
          add(k, src[k], k === 'original' ? x.width : null, k === 'original' ? x.height : null)
    } else if (p === 'Pixabay') {
      tags = str(x.tags)
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 40)
      creator = str(x.user)
      title = tags.join(', ').slice(0, 1024)
      if (video) {
        for (const [k, v] of Object.entries(obj(x.videos))) {
          const r = obj(v)
          thumbnail = thumbnail || link(r.thumbnail)
          add(k, r.url, r.width, r.height, { bytes: num(r.size), format: 'video/mp4' })
        }
        preview = thumbnail
      } else {
        thumbnail = link(x.previewURL)
        preview = link(x.webformatURL)
        add('original', x.imageURL, x.imageWidth, x.imageHeight, { bytes: num(x.imageSize) })
        add('large', x.largeImageURL)
        add('web', x.webformatURL, x.webformatWidth, x.webformatHeight)
      }
    } else {
      title = str(x.alt_description)
      description = str(x.description)
      creator = str(user.name)
      author = link(obj(user.links).html, 'page')
      thumbnail = link(urls.thumb)
      preview = link(urls.regular)
      track = link(links.download_location, 'track')
      if (!creator || !author || !thumbnail) continue
    }
    const sorted = [...files].sort((a, b) => (a.width ?? 0) - (b.width ?? 0))
    const kind =
      x.type === 'illustration'
        ? 'Illustration'
        : x.type === 'vector'
          ? 'Vector'
          : x.type === 'animation'
            ? 'Animation'
            : video
              ? 'Video'
              : 'Photo'
    entries.push({
      id,
      externalId,
      provider: p,
      title,
      kind,
      page,
      creator,
      author,
      tags,
      description,
      thumbnail,
      preview,
      track,
      files,
      query,
      at,
      expires: at + (p === 'Pixabay' ? 86400000 : 1800000),
      duration: num(x.duration),
      width: num(x.imageWidth ?? x.width) ?? sorted.at(-1)?.width,
      height: num(x.imageHeight ?? x.height) ?? sorted.at(-1)?.height,
      color: str(x.avg_color ?? x.color),
      video: video ? sorted[0]?.url : undefined,
      license: fresh(p),
      memo: '',
      acquired: 0,
      hash: '',
      media: ''
    })
  }
  return { entries, total: num(data.totalHits ?? data.total_results ?? data.total) ?? entries.length }
}
