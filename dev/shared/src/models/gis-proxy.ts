import type { Feature, FeatureCollection, Geometry, MultiPolygon, Point } from 'geojson';
import type { BasemapLayerDefinition, DistrictMetadata } from './district.js';

/** Nominatim / local geocoding result item */
export interface GeocodePlace {
  id: string;
  displayName: string;
  category: string;
  lat: number;
  lng: number;
  source: 'local-district' | 'local-landmark' | 'nominatim';
  districtSlug?: string;
  districtKode?: string;
}

export interface GeocodeProxyResponse {
  query: string;
  results: GeocodePlace[];
  cached: boolean;
  providerStatus: 'ok' | 'degraded-local-only';
}

/** Nominatim OSM Kabupaten Bogor boundary & geocoding proxy response */
export interface NominatimBoundaryResponse {
  query: string;
  source: 'nominatim' | 'local-fallback';
  cached: boolean;
  fetchedAt: string;
  geojson: FeatureCollection<Geometry>;
}

/** Live POI properties returned from Overpass API or local fallback */
export interface LivePoiProperties {
  id: string;
  name: string;
  category: string;
  subcategory: string;
  area: 'cibinong' | 'sentul' | 'puncak' | 'other';
  source: 'overpass' | 'local-fallback';
  osmId?: string;
  address?: string;
  website?: string;
  tags?: Record<string, string>;
}

export type LivePoiGeoJsonFeature = Feature<Point, LivePoiProperties> & {
  id: string;
};

export interface LivePoiProxyResponse {
  area: 'all' | 'cibinong' | 'sentul' | 'puncak';
  source: 'overpass' | 'local-fallback';
  cached: boolean;
  fetchedAt: string;
  total: number;
  geojson: FeatureCollection<Point, LivePoiProperties>;
}

/** Elevation proxy response */
export interface ElevationProxyResponse {
  lat: number;
  lng: number;
  elevationMeters: number | null;
  cached: boolean;
  source: 'open-meteo' | 'unavailable';
}

/** Weather reading at a single coordinate / named regional hub */
export interface WeatherStationReading {
  id: string;
  label: string;
  districtSlug?: string;
  lat: number;
  lng: number;
  elevationMeters: number | null;
  temperatureC: number | null;
  apparentTemperatureC: number | null;
  humidityPercent: number | null;
  windSpeedKmh: number | null;
  precipitationMm: number | null;
  weatherCode: number | null;
  conditionLabel: string;
  observedAt: string | null;
  source: 'open-meteo' | 'unavailable';
}

/**
 * Weather proxy response.
 * Exposes flat top-level fields for single-coordinate/district inspector consumption
 * (matching PLAN.md §4 & DESIGN_SYSTEM.md §7.5) alongside `stations` for multi-hub overlays.
 */
export interface WeatherProxyResponse {
  lat: number;
  lng: number;
  elevationMeters: number | null;
  temperatureC: number | null;
  apparentTemperatureC: number | null;
  humidityPercent: number | null;
  windSpeedKmh: number | null;
  precipitationMm: number | null;
  weatherCode: number | null;
  conditionLabel: string;
  observedAt: string | null;
  cached: boolean;
  source: 'open-meteo' | 'unavailable';
  fetchedAt: string;
  stations: WeatherStationReading[];
  /** Convenience single-station mirror when queried with lat/lng or district */
  current?: WeatherStationReading;
}

/** Basemap catalog response */
export interface BasemapCatalogResponse {
  defaultBasemapId: BasemapLayerDefinition['id'];
  basemaps: BasemapLayerDefinition[];
}

/** Health endpoint response */
export interface HealthResponse {
  status: 'ok';
  service: string;
  version: string;
  uptimeSeconds: number;
  timestamp: string;
  dataset: {
    districts: number;
    kabupatenBoundary: number;
    enclaves: number;
    landmarks: number;
    totalAreaKm2: number;
  };
  cache: {
    entries: number;
    hits: number;
    misses: number;
    hitRatio: number;
  };
}

/** Generic API list envelope */
export interface ApiListResponse<T> {
  data: T[];
  total: number;
  filters?: Record<string, string | undefined>;
}

/** Single district detail response */
export interface DistrictDetailResponse {
  district: DistrictMetadata;
  geometry?: MultiPolygon;
}

/** Standardized non-2xx error envelope */
export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    statusCode: number;
    requestId?: string;
    details?: unknown;
  };
}
