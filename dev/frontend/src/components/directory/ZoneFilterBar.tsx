import { useRef, type KeyboardEvent } from 'react';
import type { DirectorySort, DistrictMetadata, ZoneFilter } from '@/api/types';
import { ZONES } from '@/api/types';
import { SearchInput, Select } from '@/components/ui/Inputs';
import { ZoneSquare } from '@/components/ui/Display';
import { useSlashFocus } from '@/hooks/useUtils';
import { cn } from '@/lib/cn';

export const SORT_OPTIONS: { value: DirectorySort; label: string }[] = [
  { value: 'featured', label: 'Unggulan' },
  { value: 'nama', label: 'Nama A–Z' },
  { value: 'luas-desc', label: 'Luas terbesar' },
  { value: 'luas-asc', label: 'Luas terkecil' },
];

const CHIPS: ZoneFilter[] = ['Semua', ...ZONES];

/**
 * Sticky filter bar (§8.1): zone radio chips with counts, search with `/`, sort select.
 */
export function ZoneFilterBar({
  zona,
  onZona,
  query,
  onQuery,
  sort,
  onSort,
  districts,
}: {
  zona: ZoneFilter;
  onZona: (z: ZoneFilter) => void;
  query: string;
  onQuery: (q: string) => void;
  sort: DirectorySort;
  onSort: (s: DirectorySort) => void;
  districts: DistrictMetadata[];
}) {
  const searchRef = useRef<HTMLInputElement>(null);
  const chipRefs = useRef<(HTMLButtonElement | null)[]>([]);
  useSlashFocus(searchRef);

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % CHIPS.length;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + CHIPS.length) % CHIPS.length;
    if (next < 0) return;
    e.preventDefault();
    const z = CHIPS[next];
    if (z) onZona(z);
    chipRefs.current[next]?.focus();
  };

  return (
    <div className="top-nav-offset sticky z-panel border-b border-hairline bg-canvas py-3">
      <div className="mx-auto flex max-w-page flex-col gap-3 px-4 md:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div role="radiogroup" aria-label="Filter zona" className="-mx-1 flex flex-wrap gap-2 px-1">
          {CHIPS.map((z, i) => {
            const checked = z === zona;
            const count = z === 'Semua' ? districts.length : districts.filter((d) => d.zona === z).length;
            return (
              <button
                key={z}
                ref={(el) => {
                  chipRefs.current[i] = el;
                }}
                type="button"
                role="radio"
                aria-checked={checked}
                tabIndex={checked ? 0 : -1}
                onClick={() => onZona(z)}
                onKeyDown={(e) => onKey(e, i)}
                className={cn(
                  'press tap-h inline-flex h-8 items-center gap-2 rounded-control border px-3 text-caption font-medium transition-colors',
                  checked ? 'border-accent bg-accent-tint text-ink-1' : 'border-hairline bg-surface text-ink-2 hover:border-strong hover:text-ink-1',
                )}
              >
                {z !== 'Semua' ? <ZoneSquare zona={z} /> : null}
                {z}
                {z !== 'Semua' ? <span className="text-meta font-normal text-ink-3">{count}</span> : null}
              </button>
            );
          })}
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchInput ref={searchRef} value={query} onValueChange={onQuery} label="Cari kecamatan" className="sm:w-70" />
          <Select label="Urutkan" value={sort} onChange={(e) => onSort(e.target.value as DirectorySort)} wrapperClassName="sm:w-60">
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
      </div>
    </div>
  );
}
