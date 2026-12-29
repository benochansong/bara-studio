export type ShellInfo = {
  safe: boolean
  recovery: boolean
  diagnostics: boolean
  help: boolean
  pending: boolean
  ko: boolean
  cpu: string
  memory: number
  disk?: number
  gpu: string
  cache: string
  recoveryPath: string
  version: string
  electron?: string
  os?: string
  arch?: string
  acceleration?: string
}
export type ShellAction = 'ready' | 'report' | 'help' | 'info' | 'logs'
export function launchFile(args: string[]) {
  const paths = args.filter(
    (a) => /^[A-Za-z]:[\\/]/.test(a) && !/[\0\r\n"<>|?*:]/.test(a.slice(2)) && /\.barastudio$/i.test(a)
  )
  return paths.length === 1 ? paths[0] : undefined
}
export const safeArguments = ['--safe-mode', '--bara-safe-mode', '--disable-hardware-acceleration']
