import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Download, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Emblem } from './Emblem';
import { NAV_ITEMS } from './navItems';

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Right-hand mobile drawer (§5.2): 88% width (max 360), slides 320ms, flat ink scrim (no filters),
 * focus trap, `Escape` closes and returns focus to the trigger, html scroll lock, page `inert`.
 */
export function MobileDrawer({
  open,
  onClose,
  returnFocusTo,
}: {
  open: boolean;
  onClose: () => void;
  returnFocusTo: RefObject<HTMLButtonElement | null>;
}) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const wasOpen = useRef(false);

  // mount → next frame show (so the transform transitions); hide → unmount after 320ms
  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = window.requestAnimationFrame(() => setShown(true));
      return () => window.cancelAnimationFrame(raf);
    }
    setShown(false);
    const t = window.setTimeout(() => setMounted(false), 320);
    return () => window.clearTimeout(t);
  }, [open]);

  // close on route change
  useEffect(() => {
    if (open) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // scroll lock, inert page, initial focus, focus return
  useEffect(() => {
    const page = document.getElementById('page-content');
    if (open) {
      wasOpen.current = true;
      document.documentElement.style.overflow = 'hidden';
      page?.setAttribute('inert', '');
      const first = panelRef.current?.querySelector<HTMLElement>('nav a');
      window.setTimeout(() => first?.focus(), 0);
    } else if (wasOpen.current) {
      document.documentElement.style.overflow = '';
      page?.removeAttribute('inert');
      returnFocusTo.current?.focus();
      wasOpen.current = false;
    }
    return () => {
      document.documentElement.style.overflow = '';
      page?.removeAttribute('inert');
    };
  }, [open, returnFocusTo]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!mounted) return null;

  return (
    <div className="md:hidden">
      <div
        aria-hidden
        onClick={onClose}
        className={cn('fixed inset-0 z-scrim bg-ink-1/40 transition-opacity duration-pop', shown ? 'opacity-100' : 'opacity-0')}
      />
      <div
        ref={panelRef}
        id="mobile-nav"
        role="dialog"
        aria-modal="true"
        aria-label="Menu navigasi"
        className={cn(
          'fixed bottom-0 right-0 top-0 z-drawer flex w-11/12 max-w-90 flex-col rounded-l-panel border-l border-hairline bg-surface',
          'transition-transform duration-sheet',
          shown ? 'translate-x-0' : 'translate-x-full',
        )}
      >
        <div className="flex h-nav items-center justify-between border-b border-hairline px-4">
          <span className="flex items-center gap-3">
            <Emblem size={32} />
            <span className="text-body-lg font-medium text-ink-1">WebGIS</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup menu"
            className="press flex h-11 w-11 items-center justify-center rounded-control text-ink-1 hover:bg-raised"
          >
            <X size={18} strokeWidth={1.5} aria-hidden />
          </button>
        </div>
        <nav aria-label="Navigasi utama" className="flex-1 overflow-y-auto py-2">
          <ul>
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'relative flex h-11 items-center px-4 text-body-lg font-medium',
                      isActive ? 'bg-raised text-ink-1' : 'text-ink-2 hover:bg-raised hover:text-ink-1',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive ? <span aria-hidden className="absolute bottom-2 left-0 top-2 w-0.5 bg-accent" /> : null}
                      {item.label}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="border-t border-hairline px-4 py-4">
          <Link
            to="/tentang#unduh-data"
            className="flex h-11 items-center justify-between rounded-control text-body-lg font-medium text-ink-2 hover:text-ink-1"
          >
            Unduh data
            <Download size={18} strokeWidth={1.5} aria-hidden />
          </Link>
          <p className="mt-2 text-meta text-ink-3">© Kabupaten Bogor 2026</p>
        </div>
      </div>
    </div>
  );
}
