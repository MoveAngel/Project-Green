/**
 * Hex mirrors of the §3.1 data-visualisation and map tokens. Leaflet and Recharts write SVG
 * presentation attributes, which cannot read CSS channel variables, so the values are duplicated
 * here once. `scripts/check-contrast.mjs` guards the CSS side.
 */
import type { BogorZone } from '@/api/types';

export const ZONE_HEX: Record<BogorZone, string> = {
  Barat: '#2A7F9E',
  Timur: '#B8721A',
  Selatan: '#5B8C3A',
  Tengah: '#A5483A',
  Utara: '#7A808A',
};

/** Tailwind background class per zone (for 8px swatches). Static strings so the JIT sees them. */
export const ZONE_BG: Record<BogorZone, string> = {
  Barat: 'bg-zone-barat',
  Timur: 'bg-zone-timur',
  Selatan: 'bg-zone-selatan',
  Tengah: 'bg-zone-tengah',
  Utara: 'bg-zone-utara',
};

export const SEQ_HEX = ['#E9EFD9', '#C3D9A6', '#86B87F', '#3F8A5E', '#1E5E42'] as const;
export const SEQ_BG = ['bg-seq-1', 'bg-seq-2', 'bg-seq-3', 'bg-seq-4', 'bg-seq-5'] as const;

/** Fixed choropleth breaks in km² (§3.1): <40, 40–<75, 75–<110, 110–<150, ≥150 */
export const AREA_BREAKS = [40, 75, 110, 150] as const;

export function areaClass(km2: number): 0 | 1 | 2 | 3 | 4 {
  if (km2 < 40) return 0;
  if (km2 < 75) return 1;
  if (km2 < 110) return 2;
  if (km2 < 150) return 3;
  return 4;
}

export const CHART = {
  accent: '#1F6B45',
  neutral: '#B9B2A4',
  grid: '#E4DFD3',
  ink1: '#1F1B16',
  ink2: '#5E554A',
  ink3: '#6F665A',
  surface: '#FDFBF7',
} as const;
