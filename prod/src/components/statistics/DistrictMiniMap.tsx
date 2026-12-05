import { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import type { MultiPolygon } from 'geojson';
import 'leaflet/dist/leaflet.css';
import '@/styles/map.css';
import { Maximize2 } from 'lucide-react';
import type { KabupatenGeoJsonFeature } from '@/api/types';
import { usePrefersReducedMotion } from '@/hooks/useUtils';
import { BASEMAPS } from '@/components/map/basemaps';
import { INITIAL_CENTER, MAP_STYLES } from '@/components/map/mapStyles';

/**
 * Mini-map (§9.3): 240px, Esri imagery dimmed via `filter: brightness(.55)` on the tile pane only,
 * regency outline (kab style, weight 1) and the selected district as casing + ochre stroke.
 * Interactions disabled except the `Pusatkan` button.
 */
export function DistrictMiniMap({
  geometry,
  kab,
  name,
}: {
  geometry: MultiPolygon | undefined;
  kab: KabupatenGeoJsonFeature | undefined;
  name: string;
}) {
  return (
    <div className="minimap relative isolate h-60 overflow-hidden rounded-card border border-hairline bg-sunken" role="region" aria-label={`Peta posisi kecamatan ${name}`}>
      <MapContainer
        center={INITIAL_CENTER}
        zoom={9}
        zoomControl={false}
        dragging={false}
        scrollWheelZoom={false}
        doubleClickZoom={false}
        touchZoom={false}
        boxZoom={false}
        keyboard={false}
        attributionControl
        className="h-full w-full"
      >
        <TileLayer url={BASEMAPS.sat.url} attribution={BASEMAPS.sat.attribution} maxZoom={BASEMAPS.sat.maxZoom} />
        <MiniLayers geometry={geometry} kab={kab} />
      </MapContainer>
    </div>
  );
}

function MiniLayers({ geometry, kab }: { geometry: MultiPolygon | undefined; kab: KabupatenGeoJsonFeature | undefined }) {
  const map = useMap();
  const reduced = usePrefersReducedMotion();
  const bounds = useMemo(() => (geometry ? L.geoJSON(geometry).getBounds() : null), [geometry]);

  useEffect(() => {
    if (!kab) return;
    const layer = L.geoJSON(kab, { interactive: false, style: () => ({ ...MAP_STYLES.dark.kab, weight: 1 }) }).addTo(map);
    return () => {
      layer.remove();
    };
  }, [kab, map]);

  useEffect(() => {
    if (!geometry) return;
    const t = MAP_STYLES.dark;
    const casing = L.geoJSON(geometry, { interactive: false, style: () => t.selectedCasing }).addTo(map);
    const stroke = L.geoJSON(geometry, { interactive: false, style: () => t.selectedStroke }).addTo(map);
    return () => {
      casing.remove();
      stroke.remove();
    };
  }, [geometry, map]);

  useEffect(() => {
    if (bounds) map.fitBounds(bounds, { padding: [24, 24], animate: !reduced, maxZoom: 13 });
  }, [bounds, map, reduced]);

  return (
    <div className="leaflet-bottom leaflet-right" style={{ pointerEvents: 'none' }}>
      <div className="leaflet-control" style={{ pointerEvents: 'auto', margin: '0 12px 28px 0' }}>
        <button
          type="button"
          onClick={() => bounds && map.fitBounds(bounds, { padding: [24, 24], animate: !reduced, maxZoom: 13 })}
          className="press tap-h inline-flex h-8 items-center gap-2 rounded-control border border-strong bg-surface px-3 text-caption font-medium text-ink-1 shadow-map hover:bg-raised"
          aria-label="Pusatkan peta ke kecamatan"
        >
          <Maximize2 size={16} strokeWidth={1.5} aria-hidden />
          Pusatkan
        </button>
      </div>
    </div>
  );
}
