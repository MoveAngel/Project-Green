import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { MultiPolygon, Polygon, Position } from 'geojson';
import {
  BOGOR_ZONES,
  legacyEncPropertiesSchema,
  legacyKabPropertiesSchema,
  legacyKecPropertiesSchema,
  slugify,
  type AdministrativeBoundaryCollection,
  type BasemapCatalogResponse,
  type BogorZone,
  type DataAttributionEntry,
  type DistrictFeatureCollection,
  type DistrictGeoJsonFeature,
  type DistrictIconCategory,
  type DistrictMetadata,
  type DistrictSilhouetteMapResponse,
  type EnclaveGeoJsonFeature,
  type KabupatenGeoJsonFeature,
  type LandmarkFeatureCollection,
  type LandmarkGeoJsonFeature,
  type LivePoiGeoJsonFeature,
  type RegencyMeta,
  type RegencyStatisticsSummary,
  type ZoneStatistic,
} from '@gis-bogor/shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../..');
const LEGACY_DATA_PATH = path.join(REPO_ROOT, 'webgis/assets/data.js');
const BACKEND_DATA_DIR = path.join(REPO_ROOT, 'dev/backend/data');
const HAS_DEV_FRONTEND = fs.existsSync(path.join(REPO_ROOT, 'dev/frontend/package.json'));
const HAS_LEGACY_ROOT_FRONTEND =
  !HAS_DEV_FRONTEND && fs.existsSync(path.join(REPO_ROOT, 'frontend/package.json'));
const FRONTEND_FALLBACK_DIR = path.join(
  REPO_ROOT,
  HAS_LEGACY_ROOT_FRONTEND ? 'frontend/public/data' : 'dev/frontend/public/data',
);

const FEATURED_DISTRICTS = [
  'Cibinong',
  'Babakan Madang',
  'Cisarua',
  'Dramaga',
  'Jonggol',
  'Pamijahan',
] as const;

const ICON_CATEGORY_BY_DISTRICT: Record<string, DistrictIconCategory> = {
  Cibinong: 'government',
  Jasinga: 'government',
  'Gunung Putri': 'industry',
  Citeureup: 'industry',
  'Gunung Sindur': 'industry',
  Ciomas: 'industry',
  Sukaraja: 'transit',
  'Bojong Gede': 'transit',
  'Parung Panjang': 'transit',
  Cibungbulang: 'transit',
  Ciawi: 'transit',
  Kemang: 'transit',
  Sukamakmur: 'mountain',
  Sukajaya: 'mountain',
  Pamijahan: 'mountain',
  Klapanunggal: 'mountain',
  Ciampea: 'mountain',
  Cisarua: 'nature',
  Jonggol: 'nature',
  Tanjungsari: 'nature',
  Tajurhalang: 'nature',
  Caringin: 'nature',
  Tenjolaya: 'nature',
  Ciseeng: 'nature',
  Cariu: 'agriculture',
  'Ranca Bungur': 'agriculture',
  Cileungsi: 'agriculture',
  Cijeruk: 'agriculture',
  Leuwisadeng: 'agriculture',
  Cigudeg: 'agriculture',
  'Babakan Madang': 'urban-tourism',
  Megamendung: 'urban-tourism',
  Cigombong: 'urban-tourism',
  Tenjo: 'urban-tourism',
  Tamansari: 'urban-tourism',
  Rumpin: 'mining',
  Nanggung: 'mining',
  Dramaga: 'education-health',
  Leuwiliang: 'education-health',
  Parung: 'commerce',
};

interface ValidationReport {
  ringsChecked: number;
  ringsClosedFixed: number;
  ringsRewoundRfc7946: number;
  verticesValidated: number;
}

/** Signed shoelace area: > 0 means counter-clockwise (RFC 7946 exterior ring) */
function signedRingArea(ring: Position[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const p1 = ring[i]!;
    const p2 = ring[i + 1]!;
    sum += (p2[0]! - p1[0]!) * (p2[1]! + p1[1]!);
  }
  // Standard shoelace gives negative for CCW in x-right y-up when using (x2-x1)*(y2+y1),
  // so negate to return positive for CCW and negative for CW.
  return -sum / 2;
}

function validateAndNormalizeRing(
  ring: Position[],
  isExterior: boolean,
  report: ValidationReport,
): Position[] {
  report.ringsChecked++;
  if (ring.length < 4) {
    throw new Error(`Invalid GeoJSON ring with only ${ring.length} positions`);
  }

  const normalized: Position[] = ring.map((pos) => {
    const lng = pos[0];
    const lat = pos[1];
    if (
      typeof lng !== 'number' ||
      typeof lat !== 'number' ||
      Number.isNaN(lng) ||
      Number.isNaN(lat)
    ) {
      throw new Error(`Invalid coordinate pair: ${JSON.stringify(pos)}`);
    }
    // Enforce WGS84 [longitude, latitude] order for Kabupaten Bogor bounds
    if (lng < 105.5 || lng > 108.0 || lat < -7.5 || lat > -5.5) {
      throw new Error(
        `Coordinate out of expected Kabupaten Bogor EPSG:4326 [lng, lat] range: [${lng}, ${lat}]`,
      );
    }
    report.verticesValidated++;
    return [Number(lng.toFixed(5)), Number(lat.toFixed(5))];
  });

  const first = normalized[0]!;
  const last = normalized[normalized.length - 1]!;
  if (first[0] !== last[0] || first[1] !== last[1]) {
    normalized.push([first[0]!, first[1]!]);
    report.ringsClosedFixed++;
  }

  const area = signedRingArea(normalized);
  const shouldBeCcw = isExterior;
  const isCcw = area > 0;
  if ((shouldBeCcw && !isCcw) || (!shouldBeCcw && isCcw)) {
    normalized.reverse();
    report.ringsRewoundRfc7946++;
  }

  return normalized;
}

function normalizePolygonCoords(
  coords: Position[][],
  report: ValidationReport,
): Position[][] {
  return coords.map((ring, idx) => validateAndNormalizeRing(ring, idx === 0, report));
}

function normalizeMultiPolygonCoords(
  coords: Position[][][],
  report: ValidationReport,
): Position[][][] {
  return coords.map((poly) => normalizePolygonCoords(poly, report));
}

function computeBBox(geometry: Polygon | MultiPolygon): [number, number, number, number] {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const visit = (pos: Position) => {
    const lng = pos[0]!;
    const lat = pos[1]!;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  };

  if (geometry.type === 'Polygon') {
    for (const ring of geometry.coordinates) {
      for (const pos of ring) visit(pos);
    }
  } else {
    for (const poly of geometry.coordinates) {
      for (const ring of poly) {
        for (const pos of ring) visit(pos);
      }
    }
  }

  return [
    Number(minLng.toFixed(5)),
    Number(minLat.toFixed(5)),
    Number(maxLng.toFixed(5)),
    Number(maxLat.toFixed(5)),
  ];
}

function mergeBBoxes(
  bboxes: Array<[number, number, number, number]>,
): [number, number, number, number] {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (const [a, b, c, d] of bboxes) {
    if (a < minLng) minLng = a;
    if (b < minLat) minLat = b;
    if (c > maxLng) maxLng = c;
    if (d > maxLat) maxLat = d;
  }
  return [minLng, minLat, maxLng, maxLat];
}

type Pt2D = [number, number];

function perpDistance(pt: Pt2D, start: Pt2D, end: Pt2D): number {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return Math.hypot(pt[0] - start[0], pt[1] - start[1]);
  }
  const t = Math.max(0, Math.min(1, ((pt[0] - start[0]) * dx + (pt[1] - start[1]) * dy) / lenSq));
  const projX = start[0] + t * dx;
  const projY = start[1] + t * dy;
  return Math.hypot(pt[0] - projX, pt[1] - projY);
}

/** Standard recursive Douglas-Peucker polyline simplification */
function douglasPeucker(points: Pt2D[], epsilon: number): Pt2D[] {
  if (points.length <= 2) return points;
  const start = points[0]!;
  const end = points[points.length - 1]!;

  let maxDist = -1;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const dist = perpDistance(points[i]!, start, end);
    if (dist > maxDist) {
      maxDist = dist;
      index = i;
    }
  }

  if (maxDist > epsilon) {
    const left = douglasPeucker(points.slice(0, index + 1), epsilon);
    const right = douglasPeucker(points.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [start, end];
}

/** Simplify a closed ring by splitting at the two farthest vertices first */
function simplifyClosedRing(ring: Pt2D[], epsilon: number): Pt2D[] {
  // Drop closing duplicate point before splitting
  const open =
    ring.length > 1 &&
    ring[0]![0] === ring[ring.length - 1]![0] &&
    ring[0]![1] === ring[ring.length - 1]![1]
      ? ring.slice(0, -1)
      : ring;

  if (open.length <= 4) return open;

  // Find vertex farthest from open[0] to preserve closed-loop symmetry
  let farIdx = Math.floor(open.length / 2);
  let farDist = -1;
  const p0 = open[0]!;
  for (let i = 1; i < open.length; i++) {
    const d = Math.hypot(open[i]![0] - p0[0], open[i]![1] - p0[1]);
    if (d > farDist) {
      farDist = d;
      farIdx = i;
    }
  }

  const firstHalf = douglasPeucker(open.slice(0, farIdx + 1), epsilon);
  const secondHalf = douglasPeucker([...open.slice(farIdx), open[0]!], epsilon);
  const combined = [...firstHalf.slice(0, -1), ...secondHalf.slice(0, -1)];
  return combined.length >= 3 ? combined : open.slice(0, 4);
}

/**
 * Precompute a clean SVG path (`d`) normalized to a `0 0 40 40` viewBox with uniform
 * aspect-ratio padding (`2px` inner margin) and ~40–80 points via Douglas-Peucker.
 * Addresses DESIGN_SYSTEM.md §8.2 & §16-Q1.
 */
function buildDistrictSilhouettePath(
  geometry: MultiPolygon,
  bbox: [number, number, number, number],
): { path: string; pointCount: number } {
  const VIEWBOX = 40;
  const PADDING = 2;
  const INNER = VIEWBOX - PADDING * 2; // 36px usable box

  const [minLng, minLat, maxLng, maxLat] = bbox;
  const midLatRad = (((minLat + maxLat) / 2) * Math.PI) / 180;
  const cosLat = Math.cos(midLatRad);

  const widthDeg = Math.max(1e-6, (maxLng - minLng) * cosLat);
  const heightDeg = Math.max(1e-6, maxLat - minLat);
  const scale = INNER / Math.max(widthDeg, heightDeg);

  const renderedW = widthDeg * scale;
  const renderedH = heightDeg * scale;
  const offsetX = PADDING + (INNER - renderedW) / 2;
  const offsetY = PADDING + (INNER - renderedH) / 2;

  const project = (pos: Position): Pt2D => [
    offsetX + (pos[0]! - minLng) * cosLat * scale,
    offsetY + (maxLat - pos[1]!) * scale,
  ];

  // Keep exterior rings of significant polygons (>= 0.5% of max polygon area)
  const polyWithArea = geometry.coordinates.map((poly) => {
    const ext = poly[0]!;
    return { ext, area: Math.abs(signedRingArea(ext)) };
  });
  const maxPolyArea = Math.max(...polyWithArea.map((p) => p.area));
  const significantRings = polyWithArea
    .filter((p) => p.area >= maxPolyArea * 0.005)
    .map((p) => p.ext.map(project));

  // Binary search Douglas-Peucker epsilon (in viewBox px) targeting 40..80 total points
  const TARGET_MIN = 40;
  const TARGET_MAX = 80;
  const TARGET_IDEAL = 58;

  let lo = 0.02;
  let hi = 3.5;
  let bestRings = significantRings.map((r) => simplifyClosedRing(r, 0.35));
  let bestCount = bestRings.reduce((sum, r) => sum + r.length, 0);

  for (let iter = 0; iter < 24; iter++) {
    const mid = (lo + hi) / 2;
    const candidate = significantRings.map((r) => simplifyClosedRing(r, mid));
    const count = candidate.reduce((sum, r) => sum + r.length, 0);

    const bestInRange = bestCount >= TARGET_MIN && bestCount <= TARGET_MAX;
    const candInRange = count >= TARGET_MIN && count <= TARGET_MAX;

    if (
      (candInRange && !bestInRange) ||
      (candInRange === bestInRange && Math.abs(count - TARGET_IDEAL) < Math.abs(bestCount - TARGET_IDEAL))
    ) {
      bestRings = candidate;
      bestCount = count;
    }

    if (count > TARGET_MAX) {
      lo = mid; // need stronger simplification
    } else if (count < TARGET_MIN) {
      hi = mid; // need finer detail
    } else if (count > TARGET_IDEAL) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const fmt = (n: number) => Number(Math.max(0, Math.min(VIEWBOX, n)).toFixed(1));
  const d = bestRings
    .map((ring) => {
      const cmds = ring.map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${fmt(pt[0])} ${fmt(pt[1])}`);
      return `${cmds.join('')}Z`;
    })
    .join(' ');

  return { path: d, pointCount: bestCount };
}

function buildCuratedLandmarks(
  districtByName: Map<string, DistrictMetadata>,
): LandmarkFeatureCollection {
  const specs: Array<{
    id: string;
    name: string;
    category: LandmarkGeoJsonFeature['properties']['category'];
    districtName: string;
    lng: number;
    lat: number;
    featured: boolean;
    imageUrl?: string;
    elevationApproxM: number;
    description: string;
    tags: string[];
  }> = [
    {
      id: 'lm-pakansari',
      name: 'Stadion Pakansari',
      category: 'stadium-civic',
      districtName: 'Cibinong',
      lng: 106.8336,
      lat: -6.4949,
      featured: true,
      imageUrl: '/images/pakansari.jpg',
      elevationApproxM: 138,
      description:
        'Stadion olahraga bertaraf internasional dan ruang publik utama di jantung pusat pemerintahan Cibinong, Kabupaten Bogor.',
      tags: ['Stadion', 'Olahraga', 'Ikon Cibinong', 'Ruang Publik'],
    },
    {
      id: 'lm-sentul-city',
      name: 'Kawasan Sentul City & Sirkuit Sentul',
      category: 'urban-resort',
      districtName: 'Babakan Madang',
      lng: 106.8548,
      lat: -6.5644,
      featured: true,
      imageUrl: '/images/sentul.jpg',
      elevationApproxM: 285,
      description:
        'Kawasan kota mandiri terpadu di perbukitan Babakan Madang yang memiliki Sirkuit Internasional Sentul, taman rekreasi, dan akses wisata Gunung Pancar.',
      tags: ['Sentul City', 'Sirkuit Internasional', 'Kota Mandiri', 'Wisata'],
    },
    {
      id: 'lm-puncak-gunung-mas',
      name: 'Kawasan Wisata Puncak & Agrowisata Gunung Mas',
      category: 'tourism-nature',
      districtName: 'Cisarua',
      lng: 106.9565,
      lat: -6.7014,
      featured: true,
      imageUrl: '/images/puncak.jpg',
      elevationApproxM: 1120,
      description:
        'Koridor dataran tinggi Puncak dengan hamparan perkebunan teh Gunung Mas, udara pegunungan sejuk, dan akses menuju Telaga Warna.',
      tags: ['Puncak', 'Kebun Teh', 'Dataran Tinggi', 'Agrowisata'],
    },
    {
      id: 'lm-taman-safari',
      name: 'Taman Safari Indonesia Bogor',
      category: 'conservation',
      districtName: 'Cisarua',
      lng: 106.9504,
      lat: -6.7153,
      featured: true,
      elevationApproxM: 1045,
      description:
        'Lembaga konservasi satwa kelas dunia di lereng Gunung Gede Pangrango, destinasi wisata edukasi utama Bogor Selatan.',
      tags: ['Konservasi', 'Satwa', 'Puncak', 'Wisata Keluarga'],
    },
    {
      id: 'lm-masjid-baitul-faizin',
      name: 'Masjid Agung Baitul Faizin & Kompleks Pemkab Bogor',
      category: 'heritage-culture',
      districtName: 'Cibinong',
      lng: 106.8295,
      lat: -6.4805,
      featured: false,
      elevationApproxM: 132,
      description:
        'Pusat pemerintahan Kabupaten Bogor dan masjid agung kebanggaan masyarakat di jalur Tegar Beriman, Cibinong.',
      tags: ['Pemerintahan', 'Masjid Agung', 'Tegar Beriman'],
    },
    {
      id: 'lm-situ-cikaret',
      name: 'Situ Cikaret',
      category: 'tourism-nature',
      districtName: 'Cibinong',
      lng: 106.8473,
      lat: -6.4694,
      featured: false,
      elevationApproxM: 125,
      description:
        'Danau resapan dan ruang terbuka hijau rekreasi warga di tengah kawasan perkotaan Cibinong.',
      tags: ['Situ', 'Ruang Terbuka Hijau', 'Rekreasi'],
    },
    {
      id: 'lm-gunung-pancar',
      name: 'Taman Wisata Alam Gunung Pancar',
      category: 'tourism-nature',
      districtName: 'Babakan Madang',
      lng: 106.9016,
      lat: -6.5809,
      featured: false,
      elevationApproxM: 520,
      description:
        'Hutan pinus, pemandian air panas alami, dan area berkemah favorit di timur kawasan Sentul.',
      tags: ['Hutan Pinus', 'Air Panas', 'Bumi Perkemahan'],
    },
    {
      id: 'lm-ipb-dramaga',
      name: 'Kampus IPB University Dramaga',
      category: 'education',
      districtName: 'Dramaga',
      lng: 106.7263,
      lat: -6.5594,
      featured: true,
      elevationApproxM: 195,
      description:
        'Kampus utama Institut Pertanian Bogor yang menjadi pusat riset pertanian tropika, inovasi pangan, dan ekosistem akademik Bogor Barat.',
      tags: ['Universitas', 'Riset Pertanian', 'Pendidikan'],
    },
    {
      id: 'lm-mekarsari',
      name: 'Taman Buah Mekarsari',
      category: 'tourism-nature',
      districtName: 'Cileungsi',
      lng: 106.9852,
      lat: -6.4125,
      featured: true,
      elevationApproxM: 76,
      description:
        'Salah satu pusat pelestarian keanekaragaman hayati buah-buahan tropika terbesar di dunia sekaligus destinasi agrowisata Bogor Timur.',
      tags: ['Agrowisata', 'Buah Tropika', 'Bogor Timur'],
    },
    {
      id: 'lm-kawah-ratu-tnghs',
      name: 'Gerbang TNGHS & Wisata Gunung Bunder',
      category: 'conservation',
      districtName: 'Pamijahan',
      lng: 106.6788,
      lat: -6.6979,
      featured: false,
      elevationApproxM: 940,
      description:
        'Pintu gerbang Taman Nasional Gunung Halimun Salak menuju Kawah Ratu, Curug Cikuluwung, dan wisata alam lereng Gunung Salak.',
      tags: ['TNGHS', 'Kawah Ratu', 'Air Terjun', 'Gunung Salak'],
    },
    {
      id: 'lm-puncak-dua-sukamakmur',
      name: 'Jalur Wisata Puncak Dua & Curug Ciherang',
      category: 'tourism-nature',
      districtName: 'Sukamakmur',
      lng: 107.0014,
      lat: -6.6425,
      featured: false,
      elevationApproxM: 980,
      description:
        'Koridor wisata pegunungan di kecamatan terluas Kabupaten Bogor dengan air terjun bertingkat dan panorama lembah.',
      tags: ['Puncak Dua', 'Curug Ciherang', 'Kecamatan Terluas'],
    },
    {
      id: 'lm-penangkaran-rusa-jonggol',
      name: 'Alun-alun Jonggol & Penangkaran Rusa Cariu-Jonggol',
      category: 'conservation',
      districtName: 'Jonggol',
      lng: 107.0604,
      lat: -6.4622,
      featured: false,
      elevationApproxM: 112,
      description:
        'Titik pusat pengembangan Bogor Timur dengan kawasan alun-alun dan akses wisata penangkaran rusa.',
      tags: ['Bogor Timur', 'Alun-alun', 'Agrowisata'],
    },
    {
      id: 'lm-pura-jagatkartta',
      name: 'Pura Parahyangan Agung Jagatkartta',
      category: 'heritage-culture',
      districtName: 'Tamansari',
      lng: 106.7377,
      lat: -6.6701,
      featured: false,
      elevationApproxM: 710,
      description:
        'Pura Hindu terbesar di Jawa Barat yang berdiri khidmat di kaki Gunung Salak dekat kawasan wisata Curug Nangka.',
      tags: ['Budaya', 'Gunung Salak', 'Curug Nangka'],
    },
    {
      id: 'lm-rsud-leuwiliang',
      name: 'RSUD Leuwiliang & Pasar Induk Bogor Barat',
      category: 'health-public',
      districtName: 'Leuwiliang',
      lng: 106.6316,
      lat: -6.5712,
      featured: false,
      elevationApproxM: 182,
      description:
        'Simpul layanan kesehatan rujukan dan pusat distribusi perekonomian masyarakat wilayah Bogor Barat.',
      tags: ['RSUD', 'Layanan Publik', 'Pusat Ekonomi Barat'],
    },
    {
      id: 'lm-gunung-kapur-ciampea',
      name: 'Tebing Karst Gunung Kapur Ciampea',
      category: 'tourism-nature',
      districtName: 'Ciampea',
      lng: 106.6939,
      lat: -6.5579,
      featured: false,
      elevationApproxM: 340,
      description:
        'Formasi batuan kapur ikonik untuk wisata panjat tebing dan panorama lanskap Bogor Barat.',
      tags: ['Panjat Tebing', 'Karst', 'Geowisata'],
    },
  ];

  const features: LandmarkGeoJsonFeature[] = specs.map((item) => {
    const district = districtByName.get(item.districtName);
    if (!district) {
      throw new Error(`Landmark "${item.name}" references unknown district "${item.districtName}"`);
    }
    return {
      type: 'Feature',
      id: item.id,
      geometry: {
        type: 'Point',
        coordinates: [item.lng, item.lat],
      },
      properties: {
        id: item.id,
        slug: slugify(item.name),
        name: item.name,
        category: item.category,
        districtKode: district.kode,
        districtSlug: district.slug,
        districtName: district.nama,
        zona: district.zona,
        featured: item.featured,
        ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
        elevationApproxM: item.elevationApproxM,
        description: item.description,
        tags: item.tags,
      },
    };
  });

  const bboxes: Array<[number, number, number, number]> = features.map((f) => {
    const [lng, lat] = f.geometry.coordinates;
    return [lng!, lat!, lng!, lat!];
  });

  return {
    type: 'FeatureCollection',
    bbox: mergeBBoxes(bboxes),
    features,
  };
}

function buildBasemapCatalog(): BasemapCatalogResponse {
  return {
    defaultBasemapId: 'esri-imagery',
    basemaps: [
      {
        id: 'esri-imagery',
        legacyAlias: 'sat',
        name: 'Citra Satelit (Esri World Imagery)',
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        attribution: 'Tiles © Esri — Maxar, Earthstar Geographics, GIS User Community',
        maxZoom: 18,
        theme: 'dark',
        default: true,
      },
      {
        id: 'osm-standard',
        legacyAlias: 'osm',
        name: 'OpenStreetMap Standard',
        url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19,
        theme: 'light',
      },
      {
        id: 'carto-positron',
        name: 'CartoDB Positron (Atlas Minimalis)',
        url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',
        subdomains: ['a', 'b', 'c', 'd'],
        attribution: '© OpenStreetMap contributors © CARTO',
        maxZoom: 20,
        theme: 'light',
      },
      {
        id: 'carto-dark',
        name: 'CartoDB Dark Matter',
        url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
        subdomains: ['a', 'b', 'c', 'd'],
        attribution: '© OpenStreetMap contributors © CARTO',
        maxZoom: 20,
        theme: 'dark',
      },
      {
        id: 'esri-topo',
        legacyAlias: 'topo',
        name: 'Topografi (Esri World Topo)',
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
        attribution: 'Tiles © Esri — HERE, Garmin, Intermap, USGS, METI/NASA',
        maxZoom: 18,
        theme: 'light',
      },
    ],
  };
}

function buildFallbackLivePois(landmarks: LandmarkFeatureCollection): LivePoiGeoJsonFeature[] {
  const areaForDistrict = (slug: string): 'cibinong' | 'sentul' | 'puncak' | 'other' => {
    if (slug === 'cibinong') return 'cibinong';
    if (slug === 'babakan-madang') return 'sentul';
    if (slug === 'cisarua' || slug === 'megamendung') return 'puncak';
    return 'other';
  };

  return landmarks.features.map((lm) => ({
    type: 'Feature',
    id: `fallback-${lm.properties.id}`,
    geometry: lm.geometry,
    properties: {
      id: `fallback-${lm.properties.id}`,
      name: lm.properties.name,
      category: lm.properties.category,
      subcategory: lm.properties.tags[0] ?? 'Landmark',
      area: areaForDistrict(lm.properties.districtSlug),
      source: 'local-fallback',
      address: `Kecamatan ${lm.properties.districtName}, Kabupaten Bogor`,
      tags: {
        district: lm.properties.districtName,
        zona: lm.properties.zona,
      },
    },
  }));
}

function writeJson(filePath: string, data: unknown, pretty = false): number {
  const content = pretty ? JSON.stringify(data, null, 2) + '\n' : JSON.stringify(data);
  fs.writeFileSync(filePath, content, 'utf8');
  return Buffer.byteLength(content, 'utf8');
}

function main() {
  if (!fs.existsSync(LEGACY_DATA_PATH)) {
    throw new Error(`Legacy dataset not found at: ${LEGACY_DATA_PATH}`);
  }

  const raw = fs.readFileSync(LEGACY_DATA_PATH, 'utf8');
  const jsonText = raw.replace(/^\s*window\.GEO\s*=\s*/, '').replace(/;\s*$/, '');
  const parsed = JSON.parse(jsonText) as {
    type: string;
    features: Array<{
      type: string;
      properties: Record<string, unknown>;
      geometry: Polygon | MultiPolygon;
    }>;
  };

  if (parsed.type !== 'FeatureCollection' || !Array.isArray(parsed.features)) {
    throw new Error('Legacy data.js is not a valid GeoJSON FeatureCollection');
  }

  const report: ValidationReport = {
    ringsChecked: 0,
    ringsClosedFixed: 0,
    ringsRewoundRfc7946: 0,
    verticesValidated: 0,
  };

  const rawKecs: Array<{
    props: ReturnType<typeof legacyKecPropertiesSchema.parse>;
    geometry: MultiPolygon;
    bbox: [number, number, number, number];
  }> = [];
  let kabFeature: KabupatenGeoJsonFeature | null = null;
  let encFeature: EnclaveGeoJsonFeature | null = null;

  for (const feature of parsed.features) {
    const featureType = feature.properties?.type;
    if (featureType === 'kec') {
      const props = legacyKecPropertiesSchema.parse(feature.properties);
      if (feature.geometry.type !== 'MultiPolygon') {
        throw new Error(`Expected MultiPolygon for kecamatan ${props.nama}`);
      }
      const normGeometry: MultiPolygon = {
        type: 'MultiPolygon',
        coordinates: normalizeMultiPolygonCoords(feature.geometry.coordinates, report),
      };
      rawKecs.push({
        props,
        geometry: normGeometry,
        bbox: computeBBox(normGeometry),
      });
    } else if (featureType === 'kab') {
      const props = legacyKabPropertiesSchema.parse(feature.properties);
      if (feature.geometry.type !== 'MultiPolygon') {
        throw new Error('Expected MultiPolygon for Kabupaten Bogor boundary');
      }
      const normGeometry: MultiPolygon = {
        type: 'MultiPolygon',
        coordinates: normalizeMultiPolygonCoords(feature.geometry.coordinates, report),
      };
      kabFeature = {
        type: 'Feature',
        id: '32.01',
        bbox: computeBBox(normGeometry),
        properties: {
          featureType: 'kab',
          nama: props.nama,
          kode: '32.01',
          luasKm2: 0, // populated after district sum
        },
        geometry: normGeometry,
      };
    } else if (featureType === 'enc') {
      const props = legacyEncPropertiesSchema.parse(feature.properties);
      if (feature.geometry.type !== 'Polygon') {
        throw new Error('Expected Polygon for Kota Bogor enclave');
      }
      const normGeometry: Polygon = {
        type: 'Polygon',
        coordinates: normalizePolygonCoords(feature.geometry.coordinates, report),
      };
      encFeature = {
        type: 'Feature',
        id: '32.71',
        bbox: computeBBox(normGeometry),
        properties: {
          featureType: 'enc',
          nama: props.nama,
          kode: '32.71',
          centroid: { lat: props.lat, lng: props.lng },
        },
        geometry: normGeometry,
      };
    } else {
      throw new Error(`Unexpected feature type in legacy dataset: ${String(featureType)}`);
    }
  }

  if (rawKecs.length !== 40) {
    throw new Error(`Expected 40 kecamatan features, found ${rawKecs.length}`);
  }
  if (!kabFeature) throw new Error('Missing Kabupaten Bogor (kab) boundary feature');
  if (!encFeature) throw new Error('Missing Kota Bogor (enc) enclave feature');

  // Compute exact descending area ranks (1 = largest)
  const sortedByArea = [...rawKecs].sort((a, b) => b.props.luas - a.props.luas);
  const rankByKode = new Map<string, number>();
  sortedByArea.forEach((entry, idx) => rankByKode.set(entry.props.kode, idx + 1));

  const totalAreaKm2 = Number(
    rawKecs.reduce((sum, item) => sum + item.props.luas, 0).toFixed(2),
  );
  const averageAreaKm2 = Number((totalAreaKm2 / rawKecs.length).toFixed(4));
  const medianRank = (rawKecs.length + 1) / 2;
  kabFeature.properties.luasKm2 = totalAreaKm2;

  let minSilhouettePts = Infinity;
  let maxSilhouettePts = 0;

  // Build normalized district features & lightweight metadata sorted by Kemendagri code
  const kecFeatures: DistrictGeoJsonFeature[] = rawKecs
    .map(({ props, geometry, bbox }) => {
      const slug = slugify(props.nama);
      const rank = rankByKode.get(props.kode)!;
      const iconCategory = ICON_CATEGORY_BY_DISTRICT[props.nama] ?? 'nature';
      const isFeatured = (FEATURED_DISTRICTS as readonly string[]).includes(props.nama);
      const silhouette = buildDistrictSilhouettePath(geometry, bbox);
      minSilhouettePts = Math.min(minSilhouettePts, silhouette.pointCount);
      maxSilhouettePts = Math.max(maxSilhouettePts, silhouette.pointCount);

      const metadata: DistrictMetadata = {
        kode: props.kode,
        slug,
        nama: props.nama,
        luasKm2: props.luas,
        rank,
        zona: props.zona,
        centroid: {
          lat: props.lat,
          lng: props.lng,
        },
        bbox,
        iconCategory,
        silhouettePath: silhouette.path,
        legacyEmoji: props.ikon,
        isFeatured,
        landmarks: props.ciri.map((name, idx) => ({
          id: `${slug}-lm-${idx + 1}`,
          name: name.trim(),
          districtSlug: slug,
        })),
        profileSummary: props.info.trim(),
      };

      return {
        type: 'Feature' as const,
        id: props.kode,
        bbox,
        properties: {
          featureType: 'kec' as const,
          ...metadata,
        },
        geometry,
      };
    })
    .sort((a, b) => a.properties.kode.localeCompare(b.properties.kode));

  const districtMetadataList: DistrictMetadata[] = kecFeatures.map((f) => {
    const { featureType: _unused, ...meta } = f.properties;
    return meta;
  });

  const silhouetteMap: DistrictSilhouetteMapResponse = {
    viewBox: '0 0 40 40',
    count: districtMetadataList.length,
    silhouettes: Object.fromEntries(
      districtMetadataList.map((d) => [d.slug, d.silhouettePath]),
    ),
  };

  const districtByName = new Map(districtMetadataList.map((d) => [d.nama, d]));

  const kecCollection: DistrictFeatureCollection = {
    type: 'FeatureCollection',
    bbox: mergeBBoxes(kecFeatures.map((f) => f.bbox)),
    features: kecFeatures,
  };

  const allBoundariesCollection: AdministrativeBoundaryCollection = {
    type: 'FeatureCollection',
    bbox: mergeBBoxes([kabFeature.bbox, encFeature.bbox, kecCollection.bbox]),
    features: [kabFeature, encFeature, ...kecFeatures],
  };

  // Precompute statistics summary
  const byAreaDesc = [...districtMetadataList].sort((a, b) => b.luasKm2 - a.luasKm2);
  const toRankItem = (d: DistrictMetadata) => ({
    kode: d.kode,
    slug: d.slug,
    nama: d.nama,
    luasKm2: d.luasKm2,
    zona: d.zona,
    rank: d.rank,
  });

  const zoneBreakdown: ZoneStatistic[] = BOGOR_ZONES.map((zona: BogorZone) => {
    const matching = districtMetadataList.filter((d) => d.zona === zona);
    const zonaArea = Number(matching.reduce((s, d) => s + d.luasKm2, 0).toFixed(2));
    return {
      zona,
      label: `Bogor ${zona}`,
      districtCount: matching.length,
      totalAreaKm2: zonaArea,
      sharePercent: Number(((zonaArea / totalAreaKm2) * 100).toFixed(2)),
    };
  });

  const statisticsSummary: RegencyStatisticsSummary = {
    districtCount: districtMetadataList.length,
    totalAreaKm2,
    averageAreaKm2,
    medianRank,
    largest: toRankItem(byAreaDesc[0]!),
    smallest: toRankItem(byAreaDesc[byAreaDesc.length - 1]!),
    top10ByArea: byAreaDesc.slice(0, 10).map(toRankItem),
    bottom5ByArea: byAreaDesc.slice(-5).map(toRankItem),
    zoneBreakdown,
  };

  const basemaps = buildBasemapCatalog();
  const landmarks = buildCuratedLandmarks(districtByName);
  const fallbackPois = buildFallbackLivePois(landmarks);

  const attributions: DataAttributionEntry[] = [
    {
      id: 'boundaries',
      data: 'Batas wilayah kecamatan, kabupaten, dan enklave Kota Bogor',
      provider: 'SHP/GeoJSON Batas Administrasi Kabupaten Bogor',
      terms: 'Dataset spasial proyek (WGS84 / EPSG:4326); penyedia eksternal tidak tercatat pada sumber asli',
    },
    {
      id: 'esri-imagery',
      data: 'Citra satelit',
      provider: 'Esri World Imagery',
      terms: 'Tiles © Esri — Maxar, Earthstar Geographics, GIS User Community (ArcGIS Online Master License)',
      url: 'https://www.esri.com/en-us/legal/terms/full-master-agreement',
    },
    {
      id: 'esri-topo',
      data: 'Peta topografi',
      provider: 'Esri World Topo Map',
      terms: 'Tiles © Esri — HERE, Garmin, Intermap, USGS, METI/NASA',
      url: 'https://www.esri.com/en-us/legal/terms/full-master-agreement',
    },
    {
      id: 'osm',
      data: 'Peta jalan',
      provider: 'OpenStreetMap',
      terms: '© Kontributor OpenStreetMap, lisensi ODbL 1.0 (atribusi wajib)',
      url: 'https://www.openstreetmap.org/copyright',
    },
    {
      id: 'carto',
      data: 'Peta dasar minimalis (Positron & Dark Matter)',
      provider: 'CARTO / OpenStreetMap',
      terms: '© OpenStreetMap contributors © CARTO (CC BY 3.0 / ODbL)',
      url: 'https://carto.com/attributions',
    },
    {
      id: 'nominatim',
      data: 'Pencarian tempat (geocoding)',
      provider: 'Nominatim (OpenStreetMap)',
      terms: '© OpenStreetMap contributors (ODbL); dibatasi ke wilayah Bogor, header User-Agent wajib, di-cache 24 jam',
      url: 'https://operations.osmfoundation.org/policies/nominatim/',
    },
    {
      id: 'overpass',
      data: 'Titik fasilitas publik & wisata langsung (POI)',
      provider: 'Overpass API (OpenStreetMap)',
      terms: '© OpenStreetMap contributors (ODbL); batas wajar permintaan, di-cache 12 jam dengan fallback lokal',
      url: 'https://wiki.openstreetmap.org/wiki/Overpass_API',
    },
    {
      id: 'open-meteo',
      data: 'Ketinggian permukaan & cuaca terkini',
      provider: 'Open-Meteo',
      terms: 'Data cuaca & elevasi terbuka oleh Open-Meteo.com (CC BY 4.0, non-komersial, atribusi wajib); di-cache 15 menit (cuaca) / 24 jam (elevasi)',
      url: 'https://open-meteo.com/en/terms',
    },
    {
      id: 'population',
      data: 'Jumlah penduduk Kabupaten Bogor',
      provider: 'BPS Kabupaten Bogor, 2023',
      terms: 'Data statistik resmi publikasi BPS (5,9 juta jiwa)',
      url: 'https://bogorkab.bps.go.id/',
    },
  ];

  const regencyMeta: RegencyMeta = {
    name: 'Kabupaten Bogor',
    province: 'Jawa Barat',
    crs: 'EPSG:4326',
    districtCount: districtMetadataList.length,
    totalAreaKm2,
    averageAreaKm2,
    medianRank,
    population: {
      estimate: 5900000,
      label: '5,9 Juta',
      year: 2023,
      source: 'BPS Kabupaten Bogor',
    },
    bbox: allBoundariesCollection.bbox,
    defaultCenter: { lat: -6.55, lng: 106.8, zoom: 10 },
    featuredDistrictSlugs: FEATURED_DISTRICTS.map((n) => slugify(n)),
    developer: {
      name: 'Febrian Akbar Wicaksono',
      initials: 'FAW',
      npm: '231106040975',
      program: 'Program Studi Teknik Informatika',
      institution: 'Universitas Ibn Khaldun',
    },
    dataSources: {
      // Exact factual label per DESIGN_SYSTEM.md §16-Q2 (no provider recorded in legacy data.js)
      boundaries: 'SHP/GeoJSON Batas Administrasi Kabupaten Bogor',
      basemaps: basemaps.basemaps.map((b) => b.name),
      openGisProviders: [
        'OpenStreetMap Nominatim',
        'Overpass API (OpenStreetMap)',
        'Open-Meteo Forecast & Elevation API',
      ],
      attributions,
    },
  };

  // Write outputs to backend/data/ and frontend/public/data/
  fs.mkdirSync(BACKEND_DATA_DIR, { recursive: true });
  fs.mkdirSync(FRONTEND_FALLBACK_DIR, { recursive: true });

  const outputs: Array<{ dir: string; file: string; data: unknown; pretty: boolean }> = [
    // Backend canonical store
    { dir: BACKEND_DATA_DIR, file: 'boundaries.geojson', data: allBoundariesCollection, pretty: false },
    { dir: BACKEND_DATA_DIR, file: 'kecamatan.geojson', data: kecCollection, pretty: false },
    { dir: BACKEND_DATA_DIR, file: 'kabupaten.geojson', data: kabFeature, pretty: false },
    { dir: BACKEND_DATA_DIR, file: 'enclave-kota-bogor.geojson', data: encFeature, pretty: false },
    { dir: BACKEND_DATA_DIR, file: 'landmarks.geojson', data: landmarks, pretty: true },
    { dir: BACKEND_DATA_DIR, file: 'kecamatan-metadata.json', data: districtMetadataList, pretty: true },
    { dir: BACKEND_DATA_DIR, file: 'silhouettes.json', data: silhouetteMap, pretty: true },
    { dir: BACKEND_DATA_DIR, file: 'region-meta.json', data: regencyMeta, pretty: true },
    { dir: BACKEND_DATA_DIR, file: 'statistics.json', data: statisticsSummary, pretty: true },
    { dir: BACKEND_DATA_DIR, file: 'basemaps.json', data: basemaps, pretty: true },
    { dir: BACKEND_DATA_DIR, file: 'live-poi-fallback.json', data: fallbackPois, pretty: true },
    // Frontend static standalone fallback assets
    { dir: FRONTEND_FALLBACK_DIR, file: 'boundaries.geojson', data: allBoundariesCollection, pretty: false },
    { dir: FRONTEND_FALLBACK_DIR, file: 'kecamatan.geojson', data: kecCollection, pretty: false },
    { dir: FRONTEND_FALLBACK_DIR, file: 'kabupaten.geojson', data: kabFeature, pretty: false },
    { dir: FRONTEND_FALLBACK_DIR, file: 'enclave-kota-bogor.geojson', data: encFeature, pretty: false },
    { dir: FRONTEND_FALLBACK_DIR, file: 'landmarks.geojson', data: landmarks, pretty: false },
    { dir: FRONTEND_FALLBACK_DIR, file: 'regions.json', data: { data: districtMetadataList, total: districtMetadataList.length }, pretty: false },
    { dir: FRONTEND_FALLBACK_DIR, file: 'silhouettes.json', data: silhouetteMap, pretty: false },
    { dir: FRONTEND_FALLBACK_DIR, file: 'statistics.json', data: statisticsSummary, pretty: false },
    { dir: FRONTEND_FALLBACK_DIR, file: 'meta.json', data: regencyMeta, pretty: false },
    { dir: FRONTEND_FALLBACK_DIR, file: 'basemaps.json', data: basemaps, pretty: false },
    { dir: FRONTEND_FALLBACK_DIR, file: 'live-poi-fallback.json', data: fallbackPois, pretty: false },
  ];

  console.log('=== WebGIS Kabupaten Bogor ETL Extraction Summary ===');
  console.log(`Source: ${path.relative(REPO_ROOT, LEGACY_DATA_PATH)}`);
  console.log(
    `Features: ${kecFeatures.length} kecamatan, 1 kabupaten, 1 Kota Bogor enclave, ${landmarks.features.length} landmarks`,
  );
  console.log(
    `Silhouettes (0 0 40 40): 40 paths generated (Douglas-Peucker point range: ${minSilhouettePts}–${maxSilhouettePts} pts)`,
  );
  console.log(
    `RFC 7946 Validation: ${report.verticesValidated} vertices, ${report.ringsChecked} rings checked, ${report.ringsClosedFixed} unclosed fixed, ${report.ringsRewoundRfc7946} rings rewound to right-hand rule`,
  );
  console.log(
    `Aggregates: totalAreaKm2=${totalAreaKm2}, averageAreaKm2=${averageAreaKm2}, largest=${statisticsSummary.largest.nama}, smallest=${statisticsSummary.smallest.nama}`,
  );
  console.log('');

  for (const out of outputs) {
    const fullPath = path.join(out.dir, out.file);
    const bytes = writeJson(fullPath, out.data, out.pretty);
    console.log(`  [OK] ${path.relative(REPO_ROOT, fullPath)} (${(bytes / 1024).toFixed(1)} KB)`);
  }
}

main();
