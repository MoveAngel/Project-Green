import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  slugify,
  type AdministrativeBoundaryCollection,
  type BasemapCatalogResponse,
  type BogorZone,
  type DistrictFeatureCollection,
  type DistrictGeoJsonFeature,
  type DistrictMetadata,
  type DistrictSilhouetteMapResponse,
  type DistrictStatisticsComparison,
  type EnclaveGeoJsonFeature,
  type KabupatenGeoJsonFeature,
  type LandmarkFeatureCollection,
  type LivePoiGeoJsonFeature,
  type RegencyMeta,
  type RegencyStatisticsSummary,
} from '../../../shared/src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATA_DIR = path.resolve(__dirname, '../../data');

const FEATURED_ORDER = [
  'cibinong',
  'babakan-madang',
  'cisarua',
  'dramaga',
  'jonggol',
  'pamijahan',
];

function computeEtag(payload: unknown): string {
  const hash = crypto
    .createHash('sha1')
    .update(JSON.stringify(payload))
    .digest('hex')
    .slice(0, 16);
  return `"${hash}"`;
}

export class SpatialStore {
  readonly boundaries: AdministrativeBoundaryCollection;
  readonly kecamatanGeoJson: DistrictFeatureCollection;
  readonly kabupatenGeoJson: KabupatenGeoJsonFeature;
  readonly enclaveGeoJson: EnclaveGeoJsonFeature;
  readonly landmarksGeoJson: LandmarkFeatureCollection;
  readonly districts: DistrictMetadata[];
  readonly silhouettes: DistrictSilhouetteMapResponse;
  readonly regencyMeta: RegencyMeta;
  readonly statistics: RegencyStatisticsSummary;
  readonly basemaps: BasemapCatalogResponse;
  readonly fallbackLivePois: LivePoiGeoJsonFeature[];

  readonly etags: {
    boundaries: string;
    kecamatan: string;
    kabupaten: string;
    enclave: string;
    landmarks: string;
    silhouettes: string;
    meta: string;
    statistics: string;
    basemaps: string;
  };

  private readonly bySlug = new Map<string, DistrictMetadata>();
  private readonly byKode = new Map<string, DistrictMetadata>();
  private readonly byLowerName = new Map<string, DistrictMetadata>();
  private readonly featureBySlug = new Map<string, DistrictGeoJsonFeature>();
  private readonly zoneAreaMap = new Map<BogorZone, number>();

  constructor(dataDir: string = DEFAULT_DATA_DIR) {
    const readJson = <T>(file: string): T => {
      const fullPath = path.join(dataDir, file);
      if (!fs.existsSync(fullPath)) {
        throw new Error(
          `Normalized dataset file missing: ${fullPath}. Run "npm run extract:data" first.`,
        );
      }
      return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
    };

    this.boundaries = readJson<AdministrativeBoundaryCollection>('boundaries.geojson');
    this.kecamatanGeoJson = readJson<DistrictFeatureCollection>('kecamatan.geojson');
    this.kabupatenGeoJson = readJson<KabupatenGeoJsonFeature>('kabupaten.geojson');
    this.enclaveGeoJson = readJson<EnclaveGeoJsonFeature>('enclave-kota-bogor.geojson');
    this.landmarksGeoJson = readJson<LandmarkFeatureCollection>('landmarks.geojson');
    this.districts = readJson<DistrictMetadata[]>('kecamatan-metadata.json');
    this.silhouettes = readJson<DistrictSilhouetteMapResponse>('silhouettes.json');
    this.regencyMeta = readJson<RegencyMeta>('region-meta.json');
    this.statistics = readJson<RegencyStatisticsSummary>('statistics.json');
    this.basemaps = readJson<BasemapCatalogResponse>('basemaps.json');
    this.fallbackLivePois = readJson<LivePoiGeoJsonFeature[]>('live-poi-fallback.json');

    for (const d of this.districts) {
      this.bySlug.set(d.slug, d);
      this.byKode.set(d.kode.toLowerCase(), d);
      this.byLowerName.set(d.nama.toLowerCase(), d);
    }

    for (const feat of this.kecamatanGeoJson.features) {
      this.featureBySlug.set(feat.properties.slug, feat);
    }

    for (const z of this.statistics.zoneBreakdown) {
      this.zoneAreaMap.set(z.zona, z.totalAreaKm2);
    }

    this.etags = {
      boundaries: computeEtag(this.boundaries),
      kecamatan: computeEtag(this.kecamatanGeoJson),
      kabupaten: computeEtag(this.kabupatenGeoJson),
      enclave: computeEtag(this.enclaveGeoJson),
      landmarks: computeEtag(this.landmarksGeoJson),
      silhouettes: computeEtag(this.silhouettes),
      meta: computeEtag(this.regencyMeta),
      statistics: computeEtag(this.statistics),
      basemaps: computeEtag(this.basemaps),
    };
  }

  /** Lookup district by slug, Kemendagri code (32.01.05), or case-insensitive name */
  findDistrict(identifier: string): DistrictMetadata | undefined {
    const trimmed = identifier.trim();
    if (!trimmed) return undefined;
    const lower = trimmed.toLowerCase();
    return (
      this.bySlug.get(lower) ??
      this.byKode.get(lower) ??
      this.byLowerName.get(lower) ??
      this.bySlug.get(slugify(trimmed))
    );
  }

  findDistrictFeature(identifier: string): DistrictGeoJsonFeature | undefined {
    const district = this.findDistrict(identifier);
    if (!district) return undefined;
    return this.featureBySlug.get(district.slug);
  }

  listDistricts(options: {
    zona?: BogorZone | 'Semua';
    q?: string;
    sort?: 'featured' | 'nama' | 'luas' | 'rank';
    order?: 'asc' | 'desc';
  }): DistrictMetadata[] {
    const { zona, q, sort = 'featured', order } = options;
    let items = [...this.districts];

    if (zona && zona !== 'Semua') {
      items = items.filter((d) => d.zona === zona);
    }

    if (q && q.trim().length > 0) {
      const needle = q.trim().toLowerCase();
      items = items.filter((d) => {
        const haystack = [
          d.nama,
          d.kode,
          d.zona,
          d.profileSummary,
          ...d.landmarks.map((l) => l.name),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(needle);
      });
    }

    const dir = order === 'desc' ? -1 : 1;

    items.sort((a, b) => {
      if (sort === 'featured') {
        const ia = FEATURED_ORDER.indexOf(a.slug);
        const ib = FEATURED_ORDER.indexOf(b.slug);
        const pa = ia < 0 ? 99 : ia;
        const pb = ib < 0 ? 99 : ib;
        if (pa !== pb) return pa - pb;
        return a.nama.localeCompare(b.nama, 'id');
      }
      if (sort === 'nama') {
        return a.nama.localeCompare(b.nama, 'id') * dir;
      }
      if (sort === 'luas') {
        const effectiveDir = order ? dir : -1; // default largest first
        return (a.luasKm2 - b.luasKm2) * effectiveDir;
      }
      if (sort === 'rank') {
        return (a.rank - b.rank) * dir;
      }
      return 0;
    });

    return items;
  }

  filterBoundaries(type: 'all' | 'kec' | 'kab' | 'enc', zona?: BogorZone) {
    if (type === 'kab') {
      return {
        type: 'FeatureCollection' as const,
        bbox: this.kabupatenGeoJson.bbox,
        features: [this.kabupatenGeoJson],
      };
    }
    if (type === 'enc') {
      return {
        type: 'FeatureCollection' as const,
        bbox: this.enclaveGeoJson.bbox,
        features: [this.enclaveGeoJson],
      };
    }
    if (type === 'kec') {
      const features = zona
        ? this.kecamatanGeoJson.features.filter((f) => f.properties.zona === zona)
        : this.kecamatanGeoJson.features;
      return {
        type: 'FeatureCollection' as const,
        bbox: this.kecamatanGeoJson.bbox,
        features,
      };
    }

    // type === 'all'
    if (zona) {
      const kecFeatures = this.kecamatanGeoJson.features.filter(
        (f) => f.properties.zona === zona,
      );
      return {
        type: 'FeatureCollection' as const,
        bbox: this.boundaries.bbox,
        features: [this.kabupatenGeoJson, this.enclaveGeoJson, ...kecFeatures],
      };
    }
    return this.boundaries;
  }

  filterLandmarks(options: { featured?: boolean; zona?: BogorZone; district?: string }) {
    let features = [...this.landmarksGeoJson.features];
    if (options.featured !== undefined) {
      features = features.filter((f) => f.properties.featured === options.featured);
    }
    if (options.zona) {
      features = features.filter((f) => f.properties.zona === options.zona);
    }
    if (options.district) {
      const target = this.findDistrict(options.district);
      const targetSlug = target?.slug ?? slugify(options.district);
      features = features.filter((f) => f.properties.districtSlug === targetSlug);
    }
    return {
      type: 'FeatureCollection' as const,
      bbox: this.landmarksGeoJson.bbox,
      features,
    };
  }

  getDistrictStatistics(identifier: string): DistrictStatisticsComparison | undefined {
    const district = this.findDistrict(identifier);
    if (!district) return undefined;

    const maxAreaKm2 = this.statistics.largest.luasKm2;
    const averageAreaKm2 = this.statistics.averageAreaKm2;
    const medianRank = this.statistics.medianRank;
    const total = this.statistics.districtCount;
    const zoneTotal = this.zoneAreaMap.get(district.zona) ?? this.statistics.totalAreaKm2;

    const areaDeltaVsAverageKm2 = Number((district.luasKm2 - averageAreaKm2).toFixed(2));
    const areaDeltaVsAveragePercent = Number(
      (((district.luasKm2 - averageAreaKm2) / averageAreaKm2) * 100).toFixed(2),
    );

    return {
      district,
      maxAreaKm2,
      averageAreaKm2,
      medianRank,
      areaPercentOfMax: Number(((district.luasKm2 / maxAreaKm2) * 100).toFixed(2)),
      averageMarkerPercent: Number(((averageAreaKm2 / maxAreaKm2) * 100).toFixed(2)),
      areaDeltaVsAverageKm2,
      areaDeltaVsAveragePercent,
      rankProgressPercent: Number((((total + 1 - district.rank) / total) * 100).toFixed(2)),
      medianMarkerPercent: 50,
      zoneSharePercent: Number(((district.luasKm2 / zoneTotal) * 100).toFixed(2)),
      regencySharePercent: Number(
        ((district.luasKm2 / this.statistics.totalAreaKm2) * 100).toFixed(2),
      ),
      inTop10: district.rank <= 10,
    };
  }
}
