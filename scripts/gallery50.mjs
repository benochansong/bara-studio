import { readFileSync, writeFileSync } from 'node:fs'
import { relative, dirname } from 'node:path'
const data = JSON.parse(readFileSync('reports/output-manifest.json', 'utf8'))
if (data.unavailable.length || data.index.some((r) => r.errors.length))
  throw new Error('Validate outputs before indexing')
const root = 'test-output/Phase50'
const url = (path) => relative(root, path).split(/[\\/]/).map(encodeURIComponent).join('/')
const items = data.index
  .filter((i) => i.file.endsWith('.mp4') && !i.file.includes('/' + data.control + '/'))
  .sort((a, b) => b.seconds - a.seconds)
const card = (v) => {
  const dir = dirname(dirname(v.file)).replaceAll('\\', '/') + '/'
  const files = data.index.filter((i) => i.file.startsWith(dir))
  const images = files.filter((i) => i.format)
  const project = files.find((i) => i.file.endsWith('.barastudio'))
  const name = v.file
    .split('/')
    .at(-1)
    .slice(0, -4)
    .replaceAll('_', ' ')
    .replace(/[^a-z0-9 ]/gi, '')
  return `<article><a href="${url(v.file)}"><img alt="${name}" src="${url(images[0].file)}"></a><div><h2>${name}</h2><p>${Math.floor(v.seconds / 60)}분 ${v.seconds % 60}초 · ${v.width} × ${v.height} · ${v.frames.toLocaleString('ko')} 프레임</p><a href="${url(v.file)}">MP4 재생</a> <a href="${url(project.file)}">편집 프로젝트</a><p>${images.map((im, i) => `<a href="${url(im.file)}">시안 ${i + 1} · ${im.format.toUpperCase()}</a>`).join(' ')}</p></div></article>`
}
writeFileSync(
  root + '/index.html',
  `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BARA STUDIO · 제작 검증</title>
<style>body{max-width:1080px;margin:3em auto;padding:0 4%;font:16px/1.55 "Malgun Gothic",sans-serif;background:#101318;color:#eff4ff}h1{font-size:2rem;margin-bottom:.4em}h2{font-size:1.12rem;margin:0}article{border-top:1px solid #364254;padding:1.5rem 0;display:grid;grid-template-columns:32% 1fr;align-items:center;gap:4%}img{display:block;width:100%;max-height:220px;object-fit:contain;background:#080a0e}a{color:#86e9da;margin-right:.75rem;text-underline-offset:.25em}p{color:#bcc6d5}small{color:#86e9da;letter-spacing:.12em}@media(max-width:600px){article{display:block}img{margin-bottom:1em}}</style><small>BARA STUDIO　/　PHASE 05</small>
<h1>제작 검증 영상 ${items.length}편</h1><p>가상 자료가 포함된 기능 시험용 영상입니다. 그림을 누르면 원본 MP4가 열립니다. 편집할 때는 기존 소스 폴더를 유지하고 BARA STUDIO에서 .barastudio 파일을 여세요.</p>
${items.map(card).join('')}</html>`,
  'utf8'
)
