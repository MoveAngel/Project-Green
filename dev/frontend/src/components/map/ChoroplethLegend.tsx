import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { ColoringMode, DistrictMetadata } from '@/api/types';
import { ZONES } from '@/api/types';
import { AREA_BREAKS, SEQ_BG, ZONE_BG, areaClass } from '@/lib/palette';
import { cn } from '@/lib/cn';
import type { HoverClass } from './MapCanvas';

const AREA_TICKS = ['< 40', '40', '75', '110', '150+'];
const AREA_RANGE_LABEL = ['< 40 km²', '40 – < 75 km²', '75 – < 110 km²', '110 – < 150 km²', '≥ 150 km²'];

/**
 * Choropleth legend (§7.4): 240px, live counts per class from `{districts}`. Hover/focus on a class
 * dims the other districts on the map. Hidden when colouring is `Tanpa isi`.
 */
export function ChoroplethLegend({
  coloring,
  districts,
  onHoverClass,
  className,
  collapsible = false,
}: {
  coloring: ColoringMode;
  districts: DistrictMetadata[] | undefined;
  onHoverClass: (h: HoverClass) => void;
  className?: string;
  collapsible?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  // keyboard parity: leaving the legend with Tab clears the dimming
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const onOut = (e: FocusEvent) => {
      if (!(e.relatedTarget instanceof Node) || !el.contains(e.relatedTarget)) onHoverClass(null);
    };
    el.addEventListener('focusout', onOut);
    return () => el.removeEventListener('focusout', onOut);
  });
  if (coloring === 'none') return null;
  const list = districts ?? [];

  if (collapsible && !expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        aria-expanded={false}
        className={cn('flex h-9 items-center gap-2 rounded-control border border-strong bg-surface px-3 text-caption font-medium text-ink-1 shadow-map', className)}
      >
        Legenda {coloring === 'area' ? 'luas' : 'zona'}
        <ChevronDown size={16} strokeWidth={1.5} aria-hidden className="rotate-180" />
      </button>
    );
  }

  return (
    <div ref={boxRef} className={cn('w-60 rounded-card border border-strong bg-surface px-4 py-3 shadow-map', className)}>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-caption font-medium text-ink-1">{coloring === 'area' ? 'Luas wilayah (km²)' : 'Zona wilayah'}</p>
        {collapsible ? (
          <button
            type="button"
            onClick={() => setExpanded(false)}
            aria-expanded
            aria-label="Ciutkan legenda"
            className="tap -mr-2 flex h-8 w-8 items-center justify-center rounded-control text-ink-2 hover:bg-raised"
          >
            <ChevronDown size={16} strokeWidth={1.5} aria-hidden />
          </button>
        ) : null}
      </div>

      {coloring === 'area' ? (
        <AreaLegend list={list} onHoverClass={onHoverClass} />
      ) : (
        <ul className="flex flex-col gap-0.5" onMouseLeave={() => onHoverClass(null)}>
          {ZONES.map((z) => {
            const n = list.filter((d) => d.zona === z).length;
            return (
              <li key={z}>
                <button
                  type="button"
                  onMouseEnter={() => onHoverClass({ kind: 'zone', zona: z })}
                  onFocus={() => onHoverClass({ kind: 'zone', zona: z })}
                  onKeyUp={(e) => e.key === 'Escape' && onHoverClass(null)}
                  aria-label={`Zona ${z}, ${n} kecamatan`}
                  className="flex h-8 w-full items-center gap-2 rounded-tag px-1 text-body text-ink-1 hover:bg-raised"
                >
                  <span aria-hidden className={cn('h-2 w-2 border border-hairline', ZONE_BG[z])} />
                  <span>{z}</span>
                  <span className="ml-auto text-meta text-ink-3">{n} kec.</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function AreaLegend({ list, onHoverClass }: { list: DistrictMetadata[]; onHoverClass: (h: HoverClass) => void }) {
  const counts = [0, 0, 0, 0, 0];
  list.forEach((d) => {
    counts[areaClass(d.luasKm2)] = (counts[areaClass(d.luasKm2)] ?? 0) + 1;
  });
  return (
    <div onMouseLeave={() => onHoverClass(null)}>
      <div className="flex overflow-hidden rounded-tag border border-hairline">
        {SEQ_BG.map((bg, i) => (
          <button
            key={bg}
            type="button"
            aria-label={`Kelas ${AREA_RANGE_LABEL[i]}, ${counts[i]} kecamatan`}
            onMouseEnter={() => onHoverClass({ kind: 'area', index: i })}
            onFocus={() => onHoverClass({ kind: 'area', index: i })}
            className={cn('h-3 flex-1 focus-visible:outline-offset-0', bg)}
          />
        ))}
      </div>
      <div className="mt-1 grid grid-cols-5 text-meta text-ink-3">
        {AREA_TICKS.map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
      <div className="grid grid-cols-5 text-meta text-ink-3">
        {counts.map((c, i) => (
          <span key={i}>n={c}</span>
        ))}
      </div>
      <span className="sr-only">Batas kelas tetap: {AREA_BREAKS.join(', ')} km²</span>
    </div>
  );
}
