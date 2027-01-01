import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  declare props: Readonly<ErrorBoundaryProps>;
  state: ErrorBoundaryState = { hasError: false, message: '' };

  constructor(props: ErrorBoundaryProps) {
    super(props);
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Непередбачена помилка застосунку',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && parsed.error && parsed.operationType) {
          friendlyMessage = `Помилка доступу до бази даних (${parsed.operationType} ${parsed.path || ''}): ${parsed.error}`;
        }
      } catch {
        // Keep original message
      }

      return (
        <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center p-6 font-ui-sans">
          <div className="max-w-md w-full bg-white rounded-2xl shadow-[0_16px_48px_rgba(15,23,42,0.1)] border border-[#E6EAF0] p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-[15px] font-bold text-[#111827]">Помилка роботи з даними</h2>
                <p className="text-[12.5px] text-slate-500">Перевірте права доступу або підключення до мережі</p>
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#F7F9FC] border border-[#E6EAF0] text-xs text-slate-700 font-mono break-words">
              {friendlyMessage}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full h-10 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Перезавантажити застосунок</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
