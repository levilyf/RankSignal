import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendlyMessage = 'Something went wrong while syncing your workspace.';
    try {
      const parsed = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('permission')) {
          friendlyMessage =
            'Your account does not have permission to perform that cloud workspace action. Sign in with a verified Google account and try again.';
        } else {
          friendlyMessage = parsed.error;
        }
      }
    } catch {
      if (error.message) {
        friendlyMessage = error.message;
      }
    }

    return {
      hasError: true,
      errorMessage: friendlyMessage,
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('RankSignal ErrorBoundary caught:', error, info.componentStack);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FBF7F2] text-[#0D1520] flex items-center justify-center px-4">
          <div className="w-full max-w-md bg-[#FFFDFB] border border-[#EDE4DA] rounded-2xl p-6 sm:p-8 shadow-[0_2px_12px_rgba(24,18,12,0.05)] space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-[#FCEEE2] border border-[#F5D6BA] flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-[#FF5A0A]" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-xl font-extrabold tracking-[-0.02em] text-[#0D1520]">
                Workspace sync interrupted
              </h1>
              <p className="mt-1.5 text-sm text-[#4B5563] leading-relaxed">
                {this.state.errorMessage}
              </p>
            </div>
            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#FF5A0A] hover:bg-[#E84E04] rounded-xl transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Try again</span>
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 text-sm font-semibold text-[#374151] bg-[#FAF5EF] hover:bg-[#F3E9DD] border border-[#E7DED4] rounded-xl transition-colors cursor-pointer"
              >
                Reload page
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
