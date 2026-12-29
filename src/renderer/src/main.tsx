import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { translate } from './i18n'
import { usePreferencesStore } from './stores/preferences'
import { App } from './App'
import './styles/base.css'

class Boundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error) {
    console.error(error)
  }
  render() {
    const t = translate(usePreferencesStore.getState().lang)
    return this.state.failed ? (
      <div className="empty">
        {t('error')}
        <button className="btn primary" onClick={() => this.setState({ failed: false })}>
          {t('retry')}
        </button>
      </div>
    ) : (
      this.props.children
    )
  }
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Boundary>
      <App />
    </Boundary>
  </StrictMode>
)
