import type { DistrictStatisticsComparison } from '@/api/types';
import { formatAreaDelta, formatAreaKm2, formatRank, formatSharePercent } from '@/lib/format';
import { Skeleton } from '@/components/ui/Display';
import { cn } from '@/lib/cn';

/**
 * KPI row (§9.2): four blocks in ONE bordered container, label / figure / reference line that
 * always names its comparison. Delta: positive colour above average, ink-2 below; sign always shown.
 */
export function KpiRow({ cmp, total, totalArea }: { cmp?: DistrictStatisticsComparison; total: number; totalArea?: number }) {
  const d = cmp?.district;
  const items = cmp && d
    ? [
        { label: 'Luas', figure: formatAreaKm2(d.luasKm2), ref: `kode ${d.kode}` },
        { label: 'Peringkat', figure: formatRank(d.rank, total), ref: '1 = terluas' },
        {
          label: 'Selisih vs rata-rata',
          figure: formatAreaDelta(cmp.areaDeltaVsAverageKm2),
          ref: `rata-rata ${formatAreaKm2(cmp.averageAreaKm2)}`,
          tone: cmp.areaDeltaVsAverageKm2 >= 0 ? 'text-positive' : 'text-ink-2',
        },
        {
          label: 'Porsi kabupaten',
          figure: formatSharePercent(cmp.regencySharePercent),
          ref: totalArea !== undefined ? `dari ${formatAreaKm2(totalArea)}` : 'dari total luas kabupaten',
        },
      ]
    : null;
  const labels = ['Luas', 'Peringkat', 'Selisih vs rata-rata', 'Porsi kabupaten'];

  return (
    <dl
      aria-busy={!items}
      className="grid grid-cols-1 divide-y divide-hairline rounded-card border border-hairline bg-surface sm:grid-cols-2 sm:divide-y-0 xl:grid-cols-4 xl:divide-x"
    >
      {labels.map((label, i) => {
        const it = items?.[i];
        return (
          <div
            key={label}
            className={cn(
              'flex min-h-24 flex-col justify-center gap-2 px-6 py-5',
              // 2×2 hairlines on sm–xl
              'sm:border-hairline xl:border-0',
              i % 2 === 0 ? 'sm:border-r' : '',
              i < 2 ? 'sm:border-b' : '',
            )}
          >
            <dt className="text-caption text-ink-2">{label}</dt>
            <dd className="flex flex-col gap-1">
              {it ? (
                <>
                  <span className={cn('enter-fade text-figure', it.tone ?? 'text-ink-1')}>{it.figure}</span>
                  <span className="text-meta text-ink-3">{it.ref}</span>
                </>
              ) : (
                <>
                  <Skeleton className="h-8 w-24" />
                  <Skeleton className="h-3 w-16" />
                </>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
