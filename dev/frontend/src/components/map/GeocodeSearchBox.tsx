import { forwardRef, useCallback, useId, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Search, TriangleAlert, X } from 'lucide-react';
import type { DistrictMetadata, GeocodePlace } from '@/api/types';
import { useGeocode } from '@/hooks/useGisEnrichment';
import { useDebounced, useDismissOutside, useSlashFocus } from '@/hooks/useUtils';
import { Keycap } from '@/components/ui/Inputs';
import { cn } from '@/lib/cn';

type Option =
  | { kind: 'district'; id: string; district: DistrictMetadata }
  | { kind: 'place'; id: string; place: GeocodePlace };

function normalise(s: string): string {
  return s.toLocaleLowerCase('id-ID').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export interface GeocodeSearchHandle {
  focus: () => void;
}

/**
 * District + place search (§7.2): ARIA combobox, 250ms debounce, min 2 chars, groups `Kecamatan` and
 * `Tempat`, max 5 rows, `Enter` picks the highlighted (or first) result, `Escape` clears. Shows
 * `Hanya hasil lokal` when the Nominatim proxy is degraded or the backend is down.
 */
export const GeocodeSearchBox = forwardRef<
  GeocodeSearchHandle,
  {
    districts: DistrictMetadata[] | undefined;
    onSelectDistrict: (slug: string) => void;
    onSelectPlace: (place: GeocodePlace) => void;
    tall?: boolean;
    enableSlash?: boolean;
  }
>(function GeocodeSearchBox({ districts, onSelectDistrict, onSelectPlace, tall = false, enableSlash = true }, ref) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const debounced = useDebounced(q, 250);
  const geo = useGeocode(debounced);
  useSlashFocus(inputRef, enableSlash);
  useImperativeHandle(ref, () => ({ focus: () => inputRef.current?.focus() }), []);
  const close = useCallback(() => setOpen(false), []);
  useDismissOutside(rootRef, open, close);

  const term = debounced.trim();
  const ready = term.length >= 2;

  const options: Option[] = useMemo(() => {
    if (!ready) return [];
    const needle = normalise(term);
    const ds = (districts ?? [])
      .filter((d) => normalise(d.nama).includes(needle) || d.kode.includes(needle))
      .sort((a, b) => Number(!normalise(a.nama).startsWith(needle)) - Number(!normalise(b.nama).startsWith(needle)) || a.nama.localeCompare(b.nama))
      .map<Option>((d) => ({ kind: 'district', id: `d-${d.slug}`, district: d }));
    const places = (geo.data?.query.trim().toLocaleLowerCase('id-ID') === term.toLocaleLowerCase('id-ID') ? geo.data.results : [])
      .filter((p) => p.source !== 'local-district')
      .map<Option>((p) => ({ kind: 'place', id: `p-${p.id}`, place: p }));
    const dCount = Math.min(ds.length, places.length > 0 ? 3 : 5);
    return [...ds.slice(0, dCount), ...places.slice(0, 5 - dCount)];
  }, [ready, term, districts, geo.data]);

  const degraded = ready && geo.data?.providerStatus === 'degraded-local-only';
  const showPopover = open && ready;

  const choose = (o: Option | undefined) => {
    if (!o) return;
    if (o.kind === 'district') onSelectDistrict(o.district.slug);
    else onSelectPlace(o.place);
    setOpen(false);
    setQ('');
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (options.length ? (a + 1) % options.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => (options.length ? (a - 1 + options.length) % options.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(options[active] ?? options[0]);
    } else if (e.key === 'Escape') {
      if (q || open) {
        e.preventDefault();
        e.stopPropagation();
        setQ('');
        setOpen(false);
      }
    }
  };

  const districtOpts = options.filter((o) => o.kind === 'district');
  const placeOpts = options.filter((o) => o.kind === 'place');
  const activeId = showPopover && options[active] ? `${listId}-${options[active]!.id}` : undefined;

  const renderOption = (o: Option) => {
    const idx = options.indexOf(o);
    const isActive = idx === active;
    return (
      <li
        key={o.id}
        id={`${listId}-${o.id}`}
        role="option"
        aria-selected={isActive}
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => choose(o)}
        onMouseEnter={() => setActive(idx)}
        className={cn(
          'flex h-9 cursor-pointer items-center justify-between gap-3 rounded-control px-2 text-body',
          isActive ? 'bg-raised text-ink-1' : 'text-ink-1',
        )}
      >
        {o.kind === 'district' ? (
          <>
            <span className="truncate">{o.district.nama}</span>
            <span className="shrink-0 text-meta text-ink-3">{o.district.kode}</span>
          </>
        ) : (
          <>
            <span className="truncate">{o.place.displayName}</span>
            <span className="shrink-0 text-meta text-ink-3">{o.place.source === 'nominatim' ? 'OpenStreetMap' : 'Lokal'}</span>
          </>
        )}
      </li>
    );
  };

  return (
    <div ref={rootRef} className="relative">
      <div className="relative flex items-center">
        <span className="pointer-events-none absolute left-3 flex h-5 w-5 items-center justify-center text-ink-3">
          <Search size={18} strokeWidth={1.5} aria-hidden />
        </span>
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-label="Cari kecamatan atau tempat"
          aria-expanded={showPopover}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          placeholder="Cari"
          autoComplete="off"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
          className={cn(
            'w-full appearance-none rounded-control border border-control bg-surface pl-10 pr-12 text-body text-ink-1 transition-colors hover:border-ink-3',
            tall ? 'h-11' : 'tap-h h-10',
          )}
        />
        <span className="absolute right-2 flex items-center">
          {q ? (
            <button
              type="button"
              aria-label="Hapus pencarian"
              onClick={() => {
                setQ('');
                inputRef.current?.focus();
              }}
              className="tap flex h-8 w-8 items-center justify-center rounded-control text-ink-2 hover:bg-raised hover:text-ink-1"
            >
              <X size={16} strokeWidth={1.5} aria-hidden />
            </button>
          ) : enableSlash ? (
            <span className="pr-1" aria-hidden>
              <Keycap>/</Keycap>
            </span>
          ) : null}
        </span>
      </div>

      <div
        className={cn(
          'enter-fade absolute left-0 right-0 top-full z-dropdown mt-1 rounded-card border border-hairline bg-surface p-1 shadow-float',
          !showPopover && 'hidden',
        )}
      >
        <ul id={listId} role="listbox" aria-label="Hasil pencarian">
          {districtOpts.length > 0 ? (
            <li role="presentation" className="px-2 pb-1 pt-2 text-meta text-ink-3">
              Kecamatan
            </li>
          ) : null}
          {districtOpts.map(renderOption)}
          {placeOpts.length > 0 ? (
            <li role="presentation" className="px-2 pb-1 pt-2 text-meta text-ink-3">
              Tempat
            </li>
          ) : null}
          {placeOpts.map(renderOption)}
          {options.length === 0 ? (
            <li role="presentation" className="px-2 py-2 text-caption text-ink-2">
              {geo.isFetching ? 'Mencari' : `Tidak ada hasil untuk "${term}"`}
            </li>
          ) : null}
        </ul>
        {degraded ? (
          <p className="flex items-center gap-2 border-t border-hairline px-2 pb-1 pt-2 text-meta text-ochre-ink">
            <TriangleAlert size={16} strokeWidth={1.5} aria-hidden />
            Hanya hasil lokal
          </p>
        ) : null}
      </div>
    </div>
  );
});
