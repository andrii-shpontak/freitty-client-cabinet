import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ErrorState } from '../components/ui/error-state';
import { Button } from '../components/ui/button';

interface RouteErrorBoundaryProps {
  children: ReactNode;
}

interface RouteErrorBoundaryState {
  error: Error | null;
}

// Wraps the routed page content only (see AppShell), not the whole app, so a
// render error in one page leaves the sidebar/topbar navigation usable.
export class RouteErrorBoundary extends Component<RouteErrorBoundaryProps, RouteErrorBoundaryState> {
  override state: RouteErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): RouteErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Route render error:', error, errorInfo);
  }

  override render() {
    if (this.state.error) {
      return (
        <ErrorState
          title="Something went wrong"
          message="This page ran into an error. You can try reloading it or head back to the dashboard."
        >
          <div className="mt-3 flex gap-2">
            <Button variant="secondary" onClick={() => window.location.reload()}>
              Reload page
            </Button>
            <Button
              variant="primary"
              onClick={() => window.location.assign('/dashboard')}
            >
              Back to dashboard
            </Button>
          </div>
        </ErrorState>
      );
    }

    return this.props.children;
  }
}
