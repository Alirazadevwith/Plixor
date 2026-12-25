import { Component } from "react";
import { AlertTriangle, Home, RotateCw } from "lucide-react";
import { Button, Card } from "./ui";

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("Unhandled UI error:", error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-6">
        <Card className="w-full max-w-md text-center" padding="lg">
          <div className="w-14 h-14 mx-auto mb-5 rounded-[var(--radius-lg)] bg-[var(--color-danger-soft)] text-[var(--color-danger)] border border-[var(--color-danger-border)] flex items-center justify-center">
            <AlertTriangle size={26} strokeWidth={1.9} />
          </div>
          <h1
            className="text-xl font-bold text-[var(--color-text)] m-0"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Something went wrong
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-2.5 mb-0 leading-relaxed">
            We hit a snag loading this page. Your saved work is safe.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-6">
            <Button onClick={() => window.location.reload()}>
              <RotateCw size={15} />
              Reload page
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                window.location.href = "/dashboard";
              }}
            >
              <Home size={15} />
              Go to dashboard
            </Button>
          </div>
        </Card>
      </div>
    );
  }
}

export default ErrorBoundary;
