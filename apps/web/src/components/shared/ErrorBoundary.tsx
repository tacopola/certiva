import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

// Shows a message instead of a blank page when a page crashes. Give it key={pathname} so it resets on navigation.
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="m-8 space-y-3 rounded-lg border border-destructive/50 p-6">
        <p className="font-medium">Something went wrong on this page.</p>
        <p className="text-sm text-muted-foreground">{this.state.error.message}</p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    );
  }
}
