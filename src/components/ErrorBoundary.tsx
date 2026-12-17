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
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info.componentStack);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      let friendlyText =
        'Something went wrong while syncing your ledger. You can reload to recover safely.';
      if (this.state.message.includes('Quota exceeded')) {
        friendlyText =
          'Cloud database daily quota was exceeded. Quota resets at midnight Pacific time.';
      } else if (this.state.message.includes('Missing or insufficient permissions')) {
        friendlyText =
          'Your session does not have permission for that action. Try signing out and back in.';
      }

      return (
        <div className="min-h-screen bg-[#F8F9FA] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h1 className="text-lg font-semibold text-slate-900">Unable to load workspace</h1>
            <p className="text-sm text-slate-600 leading-relaxed">{friendlyText}</p>
            <button
              type="button"
              onClick={this.handleReset}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
            >
              Reload Clearledger
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
