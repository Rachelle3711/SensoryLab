import { Component, type ErrorInfo, type ReactNode } from 'react'
import Logo from './Logo'
import './ErrorBoundary.css'

type Props = { children: ReactNode; resetKey?: string }
type State = { error: Error | null; key?: string }

/**
 * Safety net: if any screen crashes while drawing, show a calm message with a
 * Reload button instead of a blank white page. Moving to another page clears it.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, key: this.props.resetKey }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  // a different page (resetKey) clears the crash screen
  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('SensoryLab screen error:', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    // after an update goes online, an open tab can ask for code files that no longer exist
    const outdated = /dynamically imported module|importing a module script failed|chunk/i.test(error.message)
    const panelist = window.location.pathname.startsWith('/join')

    return (
      <main className="eb">
        <div className="eb-card" role="alert">
          <div className="eb-brand"><Logo size={28} /><span>SensoryLab</span></div>
          <h1>{outdated ? 'SensoryLab has been updated' : 'Something went wrong'}</h1>
          <p>
            {outdated
              ? 'Reload the page to get the new version.'
              : panelist
                ? 'Reloading usually fixes it. Your answers so far are saved on this phone.'
                : 'Reloading usually fixes it. Anything you had already saved is safe.'}
          </p>
          <div className="eb-actions">
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Reload</button>
            {!panelist && <a href="/studies" className="btn btn-ghost">Go to My studies</a>}
          </div>
          {!outdated && (
            <details className="eb-details">
              <summary>What went wrong (for the developer)</summary>
              <code>{error.message || String(error)}</code>
            </details>
          )}
        </div>
      </main>
    )
  }
}