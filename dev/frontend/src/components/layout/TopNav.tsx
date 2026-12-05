import { useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Download, Menu } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Emblem } from './Emblem';
import { MobileDrawer } from './MobileDrawer';
import { NAV_ITEMS } from './navItems';

/**
 * Persistent 64px navigation bar (§5.1): opaque surface, hairline bottom, no shadow, no filters.
 * Active link: raised step + inset hairline + 2px accent underline at the bar's bottom edge.
 */
export function TopNav({ fullWidth }: { fullWidth: boolean }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <header role="banner" className="sticky top-0 z-nav h-nav border-b border-hairline bg-surface">
      <div className={cn('mx-auto flex h-full items-center justify-between px-4 md:px-6 lg:px-8', !fullWidth && 'max-w-page')}>
        <Link to="/" className="press flex items-center gap-3 rounded-control" aria-label="WebGIS Kabupaten Bogor, ke beranda">
          <Emblem size={40} />
          <span className="flex flex-col">
            <span className="text-body-lg font-medium text-ink-1">WebGIS</span>
            <span className="hidden text-meta text-ink-3 sm:block">Kabupaten Bogor</span>
          </span>
        </Link>

        <nav aria-label="Navigasi utama" className="hidden h-full md:block">
          <ul className="flex h-full items-center gap-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.to} className="relative flex h-full items-center">
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'press flex h-9 items-center rounded-control px-3 text-body font-medium transition-colors',
                      isActive ? 'bg-raised text-ink-1 shadow-row-active' : 'text-ink-2 hover:bg-raised hover:text-ink-1',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {item.label}
                      {isActive ? <span aria-hidden className="absolute bottom-0 left-3 right-3 h-0.5 bg-accent" /> : null}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="hidden items-center lg:flex">
          <Link
            to="/tentang#unduh-data"
            className="press flex h-9 items-center gap-2 rounded-control px-2 text-body text-ink-2 hover:text-ink-1"
          >
            <Download size={16} strokeWidth={1.5} aria-hidden />
            Unduh data
          </Link>
        </div>

        <button
          ref={triggerRef}
          type="button"
          className="press flex h-11 w-11 items-center justify-center rounded-control text-ink-1 hover:bg-raised md:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? 'Tutup menu' : 'Buka menu'}
          onClick={() => setOpen(true)}
        >
          <Menu size={18} strokeWidth={1.5} aria-hidden />
        </button>
      </div>
      <MobileDrawer open={open} onClose={() => setOpen(false)} returnFocusTo={triggerRef} />
    </header>
  );
}
