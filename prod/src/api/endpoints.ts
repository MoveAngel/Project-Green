/**
 * Typed endpoint functions (BACKEND_API.md §3) with their static / local fallbacks (§5).
 */
import { apiGet, fetchStatic, API_BASE, backendLikelyDown, type ProgressInfo } from './client';
import type {
  ApiListResponse,
  BogorZone,
  DistrictDetailResponse,
  DistrictFeatureCollection,
  DistrictGeoJsonFeature,
  DistrictMetadata,
  DistrictStatisticsComparison,
  ElevationProxyResponse,
  EnclaveGeoJsonFeature,
  GeocodePlace,
  GeocodeProxyResponse,
  KabupatenGeoJsonFeature,
  LandmarkFeatureCollection,
  RegencyMeta,
  RegencyStatisticsSummary,
  WeatherProxyResponse,
} from './types';
import { machineNumber } from '@/lib/format';

/* ------------------------------------------------------------- cached static loaders */

const staticCache = new Map<string, Promise<unknown>>();
function cachedStatic<T>(file: string): Promise<T> {
  let p = staticCache.get(file) as Promise<T> | undefined;
  if (!p) {
    p = fetchStatic<T>(file);
    p.catch(() => staticCache.delete(file));
    staticCache.set(file, p);
  }
  return p;
}

/* ------------------------------------------------------------- metadata */

export function getMeta(signal?: AbortSignal): Promise<RegencyMeta> {
  return apiGet<RegencyMeta>('/meta', { signal, fallback: 'meta.json' });
}

export async function getDistricts(signal?: AbortSignal): Promise<DistrictMetadata[]> {
  const res = await apiGet<ApiListResponse<DistrictMetadata>>('/kecamatan?sort=nama&order=asc', {
    signal,
    fallback: 'regions.json',
  });
  return res.data;
}

/* ------------------------------------------------------------- geometry */

export function getKecamatanGeo(signal?: AbortSignal, onProgress?: (p: ProgressInfo) => void): Promise<DistrictFeatureCollection> {
  return apiGet<DistrictFeatureCollection>('/geojson/kecamatan', { signal, onProgress, fallback: 'kecamatan.geojson' });
}

export function getKabupatenGeo(signal?: AbortSignal, onProgress?: (p: ProgressInfo) => void): Promise<KabupatenGeoJsonFeature> {
  return apiGet<KabupatenGeoJsonFeature>('/geojson/kabupaten', { signal, onProgress, fallback: 'kabupaten.geojson' });
}

export function getEnclaveGeo(signal?: AbortSignal, onProgress?: (p: ProgressInfo) => void): Promise<EnclaveGeoJsonFeature> {
  return apiGet<EnclaveGeoJsonFeature>('/geojson/enclave', { signal, onProgress, fallback: 'enclave-kota-bogor.geojson' });
}

export function getLandmarks(signal?: AbortSignal): Promise<LandmarkFeatureCollection> {
  return apiGet<LandmarkFeatureCollection>('/gis/landmarks', { signal, fallback: 'landmarks.geojson' });
}

/** Single district with its MultiPolygon (mini-map on /statistik). */
export function getDistrictDetail(slug: string, includeGeometry: boolean, signal?: AbortSignal): Promise<DistrictDetailResponse> {
  return apiGet<DistrictDetailResponse>(
    `/kecamatan/${encodeURIComponent(slug)}?includeGeometry=${includeGeometry ? 'true' : 'false'}`,
    {
      signal,
      fallback: async () => {
        const fc = await cachedStatic<DistrictFeatureCollection>('kecamatan.geojson');
        const f = fc.features.find((x: DistrictGeoJsonFeature) => x.properties.slug === slug);
        if (!f) throw new Error(`Kecamatan ${slug} tidak ditemukan`);
        const { featureType: _ft, ...district } = f.properties;
        return { district, geometry: includeGeometry ? f.geometry : undefined };
      },
    },
  );
}

/* ------------------------------------------------------------- statistics */

export function getStatsSummary(signal?: AbortSignal): Promise<RegencyStatisticsSummary> {
  return apiGet<RegencyStatisticsSummary>('/statistik/summary', { signal, fallback: 'statistics.json' });
}

/** Pure, local mirror of the backend's comparison maths (used offline). */
export function computeDistrictComparison(
  district: DistrictMetadata,
  all: DistrictMetadata[],
): DistrictStatisticsComparison {
  const total = all.reduce((s, d) => s + d.luasKm2, 0);
  const avg = total / all.length;
  const max = Math.max(...all.map((d) => d.luasKm2));
  const zoneTotal = all.filter((d) => d.zona === district.zona).reduce((s, d) => s + d.luasKm2, 0);
  const n = all.length;
  return {
    district,
    maxAreaKm2: max,
    averageAreaKm2: avg,
    medianRank: (n + 1) / 2,
    areaPercentOfMax: (district.luasKm2 / max) * 100,
    averageMarkerPercent: (avg / max) * 100,
    areaDeltaVsAverageKm2: district.luasKm2 - avg,
    areaDeltaVsAveragePercent: ((district.luasKm2 - avg) / avg) * 100,
    rankProgressPercent: ((n + 1 - district.rank) / n) * 100,
    medianMarkerPercent: 50,
    zoneSharePercent: zoneTotal > 0 ? (district.luasKm2 / zoneTotal) * 100 : 0,
    regencySharePercent: (district.luasKm2 / total) * 100,
    inTop10: district.rank <= 10,
  };
}

export function getDistrictStats(slug: string, signal?: AbortSignal): Promise<DistrictStatisticsComparison> {
  return apiGet<DistrictStatisticsComparison>(`/statistik/kecamatan/${encodeURIComponent(slug)}`, {
    signal,
    fallback: async () => {
      const res = await cachedStatic<ApiListResponse<DistrictMetadata>>('regions.json');
      const d = res.data.find((x) => x.slug === slug);
      if (!d) throw new Error(`Kecamatan ${slug} tidak ditemukan`);
      return computeDistrictComparison(d, res.data);
    },
  });
}

/* ------------------------------------------------------------- open GIS proxies */

function normalise(s: string): string {
  return s.toLocaleLowerCase('id-ID').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Local-only search over districts and curated landmarks (degraded provider mode). */
export async function localGeocode(q: string, limit = 6): Promise<GeocodeProxyResponse> {
  const needle = normalise(q.trim());
  const [regions, landmarks] = await Promise.all([
    cachedStatic<ApiListResponse<DistrictMetadata>>('regions.json'),
    cachedStatic<LandmarkFeatureCollection>('landmarks.geojson').catch(() => null),
  ]);
  const results: GeocodePlace[] = [];
  for (const d of regions.data) {
    if (normalise(d.nama).includes(needle) || d.kode.includes(needle)) {
      results.push({
        id: `district-${d.slug}`,
        displayName: `Kecamatan ${d.nama}, Kabupaten Bogor`,
        category: `Kecamatan (Bogor ${d.zona})`,
        lat: d.centroid.lat,
        lng: d.centroid.lng,
        source: 'local-district',
        districtSlug: d.slug,
        districtKode: d.kode,
      });
    }
  }
  for (const f of landmarks?.features ?? []) {
    const p = f.properties;
    const hay = normalise([p.name, ...p.tags].join(' '));
    if (hay.includes(needle)) {
      const [lng, lat] = f.geometry.coordinates;
      if (lat === undefined || lng === undefined) continue;
      results.push({
        id: `landmark-${p.id}`,
        displayName: p.name,
        category: p.districtName,
        lat,
        lng,
        source: 'local-landmark',
        districtSlug: p.districtSlug,
        districtKode: p.districtKode,
      });
    }
  }
  return { query: q, results: results.slice(0, limit), cached: false, providerStatus: 'degraded-local-only' };
}

export function geocode(q: string, signal?: AbortSignal): Promise<GeocodeProxyResponse> {
  return apiGet<GeocodeProxyResponse>(`/gis/geocode?q=${encodeURIComponent(q)}&limit=6`, {
    signal,
    fallback: () => localGeocode(q),
  });
}

function unavailableWeather(lat: number, lng: number): WeatherProxyResponse {
  return {
    lat,
    lng,
    elevationMeters: null,
    temperatureC: null,
    apparentTemperatureC: null,
    humidityPercent: null,
    windSpeedKmh: null,
    precipitationMm: null,
    weatherCode: null,
    conditionLabel: 'Tidak tersedia',
    observedAt: null,
    cached: false,
    source: 'unavailable',
    fetchedAt: new Date().toISOString(),
    stations: [],
  };
}

export function getWeather(slug: string, lat: number, lng: number, signal?: AbortSignal): Promise<WeatherProxyResponse> {
  return apiGet<WeatherProxyResponse>(`/gis/weather?district=${encodeURIComponent(slug)}`, {
    signal,
    fallback: async () => unavailableWeather(lat, lng),
  });
}

export function getElevation(lat: number, lng: number, signal?: AbortSignal): Promise<ElevationProxyResponse> {
  return apiGet<ElevationProxyResponse>(`/gis/elevation?lat=${lat.toFixed(5)}&lng=${lng.toFixed(5)}`, {
    signal,
    fallback: async () => ({ lat, lng, elevationMeters: null, cached: false, source: 'unavailable' }),
  });
}

/* ------------------------------------------------------------- export (TD-04) */

export type ExportFormat = 'geojson' | 'csv';

export function exportUrl(format: ExportFormat, zona?: BogorZone): string {
  const params = new URLSearchParams({ format });
  if (zona) params.set('zona', zona);
  return `${API_BASE}/export/kecamatan?${params.toString()}`;
}

export function exportFilename(format: ExportFormat, zona?: BogorZone): string {
  return `kabupaten-bogor-kecamatan${zona ? `-${zona.toLowerCase()}` : ''}.${format}`;
}

function csvCell(v: string | number | boolean): string {
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** RFC 4180 CSV with machine dot decimals, generated locally from the metadata mirror. */
export function districtsToCsv(rows: DistrictMetadata[]): string {
  const header = ['kode', 'slug', 'nama', 'zona', 'luas_km2', 'rank', 'centroid_lat', 'centroid_lng', 'kategori', 'unggulan', 'ciri', 'profil'];
  const lines = rows
    .slice()
    .sort((a, b) => a.kode.localeCompare(b.kode))
    .map((d) =>
      [
        d.kode,
        d.slug,
        d.nama,
        d.zona,
        machineNumber(d.luasKm2, 2),
        d.rank,
        machineNumber(d.centroid.lat, 5),
        machineNumber(d.centroid.lng, 5),
        d.iconCategory,
        d.isFeatured,
        d.landmarks.map((l) => l.name).join('; '),
        d.profileSummary,
      ]
        .map(csvCell)
        .join(','),
    );
  return [header.join(','), ...lines].join('\r\n') + '\r\n';
}

async function localExport(format: ExportFormat, zona?: BogorZone): Promise<Blob> {
  if (format === 'csv') {
    const res = await cachedStatic<ApiListResponse<DistrictMetadata>>('regions.json');
    const rows = zona ? res.data.filter((d) => d.zona === zona) : res.data;
    return new Blob(['\uFEFF', districtsToCsv(rows)], { type: 'text/csv;charset=utf-8' });
  }
  const fc = await cachedStatic<DistrictFeatureCollection>('kecamatan.geojson');
  const out = zona ? { ...fc, features: fc.features.filter((f) => f.properties.zona === zona) } : fc;
  return new Blob([JSON.stringify(out)], { type: 'application/geo+json' });
}

/**
 * Download an export. Uses the API attachment when the backend is up, otherwise builds the same
 * file from the static mirror so the button always works.
 */
export async function downloadExport(format: ExportFormat, zona?: BogorZone): Promise<void> {
  let blob: Blob | null = null;
  if (!backendLikelyDown()) {
    try {
      const res = await fetch(exportUrl(format, zona));
      const ct = res.headers.get('content-type') ?? '';
      if (res.ok && !ct.includes('text/html')) blob = await res.blob();
    } catch {
      blob = null;
    }
  }
  if (!blob || blob.size === 0) blob = await localExport(format, zona);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = exportFilename(format, zona);
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
