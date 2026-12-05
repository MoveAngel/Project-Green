/**
 * Cartographic styling constants (DESIGN_SYSTEM.md §4), exported with exactly the specified values.
 * Hex, because Leaflet cannot read CSS channel variables.
 */
import type { PathOptions } from 'leaflet';
import type { BasemapKey } from '@/api/types';

export type BasemapTone = 'dark' | 'light';

export function basemapTone(key: BasemapKey): BasemapTone {
  return key === 'sat' ? 'dark' : 'light';
}

interface ToneStyles {
  kab: PathOptions;
  kec: PathOptions;
  kecHover: PathOptions;
  selectedCasing: PathOptions;
  selectedStroke: PathOptions;
  enc: PathOptions;
  choroplethFillOpacity: number;
  zoneFillOpacity: number;
}

export const MAP_STYLES: Record<BasemapTone, ToneStyles> = {
  dark: {
    kab: { color: '#F2D16B', weight: 2.5, opacity: 0.95, fill: false, interactive: false },
    kec: { color: '#FFFFFF', opacity: 0.7, weight: 1, fill: true, fillOpacity: 0 },
    kecHover: { color: '#FFFFFF', opacity: 1, weight: 2, fillColor: '#FFFFFF', fillOpacity: 0.14 },
    selectedCasing: { color: '#1F1B16', opacity: 0.55, weight: 5, fill: false, interactive: false },
    selectedStroke: { color: '#E0B040', opacity: 1, weight: 2.5, fill: true, fillColor: '#1F6B45', fillOpacity: 0.24, interactive: false },
    enc: { color: '#FFFFFF', opacity: 0.8, weight: 1.5, dashArray: '4 4', fill: true, fillColor: '#1F1B16', fillOpacity: 0.28, interactive: false },
    choroplethFillOpacity: 0.55,
    zoneFillOpacity: 0.5,
  },
  light: {
    kab: { color: '#1F6B45', weight: 2.5, opacity: 0.95, fill: false, interactive: false },
    kec: { color: '#1F6B45', opacity: 0.6, weight: 1, fill: true, fillOpacity: 0 },
    kecHover: { color: '#1F6B45', opacity: 1, weight: 2, fillColor: '#1F6B45', fillOpacity: 0.12 },
    selectedCasing: { color: '#FFFFFF', opacity: 0.9, weight: 5, fill: false, interactive: false },
    selectedStroke: { color: '#B8721A', opacity: 1, weight: 2.5, fill: true, fillColor: '#1F6B45', fillOpacity: 0.2, interactive: false },
    enc: { color: '#5E554A', opacity: 1, weight: 1.5, dashArray: '4 4', fill: true, fillColor: '#1F1B16', fillOpacity: 0.18, interactive: false },
    choroplethFillOpacity: 0.8,
    zoneFillOpacity: 0.65,
  },
};

/** Initial view and regency bounds (§4, §7.3). */
export const INITIAL_CENTER: [number, number] = [-6.55, 106.8];
export const INITIAL_ZOOM = 10;
export const REGENCY_BOUNDS: [[number, number], [number, number]] = [
  [-6.7885, 106.4012],
  [-6.3022, 107.2278],
];
export const LABEL_MIN_ZOOM = 11;
export const FLY_DURATION_S = 0.9;

/**
 * Custom panes keep a deterministic draw order: above tiles (200) and Leaflet's overlay pane (400),
 * below markers (600) and tooltips (650). The map sits in an isolated stacking context (`isolate`),
 * so none of these compete with the floating panels' `z-panel…` layers.
 */
export const PANES = {
  enc: 410,
  kec: 420,
  kab: 430,
  selCasing: 440,
  sel: 445,
  labels: 450,
} as const;
