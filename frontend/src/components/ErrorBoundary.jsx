import { Component } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'

// Render-crash recovery: a panel failure must never blank the whole app.
// The fallback offers an in-place retry first and a full reload second;
// it never retries wallet, RPC, or transaction actions automatically.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error) {
    // Keep diagnostics local to the console; no analytics or remote report.
    console.error(`[SealedPay] ${this.props.label || 'Panel'} render error`, error)
  }

  render() {
    if (!this.state.error) return this.props.children
    const label = this.props.label || 'This panel'
    return (
      <section
        role="alert"
        className="rounded-2xl border border-red-400/40 bg-red-950/40 p-5 text-slate-100"
      >
        <h2 className="flex items-center gap-2 font-extrabold text-white">
          <AlertTriangle className="h-5 w-5 text-red-300" aria-hidden="true" />
          {label} could not be displayed
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          The rest of SealedPay is still available. No wallet action or transaction was
          started by this error. Try rendering the panel again, or reload the page if it persists.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => this.setState({ error: null })}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-700 px-4 font-extrabold text-white hover:bg-emerald-800"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Try again
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-600 bg-slate-900 px-4 font-extrabold text-slate-100 hover:border-slate-400"
          >
            Reload page
          </button>
        </div>
      </section>
    )
  }
}
