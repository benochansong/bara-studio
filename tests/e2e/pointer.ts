import { expect, type Page, type Locator } from '@playwright/test'
const shot = (page: Page, n: string) => page.screenshot({ path: 'verification/drag/' + n + '.png' })
async function point(page: Page, track: string, f: number) {
  return page.getByTestId('timeline-scroll').evaluate(
    (el, [id, f]) => {
      const row = el.querySelector('[data-track=' + id + ']') as HTMLElement
      const r = el.getBoundingClientRect(),
        scale = r.width / (el as HTMLElement).offsetWidth
      el.scrollTop = Math.max(0, row.offsetTop - el.clientHeight / 2)
      const b = row.getBoundingClientRect()
      return {
        x: Math.round(
          r.x +
            scale *
              (parseFloat(getComputedStyle(el).getPropertyValue('--header')) +
                +el.dataset.px! * f -
                el.scrollLeft)
        ),
        y: b.y + b.height / 2
      }
    },
    [track, f] as const
  )
}
async function drag(page: Page, from: Locator, track: string, f: number, capture = '', ctrl = false) {
  await from.scrollIntoViewIfNeeded()
  const pos = await point(page, track, f)
  await from.evaluate(
    (el, { x, y, ctrl }) => {
      const dataTransfer = new DataTransfer(),
        target = document.elementFromPoint(x, y)!
      const fire = (el: Element, type: string) =>
        el.dispatchEvent(
          new DragEvent(type, {
            dataTransfer,
            bubbles: true,
            cancelable: true,
            clientX: x,
            clientY: y,
            ctrlKey: ctrl
          })
        )
      fire(el, 'dragstart')
      fire(target, 'dragover')
      ;(window as unknown as { finish: () => void }).finish = () => {
        fire(target, 'drop')
        fire(el, 'dragend')
      }
    },
    { ...pos, ctrl }
  )
  await expect(page.getByTestId('drag-tip')).toBeVisible()
  if (capture === 'snap') await expect(page.getByTestId('drag-snap')).toHaveCount(1)
  if (capture) await shot(page, capture)
  await page.evaluate(() => (window as unknown as { finish: () => void }).finish())
  await expect(page.getByTestId('drag-tip')).toHaveCount(0)
}
const lane = (page: Page, id: string) => page.locator('[data-track=' + id + '] [data-clip]')
async function move(page: Page, from: string, to: string, start: number, capture: string, cancel = '') {
  const clip = lane(page, from).first()
  const p = await point(page, to, start)
  const prev = await page.getByTestId('timeline-scroll').evaluate((el) => el.scrollTop)
  const now = await page.getByTestId('timeline-scroll').evaluate(
    (el, [from, to]) => {
      const rows = [from, to].map((k) => el.querySelector('[data-track=' + k + ']') as HTMLElement)
      el.scrollTop = Math.min(...rows.map((a) => a.offsetTop)) - 34
      return el.scrollTop
    },
    [from, to]
  )
  p.y += prev - now + (to === 'V3' || to === from ? 8 : -24)
  const b = (await clip.boundingBox())!
  const grab = Math.min(26, b.width / 2)
  await page.mouse.move(b.x + grab, b.y + 12)
  await page.mouse.down()
  await page.mouse.move(p.x + grab, p.y, { steps: 6 })
  await expect(page.getByTestId('ghost').first()).toBeVisible()
  if (capture) await shot(page, capture)
  if (cancel === 'escape') await page.keyboard.press('Escape')
  else if (cancel === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  else if (cancel === 'pointer')
    await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointercancel')))
  await page.mouse.up()
  await expect(page.getByTestId('ghost')).toHaveCount(0)
}
export { shot, drag, lane, move, point }
