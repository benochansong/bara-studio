import { useEffect, useRef } from 'react'
import { usePreferencesStore } from '../../stores/preferences'
export function Tooltip() {
  const ref = useRef<HTMLDivElement>(null)
  const enabled = usePreferencesStore((s) => s.tooltips)
  useEffect(() => {
    const tip = ref.current!
    if (!enabled) return
    let timer: number
    function hide() {
      clearTimeout(timer)
      tip.hidden = true
    }
    function hover(e: PointerEvent) {
      const node = (e.target as Element)?.closest<HTMLElement>('[data-tip]')
      hide()
      if (!node || e.buttons) return
      timer = window.setTimeout(() => {
        if (!node.isConnected || !node.dataset.tip) return
        tip.textContent = node.dataset.tip
        tip.hidden = false
        const rect = node.getBoundingClientRect()
        tip.style.left =
          Math.max(
            4,
            Math.min(innerWidth - tip.offsetWidth - 5, rect.left + rect.width / 2 - tip.offsetWidth / 2)
          ) + 'px'
        tip.style.top =
          (rect.bottom + tip.offsetHeight + 10 < innerHeight
            ? rect.bottom + 7
            : rect.top - tip.offsetHeight - 7) + 'px'
      }, 450)
    }
    document.addEventListener('pointerover', hover)
    document.addEventListener('pointerout', hide)
    document.addEventListener('pointerdown', hide, true)
    document.addEventListener('keydown', hide)
    return () => {
      hide()
      document.removeEventListener('pointerover', hover)
      document.removeEventListener('pointerout', hide)
      document.removeEventListener('pointerdown', hide, true)
      document.removeEventListener('keydown', hide)
    }
  }, [enabled])
  return <div className="tooltip" hidden ref={ref} />
}
