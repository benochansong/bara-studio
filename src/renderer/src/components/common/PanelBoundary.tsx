import { Component, type ReactNode } from 'react'
import { useT } from '../../i18n'
function Retry({ retry }: { retry: () => void }) {
  const t = useT()
  return (
    <section role="alert" style={{ padding: 16, overflow: 'auto' }}>
      <p>{t('panelFailure')}</p>
      <button type="button" className="btn primary" onClick={retry}>
        {t('reloadPanel')}
      </button>
    </section>
  )
}
export class PanelBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? <Retry retry={() => this.setState({ failed: false })} /> : this.props.children
  }
}
