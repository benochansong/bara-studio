const reasons = {
  Open: ['invalid', 'openFailed', 'futureVersion', 'corrupt'],
  Save: [
    'access',
    'disk',
    'diskFull',
    'storageError',
    'folder',
    'saveFailed',
    'ioError',
    'inaccessible',
    'snapshotError'
  ],
  Recovery: ['rSpace', 'rFailure', 'rStorage', 'rInvalid', 'rDependent', 'backupError', 'historyError'],
  Hardware: ['memory', 'gpu', 'driver', 'outOfMemory', 'vram'],
  Codec: ['codec', 'codecError', 'unsupported', 'unsupportedMedia', 'incompatible', 'format'],
  Media: ['missing', 'missingMedia', 'missingSource', 'invalidMedia', 'historyMissing'],
  Engine: ['ffmpeg', 'probeFailed', 'previewFailed', 'decode', 'render'],
  Service: ['model', 'network', 'tts', 'voice', 'offline', 'capability', 'service', 'image', 'subtitle'],
  Auth: ['auth', 'denied', 'secret']
}
type Group = keyof typeof reasons | 'General'
export function reason(code: string, defaultGroup: Group = 'General'): Group {
  return (
    (Object.keys(reasons) as (keyof typeof reasons)[]).find((k) => reasons[k].includes(code)) ?? defaultGroup
  )
}
export function scrub(raw: string) {
  return raw
    .slice(0, 16000)
    .replace(/\b(?:http|https|ftp):\/\/[^\s"'<>]+/gi, '[URL]')
    .replace(/\b(?:bearer|basic)\s+[^\s",]+/gi, '[•••]')
    .replace(/\b(?:sk-|AIza|ghp_)[a-zA-Z0-9_-]{8,}/g, '[•••]')
    .replace(
      /(?:authorization|cookie|signature|password|secret|token|api[ _-]?key|credential)["']?\s*[:=]\s*[^\r\n]+/gi,
      '[•••]'
    )
    .replace(/([\\/](?:Users|home)[\\/])[^\\/\r\n]+/gi, '$1…')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[•••]')
}
