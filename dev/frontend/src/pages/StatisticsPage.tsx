import { useCallback, useRef } from 'react';
import { CircleAlert } from 'lucide-react';
import { useDistrictSelection } from '@/hooks/useDistrictSelection';
import { useRegencyMeta } from '@/hooks/useDistricts';
import { useDistrictDetail, useDistrictStatistics, useStatisticsSummary } from '@/hooks/useStatistics';
import { useKabupatenGeo } from '@/hooks/useGeoJsonLayers';
import { useDocumentTitle, useSlowFlag } from '@/hooks/useUtils';
import { computeDistrictComparison } from '@/api/endpoints';
import { formatIdNumber, formatSharePercent } from '@/lib/format';
import { Select } from '@/components/ui/Inputs';
import { Button } from '@/components/ui/Button';
import { LoadingCaption, Marginalia, Skeleton, ZoneLabel } from '@/components/ui/Display';
import { SectionBoundary } from '@/components/layout/RouteError';
import { KpiRow } from '@/components/statistics/KpiRow';
import { TopDistrictsBarChart } from '@/components/statistics/TopDistrictsBarChart';
import { DistrictMiniMap } from '@/components/statistics/DistrictMiniMap';
import { BenchmarkBar } from '@/components/statistics/BenchmarkBar';
import { ZoneShareBar } from '@/components/statistics/ZoneShareBar';
import { DistrictTable } from '@/components/statistics/DistrictTable';

function ChartError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 py-12">
      <span className="flex items-center gap-2 text-body font-medium text-ink-1">
        <CircleAlert size={18} strokeWidth={1.5} aria-hidden className="text-negative" />
        Statistik tidak dapat dimuat
      </span>
      <Button variant="primary" onClick={onRetry}>
        Coba lagi
      </Button>
    </div>
  );
}

function ChartSkeleton() {
  return (
    <div aria-hidden className="flex h-90 flex-col justify-center gap-2">
      {[100, 96, 90, 86, 80, 74, 70, 64, 58, 50].map((w, i) => (
        <div key={i} className="flex items-center gap-3 border-b border-chart-grid py-0.5">
          <span className="w-30 shrink-0" />
          <span className="block h-5 rounded-tag bg-sunken" style={{ width: `${w * 0.6}%` }} />
        </div>
      ))}
    </div>
  );
}

/** Statistics dashboard (§9): one main chart, compact KPIs, a narrower analysis column, zone bar, table. */
export default function StatisticsPage() {
  useDocumentTitle('Statistik');
  const { selected, select, index, isError: listError, refetch: refetchList } = useDistrictSelection({ defaultSlug: 'cibinong' });
  const summary = useStatisticsSummary();
  const meta = useRegencyMeta();
  const stats = useDistrictStatistics(selected?.slug ?? null);
  const detail = useDistrictDetail(selected?.slug ?? null, true);
  const kab = useKabupatenGeo();
  const chartRef = useRef<HTMLDivElement>(null);
  const slow = useSlowFlag(summary.isLoading || stats.isLoading);

  const districts = index?.list ?? [];
  // prefer the API comparison; compute locally while it loads or if it fails
  const cmp =
    stats.data && stats.data.district.slug === selected?.slug
      ? stats.data
      : selected && districts.length
        ? computeDistrictComparison(selected, districts)
        : undefined;
  const totalArea = summary.data?.totalAreaKm2 ?? meta.data?.totalAreaKm2 ?? districts.reduce((s, d) => s + d.luasKm2, 0);
  const average = summary.data?.averageAreaKm2 ?? cmp?.averageAreaKm2 ?? 74.8065;
  const medianRank = summary.data?.medianRank ?? cmp?.medianRank ?? 20.5;
  const sortedNames = [...districts].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

  const onTableSelect = useCallback(
    (slug: string) => {
      select(slug, { replace: false });
      chartRef.current?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    },
    [select],
  );

  return (
    <div className="mx-auto flex max-w-page flex-col gap-12 px-4 pb-16 pt-12 md:px-6 lg:px-8">
      <header className="enter flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-title-mobile text-ink-1 md:text-title">Statistik</h1>
          <p className="max-w-subhead text-subhead text-ink-2">Perbandingan luas dan peringkat 40 kecamatan</p>
        </div>
        <div className="flex flex-col gap-1 lg:items-end">
          <Select
            label="Kecamatan"
            value={selected?.slug ?? ''}
            onChange={(e) => select(e.target.value)}
            wrapperClassName="lg:w-90"
            disabled={!districts.length}
          >
            {!districts.length ? <option value="">Memuat</option> : null}
            {sortedNames.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.nama}
              </option>
            ))}
          </Select>
          {selected ? <Marginalia kode={selected.kode} lat={selected.centroid.lat} lng={selected.centroid.lng} /> : null}
        </div>
      </header>

      {listError ? (
        <ChartError onRetry={refetchList} />
      ) : (
        <>
          <section aria-label="Angka kecamatan terpilih" className="flex flex-col gap-2">
            <KpiRow cmp={cmp} total={districts.length || 40} totalArea={totalArea} />
            <LoadingCaption label="statistik" show={slow} />
          </section>

          <div ref={chartRef} className="scroll-mt-nav grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section aria-labelledby="top10-title" className="rounded-card border border-hairline bg-surface p-6 lg:col-span-8">
              <h2 id="top10-title" className="mb-4 text-title-sm text-ink-1">
                10 kecamatan terluas (km²)
              </h2>
              <SectionBoundary fallback={<ChartError onRetry={() => window.location.reload()} />}>
                {summary.isError ? (
                  <ChartError onRetry={() => void summary.refetch()} />
                ) : summary.data ? (
                  <TopDistrictsBarChart top10={summary.data.top10ByArea} selected={selected} average={average} />
                ) : (
                  <ChartSkeleton />
                )}
              </SectionBoundary>
            </section>

            <section
              aria-labelledby="analysis-title"
              className="grid grid-cols-1 gap-6 rounded-card border border-hairline bg-surface p-6 md:grid-cols-2 lg:col-span-4 lg:grid-cols-1"
            >
              <div className="flex flex-col gap-4">
                <h2 id="analysis-title" className="sr-only">
                  Posisi dan pembanding kecamatan terpilih
                </h2>
                {selected ? (
                  <SectionBoundary fallback={<div className="h-60 rounded-card bg-sunken" />}>
                    <DistrictMiniMap geometry={detail.data?.district.slug === selected.slug ? detail.data.geometry : undefined} kab={kab.data} name={selected.nama} />
                  </SectionBoundary>
                ) : (
                  <Skeleton className="h-60 rounded-card" />
                )}
              </div>
              <div className="flex flex-col gap-4">
                {selected && cmp ? (
                  <>
                    <div className="flex flex-col gap-1 border-b border-hairline pb-4">
                      <p className="text-title-sm text-ink-1">{selected.nama}</p>
                      <p className="text-meta text-ink-3">{selected.kode}</p>
                      <p className="flex flex-wrap items-center gap-2 text-caption text-ink-2">
                        <ZoneLabel zona={selected.zona} />
                        <span aria-hidden>·</span>
                        <span>{formatSharePercent(cmp.zoneSharePercent)} luas Zona {selected.zona}</span>
                      </p>
                    </div>
                    <BenchmarkBar
                      key="luas-bar"
                      label="Luas"
                      value={`${formatSharePercent(cmp.areaPercentOfMax)} dari terluas`}
                      fillPercent={cmp.areaPercentOfMax}
                      markerPercent={cmp.averageMarkerPercent}
                      markerLabel={`rata-rata ${formatIdNumber(average)}`}
                    />
                    <BenchmarkBar
                      key="peringkat-bar"
                      label="Peringkat"
                      value={`${selected.rank} / ${districts.length}`}
                      fillPercent={cmp.rankProgressPercent}
                      markerPercent={cmp.medianMarkerPercent}
                      markerLabel={`tengah ${formatIdNumber(medianRank)}`}
                      caption="1 = terluas"
                    />
                  </>
                ) : (
                  <div className="flex flex-col gap-3" aria-hidden>
                    <Skeleton className="h-5 w-30" />
                    <Skeleton className="h-2 w-full" />
                    <Skeleton className="h-2 w-full" />
                  </div>
                )}
              </div>
            </section>
          </div>

          <section aria-labelledby="zone-title" className="rounded-card border border-hairline bg-surface p-6">
            <h2 id="zone-title" className="mb-4 text-title-sm text-ink-1">
              Porsi luas per zona
            </h2>
            {summary.data ? (
              <ZoneShareBar zones={summary.data.zoneBreakdown} selectedZone={selected?.zona ?? null} />
            ) : summary.isError ? (
              <ChartError onRetry={() => void summary.refetch()} />
            ) : (
              <Skeleton className="h-6 w-full" />
            )}
          </section>

          {districts.length ? (
            <DistrictTable districts={districts} totalArea={totalArea} selectedSlug={selected?.slug ?? null} onSelect={onTableSelect} />
          ) : (
            <Skeleton className="h-60 w-full rounded-card" />
          )}
        </>
      )}
    </div>
  );
}
