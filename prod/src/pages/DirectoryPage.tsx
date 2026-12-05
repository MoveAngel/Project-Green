import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import type { DirectorySort, DistrictMetadata, ZoneFilter } from '@/api/types';
import { ZONES } from '@/api/types';
import { useDistricts, useRegencyMeta } from '@/hooks/useDistricts';
import { useDebounced, useDocumentTitle } from '@/hooks/useUtils';
import { DirectoryBanner } from '@/components/directory/DirectoryBanner';
import { SORT_OPTIONS, ZoneFilterBar } from '@/components/directory/ZoneFilterBar';
import { DistrictCard, DistrictCardSkeleton } from '@/components/directory/DistrictCard';
import { EmptyState, ErrorCard } from '@/components/ui/Display';
import { Button } from '@/components/ui/Button';

const FALLBACK_FEATURED = ['cibinong', 'babakan-madang', 'cisarua', 'dramaga', 'jonggol', 'pamijahan'];

function normalise(s: string): string {
  return s.toLocaleLowerCase('id-ID').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function parseZona(v: string | null): ZoneFilter {
  if (!v) return 'Semua';
  const z = ZONES.find((x) => x.toLowerCase() === v.toLowerCase());
  return z ?? 'Semua';
}
function parseSort(v: string | null): DirectorySort {
  return SORT_OPTIONS.some((o) => o.value === v) ? (v as DirectorySort) : 'featured';
}

/** Regional directory (§8): URL-synced `?zona=&q=&sort=`. */
export function DirectoryPage() {
  useDocumentTitle('Info wilayah');
  const [params, setParams] = useSearchParams();
  const zona = parseZona(params.get('zona'));
  const sort = parseSort(params.get('sort'));
  const urlQ = params.get('q') ?? '';
  const [query, setQuery] = useState(urlQ);
  const debouncedQ = useDebounced(query, 250);
  const meta = useRegencyMeta();
  const districtsQ = useDistricts();
  const firstMount = useRef(true);

  useEffect(() => {
    const t = window.setTimeout(() => {
      firstMount.current = false;
    }, 600);
    return () => window.clearTimeout(t);
  }, []);

  // keep the input in sync with back/forward navigation
  useEffect(() => {
    setQuery((q) => (q === urlQ ? q : urlQ));
  }, [urlQ]);

  const update = (patch: Record<string, string | null>) => {
    firstMount.current = false;
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        Object.entries(patch).forEach(([key, v]) => {
          if (v === null || v === '') next.delete(key);
          else next.set(key, v);
        });
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  };

  useEffect(() => {
    if (debouncedQ.trim() !== urlQ.trim()) update({ q: debouncedQ.trim() || null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ]);

  const featuredOrder = meta.data?.featuredDistrictSlugs ?? FALLBACK_FEATURED;
  const all = useMemo(() => districtsQ.data ?? [], [districtsQ.data]);

  const results = useMemo(() => {
    const needle = normalise(debouncedQ.trim());
    const filtered = all.filter((d) => {
      if (zona !== 'Semua' && d.zona !== zona) return false;
      if (!needle) return true;
      const hay = normalise([d.nama, d.kode, ...d.landmarks.map((l) => l.name), d.profileSummary].join(' '));
      return hay.includes(needle);
    });
    const byName = (a: DistrictMetadata, b: DistrictMetadata) => a.nama.localeCompare(b.nama, 'id');
    const sorted = [...filtered];
    if (sort === 'nama') sorted.sort(byName);
    else if (sort === 'luas-desc') sorted.sort((a, b) => b.luasKm2 - a.luasKm2);
    else if (sort === 'luas-asc') sorted.sort((a, b) => a.luasKm2 - b.luasKm2);
    else {
      const rank = (d: DistrictMetadata) => {
        const i = featuredOrder.indexOf(d.slug);
        return i === -1 ? Number.POSITIVE_INFINITY : i;
      };
      sorted.sort((a, b) => rank(a) - rank(b) || byName(a, b));
    }
    return sorted;
  }, [all, zona, sort, debouncedQ, featuredOrder]);

  const clearFilters = () => {
    setQuery('');
    update({ zona: null, q: null });
  };

  return (
    <>
      <div className="mx-auto flex max-w-page flex-col gap-8 px-4 pb-8 pt-12 md:px-6 lg:px-8">
        <header className="enter flex flex-col gap-2">
          <h1 className="font-display text-title-mobile text-ink-1 md:text-title">Info wilayah</h1>
          <p className="max-w-subhead text-subhead text-ink-2">40 kecamatan di Kabupaten Bogor, dengan profil dan lokasi penting</p>
        </header>
        <DirectoryBanner meta={meta.data} />
      </div>

      <ZoneFilterBar
        zona={zona}
        onZona={(z) => update({ zona: z === 'Semua' ? null : z })}
        query={query}
        onQuery={setQuery}
        sort={sort}
        onSort={(s) => update({ sort: s === 'featured' ? null : s })}
        districts={all}
      />

      <section aria-label="Daftar kecamatan" className="mx-auto max-w-page px-4 pb-16 pt-6 md:px-6 lg:px-8">
        <p className="mb-4 text-meta text-ink-3" aria-live="polite">
          {districtsQ.data ? `Menampilkan ${results.length} dari ${all.length}` : 'Memuat daftar kecamatan'}
        </p>
        {districtsQ.isError ? (
          <ErrorCard title="Daftar kecamatan tidak dapat dimuat" onRetry={() => void districtsQ.refetch()} />
        ) : districtsQ.isLoading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-6" aria-busy="true">
            {Array.from({ length: 6 }, (_, i) => (
              <DistrictCardSkeleton key={i} />
            ))}
          </div>
        ) : results.length === 0 ? (
          <EmptyState
            icon={<SearchX size={24} strokeWidth={1.5} aria-hidden />}
            title="Tidak ada kecamatan yang cocok"
            description="Coba kata kunci lain atau hapus filter zona"
            action={<Button onClick={clearFilters}>Hapus filter</Button>}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {results.map((d, i) => (
              <DistrictCard
                key={d.slug}
                district={d}
                total={all.length}
                featured={featuredOrder.includes(d.slug)}
                className={firstMount.current && i < 6 ? 'enter' : undefined}
                style={firstMount.current && i < 6 ? { animationDelay: `${i * 40}ms` } : undefined}
              />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
