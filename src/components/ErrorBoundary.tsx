import { Component, type ErrorInfo, type ReactNode } from 'react'

// Last line of defence: if something crashes while rendering, show a Swedish
// message with a reload button instead of a blank white screen.
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App crashed', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="text-5xl" aria-hidden>
          😕
        </div>
        <h1 className="text-2xl font-bold text-slate-900">Något gick fel</h1>
        <p className="text-slate-600">Appen stötte på ett oväntat fel. Prova att ladda om.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-11 rounded-xl bg-teal-700 px-6 font-medium text-white"
        >
          Ladda om
        </button>
      </main>
    )
  }
}
