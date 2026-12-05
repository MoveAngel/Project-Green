import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { DataAttributionEntry, RegencyMeta } from '@/api/types';
import { useRegencyMeta } from '@/hooks/useDistricts';
import { useDocumentTitle } from '@/hooks/useUtils';
import { DataExportPanel } from '@/components/about/DataExportPanel';
import { ExternalLink } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Display';
import { cn } from '@/lib/cn';

const SECTIONS = [
  { id: 'tentang-aplikasi', label: 'Tentang aplikasi' },
  { id: 'sumber-data', label: 'Sumber data' },
  { id: 'panduan', label: 'Panduan penggunaan' },
  { id: 'unduh-data', label: 'Unduh data' },
  { id: 'teknologi', label: 'Teknologi' },
  { id: 'pengembang', label: 'Pengembang' },
] as const;

/** Rows of §10 in order. Terms come from `{meta.dataSources.attributions}` (verified by the backend). */
const ATTRIBUTION_ORDER = ['boundaries', 'esri-imagery', 'esri-topo', 'osm', 'nominatim', 'open-meteo', 'population'];
const ATTRIBUTION_FALLBACK: DataAttributionEntry[] = [
  { id: 'boundaries', data: 'Batas wilayah kecamatan, kabupaten, enklave Kota Bogor', provider: 'SHP/GeoJSON Batas Administrasi Kabupaten Bogor', terms: 'Penyedia eksternal tidak tercatat pada sumber asli' },
  { id: 'esri-imagery', data: 'Citra satelit', provider: 'Esri World Imagery', terms: '© Esri, Maxar, Earthstar Geographics dan kontributor' },
  { id: 'esri-topo', data: 'Peta topografi', provider: 'Esri World Topo Map', terms: '© Esri dan kontributor' },
  { id: 'osm', data: 'Peta jalan', provider: 'OpenStreetMap', terms: '© kontributor OpenStreetMap, ODbL' },
  { id: 'nominatim', data: 'Pencarian tempat', provider: 'Nominatim (OpenStreetMap)', terms: 'Dibatasi ke wilayah Bogor, di-cache 24 jam' },
  { id: 'open-meteo', data: 'Ketinggian dan cuaca', provider: 'Open-Meteo', terms: 'Data cuaca terbuka, atribusi diperlukan' },
  { id: 'population', data: 'Jumlah penduduk', provider: 'BPS Kabupaten Bogor, 2023', terms: 'Data statistik resmi' },
];

function attributionRows(meta?: RegencyMeta): DataAttributionEntry[] {
  const list = meta?.dataSources.attributions;
  if (!list?.length) return ATTRIBUTION_FALLBACK;
  return ATTRIBUTION_ORDER.map((id) => list.find((a) => a.id === id) ?? ATTRIBUTION_FALLBACK.find((a) => a.id === id)).filter(
    (a): a is DataAttributionEntry => Boolean(a),
  );
}

function useActiveSection(): string {
  const [active, setActive] = useState<string>(SECTIONS[0].id);
  useEffect(() => {
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter((e): e is HTMLElement => Boolean(e));
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: '-80px 0px -60% 0px', threshold: 0 },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  return active;
}

function SectionIndex({ active }: { active: string }) {
  return (
    <nav aria-label="Isi halaman" className="top-nav-offset sticky hidden self-start pt-6 lg:block">
      <ul className="flex w-60 flex-col gap-0.5">
        {SECTIONS.map((s) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              aria-current={active === s.id ? 'location' : undefined}
              className={cn(
                'relative flex h-8 items-center rounded-control px-3 text-body transition-colors',
                active === s.id ? 'bg-raised text-ink-1' : 'text-ink-2 hover:bg-raised hover:text-ink-1',
              )}
            >
              {active === s.id ? <span aria-hidden className="absolute bottom-1 left-0 top-1 w-0.5 bg-accent" /> : null}
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function H2({ id, children }: { id: string; children: string }) {
  return (
    <h2 id={id} tabIndex={-1} className="scroll-mt-nav text-title-sm text-ink-1 outline-none">
      {children}
    </h2>
  );
}

/** About & data attribution (§10): reading layout, sticky index ≥ lg, `<details>` index below. */
export function AboutPage() {
  useDocumentTitle('Tentang');
  const meta = useRegencyMeta();
  const active = useActiveSection();
  const dev = meta.data?.developer;

  return (
    <div className="mx-auto max-w-page px-4 pb-24 pt-12 md:px-6 lg:px-8">
      <header className="enter mb-12 flex flex-col gap-2">
        <h1 className="font-display text-title-mobile text-ink-1 md:text-title">Tentang</h1>
        <p className="max-w-subhead text-subhead text-ink-2">Atlas digital batas wilayah Kabupaten Bogor</p>
      </header>

      <div className="flex gap-12">
        <SectionIndex active={active} />

        <div className="flex min-w-0 max-w-prose flex-1 flex-col gap-12">
          <details className="rounded-card border border-hairline bg-surface lg:hidden">
            <summary className="flex h-11 cursor-pointer list-none items-center justify-between px-4 text-body font-medium text-ink-1">
              Isi halaman
              <ChevronDown size={16} strokeWidth={1.5} aria-hidden />
            </summary>
            <ul className="border-t border-hairline px-2 py-2">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="flex h-11 items-center rounded-control px-2 text-body text-ink-2 hover:bg-raised hover:text-ink-1">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </details>

          <section aria-labelledby="tentang-aplikasi" className="flex flex-col gap-4">
            <H2 id="tentang-aplikasi">Tentang aplikasi</H2>
            <p className="text-body-lg text-ink-1">
              WebGIS Kabupaten Bogor menampilkan batas wilayah 40 kecamatan Kabupaten Bogor, Jawa Barat, beserta luas, peringkat
              dan profil singkat tiap kecamatan. Peta dapat dilihat di atas tiga basemap: citra satelit, peta topografi dan peta
              jalan OpenStreetMap.
            </p>
            <p className="text-body-lg text-ink-1">
              Tiga lapisan batas tersedia: batas kabupaten, batas 40 kecamatan dan enklave Kota Bogor. Halaman statistik
              membandingkan luas dan peringkat antarkecamatan serta porsi luas per zona.
            </p>
            <p className="text-body-lg text-ink-2">
              Aplikasi ini ditujukan bagi warga, pelajar dan perencana yang memerlukan rujukan cepat tentang wilayah administrasi
              Kabupaten Bogor.
            </p>
          </section>

          <section aria-labelledby="sumber-data" className="flex flex-col gap-4">
            <H2 id="sumber-data">Sumber data</H2>
            <div className="overflow-x-auto rounded-card border border-hairline bg-surface">
              <table className="w-full border-collapse text-left text-body">
                <caption className="sr-only">Sumber data dan atribusi</caption>
                <thead>
                  <tr className="bg-raised">
                    <th scope="col" className="h-10 px-4 text-caption font-medium text-ink-2">Data</th>
                    <th scope="col" className="h-10 px-4 text-caption font-medium text-ink-2">Penyedia</th>
                    <th scope="col" className="h-10 px-4 text-caption font-medium text-ink-2">Ketentuan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {meta.isLoading
                    ? Array.from({ length: 4 }, (_, i) => (
                        <tr key={i}>
                          <td className="px-4 py-3" colSpan={3}>
                            <Skeleton className="h-4 w-full" />
                          </td>
                        </tr>
                      ))
                    : attributionRows(meta.data).map((a) => (
                        <tr key={a.id} className="align-top">
                          <td className="px-4 py-3 text-ink-1">{a.data}</td>
                          <td className="px-4 py-3 text-ink-1">
                            {a.url ? <ExternalLink href={a.url}>{a.provider}</ExternalLink> : a.provider}
                          </td>
                          <td className="px-4 py-3 text-caption text-ink-2">{a.terms}</td>
                        </tr>
                      ))}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-labelledby="panduan" className="flex flex-col gap-4">
            <H2 id="panduan">Panduan penggunaan</H2>
            <ol className="flex flex-col gap-6">
              {[
                {
                  title: 'Menelusuri peta',
                  body: 'Buka halaman Peta, lalu pilih kecamatan dengan mengeklik batasnya, memilih dari daftar, atau mengetik namanya di kolom pencarian. Ganti basemap dan nyalakan lapisan batas dari panel samping.',
                },
                {
                  title: 'Menganalisis wilayah',
                  body: 'Halaman Statistik membandingkan luas kecamatan terpilih dengan rata-rata kabupaten, menampilkan posisinya di antara 10 kecamatan terluas, dan merinci porsi luas tiap zona.',
                },
                {
                  title: 'Mengunduh data',
                  body: 'Data batas 40 kecamatan tersedia dalam format GeoJSON dan atributnya dalam format CSV pada bagian Unduh data di halaman ini.',
                },
              ].map((s, i) => (
                <li key={s.title} className="grid grid-cols-guide gap-0">
                  <span className="w-8 text-body font-medium text-ink-3">{i + 1}</span>
                  <div className="flex flex-col gap-1">
                    <span className="text-body-lg font-medium text-ink-1">{s.title}</span>
                    <p className="text-body-lg text-ink-2">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="unduh-data" className="flex flex-col gap-4">
            <H2 id="unduh-data">Unduh data</H2>
            <p className="text-body-lg text-ink-2">
              Berkas CSV memakai titik sebagai pemisah desimal agar langsung terbaca oleh perangkat lunak pengolah data.
            </p>
            <DataExportPanel />
          </section>

          <section aria-labelledby="teknologi" className="flex flex-col gap-4">
            <H2 id="teknologi">Teknologi</H2>
            <dl className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-tech">
              {[
                ['Antarmuka', 'React, TypeScript, Tailwind CSS'],
                ['Peta', 'Leaflet, react-leaflet'],
                ['Grafik', 'Recharts'],
                ['Server', 'Fastify, TypeScript'],
                ['Format data', 'GeoJSON, CSV'],
              ].map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-body text-ink-2">{k}</dt>
                  <dd className="text-body-lg text-ink-1">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="pengembang" className="flex flex-col gap-4">
            <H2 id="pengembang">Pengembang</H2>
            {dev ? (
              <div className="flex items-start gap-4">
                <span
                  aria-hidden
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-hairline bg-raised text-body font-medium text-ink-2"
                >
                  {dev.initials}
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="text-body-lg font-medium text-ink-1">{dev.name}</span>
                  <span className="text-meta text-ink-3">NPM {dev.npm}</span>
                  <span className="text-caption text-ink-2">
                    {dev.program}, {dev.institution}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-4" aria-hidden>
                <Skeleton className="h-10 w-10" />
                <Skeleton className="h-4 w-60" />
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
