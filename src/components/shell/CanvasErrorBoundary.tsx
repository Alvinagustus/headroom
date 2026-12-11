"use client";

import React from "react";

interface Props {
  fallback?: React.ReactNode;
  resetKey: string | null;
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
}

export class CanvasErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: Props) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <div className="rounded-xl border border-line bg-card p-5 text-sm text-ink-2">
            Unable to render this screen update. Click &ldquo;Rebuild screen&rdquo; to retry.
          </div>
        )
      );
    }
    return this.props.children;
  }
}
