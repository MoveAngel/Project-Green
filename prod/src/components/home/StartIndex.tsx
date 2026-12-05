import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

const ROWS = [
  { to: '/peta', title: 'Peta interaktif', description: 'Pilih kecamatan, ganti basemap dan lihat batasnya', meta: '/peta' },
  { to: '/info-wilayah', title: 'Info wilayah', description: 'Daftar 40 kecamatan dengan profil dan lokasi penting', meta: '40 entri' },
  { to: '/statistik', title: 'Statistik', description: 'Bandingkan luas dan peringkat antarkecamatan', meta: 'Top 10 · 5 zona' },
  { to: '/tentang', title: 'Tentang', description: 'Sumber data, panduan penggunaan dan unduhan', meta: 'GeoJSON · CSV' },
] as const;

/** "Mulai dari" ruled index (§6.4): four rows, each one link, hairline between, no icons besides the chevron. */
export function StartIndex() {
  return (
    <section aria-labelledby="mulai-dari" className="mx-auto max-w-page px-4 py-16 md:px-6 lg:px-8 lg:py-24">
      <h2 id="mulai-dari" className="mb-6 text-title-sm text-ink-1">
        Mulai dari
      </h2>
      <ul className="divide-y divide-hairline border-y border-hairline">
        {ROWS.map((r) => (
          <li key={r.to}>
            <Link
              to={r.to}
              className="group grid grid-cols-1 items-center gap-1 px-2 py-5 transition-colors hover:bg-raised md:grid-cols-12 md:gap-6"
            >
              <span className="text-title-sm text-ink-1 md:col-span-3">{r.title}</span>
              <span className="text-body text-ink-2 md:col-span-6">{r.description}</span>
              <span className="flex items-center justify-between gap-2 text-meta text-ink-3 md:col-span-3">
                <span>{r.meta}</span>
                <ChevronRight size={18} strokeWidth={1.5} aria-hidden className="text-ink-2" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
