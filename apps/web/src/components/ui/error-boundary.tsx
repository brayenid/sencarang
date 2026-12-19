import { Component, type ErrorInfo, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "./button";

interface State {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Error Boundary global untuk menangkap runtime crash React agar tidak pernah menampilkan layar blank.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, errorMessage: "" };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error?.message || "Terjadi kesalahan tak terduga." };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[ErrorBoundary]", error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-sm">
          <p className="font-display text-5xl font-semibold tracking-tight text-primary tabular-nums">
            500
          </p>
          <h1 className="mt-3 text-xl font-medium text-foreground">Terjadi Kesalahan Aplikasi</h1>
          <p className="mt-2 break-words text-sm text-muted-foreground">
            {this.state.errorMessage}
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <Button
              type="button"
              className="rounded-xl"
              onClick={() => window.location.reload()}
            >
              <RefreshCw className="h-4 w-4" />
              Muat Ulang Halaman
            </Button>
            <Button
              type="button"
              variant="outline"
              className="rounded-xl"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: "" });
                window.location.assign("/");
              }}
            >
              Ke Beranda
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
