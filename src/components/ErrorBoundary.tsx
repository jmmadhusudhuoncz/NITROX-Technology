import React from 'react';
import { AlertTriangle, RotateCcw, Home, RefreshCw } from 'lucide-react';
import {
  clearChunkReloadAttempt,
  isDynamicImportError,
} from '../utils/chunkRecovery';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  title?: string;
  compact?: boolean;
  onReset?: () => void;
  onNavigateHome?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isChunkError: boolean;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '', isChunkError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const chunkFailure = isDynamicImportError(error);
    return {
      hasError: true,
      isChunkError: chunkFailure,
      message: chunkFailure
        ? 'This page module could not be loaded (an updated version may have been deployed or your connection dropped). Refresh once to load the latest view.'
        : error?.message || 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[NITROX ErrorBoundary]', error, info.componentStack);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, message: '', isChunkError: false });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  private handleHardRefresh = () => {
    if (typeof window !== 'undefined') {
      clearChunkReloadAttempt(window.sessionStorage);
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className={`${
            this.props.compact ? 'min-h-[320px] rounded-2xl' : 'min-h-screen'
          } bg-[#080D12] text-[#F5F7FA] flex items-center justify-center p-6`}
        >
          <div className="max-w-lg w-full bg-[#111820] border border-[#B7FF00]/35 rounded-2xl p-7 shadow-2xl space-y-5">
            <div className="flex items-center gap-3 text-[#B7FF00]">
              <div className="w-10 h-10 rounded-xl bg-[#B7FF00]/15 border border-[#B7FF00]/35 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-[#B7FF00]">
                  NITROX Technology
                </p>
                <h1 className="font-display text-lg font-bold text-white">
                  {this.props.title || 'Workspace Recovery'}
                </h1>
              </div>
            </div>

            <p className="text-[#B8C2CC] text-sm leading-relaxed">
              {this.state.message}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {this.state.isChunkError ? (
                <button
                  type="button"
                  onClick={this.handleHardRefresh}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#B7FF00] hover:brightness-105 text-[#050814] text-xs font-bold rounded-lg transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh Page</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={this.handleRetry}
                className={`inline-flex items-center gap-2 px-4 py-2.5 ${
                  this.state.isChunkError
                    ? 'bg-white/10 hover:bg-white/18 text-white border border-white/15'
                    : 'bg-[#B7FF00] hover:brightness-105 text-[#050814]'
                } text-xs font-bold rounded-lg transition-colors cursor-pointer`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Try Again</span>
              </button>

              {this.props.onNavigateHome ? (
                <button
                  type="button"
                  onClick={() => {
                    this.setState({ hasError: false, message: '', isChunkError: false });
                    this.props.onNavigateHome?.();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/8 hover:bg-white/14 text-white text-xs font-semibold rounded-lg border border-white/12 transition-colors cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Return to Home</span>
                </button>
              ) : !this.state.isChunkError ? (
                <button
                  type="button"
                  onClick={this.handleHardRefresh}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/8 hover:bg-white/14 text-white text-xs font-semibold rounded-lg border border-white/12 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reload Page</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
