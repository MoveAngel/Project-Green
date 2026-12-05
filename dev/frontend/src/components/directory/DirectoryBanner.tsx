import type { RegencyMeta } from '@/api/types';
import { formatAreaKm2, formatPopulation } from '@/lib/format';
import { Skeleton } from '@/components/ui/Display';

/** Directory summary row (§8.1): one hairline row of three inline label + figure pairs, not tiles. */
export function DirectoryBanner({ meta }: { meta?: RegencyMeta }) {
  const items = meta
    ? [
        { figure: String(meta.districtCount), label: 'Kecamatan' },
        { figure: formatAreaKm2(meta.totalAreaKm2), label: 'Luas wilayah' },
        { figure: formatPopulation(meta.population.estimate), label: `Penduduk (BPS ${meta.population.year})` },
      ]
    : null;
  return (
    <dl className="grid grid-cols-1 divide-y divide-hairline rounded-card border border-hairline bg-surface sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      {[0, 1, 2].map((i) => {
        const it = items?.[i];
        return (
          <div key={i} className="flex h-20 flex-col justify-center gap-0.5 px-5">
            {it ? (
              <>
                <dt className="order-2 text-caption text-ink-2">{it.label}</dt>
                <dd className="order-1 text-title-sm text-ink-1">{it.figure}</dd>
              </>
            ) : (
              <>
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-3 w-20" />
              </>
            )}
          </div>
        );
      })}
    </dl>
  );
}
