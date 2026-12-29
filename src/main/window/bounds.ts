export interface Rect {
  x: number
  y: number
  width: number
  height: number
}
export function recoverBounds(saved: Partial<Rect>, primary: Rect, displays: Rect[]) {
  const { x, y, width, height } = saved
  const valid = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n)
  const size = valid(width) && valid(height) && width > 0 && height > 0
  const target =
    valid(x) && valid(y)
      ? displays.find((d) => x >= d.x && x < d.x + d.width && y >= d.y && y < d.y + d.height)
      : undefined
  const area = target ?? primary
  const w = Math.min(area.width, Math.max(1100, size ? width : 1600))
  const h = Math.min(area.height, Math.max(680, size ? height : 900))
  return {
    width: w,
    height: h,
    minWidth: Math.min(1100, area.width),
    minHeight: Math.min(680, area.height),
    x: area.x + (target ? Math.min(x! - area.x, area.width - w) : Math.floor((area.width - w) / 2)),
    y: area.y + (target ? Math.min(y! - area.y, area.height - h) : Math.floor((area.height - h) / 2))
  }
}
