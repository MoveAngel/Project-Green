import { useEffect, useState } from 'react';
import type L from 'leaflet';
import { formatCoordinates } from '@/lib/format';
import { cn } from '@/lib/cn';

function niceDistance(maxMeters: number): number {
  const pow = 10 ** Math.floor(Math.log10(maxMeters));
  const d = maxMeters / pow;
  const step = d >= 5 ? 5 : d >= 2 ? 2 : 1;
  return step * pow;
}

/**
 * Coordinate & scale readout (§7.8): cursor coordinate (throttled 50ms, `—` on touch), metric scale
 * bar with end ticks, zoom level. The live coordinate is `aria-hidden`.
 */
export function CoordinateReadout({ map, showCoords, className }: { map: L.Map | null; showCoords: boolean; className?: string }) {
  const [coord, setCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [zoom, setZoom] = useState<number>(10);
  const [scale, setScale] = useState<{ width: number; label: string }>({ width: 64, label: '—' });

  useEffect(() => {
    if (!map) return;
    let last = 0;
    const onMove = (e: L.LeafletMouseEvent) => {
      const now = performance.now();
      if (now - last < 50) return;
      last = now;
      setCoord({ lat: e.latlng.lat, lng: e.latlng.lng });
    };
    const onOut = () => setCoord(null);
    const onView = () => {
      setZoom(map.getZoom());
      const size = map.getSize();
      const y = size.y / 2;
      const maxPx = 96;
      const a = map.containerPointToLatLng([0, y]);
      const b = map.containerPointToLatLng([maxPx, y]);
      const meters = map.distance(a, b);
      if (!Number.isFinite(meters) || meters <= 0) return;
      const nice = niceDistance(meters);
      setScale({
        width: Math.round((maxPx * nice) / meters),
        label: nice >= 1000 ? `${(nice / 1000).toLocaleString('id-ID')} km` : `${nice} m`,
      });
    };
    map.on('mousemove', onMove);
    map.on('mouseout', onOut);
    map.on('zoomend moveend resize', onView);
    onView();
    return () => {
      map.off('mousemove', onMove);
      map.off('mouseout', onOut);
      map.off('zoomend moveend resize', onView);
    };
  }, [map]);

  return (
    <div className={cn('flex h-8 items-center gap-3 rounded-control border border-strong bg-surface px-3 text-meta text-ink-1 shadow-map', className)}>
      {showCoords ? (
        <>
          <span aria-hidden className="whitespace-nowrap">
            {coord ? formatCoordinates(coord.lat, coord.lng) : '—'}
          </span>
          <span aria-hidden className="h-4 w-px bg-ink-1/10" />
        </>
      ) : null}
      <span className="flex items-center gap-2" aria-label={`Skala ${scale.label}`}>
        <span aria-hidden className="relative block h-2 border-x border-b border-ink-1" style={{ width: `${scale.width}px` }} />
        <span className="whitespace-nowrap">{scale.label}</span>
      </span>
      <span aria-hidden className="h-4 w-px bg-ink-1/10" />
      <span className="text-ink-3" aria-label={`Zoom ${zoom}`}>
        z{Math.round(zoom)}
      </span>
    </div>
  );
}
