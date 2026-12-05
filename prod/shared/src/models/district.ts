/** Geographic zones of Kabupaten Bogor (exact 5 legacy values) */
export type BogorZone = 'Tengah' | 'Utara' | 'Selatan' | 'Timur' | 'Barat';

export const BOGOR_ZONES: readonly BogorZone[] = [
  'Tengah',
  'Utara',
  'Selatan',
  'Timur',
  'Barat',
] as const;

/**
 * Semantic cartographic icon categories replacing the 34 raw emojis in legacy data.js.
 * Frontend maps each category to a crisp Lucide icon component.
 */
export type DistrictIconCategory =
  | 'government'
  | 'industry'
  | 'transit'
  | 'mountain'
  | 'nature'
  | 'agriculture'
  | 'urban-tourism'
  | 'mining'
  | 'education-health'
  | 'commerce';

/** Structured landmark / characteristic item derived from legacy `ciri: string[]` */
export interface DistrictLandmark {
  id: string;
  name: string;
  districtSlug: string;
}

/** Normalized attribute record for one of the 40 districts (kecamatan) */
export interface DistrictMetadata {
  /** Kemendagri administrative code, e.g. "32.01.05" */
  kode: string;
  /** URL-safe deterministic identifier, e.g. "babakan-madang" */
  slug: string;
  /** Official display name, e.g. "Babakan Madang" */
  nama: string;
  /** Surface area in km² (2 decimal precision from legacy SHP) */
  luasKm2: number;
  /** Area rank across all 40 districts (1 = largest, 40 = smallest) */
  rank: number;
  /** Geographic sub-region */
  zona: BogorZone;
  /** Centroid coordinates (WGS84 / EPSG:4326) */
  centroid: {
    lat: number;
    lng: number;
  };
  /** Precomputed GeoJSON bounding box [minLng, minLat, maxLng, maxLat] */
  bbox: [number, number, number, number];
  /** Semantic icon key for Lucide mapping (never render raw emoji in chrome) */
  iconCategory: DistrictIconCategory;
  /**
   * Precomputed simplified SVG path (`d` attribute) normalized to a `0 0 40 40` viewBox
   * with uniform aspect-ratio padding (~40–80 points via Douglas-Peucker simplification).
   * Used for district card silhouettes (DESIGN_SYSTEM.md §8.2 & §16-Q1).
   */
  silhouettePath: string;
  /** Archived legacy emoji string for traceability only */
  legacyEmoji: string;
  /** Whether prioritized in the default directory featured order */
  isFeatured: boolean;
  /** Notable places, landmarks, and economic characteristics */
  landmarks: DistrictLandmark[];
  /** Concise regional profile description (Indonesian) */
  profileSummary: string;
}

/** Lightweight response payload for GET /api/v1/kecamatan/silhouettes */
export interface DistrictSilhouetteMapResponse {
  viewBox: '0 0 40 40';
  count: number;
  silhouettes: Record<string, string>;
}

/** Structured attribution row for /tentang data sources table (DESIGN_SYSTEM.md §10) */
export interface DataAttributionEntry {
  id: string;
  data: string;
  provider: string;
  terms: string;
  url?: string;
}

/** Category taxonomy for point-of-interest landmarks */
export type LandmarkCategory =
  | 'stadium-civic'
  | 'tourism-nature'
  | 'urban-resort'
  | 'education'
  | 'heritage-culture'
  | 'health-public'
  | 'conservation';

/** GeoJSON Point properties for key Kabupaten Bogor landmarks */
export interface LandmarkProperties {
  id: string;
  slug: string;
  name: string;
  category: LandmarkCategory;
  districtKode: string;
  districtSlug: string;
  districtName: string;
  zona: BogorZone;
  featured: boolean;
  /** Static image path in frontend/public/images/ when available */
  imageUrl?: string;
  elevationApproxM?: number;
  description: string;
  tags: string[];
}

/** Recommended free XYZ basemap tile layer specification */
export interface BasemapLayerDefinition {
  id: 'esri-imagery' | 'osm-standard' | 'carto-positron' | 'carto-dark' | 'esri-topo';
  legacyAlias?: 'sat' | 'osm' | 'topo';
  name: string;
  url: string;
  subdomains?: string[];
  attribution: string;
  maxZoom: number;
  theme: 'dark' | 'light';
  default?: boolean;
}

/** Regency-level metadata powering Home, Directory Banner, Map Summary & About */
export interface RegencyMeta {
  name: string;
  province: string;
  crs: 'EPSG:4326';
  districtCount: number;
  totalAreaKm2: number;
  averageAreaKm2: number;
  medianRank: number;
  population: {
    estimate: number;
    label: string;
    year: number;
    source: string;
  };
  bbox: [number, number, number, number];
  defaultCenter: { lat: number; lng: number; zoom: number };
  featuredDistrictSlugs: string[];
  developer: {
    name: string;
    initials: string;
    npm: string;
    program: string;
    institution: string;
  };
  dataSources: {
    boundaries: string;
    basemaps: string[];
    openGisProviders: string[];
    attributions: DataAttributionEntry[];
  };
}
