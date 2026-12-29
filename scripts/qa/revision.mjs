import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, lstatSync } from 'node:fs'
import { join } from 'node:path'

// On Windows a synced file can show up as a link in a directory listing.
// Inspect the path itself, and never silently omit or follow a real link.
function sourceFiles(dir) {
  const names = []
  for (const name of readdirSync(dir)) {
    const file = join(dir, name)
    const stat = lstatSync(file)
    if (stat.isSymbolicLink()) throw Error('Review source link ' + file)
    if (stat.isDirectory()) names.push(...sourceFiles(file))
    else if (
      stat.isFile() &&
      /\.(ts|tsx|js|json|css|html|nsi|mjs|ps1|cmd|py|txt|jpg|png|mp4|mp3|wav|webm|barastudio|svg|ico)$/i.test(
        name
      )
    )
      names.push(file)
  }
  return names
}

export const revision = () => {
  const h = createHash('sha256')
  for (const f of [
    'package.json',
    'package-lock.json',
    'electron.vite.config.ts',
    'THIRD_PARTY_NOTICES.md',
    'docs/BARA_STUDIO_User_Manual_KO.pdf',
    'docs/BARA_STUDIO_User_Manual_EN.pdf',
    ...['KO', 'EN'].flatMap((l) =>
      ['BARA_STUDIO_User_Manual_', 'QUICK_START_', 'USER_GUIDE_'].map((f) => 'docs/' + f + l + '.md')
    ),
    'docs/BARA_ENGINE_INTEGRATION.md',
    'docs/BARA_SCENE_EXCHANGE.md',
    'docs/FFMPEG_LICENSE.md',
    ...['src', 'build', 'scripts', 'tests', 'resources/examples', 'python/speech'].flatMap(sourceFiles).sort()
  ])
    h.update(f).update(readFileSync(f))
  return h.digest('hex')
}
