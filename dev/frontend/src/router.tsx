import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate, useLocation } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { NotFoundContent, RouteErrorPage } from '@/components/layout/RouteError';
import { HomePage } from '@/pages/HomePage';
import { DirectoryPage } from '@/pages/DirectoryPage';
import { AboutPage } from '@/pages/AboutPage';

// Leaflet + Recharts routes are split so `/` and `/info-wilayah` never ship map/chart code (PLAN §6.4 AC-5).
const MapPage = lazy(() => import('@/pages/MapPage'));
const StatisticsPage = lazy(() => import('@/pages/StatisticsPage'));

function RouteFallback({ map = false }: { map?: boolean }) {
  return (
    <div className={map ? 'graticule h-full w-full' : 'mx-auto max-w-page px-4 py-12 md:px-6 lg:px-8'} role="status" aria-busy="true">
      <span className="sr-only">Memuat halaman</span>
    </div>
  );
}

function Lazy({ children, map }: { children: ReactNode; map?: boolean }) {
  return <Suspense fallback={<RouteFallback map={map} />}>{children}</Suspense>;
}

/** Legacy `*.html` URLs keep their query string (`/peta.html?k=Cisarua` → `/peta?k=Cisarua`). */
function LegacyRedirect({ to }: { to: string }) {
  const { search, hash } = useLocation();
  return <Navigate to={`${to}${search}${hash}`} replace />;
}

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        errorElement: <RouteErrorPage />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'peta', element: <Lazy map><MapPage /></Lazy> },
          { path: 'info-wilayah', element: <DirectoryPage /> },
          { path: 'statistik', element: <Lazy><StatisticsPage /></Lazy> },
          { path: 'tentang', element: <AboutPage /> },
          { path: 'index.html', element: <LegacyRedirect to="/" /> },
          { path: 'peta.html', element: <LegacyRedirect to="/peta" /> },
          { path: 'info-wilayah.html', element: <LegacyRedirect to="/info-wilayah" /> },
          { path: 'statistik.html', element: <LegacyRedirect to="/statistik" /> },
          { path: 'tentang.html', element: <LegacyRedirect to="/tentang" /> },
          { path: '*', element: <NotFoundContent /> },
        ],
      },
    ],
  },
]);
