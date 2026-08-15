import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

type SiteErrorBoundaryProps = {
  children: ReactNode;
};

type SiteErrorBoundaryState = {
  hasError: boolean;
};

export class SiteErrorBoundary extends Component<SiteErrorBoundaryProps, SiteErrorBoundaryState> {
  state: SiteErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): SiteErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Sunaar site render failed', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <section className="not-found-page" data-text-reveal>
          <span>404</span>
          <p className="section-kicker">This path has gone off-setting</p>
          <span className="text-motion-line" aria-hidden="true" />
          <h1>The page you are looking for is not in this collection.</h1>
          <div>
            <Link className="button-primary" to="/">
              Return home <ArrowRight size={16} />
            </Link>
          </div>
        </section>
      );
    }

    return this.props.children;
  }
}
