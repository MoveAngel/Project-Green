import { useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { TopNav } from './TopNav';
import { Footer } from './Footer';
import { OfflineBanner } from './OfflineBanner';

/**
 * App frame: skip link → sticky nav → status banner → `<main id="main">` → footer (not on `/peta`).
 * Route changes move focus to `main` and reset scroll (or scroll to the `#hash` target) (§5.1).
 */
export function AppShell() {
  const location = useLocation();
  const isMap = location.pathname === '/peta';
  const mainRef = useRef<HTMLElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      if (location.hash) scrollToHash(location.hash);
      return;
    }
    if (location.hash) {
      scrollToHash(location.hash);
      return;
    }
    window.scrollTo({ top: 0 });
    mainRef.current?.focus({ preventScroll: true });
  }, [location.pathname, location.hash]);

  return (
    <div className={cn(isMap ? 'flex h-dvh flex-col overflow-hidden' : 'flex min-h-dvh flex-col')}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-skip focus:flex focus:h-9 focus:items-center focus:rounded-control focus:border focus:border-strong focus:bg-surface focus:px-3 focus:text-body focus:text-ink-1"
      >
        Lewati ke konten utama
      </a>
      <TopNav fullWidth={isMap} />
      <div id="page-content" className={cn('flex flex-col', isMap ? 'min-h-0 flex-1' : 'flex-1')}>
        <OfflineBanner />
        <main id="main" ref={mainRef} tabIndex={-1} className={cn('outline-none', isMap ? 'relative min-h-0 flex-1' : 'flex-1')}>
          <Outlet />
        </main>
        {isMap ? null : <Footer />}
      </div>
    </div>
  );
}

function scrollToHash(hash: string) {
  const id = decodeURIComponent(hash.slice(1));
  window.setTimeout(() => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ block: 'start' });
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
  }, 50);
}
