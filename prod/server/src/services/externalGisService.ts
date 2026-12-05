import type { FeatureCollection, Geometry } from 'geojson';
import {
  describeWmoWeatherCode,
  type ElevationProxyResponse,
  type GeocodePlace,
  type GeocodeProxyResponse,
  type LivePoiGeoJsonFeature,
  type LivePoiProxyResponse,
  type NominatimBoundaryResponse,
  type WeatherProxyResponse,
  type WeatherStationReading,
} from '../../../shared/src/index.js';
import type { AppEnv } from '../config/env.js';
import type { TtlLruCache } from './cacheService.js';
import type { SpatialStore } from './spatialStore.js';

const HOUR_MS = 60 * 60 * 1000;
const TTL_NOMINATIM_MS = 24 * HOUR_MS;
const TTL_OVERPASS_MS = 12 * HOUR_MS;
const TTL_ELEVATION_MS = 24 * HOUR_MS;
const TTL_WEATHER_MS = 15 * 60 * 1000;

/** Key regional coordinates for default weather & POI queries */
export const KEY_REGIONAL_HUBS = [
  {
    id: 'cibinong',
    label: 'Cibinong (Pusat Pemerintahan & Pakansari)',
    districtSlug: 'cibinong',
    lat: -6.4949,
    lng: 106.8336,
    fallbackElevationM: 138,
    radiusM: 3500,
  },
  {
    id: 'sentul',
    label: 'Sentul City (Babakan Madang)',
    districtSlug: 'babakan-madang',
    lat: -6.5644,
    lng: 106.8548,
    fallbackElevationM: 285,
    radiusM: 4000,
  },
  {
    id: 'puncak',
    label: 'Kawasan Puncak (Cisarua)',
    districtSlug: 'cisarua',
    lat: -6.7014,
    lng: 106.9565,
    fallbackElevationM: 1120,
    radiusM: 4500,
  },
] as const;

export type FetchLike = typeof fetch;

export class ExternalGisService {
  constructor(
    private readonly store: SpatialStore,
    private readonly cache: TtlLruCache,
    private readonly env: AppEnv,
    private readonly fetcher: FetchLike = fetch,
  ) {}

  private async fetchJsonWithTimeout<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
    if (this.env.GIS_OFFLINE_FALLBACK_ONLY) {
      throw new Error('Offline fallback mode enabled');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.env.GIS_PROXY_TIMEOUT_MS);
    try {
      const response = await this.fetcher(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': this.env.GIS_USER_AGENT,
          ...headers,
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Upstream HTTP ${response.status} from ${new URL(url).hostname}`);
      }
      return (await response.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Proxy Nominatim OpenStreetMap Boundary/Geocoding GET:
   * https://nominatim.openstreetmap.org/search?q=Kabupaten+Bogor&format=geojson&polygon_geojson=1
   */
  async fetchNominatimBoundary(query = 'Kabupaten Bogor'): Promise<NominatimBoundaryResponse> {
    const cacheKey = `nominatim:boundary:${query.toLowerCase()}`;
    const cached = this.cache.get<NominatimBoundaryResponse>(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const url =
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}` +
      `&format=geojson&polygon_geojson=1&limit=3&countrycodes=id`;

    try {
      const data = await this.fetchJsonWithTimeout<FeatureCollection<Geometry>>(url);
      if (data.type === 'FeatureCollection' && Array.isArray(data.features) && data.features.length > 0) {
        const result: NominatimBoundaryResponse = {
          query,
          source: 'nominatim',
          cached: false,
          fetchedAt: new Date().toISOString(),
          geojson: data,
        };
        this.cache.set(cacheKey, result, TTL_NOMINATIM_MS);
        return result;
      }
    } catch {
      // Graceful fallback to local Kabupaten Bogor GeoJSON
    }

    return {
      query,
      source: 'local-fallback',
      cached: false,
      fetchedAt: new Date().toISOString(),
      geojson: {
        type: 'FeatureCollection',
        features: [this.store.kabupatenGeoJson],
      },
    };
  }

  /** Bounded geocoding search combining local districts/landmarks + Nominatim OSM */
  async geocode(query: string, limit = 6): Promise<GeocodeProxyResponse> {
    const normalized = query.trim().toLowerCase();
    const cacheKey = `gis:geocode:${normalized}:${limit}`;
    const cached = this.cache.get<GeocodeProxyResponse>(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const localResults: GeocodePlace[] = [];

    for (const d of this.store.districts) {
      if (d.nama.toLowerCase().includes(normalized) || d.kode.includes(normalized)) {
        localResults.push({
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
      for (const lm of d.landmarks) {
        if (lm.name.toLowerCase().includes(normalized)) {
          localResults.push({
            id: lm.id,
            displayName: `${lm.name} — Kec. ${d.nama}`,
            category: 'Potensi Wilayah',
            lat: d.centroid.lat,
            lng: d.centroid.lng,
            source: 'local-landmark',
            districtSlug: d.slug,
            districtKode: d.kode,
          });
        }
      }
    }

    for (const feat of this.store.landmarksGeoJson.features) {
      if (feat.properties.name.toLowerCase().includes(normalized)) {
        const [lng, lat] = feat.geometry.coordinates;
        localResults.unshift({
          id: feat.properties.id,
          displayName: `${feat.properties.name} (${feat.properties.districtName})`,
          category: feat.properties.category,
          lat: lat!,
          lng: lng!,
          source: 'local-landmark',
          districtSlug: feat.properties.districtSlug,
          districtKode: feat.properties.districtKode,
        });
      }
    }

    const [minLng, minLat, maxLng, maxLat] = this.store.regencyMeta.bbox;
    const url =
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}` +
      `&format=jsonv2&limit=${limit}&countrycodes=id&bounded=1` +
      `&viewbox=${minLng},${maxLat},${maxLng},${minLat}`;

    let providerStatus: 'ok' | 'degraded-local-only' = 'ok';
    const remoteResults: GeocodePlace[] = [];

    try {
      const payload = await this.fetchJsonWithTimeout<
        Array<{
          place_id: number;
          display_name: string;
          type?: string;
          class?: string;
          lat: string;
          lon: string;
        }>
      >(url);

      for (const item of payload) {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
          remoteResults.push({
            id: `osm-${item.place_id}`,
            displayName: item.display_name,
            category: item.type ?? item.class ?? 'place',
            lat,
            lng,
            source: 'nominatim',
          });
        }
      }
    } catch {
      providerStatus = 'degraded-local-only';
    }

    // Deduplicate by lowercase displayName prefix
    const seen = new Set<string>();
    const combined: GeocodePlace[] = [];
    for (const place of [...localResults, ...remoteResults]) {
      const key = place.displayName.toLowerCase().slice(0, 42);
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(place);
      if (combined.length >= limit) break;
    }

    const result: GeocodeProxyResponse = {
      query,
      results: combined,
      cached: false,
      providerStatus,
    };

    if (providerStatus === 'ok') {
      this.cache.set(cacheKey, result, TTL_NOMINATIM_MS);
    }
    return result;
  }

  /**
   * Proxy Overpass API Live POI GET around Cibinong, Sentul, and Puncak
   * https://overpass-api.de/api/interpreter?data=...
   */
  async fetchLivePois(area: 'all' | 'cibinong' | 'sentul' | 'puncak' = 'all'): Promise<LivePoiProxyResponse> {
    const cacheKey = `overpass:poi:${area}`;
    const cached = this.cache.get<LivePoiProxyResponse>(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const hubs =
      area === 'all'
        ? KEY_REGIONAL_HUBS
        : KEY_REGIONAL_HUBS.filter((h) => h.id === area);

    const clauses = hubs
      .map(
        (h) =>
          `node["name"]["tourism"~"attraction|viewpoint|theme_park|zoo|museum|picnic_site"](around:${h.radiusM},${h.lat},${h.lng});` +
          `node["name"]["amenity"~"hospital|university|townhall|place_of_worship|stadium"](around:${h.radiusM},${h.lat},${h.lng});` +
          `node["name"]["leisure"~"stadium|park|nature_reserve"](around:${h.radiusM},${h.lat},${h.lng});`,
      )
      .join('');

    const ql = `[out:json][timeout:10];(${clauses});out center 60;`;
    const url = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(ql)}`;

    try {
      const data = await this.fetchJsonWithTimeout<{
        elements?: Array<{
          type: string;
          id: number;
          lat?: number;
          lon?: number;
          center?: { lat: number; lon: number };
          tags?: Record<string, string>;
        }>;
      }>(url);

      const elements = data.elements ?? [];
      if (elements.length > 0) {
        const features: LivePoiGeoJsonFeature[] = [];
        const seenNames = new Set<string>();

        for (const el of elements) {
          const name = el.tags?.name?.trim();
          const lat = el.lat ?? el.center?.lat;
          const lng = el.lon ?? el.center?.lon;
          if (!name || typeof lat !== 'number' || typeof lng !== 'number') continue;
          const dedupKey = name.toLowerCase();
          if (seenNames.has(dedupKey)) continue;
          seenNames.add(dedupKey);

          const category = el.tags?.tourism
            ? 'tourism'
            : el.tags?.leisure
              ? 'leisure'
              : 'public-facility';
          const subcategory =
            el.tags?.tourism ?? el.tags?.leisure ?? el.tags?.amenity ?? 'poi';

          // Classify to nearest regional hub
          let nearestArea: 'cibinong' | 'sentul' | 'puncak' | 'other' = 'other';
          let minDist = Infinity;
          for (const h of KEY_REGIONAL_HUBS) {
            const d = Math.hypot(lat - h.lat, lng - h.lng);
            if (d < minDist) {
              minDist = d;
              nearestArea = h.id;
            }
          }

          features.push({
            type: 'Feature',
            id: `osm-${el.type}-${el.id}`,
            geometry: {
              type: 'Point',
              coordinates: [Number(lng.toFixed(5)), Number(lat.toFixed(5))],
            },
            properties: {
              id: `osm-${el.type}-${el.id}`,
              name,
              category,
              subcategory,
              area: nearestArea,
              source: 'overpass',
              osmId: `${el.type}/${el.id}`,
              ...(el.tags?.['addr:street'] ? { address: el.tags['addr:street'] } : {}),
              ...(el.tags?.website ? { website: el.tags.website } : {}),
              tags: el.tags,
            },
          });
        }

        if (features.length > 0) {
          const result: LivePoiProxyResponse = {
            area,
            source: 'overpass',
            cached: false,
            fetchedAt: new Date().toISOString(),
            total: features.length,
            geojson: {
              type: 'FeatureCollection',
              features,
            },
          };
          this.cache.set(cacheKey, result, TTL_OVERPASS_MS);
          return result;
        }
      }
    } catch {
      // Graceful fallback to local curated landmarks
    }

    const fallbackFeatures =
      area === 'all'
        ? this.store.fallbackLivePois
        : this.store.fallbackLivePois.filter((f) => f.properties.area === area);

    return {
      area,
      source: 'local-fallback',
      cached: false,
      fetchedAt: new Date().toISOString(),
      total: fallbackFeatures.length,
      geojson: {
        type: 'FeatureCollection',
        features: fallbackFeatures,
      },
    };
  }

  /**
   * Proxy Open-Meteo Elevation GET:
   * https://api.open-meteo.com/v1/elevation?latitude=...&longitude=...
   */
  async fetchElevation(lat: number, lng: number): Promise<ElevationProxyResponse> {
    const rLat = Number(lat.toFixed(3));
    const rLng = Number(lng.toFixed(3));
    const cacheKey = `openmeteo:elev:${rLat}:${rLng}`;
    const cached = this.cache.get<ElevationProxyResponse>(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const url = `https://api.open-meteo.com/v1/elevation?latitude=${rLat}&longitude=${rLng}`;
    try {
      const payload = await this.fetchJsonWithTimeout<{ elevation?: number[] }>(url);
      const value = payload.elevation?.[0];
      if (typeof value === 'number' && !Number.isNaN(value)) {
        const result: ElevationProxyResponse = {
          lat: rLat,
          lng: rLng,
          elevationMeters: Math.round(value),
          cached: false,
          source: 'open-meteo',
        };
        this.cache.set(cacheKey, result, TTL_ELEVATION_MS);
        return result;
      }
    } catch {
      // Graceful fallback
    }

    return {
      lat: rLat,
      lng: rLng,
      elevationMeters: null,
      cached: false,
      source: 'unavailable',
    };
  }

  /**
   * Proxy Open-Meteo Real-Time Weather & Elevation GET:
   * https://api.open-meteo.com/v1/forecast
   * Supports either custom (lat, lng), a specific district slug/name, or default 3 regional hubs.
   */
  async fetchWeather(options: {
    lat?: number;
    lng?: number;
    district?: string;
  }): Promise<WeatherProxyResponse> {
    interface TargetPoint {
      id: string;
      label: string;
      districtSlug?: string;
      lat: number;
      lng: number;
      fallbackElevationM: number | null;
    }

    let targets: TargetPoint[];
    let singleTarget = false;

    if (options.district) {
      const dist = this.store.findDistrict(options.district);
      if (dist) {
        singleTarget = true;
        targets = [
          {
            id: dist.slug,
            label: `Kecamatan ${dist.nama}`,
            districtSlug: dist.slug,
            lat: dist.centroid.lat,
            lng: dist.centroid.lng,
            fallbackElevationM: null,
          },
        ];
      } else {
        targets = KEY_REGIONAL_HUBS.map((h) => ({ ...h }));
      }
    } else if (typeof options.lat === 'number' && typeof options.lng === 'number') {
      singleTarget = true;
      targets = [
        {
          id: `coord-${options.lat.toFixed(3)}-${options.lng.toFixed(3)}`,
          label: `Koordinat (${options.lat.toFixed(3)}, ${options.lng.toFixed(3)})`,
          lat: Number(options.lat.toFixed(3)),
          lng: Number(options.lng.toFixed(3)),
          fallbackElevationM: null,
        },
      ];
    } else {
      targets = KEY_REGIONAL_HUBS.map((h) => ({ ...h }));
    }

    const cacheKey = `openmeteo:weather:${targets.map((t) => `${t.lat.toFixed(3)},${t.lng.toFixed(3)}`).join('|')}`;
    const cached = this.cache.get<WeatherProxyResponse>(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const latitudes = targets.map((t) => t.lat.toFixed(4)).join(',');
    const longitudes = targets.map((t) => t.lng.toFixed(4)).join(',');
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${latitudes}&longitude=${longitudes}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m` +
      `&timezone=Asia%2FJakarta`;

    interface OpenMeteoSingleResponse {
      elevation?: number;
      current?: {
        time?: string;
        temperature_2m?: number;
        relative_humidity_2m?: number;
        apparent_temperature?: number;
        precipitation?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
    }

    try {
      const raw = await this.fetchJsonWithTimeout<
        OpenMeteoSingleResponse | OpenMeteoSingleResponse[]
      >(url);
      const list = Array.isArray(raw) ? raw : [raw];

      const stations: WeatherStationReading[] = targets.map((target, idx) => {
        const item = list[idx];
        const c = item?.current;
        const code = typeof c?.weather_code === 'number' ? c.weather_code : null;
        return {
          id: target.id,
          label: target.label,
          ...(target.districtSlug ? { districtSlug: target.districtSlug } : {}),
          lat: target.lat,
          lng: target.lng,
          elevationMeters:
            typeof item?.elevation === 'number'
              ? Math.round(item.elevation)
              : target.fallbackElevationM,
          temperatureC: typeof c?.temperature_2m === 'number' ? c.temperature_2m : null,
          apparentTemperatureC:
            typeof c?.apparent_temperature === 'number' ? c.apparent_temperature : null,
          humidityPercent:
            typeof c?.relative_humidity_2m === 'number' ? c.relative_humidity_2m : null,
          windSpeedKmh: typeof c?.wind_speed_10m === 'number' ? c.wind_speed_10m : null,
          precipitationMm: typeof c?.precipitation === 'number' ? c.precipitation : null,
          weatherCode: code,
          conditionLabel: describeWmoWeatherCode(code),
          observedAt: c?.time ?? null,
          source: 'open-meteo',
        };
      });

      const primary = stations[0]!;
      const response: WeatherProxyResponse = {
        lat: primary.lat,
        lng: primary.lng,
        elevationMeters: primary.elevationMeters,
        temperatureC: primary.temperatureC,
        apparentTemperatureC: primary.apparentTemperatureC,
        humidityPercent: primary.humidityPercent,
        windSpeedKmh: primary.windSpeedKmh,
        precipitationMm: primary.precipitationMm,
        weatherCode: primary.weatherCode,
        conditionLabel: primary.conditionLabel,
        observedAt: primary.observedAt,
        cached: false,
        source: 'open-meteo',
        fetchedAt: new Date().toISOString(),
        stations,
        ...(singleTarget ? { current: primary } : {}),
      };
      this.cache.set(cacheKey, response, TTL_WEATHER_MS);
      return response;
    } catch {
      const stations: WeatherStationReading[] = targets.map((target) => ({
        id: target.id,
        label: target.label,
        ...(target.districtSlug ? { districtSlug: target.districtSlug } : {}),
        lat: target.lat,
        lng: target.lng,
        elevationMeters: target.fallbackElevationM,
        temperatureC: null,
        apparentTemperatureC: null,
        humidityPercent: null,
        windSpeedKmh: null,
        precipitationMm: null,
        weatherCode: null,
        conditionLabel: 'Tidak tersedia',
        observedAt: null,
        source: 'unavailable',
      }));

      const primary = stations[0]!;
      return {
        lat: primary.lat,
        lng: primary.lng,
        elevationMeters: primary.elevationMeters,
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
        stations,
        ...(singleTarget ? { current: primary } : {}),
      };
    }
  }
}
