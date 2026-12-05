import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, ChevronsUpDown, Download, MapPin, SearchX } from 'lucide-react';
import type { DistrictMetadata } from '@/api/types';
import { downloadExport } from '@/api/endpoints';
import { formatAreaNumber, formatSharePercent } from '@/lib/format';
import { readStorage, writeStorage } from '@/lib/storage';
import { cn } from '@/lib/cn';
import { useDebounced } from '@/hooks/useUtils';
import { SearchInput, Select } from '@/components/ui/Inputs';
import { Button } from '@/components/ui/Button';
import { EmptyState, ZoneLabel } from '@/components/ui/Display';
import { Segmented } from '@/components/ui/Controls';
import { useToast } from '@/components/ui/Toast';

type SortKey = 'rank' | 'kode' | 'nama' | 'zona' | 'luas' | 'share';
type Dir = 'asc' | 'desc';

const COLUMNS: { key: SortKey; label: string; align: 'left' | 'right'; width?: string }[] = [
  { key: 'rank', label: 'Peringkat', align: 'right', width: 'w-18' },
  { key: 'kode', label: 'Kode', align: 'left', width: 'w-24' },
  { key: 'nama', label: 'Kecamatan', align: 'left' },
  { key: 'zona', label: 'Zona', align: 'left', width: 'w-30' },
  { key: 'luas', label: 'Luas (km²)', align: 'right', width: 'w-30' },
  { key: 'share', label: '% kabupaten', align: 'right', width: 'w-30' },
];

const MOBILE_SORTS = [
  { value: 'rank-asc', label: 'Peringkat' },
  { value: 'nama-asc', label: 'Nama A–Z' },
  { value: 'luas-desc', label: 'Luas terbesar' },
  { value: 'luas-asc', label: 'Luas terkecil' },
];

function normalise(s: string): string {
  return s.toLocaleLowerCase('id-ID').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Sortable data table (§9.4). Distinct states: hover (raised), selected (accent tint + tick + 500),
 * keyboard focus (inset accent outline), sorted column (ink-1 cells). CSV export via the API.
 */
export function DistrictTable({
  districts,
  totalArea,
  selectedSlug,
  onSelect,
}: {
  districts: DistrictMetadata[];
  totalArea: number;
  selectedSlug: string | null;
  onSelect: (slug: string) => void;
}) {
  const [sort, setSort] = useState<{ key: SortKey; dir: Dir }>({ key: 'rank', dir: 'asc' });
  const [q, setQ] = useState('');
  const debounced = useDebounced(q, 250);
  const [density, setDensityState] = useState(() => readStorage('gis.tableDensity', ['default', 'compact'] as const, 'default'));
  const [downloading, setDownloading] = useState(false);
  const toast = useToast();
  const tableRef = useRef<HTMLTableElement>(null);

  const setDensity = (d: 'default' | 'compact') => {
    setDensityState(d);
    writeStorage('gis.tableDensity', d);
  };

  const rows = useMemo(() => {
    const needle = normalise(debounced.trim());
    const filtered = needle
      ? districts.filter((d) => normalise(`${d.nama} ${d.kode} ${d.zona}`).includes(needle))
      : districts;
    const val = (d: DistrictMetadata): string | number => {
      switch (sort.key) {
        case 'rank':
          return d.rank;
        case 'kode':
          return d.kode;
        case 'nama':
          return d.nama;
        case 'zona':
          return d.zona;
        case 'luas':
        case 'share':
          return d.luasKm2;
      }
    };
    return [...filtered].sort((a, b) => {
      const va = val(a);
      const vb = val(b);
      const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'id');
      return sort.dir === 'asc' ? c : -c;
    });
  }, [districts, debounced, sort]);

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));

  const exportCsv = async () => {
    setDownloading(true);
    try {
      await downloadExport('csv');
      toast.show('Berkas diunduh');
    } catch {
      toast.show('Unduhan gagal. Coba lagi');
    } finally {
      setDownloading(false);
    }
  };

  const rowH = density === 'compact' ? 'md:h-8' : 'md:h-10';

  return (
    <section aria-labelledby="tabel-kecamatan" className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <h2 id="tabel-kecamatan" tabIndex={-1} className="scroll-mt-nav text-title-sm text-ink-1 outline-none">
          Semua kecamatan
        </h2>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <SearchInput value={q} onValueChange={setQ} label="Cari kecamatan" placeholder="Cari kecamatan" showKeycap={false} className="sm:w-60" />
          <div className="hidden md:block">
            <Segmented
              label="Kerapatan baris"
              options={[
                { value: 'default', label: 'Normal' },
                { value: 'compact', label: 'Rapat' },
              ]}
              value={density}
              onChange={setDensity}
            />
          </div>
          <Button variant="secondary" onClick={exportCsv} disabled={downloading} aria-busy={downloading}>
            <Download size={16} strokeWidth={1.5} aria-hidden />
            {downloading ? 'Mengunduh…' : 'Unduh CSV'}
          </Button>
        </div>
      </div>

      <div className="md:hidden">
        <Select
          label="Urutkan"
          value={`${sort.key}-${sort.dir}`}
          onChange={(e) => {
            const [key, dir] = e.target.value.split('-') as [SortKey, Dir];
            setSort({ key, dir });
          }}
        >
          {MOBILE_SORTS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-card border border-hairline bg-surface">
          <EmptyState
            icon={<SearchX size={24} strokeWidth={1.5} aria-hidden />}
            title="Tidak ada kecamatan yang cocok"
            description="Coba kata kunci lain"
            action={<Button onClick={() => setQ('')}>Hapus pencarian</Button>}
          />
        </div>
      ) : (
        <div className="overflow-x-auto rounded-card border border-hairline bg-surface md:overflow-visible">
          <table ref={tableRef} className="w-full border-separate border-spacing-0 text-body">
            <caption className="sr-only">Daftar 40 kecamatan, dapat diurutkan</caption>
            <thead>
              <tr>
                {COLUMNS.map((c, i) => {
                  const active = sort.key === c.key;
                  const ariaSort = active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none';
                  const mobileHidden = c.key === 'kode' || c.key === 'zona' || c.key === 'share';
                  return (
                    <th
                      key={c.key}
                      scope="col"
                      aria-sort={ariaSort}
                      className={cn(
                        'top-nav-offset z-panel h-10 border-b border-strong bg-raised px-3 text-caption font-medium text-ink-2 md:sticky',
                        c.width,
                        c.align === 'right' ? 'text-right' : 'text-left',
                        mobileHidden && 'hidden md:table-cell',
                        i === 0 && 'rounded-tl-card',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => toggleSort(c.key)}
                        className={cn(
                          'tap-h inline-flex h-8 items-center gap-1 rounded-tag hover:text-ink-1',
                          c.align === 'right' && 'flex-row-reverse',
                          active && 'text-ink-1',
                        )}
                      >
                        {c.label}
                        {active ? (
                          sort.dir === 'asc' ? (
                            <ArrowUp size={16} strokeWidth={1.5} aria-hidden />
                          ) : (
                            <ArrowDown size={16} strokeWidth={1.5} aria-hidden />
                          )
                        ) : (
                          <ChevronsUpDown size={16} strokeWidth={1.5} aria-hidden className="text-ink-3" />
                        )}
                      </button>
                    </th>
                  );
                })}
                <th scope="col" className="top-nav-offset z-panel h-10 w-11 rounded-tr-card border-b border-strong bg-raised md:sticky">
                  <span className="sr-only">Peta</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => {
                const selected = d.slug === selectedSlug;
                const cell = (key: SortKey) => (sort.key === key ? 'text-ink-1' : 'text-ink-2');
                return (
                  <tr
                    key={d.slug}
                    onClick={() => onSelect(d.slug)}
                    className={cn('group cursor-pointer', selected ? 'bg-accent-tint' : 'hover:bg-raised')}
                  >
                    <td className={cn('relative h-14 border-b border-hairline px-3 text-right', rowH, cell('rank'))}>
                      {selected ? <span aria-hidden className="absolute bottom-0 left-0 top-0 w-0.5 bg-accent" /> : null}
                      {d.rank}
                    </td>
                    <td className={cn('hidden border-b border-hairline px-3 text-meta md:table-cell', sort.key === 'kode' ? 'text-ink-1' : 'text-ink-3')}>
                      {d.kode}
                    </td>
                    <td className="border-b border-hairline px-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(d.slug);
                        }}
                        aria-pressed={selected}
                        className={cn(
                          'rounded-tag text-left focus-visible:outline-offset-2',
                          selected ? 'font-medium text-ink-1' : cell('nama'),
                        )}
                      >
                        {d.nama}
                      </button>
                      <span className="mt-0.5 flex items-center gap-2 text-meta text-ink-3 md:hidden">
                        {d.kode} · <ZoneLabel zona={d.zona} />
                      </span>
                    </td>
                    <td className={cn('hidden border-b border-hairline px-3 md:table-cell', cell('zona'))}>
                      <ZoneLabel zona={d.zona} />
                    </td>
                    <td className={cn('border-b border-hairline px-3 text-right', cell('luas'))}>{formatAreaNumber(d.luasKm2)}</td>
                    <td className={cn('hidden border-b border-hairline px-3 text-right md:table-cell', cell('share'))}>
                      {formatSharePercent((d.luasKm2 / totalArea) * 100)}
                    </td>
                    <td className="border-b border-hairline px-0 text-center">
                      <Link
                        to={`/peta?k=${d.slug}`}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Buka ${d.nama} di peta`}
                        title="Buka di peta"
                        className="tap inline-flex h-9 w-9 items-center justify-center rounded-control text-ink-2 hover:bg-surface hover:text-ink-1 focus-visible:outline-offset-0"
                      >
                        <MapPin size={16} strokeWidth={1.5} aria-hidden />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-col gap-1 sm:flex-row sm:justify-between">
        <p className="text-meta text-ink-3" aria-live="polite">
          Menampilkan {rows.length} kecamatan
        </p>
        <p className="text-caption text-ink-2">
          Sumber: batas wilayah resmi (lihat{' '}
          <Link to="/tentang#sumber-data" className="underline underline-offset-4 hover:text-ink-1">
            Tentang
          </Link>
          )
        </p>
      </div>
    </section>
  );
}
