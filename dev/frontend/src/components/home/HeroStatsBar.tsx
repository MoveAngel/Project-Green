import type { RegencyMeta } from '@/api/types';
import { formatAreaKm2, formatPopulation } from '@/lib/format';
import { Skeleton } from '@/components/ui/Display';

interface Figure {
  label: string;
  value: string;
  footnote: string;
}

/**
 * Figures strip (§6.3): one hairline-divided row, label / figure / what it compares to.
 * No icons, no bars. Values from `{meta}`.
 */
export function HeroStatsBar({ meta, isLoading, isError }: { meta?: RegencyMeta; isLoading: boolean; isError: boolean }) {
  const figures: Figure[] | null = meta
    ? [
        {
          label: 'Kecamatan',
          value: String(meta.districtCount),
          footnote: `Kemendagri 32.01.01 – 32.01.${String(meta.districtCount).padStart(2, '0')}`,
        },
        {
          label: 'Luas wilayah',
          value: formatAreaKm2(meta.totalAreaKm2),
          footnote: `rata-rata ${formatAreaKm2(meta.averageAreaKm2)} per kecamatan`,
        },
        {
          label: 'Penduduk',
          value: formatPopulation(meta.population.estimate),
          footnote: `${meta.population.source}, ${meta.population.year}`,
        },
      ]
    : null;

  const labels = ['Kecamatan', 'Luas wilayah', 'Penduduk'];

  return (
    <section aria-label="Angka utama Kabupaten Bogor" className="border-y border-hairline bg-surface">
      <dl className="mx-auto grid max-w-page divide-y divide-hairline px-4 md:grid-cols-3 md:divide-x md:divide-y-0 md:px-6 lg:px-8">
        {labels.map((label, i) => {
          const f = figures?.[i];
          return (
            <div key={label} className="flex flex-col gap-2 py-6 md:px-6 md:first:pl-0 md:last:pr-0">
              <dt className="text-caption text-ink-2">{label}</dt>
              <dd className="flex flex-col gap-2">
                {f ? (
                  <span className="enter-fade text-figure text-ink-1">{f.value}</span>
                ) : isLoading ? (
                  <Skeleton className="h-8 w-24" />
                ) : (
                  <span className="text-figure text-ink-1">—</span>
                )}
                <span className="text-meta text-ink-3">
                  {f ? f.footnote : isError ? 'Data tidak tersedia' : <Skeleton className="h-4 w-60 max-w-full" />}
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
