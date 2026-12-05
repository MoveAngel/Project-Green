import type { DistrictMetadata, RegencyMeta } from '@/api/types';
import { formatAreaKm2, formatAreaNumber } from '@/lib/format';
import { cn } from '@/lib/cn';
import { Skeleton } from '@/components/ui/Display';
import { SectionLabel } from '@/components/ui/Controls';

/**
 * Alphabetical district list (§7.2): 36px `<button>` rows, area right-aligned in one column,
 * selected = raised + inset hairline + 2px accent tick, `aria-pressed`.
 * This is the accessible, non-visual path to every district.
 */
export function DistrictList({
  districts,
  selectedSlug,
  onSelect,
  isLoading,
  className,
}: {
  districts: DistrictMetadata[] | undefined;
  selectedSlug: string | null;
  onSelect: (slug: string) => void;
  isLoading: boolean;
  className?: string;
}) {
  const sorted = districts ? [...districts].sort((a, b) => a.nama.localeCompare(b.nama, 'id')) : [];
  return (
    <section aria-labelledby="district-list-label" className="flex shrink-0 flex-col">
      <SectionLabel id="district-list-label" count={districts ? districts.length : undefined}>
        Daftar kecamatan
      </SectionLabel>
      {isLoading ? (
        <ul aria-busy="true" className="flex flex-col gap-0.5" aria-label="Memuat daftar kecamatan">
          {[70, 55, 85, 62, 78, 58, 80, 66].map((w, i) => (
            <li key={i} className="flex h-9 items-center gap-4 px-2">
              <span className="block h-3 rounded-control bg-sunken" style={{ width: `${w}%` }} />
              <Skeleton className="ml-auto h-3 w-10" />
            </li>
          ))}
        </ul>
      ) : (
        <ul className={cn('flex flex-col gap-0.5 overflow-y-auto overscroll-contain', className)}>
          {sorted.map((d) => {
            const selected = d.slug === selectedSlug;
            return (
              <li key={d.slug}>
                <button
                  type="button"
                  data-district-row={d.slug}
                  aria-pressed={selected}
                  aria-label={`${d.nama}, ${formatAreaKm2(d.luasKm2)}`}
                  onClick={() => onSelect(d.slug)}
                  className={cn(
                    'tap-h relative flex h-9 w-full items-center justify-between gap-2 rounded-control px-2 text-left text-body transition-colors',
                    selected ? 'bg-raised font-medium text-ink-1 shadow-row-active' : 'text-ink-1 hover:bg-raised',
                  )}
                >
                  {selected ? <span aria-hidden className="absolute bottom-1 left-0 top-1 w-0.5 rounded-tag bg-accent" /> : null}
                  <span className="truncate">{d.nama}</span>
                  <span className="shrink-0 text-right">
                    <span className="text-body font-normal text-ink-2">{formatAreaNumber(d.luasKm2)}</span>
                    <span className="ml-1 text-meta text-ink-3">km²</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Key-value summary (§7.2 `Ringkasan`). Values from `{meta}` and the district list. */
export function SummaryList({ meta, districts }: { meta?: RegencyMeta; districts?: DistrictMetadata[] }) {
  const largest = districts?.reduce<DistrictMetadata | null>((m, d) => (!m || d.luasKm2 > m.luasKm2 ? d : m), null);
  const smallest = districts?.reduce<DistrictMetadata | null>((m, d) => (!m || d.luasKm2 < m.luasKm2 ? d : m), null);
  const rows: [string, string][] = meta
    ? [
        ['Jumlah kecamatan', String(meta.districtCount)],
        ['Total luas', formatAreaKm2(meta.totalAreaKm2)],
        ['Rata-rata', formatAreaKm2(meta.averageAreaKm2)],
        ['Terluas', largest?.nama ?? '—'],
        ['Terkecil', smallest?.nama ?? '—'],
      ]
    : [];
  if (!meta) return <p className="px-2 text-caption text-ink-2">Data ringkasan belum tersedia</p>;
  return (
    <dl className="flex flex-col">
      {rows.map(([k, v]) => (
        <div key={k} className="flex h-8 items-center justify-between px-2">
          <dt className="text-body text-ink-2">{k}</dt>
          <dd className="text-body text-ink-1">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
