export {}
const splash = document.getElementById('startup'),
  status = document.getElementById('step60')
const message = [
  ['Loading preferences', '사용자 설정 불러오는 중'],
  ['Initializing workspace', '작업 공간 준비 중'],
  ['Preparing media engine', '영상 엔진 준비 중'],
  ['Checking recovery data', '복구 데이터 확인 중'],
  ['Ready', '준비 완료']
]
let ko = false
const show = (i: number) => {
  if (status) status.textContent = message[i][ko ? 1 : 0]
}
if (splash) {
  show(0)
  try {
    ko = JSON.parse(localStorage.getItem('bara.preferences') ?? 'null')?.lang === 'ko'
  } catch {
    /* Defaults are loaded by preferences */
  }
  if (ko) document.getElementById('tag60')!.textContent = 'AI 기반 영상 제작 스튜디오'
  document.getElementById('build60')!.textContent = __VERSION__
  const close = () => {
    splash.remove()
    window.removeEventListener('studio-start', step)
  }
  const step = (e: Event) => {
    const n = Number((e as CustomEvent).detail)
    if (Number.isInteger(n) && message[n]) show(n)
    if (n === 4) requestAnimationFrame(close)
  }
  window.addEventListener('studio-start', step)
  setTimeout(() => {
    if (!splash.isConnected) return
    if (document.querySelector('#studio')) return close()
    if (status)
      status.textContent = ko
        ? '시작하지 못했습니다. --safe-mode로 다시 실행하세요.'
        : 'Unable to start. Restart with --safe-mode.'
    splash.style.pointerEvents = 'none'
  }, 25000)
  show(1)
}
