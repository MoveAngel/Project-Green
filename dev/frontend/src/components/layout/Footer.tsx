import { Link } from 'react-router-dom';
import { NAV_ITEMS } from './navItems';

/** Footer (§5.3): all pages except `/peta`. */
export function Footer() {
  return (
    <footer className="border-t border-hairline bg-canvas">
      <div className="mx-auto grid max-w-page gap-6 px-4 py-8 md:grid-cols-2 md:px-6 lg:px-8">
        <div className="flex flex-col gap-2">
          <p className="text-body font-medium text-ink-1">WebGIS Kabupaten Bogor</p>
          <p className="text-caption text-ink-2">
            Data batas wilayah dan citra: lihat{' '}
            <Link to="/tentang#sumber-data" className="text-accent underline underline-offset-4 hover:text-accent-hover">
              Sumber data
            </Link>
          </p>
          <p className="text-meta text-ink-3">Dikembangkan oleh Febrian Akbar Wicaksono, Universitas Ibn Khaldun</p>
        </div>
        <nav aria-label="Tautan halaman" className="md:justify-self-end">
          <ul className="flex flex-wrap gap-x-4 gap-y-2">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="tap-h inline-flex items-center text-caption text-ink-2 underline-offset-4 hover:text-ink-1 hover:underline">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
