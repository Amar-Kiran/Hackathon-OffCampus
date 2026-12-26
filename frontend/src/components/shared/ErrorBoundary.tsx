import React from 'react';
import { AlertTriangle, RefreshCw, LogIn } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; scope?: string },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode; scope?: string }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`[Campus360 UI Error${this.props.scope ? ` - ${this.props.scope}` : ''}]`, error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const rawMessage = this.state.error?.message;
    const message =
      typeof rawMessage === 'string' && rawMessage.trim()
        ? rawMessage
        : 'An unexpected rendering error occurred.';
    return (
      <div className="flex min-h-[360px] items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-elevated">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">Something went wrong on this screen</h2>
          <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 font-mono text-xs text-rose-800 break-words">
            {message}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            This error has been logged to the browser console so it can be diagnosed quickly.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, error: null })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Try Again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-white hover:bg-navy-800"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Reload Page
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.href = '/login';
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <LogIn className="h-3.5 w-3.5" /> Return to Login
            </button>
          </div>
        </div>
      </div>
    );
  }
}
