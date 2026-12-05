/**
 * Canonical domain types come from `@gis-bogor/shared` (PLAN.md §4). They are re-exported here so
 * components import from one place; nothing is redeclared locally.
 */
export type {
  BogorZone,
  DistrictIconCategory,
  DistrictLandmark,
  DistrictMetadata,
  DistrictSilhouetteMapResponse,
  DataAttributionEntry,
  LandmarkProperties,
  BasemapLayerDefinition,
  RegencyMeta,
  DistrictFeatureProperties,
  DistrictGeoJsonFeature,
  DistrictFeatureCollection,
  KabupatenGeoJsonFeature,
  EnclaveGeoJsonFeature,
  LandmarkGeoJsonFeature,
  LandmarkFeatureCollection,
  DistrictRankingItem,
  ZoneStatistic,
  RegencyStatisticsSummary,
  DistrictStatisticsComparison,
  GeocodePlace,
  GeocodeProxyResponse,
  ElevationProxyResponse,
  WeatherProxyResponse,
  WeatherStationReading,
  BasemapCatalogResponse,
  HealthResponse,
  ApiListResponse,
  DistrictDetailResponse,
  ApiErrorEnvelope,
} from '@gis-bogor/shared';

import type { BogorZone } from '@gis-bogor/shared';

/** Runtime copy of the zone order used by UI chips (`Semua · Tengah · Utara · Selatan · Timur · Barat`, §8.1). */
export const ZONES: readonly BogorZone[] = ['Tengah', 'Utara', 'Selatan', 'Timur', 'Barat'];

export type ZoneFilter = BogorZone | 'Semua';
export type DirectorySort = 'featured' | 'nama' | 'luas-desc' | 'luas-asc';
export type BasemapKey = 'sat' | 'topo' | 'osm';
export type ColoringMode = 'none' | 'area' | 'zone';
