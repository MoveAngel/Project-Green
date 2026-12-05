import { forwardRef, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link2, MapPin, Mountain, Thermometer, TriangleAlert, X } from 'lucide-react';
import type { DistrictMetadata, LandmarkGeoJsonFeature } from '@/api/types';
import { computeDistrictComparison } from '@/api/endpoints';
import { useElevation, useWeather } from '@/hooks/useGisEnrichment';
import {
  formatAreaDelta,
  formatAreaKm2,
  formatElevation,
  formatIdNumber,
  formatRank,
  formatRelativeUpdate,
  formatSharePercent,
  formatTemperature,
  formatWind,
  weatherLabel,
} from '@/lib/format';
import { cn } from '@/lib/cn';
import { CATEGORY_LABEL, DistrictIcon, Marginalia, ZoneLabel } from '@/components/ui/Display';
import { Button, IconButton, LinkButton } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { BenchmarkBar } from '@/components/statistics/BenchmarkBar';

interface InspectorProps {
  district: DistrictMetadata;
  allDistricts: DistrictMetadata[];
  landmarkPoints: LandmarkGeoJsonFeature[];
  activeLandmarkId: string | null;
  onLandmark: (id: string) => void;
  onClose: () => void;
  /** Desktop drawer shows its own header with close; the mobile sheet renders a compact header. */
  variant: 'drawer' | 'sheet';
}

function matchPoint(name: string, points: LandmarkGeoJsonFeature[]): LandmarkGeoJsonFeature | undefined {
  const n = name.toLocaleLowerCase('id-ID');
  return points.find((p) => {
    const m = p.properties.name.toLocaleLowerCase('id-ID');
    return m.includes(n) || n.includes(m) || p.properties.tags.some((t) => t.toLocaleLowerCase('id-ID') === n);
  });
}

/** Rich feature inspector (§7.5). Elevation/weather failures never block the rest (§11). */
export const DistrictInspector = forwardRef<HTMLHeadingElement, InspectorProps>(function DistrictInspector(
  { district, allDistricts, landmarkPoints, activeLandmarkId, onLandmark, onClose, variant },
  headingRef,
) {
  const cmp = computeDistrictComparison(district, allDistricts);
  const toast = useToast();
  const scrollRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const root = scrollRef.current;
    const target = nameRef.current;
    if (!root || !target) return;
    const io = new IntersectionObserver(([entry]) => setStuck(!(entry?.isIntersecting ?? true)), { root, threshold: 0 });
    io.observe(target);
    return () => io.disconnect();
  }, [district.slug]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [district.slug]);

  const copyLink = async () => {
    const url = `${window.location.origin}/peta?k=${district.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.show('Tautan disalin');
    } catch {
      toast.show('Tautan tidak dapat disalin');
    }
  };

  const delta = cmp.areaDeltaVsAverageKm2;

  return (
    <div className="relative isolate flex h-full min-h-0 flex-col">
      {/* 48px sticky name bar once the heading scrolls away */}
      <div
        aria-hidden={!stuck}
        className={cn(
          'sticky-bar pointer-events-none absolute inset-x-0 top-0 z-controls flex items-center justify-between border-b border-hairline bg-surface px-4 transition-opacity duration-pop',
          stuck ? 'pointer-events-auto opacity-100' : 'opacity-0',
          variant === 'drawer' ? 'rounded-t-panel' : '',
        )}
      >
        <span className="truncate text-body font-medium text-ink-1">{district.nama}</span>
        {variant === 'drawer' ? (
          <IconButton label="Tutup inspektur" size="sm" onClick={onClose} tabIndex={stuck ? 0 : -1}>
            <X size={16} strokeWidth={1.5} aria-hidden />
          </IconButton>
        ) : null}
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="flex flex-col gap-4 p-4">
          <header ref={nameRef} className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-meta text-ink-3">Kecamatan</span>
              {variant === 'drawer' ? (
                <IconButton label="Tutup inspektur" size="sm" onClick={onClose}>
                  <X size={16} strokeWidth={1.5} aria-hidden />
                </IconButton>
              ) : null}
            </div>
            <h2 ref={headingRef} tabIndex={-1} className="font-display text-title-mobile text-ink-1 outline-none">
              {district.nama}
            </h2>
            <Marginalia kode={district.kode} lat={district.centroid.lat} lng={district.centroid.lng} />
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink-2">
              <ZoneLabel zona={district.zona} />
              <span className="inline-flex items-center gap-2 text-ink-3">
                <DistrictIcon category={district.iconCategory} />
                {CATEGORY_LABEL[district.iconCategory]}
              </span>
            </div>
          </header>

          <Divider />

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            <Figure label="Luas" value={formatAreaKm2(district.luasKm2)} />
            <Figure label="Peringkat" value={formatRank(district.rank, allDistricts.length)} />
            <Figure label="% kabupaten" value={formatSharePercent(cmp.regencySharePercent)} />
            <Figure
              label="Selisih vs rata-rata"
              value={formatAreaDelta(delta)}
              valueClassName={delta >= 0 ? 'text-ink-1' : 'text-ink-2'}
            />
          </dl>

          <Divider />

          <section aria-labelledby="insp-bench" className="flex flex-col gap-2">
            <h3 id="insp-bench" className="text-caption font-medium text-ink-2">
              Dibanding kecamatan lain
            </h3>
            <BenchmarkBar
              key={district.slug}
              label="Luas terhadap kecamatan terluas"
              value={formatSharePercent(cmp.areaPercentOfMax)}
              fillPercent={cmp.areaPercentOfMax}
              markerPercent={cmp.averageMarkerPercent}
              markerLabel={`rata-rata ${formatIdNumber(cmp.averageAreaKm2)}`}
            />
          </section>

          <Divider />

          <section aria-labelledby="insp-ciri" className="flex flex-col gap-1">
            <h3 id="insp-ciri" className="mb-1 text-caption font-medium text-ink-2">
              Ciri wilayah
            </h3>
            <ul className="flex flex-col gap-0.5">
              {district.landmarks.map((lm) => {
                const point = matchPoint(lm.name, landmarkPoints);
                const content = (
                  <>
                    <MapPin size={16} strokeWidth={1.5} aria-hidden className={point ? 'text-ink-2' : 'text-ink-3'} />
                    <span className="truncate">{lm.name}</span>
                  </>
                );
                return (
                  <li key={lm.id}>
                    {point ? (
                      <button
                        type="button"
                        onClick={() => onLandmark(point.properties.id)}
                        aria-pressed={activeLandmarkId === point.properties.id}
                        className={cn(
                          'tap-h flex h-9 w-full items-center gap-2 rounded-control px-2 text-left text-body text-ink-1 hover:bg-raised',
                          activeLandmarkId === point.properties.id && 'bg-raised shadow-row-active',
                        )}
                      >
                        {content}
                        <span className="ml-auto shrink-0 text-meta text-ink-3">Tampilkan</span>
                      </button>
                    ) : (
                      <div className="flex h-9 items-center gap-2 px-2 text-body text-ink-1">{content}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          <Divider />

          <section aria-labelledby="insp-profil" className="flex flex-col gap-2">
            <h3 id="insp-profil" className="text-caption font-medium text-ink-2">
              Profil
            </h3>
            <p className="text-body-lg text-ink-1">{district.profileSummary}</p>
          </section>

          <Divider />

          <Environment district={district} />

          <Divider />

          <div className="flex flex-wrap gap-2 pb-2">
            <LinkButton to={`/statistik?k=${district.slug}`} variant="primary">
              Lihat statistik
            </LinkButton>
            <Button variant="secondary" onClick={copyLink}>
              <Link2 size={16} strokeWidth={1.5} aria-hidden />
              Salin tautan
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
});

function Divider() {
  return <hr className="border-0 border-t border-hairline" />;
}

function Figure({ label, value, valueClassName }: { label: string; value: string; valueClassName?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-caption text-ink-2">{label}</dt>
      <dd className={cn('text-title-sm text-ink-1', valueClassName)}>{value}</dd>
    </div>
  );
}

function Unavailable() {
  return (
    <span className="flex flex-col items-end">
      <span className="inline-flex items-center gap-1 text-body text-ochre-ink">
        <TriangleAlert size={16} strokeWidth={1.5} aria-hidden />
        Tidak tersedia
      </span>
      <span className="text-meta text-ink-3">Sumber sementara tidak merespons</span>
    </span>
  );
}

function Pending() {
  return (
    <span className="flex items-baseline gap-2">
      <span className="text-body text-ink-1">—</span>
      <span className="text-meta text-ink-3">Memuat</span>
    </span>
  );
}

function EnvRow({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-3">
      <dt className="inline-flex items-center gap-2 text-body text-ink-2">
        {icon}
        {label}
      </dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

/** Elevation & weather around the centroid (Open-Meteo via proxy). Each row degrades on its own. */
function Environment({ district }: { district: DistrictMetadata }) {
  const elev = useElevation(district);
  const weather = useWeather(district);
  const w = weather.data;
  const weatherOk = w && w.source !== 'unavailable' && w.temperatureC !== null;
  const elevation = elev.data?.elevationMeters ?? (weatherOk ? w.elevationMeters : null);
  const updated = weatherOk ? formatRelativeUpdate(w.observedAt ?? w.fetchedAt) : null;

  return (
    <section aria-labelledby="insp-env" className="flex flex-col gap-1">
      <h3 id="insp-env" className="mb-1 text-caption font-medium text-ink-2">
        Lingkungan sekitar titik pusat
      </h3>
      <dl className="flex flex-col">
        <EnvRow icon={<Mountain size={16} strokeWidth={1.5} aria-hidden />} label="Ketinggian">
          {elev.isLoading ? <Pending /> : elevation !== null && elevation !== undefined ? <span className="text-body text-ink-1">{formatElevation(elevation)}</span> : <Unavailable />}
        </EnvRow>
        <EnvRow icon={<Thermometer size={16} strokeWidth={1.5} aria-hidden />} label="Suhu">
          {weather.isLoading ? (
            <Pending />
          ) : weatherOk ? (
            <span className="text-body text-ink-1">
              {formatTemperature(w.temperatureC as number)} · {weatherLabel(w.weatherCode, w.conditionLabel)}
            </span>
          ) : (
            <Unavailable />
          )}
        </EnvRow>
        <EnvRow icon={<span className="inline-block w-4" aria-hidden />} label="Kelembapan">
          {weather.isLoading ? (
            <Pending />
          ) : weatherOk && w.humidityPercent !== null ? (
            <span className="text-body text-ink-1">
              {formatIdNumber(w.humidityPercent, 0)}%
              {w.windSpeedKmh !== null ? ` · Angin ${formatWind(w.windSpeedKmh)}` : ''}
            </span>
          ) : (
            <span className="text-body text-ink-3">—</span>
          )}
        </EnvRow>
      </dl>
      {updated ? <p className="text-meta text-ink-3">{updated} · Open-Meteo</p> : null}
    </section>
  );
}
