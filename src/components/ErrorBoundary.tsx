import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let display = 'An unexpected error occurred while syncing your account.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        display = parsed.error.includes('Missing or insufficient permissions')
          ? 'Could not access your cloud profile due to a permission check. You can reload to continue.'
          : parsed.error;
      }
    } catch {
      if (error?.message) {
        display = error.message;
      }
    }
    return { hasError: true, message: display };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-dvh w-full items-center justify-center bg-[#060913] p-4 text-slate-100">
          <div className="w-full max-w-md rounded-xl border border-rose-500/40 bg-[#0D1322] p-6 shadow-2xl">
            <h2 className="font-display text-xl font-bold text-white">
              Something went wrong
            </h2>
            <p className="mt-2 text-sm text-slate-300">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 h-10 w-full rounded-lg bg-cyan-400 px-4 font-display text-sm font-bold text-[#041018] transition-colors hover:bg-cyan-300"
            >
              Reload Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
