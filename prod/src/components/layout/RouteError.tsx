import { Component, type ErrorInfo, type ReactNode } from 'react';
import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom';
import { Button, buttonClass } from '@/components/ui/Button';

/** Full-page route error (§11): `Halaman tidak dapat ditampilkan`. */
export function RouteErrorPage() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  if (notFound) return <NotFoundContent />;
  return <ErrorContent />;
}

function ErrorContent() {
  return (
    <div className="mx-auto flex max-w-page flex-col items-start gap-4 px-4 py-24 md:px-6 lg:px-8">
      <h1 className="font-display text-title-mobile text-ink-1 md:text-title">Halaman tidak dapat ditampilkan</h1>
      <p className="max-w-prose text-body-lg text-ink-2">Terjadi kesalahan saat memuat halaman ini.</p>
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" onClick={() => window.location.reload()}>
          Muat ulang
        </Button>
        <Link to="/" className={buttonClass('secondary')}>
          Kembali ke beranda
        </Link>
      </div>
    </div>
  );
}

export function NotFoundContent() {
  return (
    <div className="mx-auto flex max-w-page flex-col items-start gap-4 px-4 py-24 md:px-6 lg:px-8">
      <p className="text-meta text-ink-3">404</p>
      <h1 className="font-display text-title-mobile text-ink-1 md:text-title">Halaman tidak ditemukan</h1>
      <Link to="/" className={buttonClass('secondary')}>
        Beranda
      </Link>
    </div>
  );
}

/** In-page boundary so one failing widget (e.g. a chart) does not take the route down. */
export class SectionBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
