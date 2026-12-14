import React from "react";
import type { LoggerPort } from "@dc/core";

interface ErrorBoundaryProps {
  logger: LoggerPort;
  onRecover: () => void;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Error isolation boundary (`EN-20`): logs fatal UI crashes once and lets the
 * player recover safely to `safeReturnPc`.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || "Unexpected display error" };
  }

  override componentDidCatch(error: Error): void {
    this.props.logger.fatal("ui", error.message || "Render failure", {
      stack: error.stack,
    });
  }

  override render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="comic-panel" style={{ padding: "1.25rem", background: "var(--comic-crimson-soft)" }}>
          <h2 style={{ fontSize: "1.1rem", fontWeight: 800 }}>Watson hit a snag!</h2>
          <p style={{ fontWeight: 600, marginTop: "0.4rem" }}>
            Don&apos;t worry — your clues and progress are safely saved. ({this.state.message})
          </p>
          <button
            type="button"
            className="comic-btn comic-btn--primary"
            onClick={() => {
              this.setState({ hasError: false, message: "" });
              this.props.onRecover();
            }}
          >
            Jump back to safe step
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

