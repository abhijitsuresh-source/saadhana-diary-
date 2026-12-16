import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { Logo } from './Logo'

/** If something unexpected breaks, show a calm message instead of a blank page. The diary itself is safe: it is saved on every change. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack)
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="min-h-screen flex items-center justify-center px-md bg-surface text-on-surface font-body">
        <div className="max-w-[28rem] text-center flex flex-col items-center gap-md">
          <Logo size={56} />
          <h1 className="font-headline text-headline-lg">Something went wrong</h1>
          <p className="text-on-surface-variant">Your diary is safe: every change is saved as you make it. Please reload the page.</p>
          <button
            type="button"
            onClick={() => location.reload()}
            className="self-center px-lg py-sm rounded bg-primary text-on-primary font-label text-label-lg"
          >
            Reload
          </button>
        </div>
      </main>
    )
  }
}
