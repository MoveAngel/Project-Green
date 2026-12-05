import type { BasemapKey } from '@/api/types';

export interface BasemapDef {
  key: BasemapKey;
  label: string;
  url: string;
  attribution: string;
  maxZoom: number;
}

/** Three basemaps of §4 (`sat` default). URLs per BACKEND_API.md §4. */
export const BASEMAPS: Record<BasemapKey, BasemapDef> = {
  sat: {
    key: 'sat',
    label: 'Satelit',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Citra © Esri, Maxar, Earthstar Geographics dan kontributor',
    maxZoom: 18,
  },
  topo: {
    key: 'topo',
    label: 'Topografi',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Peta © Esri dan kontributor',
    maxZoom: 18,
  },
  osm: {
    key: 'osm',
    label: 'Jalan',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© <a href="https://www.openstreetmap.org/copyright">kontributor OpenStreetMap</a>, ODbL',
    maxZoom: 19,
  },
};

export const BASEMAP_KEYS: readonly BasemapKey[] = ['sat', 'topo', 'osm'];
export const BASEMAP_OPTIONS = BASEMAP_KEYS.map((k) => ({ value: k, label: BASEMAPS[k].label }));
