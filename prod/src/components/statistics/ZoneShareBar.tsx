import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { BogorZone, ZoneStatistic } from '@/api/types';
import { formatAreaKm2, formatSharePercent } from '@/lib/format';
import { ZONE_BG } from '@/lib/palette';
import { cn } from '@/lib/cn';

const LABEL_GAP = 8;

interface PlacedLabel {
  x: number;
  low: boolean;
}

/**
 * Deterministic 2-row label layout above the stacked bar: places each label near its segment start,
 * drops colliding labels onto row 2, and packs any overflowing row from the right edge so labels
 * never collide or escape the container at any viewport (360px–1920px).
 */
function layoutLabels(
  segments: { left: number; pct: number }[],
  widths: number[],
  containerWidth: number,
): PlacedLabel[] {
  if (containerWidth <= 0) return segments.map(() => ({ x: 0, low: false }));

  const rows: [Array<{ i: number; x: number; w: number }>, Array<{ i: number; x: number; w: number }>] = [[], []];
  const rowEnd: [number, number] = [-LABEL_GAP, -LABEL_GAP];

  segments.forEach((seg, i) => {
    const w = widths[i] || 64;
    const ideal = Math.max(0, Math.min((seg.left / 100) * containerWidth, containerWidth - w));
    let rowIdx: 0 | 1;
    if (ideal >= rowEnd[0] + LABEL_GAP) {
      rowIdx = 0;
    } else if (ideal >= rowEnd[1] + LABEL_GAP) {
      rowIdx = 1;
    } else {
      rowIdx = rowEnd[0] <= rowEnd[1] ? 0 : 1;
    }
    const x = Math.max(ideal, rowEnd[rowIdx] + LABEL_GAP);
    rows[rowIdx].push({ i, x, w });
    rowEnd[rowIdx] = x + w;
  });

  // If a row's rightmost item extends past containerWidth, push items left while preserving LABEL_GAP.
  for (const row of rows) {
    if (row.length === 0) continue;
    const last = row[row.length - 1]!;
    if (last.x + last.w > containerWidth) {
      let cursor = containerWidth;
      for (let k = row.length - 1; k >= 0; k--) {
        const item = row[k]!;
        const maxX = cursor - item.w;
        item.x = Math.max(0, Math.min(item.x, maxX));
        cursor = item.x - LABEL_GAP;
      }
    }
  }

  const placed: PlacedLabel[] = segments.map(() => ({ x: 0, low: false }));
  rows[0].forEach((item) => {
    placed[item.i] = { x: Math.round(item.x), low: false };
  });
  rows[1].forEach((item) => {
    placed[item.i] = { x: Math.round(item.x), low: true };
  });
  return placed;
}

/**
 * Zone share (§9.3, DEV-5, replaces the donut): one 24px stacked bar with 2px surface gaps and direct
 * labels ABOVE the segments (never inside); colliding labels stagger onto a second label line. Below it a
 * ruled list with a thin proportional bar per zone. The selected district's zone gets the accent tick.
 */
export function ZoneShareBar({ zones, selectedZone }: { zones: ZoneStatistic[]; selectedZone: BogorZone | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const [width, setWidth] = useState(0);
  const [labelWidths, setLabelWidths] = useState<number[]>([]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const sorted = [...zones].sort((a, b) => b.sharePercent - a.sharePercent);
  const total = sorted.reduce((s, z) => s + z.sharePercent, 0) || 100;
  let acc = 0;
  const segments = sorted.map((z) => {
    const left = (acc / total) * 100;
    const pct = (z.sharePercent / total) * 100;
    acc += z.sharePercent;
    return { z, left, pct };
  });

  useLayoutEffect(() => {
    const measured = segments.map((_, i) => Math.ceil(labelRefs.current[i]?.offsetWidth ?? 0));
    setLabelWidths((prev) => (prev.length === measured.length && prev.every((v, i) => v === measured[i]) ? prev : measured));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, zones]);

  const placed = layoutLabels(segments, labelWidths, width);
  const hasSecondRow = placed.some((p) => p.low);
  const maxShare = Math.max(...sorted.map((z) => z.sharePercent), 1);

  return (
    <div className="flex flex-col gap-6">
      <div ref={ref} className="flex flex-col gap-1">
        <div className={cn('relative overflow-hidden', hasSecondRow ? 'h-8' : 'h-4')} aria-hidden>
          {segments.map(({ z }, i) => {
            const p = placed[i] ?? { x: 0, low: false };
            return (
              <span
                key={z.zona}
                ref={(el) => {
                  labelRefs.current[i] = el;
                }}
                className={cn('absolute whitespace-nowrap text-meta font-medium text-ink-1', p.low ? 'top-4' : 'top-0')}
                style={{ left: `${p.x}px` }}
              >
                {z.zona} {formatSharePercent(z.sharePercent)}
              </span>
            );
          })}
        </div>
        <div
          className="flex h-6 w-full gap-0.5 overflow-hidden rounded-control bg-surface"
          role="img"
          aria-label={`Porsi luas per zona: ${sorted.map((z) => `${z.zona} ${formatSharePercent(z.sharePercent)}`).join(', ')}`}
        >
          {segments.map(({ z, pct }) => (
            <span key={z.zona} className={cn('h-full', ZONE_BG[z.zona])} style={{ width: `${pct}%` }} title={`${z.zona} ${formatSharePercent(z.sharePercent)}`} />
          ))}
        </div>
      </div>

      <table className="w-full border-collapse text-body">
        <caption className="sr-only">Rincian luas per zona</caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">Zona</th>
            <th scope="col">Jumlah kecamatan</th>
            <th scope="col">Luas</th>
            <th scope="col">Porsi</th>
            <th scope="col">Proporsi</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline border-y border-hairline">
          {sorted.map((z) => {
            const sel = z.zona === selectedZone;
            return (
              <tr key={z.zona} className={cn('h-9', sel && 'bg-raised')}>
                <th scope="row" className="relative pl-3 text-left font-normal text-ink-1">
                  {sel ? <span aria-hidden className="absolute bottom-1 left-0 top-1 w-0.5 bg-accent" /> : null}
                  <span className="inline-flex items-center gap-2">
                    <span aria-hidden className={cn('h-2 w-2 border border-hairline', ZONE_BG[z.zona])} />
                    {z.zona}
                    {sel ? <span className="sr-only"> (zona kecamatan terpilih)</span> : null}
                  </span>
                </th>
                <td className="px-3 text-right text-ink-2">{z.districtCount} kec.</td>
                <td className="px-3 text-right text-ink-2">{formatAreaKm2(z.totalAreaKm2)}</td>
                <td className="px-3 text-right text-ink-1">{formatSharePercent(z.sharePercent)}</td>
                <td className="hidden w-1/3 pr-3 sm:table-cell">
                  <span className="block h-1 w-full rounded-tag bg-raised">
                    <span className={cn('block h-1 rounded-tag', ZONE_BG[z.zona])} style={{ width: `${(z.sharePercent / maxShare) * 100}%` }} />
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
