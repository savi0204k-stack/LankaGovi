import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    let friendly = 'Something went wrong while loading your workspace.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed.error?.includes('Missing or insufficient permissions')) {
        friendly = 'Access was denied by security rules. Please sign in with an authorized account or contact your administrator.';
      } else if (parsed.error?.includes('Quota exceeded')) {
        friendly = 'Daily database usage quota has been reached. Please try again after quota resets.';
      } else if (parsed.error) {
        friendly = parsed.error;
      }
    } catch {
      if (error.message && error.message.length < 180) {
        friendly = error.message;
      }
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('LankaGovi UI ErrorBoundary:', error.message, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F7F4] text-[#0B1F14] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white rounded-3xl border border-[#D2DFD5] p-6 sm:p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FDE8E8] text-[#A32020] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-bold text-[#0B1F14]">Unable to load workspace</h1>
            <p className="text-sm text-[#3F5749] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[46px] px-4 rounded-xl bg-[#0D4A2B] hover:bg-[#09361F] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Reload LankaGovi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
