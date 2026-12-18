import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex h-full w-full items-center justify-center bg-[#030510] p-6 text-slate-100">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#090e20] p-6 shadow-2xl">
            <h1 className="font-display text-3xl font-semibold text-white">
              Something went quiet
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Your saved local wallpaper settings are safe. Reload to return to
              your live scene.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 min-h-[44px] w-full rounded-xl bg-white px-4 text-sm font-medium text-[#040712] transition-opacity hover:opacity-90"
            >
              Reload Wallpaper
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
