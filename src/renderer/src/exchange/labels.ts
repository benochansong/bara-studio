import { useT, type Key, translations } from '../i18n'
export function useCanvasText() {
  const t = useT()
  return (id: string) => t(Object.hasOwn(translations.en, 'bx' + id) ? (('bx' + id) as Key) : 'bxfailed')
}
