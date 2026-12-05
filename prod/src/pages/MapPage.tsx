import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { X } from 'lucide-react';
import type { BasemapKey, ColoringMode, DistrictMetadata, GeocodePlace } from '@/api/types';
import { ApiError } from '@/api/client';
import { useDistrictSelection } from '@/hooks/useDistrictSelection';
import { useRegencyMeta } from '@/hooks/useDistricts';
import { useGeoJsonLayers, useLandmarks } from '@/hooks/useGeoJsonLayers';
import { useDocumentTitle, useIsDesktop, useMediaQuery, usePrefersReducedMotion } from '@/hooks/useUtils';
import { readStorage, writeStorage } from '@/lib/storage';
import { cn } from '@/lib/cn';
import { useToast } from '@/components/ui/Toast';
import { IconButton } from '@/components/ui/Button';
import { Accordion, Segmented } from '@/components/ui/Controls';
import { MapCanvas, type HoverClass } from '@/components/map/MapCanvas';
import { MapSidebar } from '@/components/map/MapSidebar';
import { MapTools } from '@/components/map/MapTools';
import { DistrictInspector } from '@/components/map/DistrictInspector';
import { ChoroplethLegend } from '@/components/map/ChoroplethLegend';
import { CoordinateReadout } from '@/components/map/CoordinateReadout';
import { MapErrorCard, MapHint, MapLoadingCard } from '@/components/map/MapOverlays';
import { BottomSheet, type SheetSnap } from '@/components/map/BottomSheet';
import { GeocodeSearchBox } from '@/components/map/GeocodeSearchBox';
import { DistrictList, SummaryList } from '@/components/map/DistrictList';
import { BasemapSwitcher, ColoringControl, LayerControlPanel, type LayerVisibility } from '@/components/map/LayerControlPanel';
import { BASEMAP_KEYS } from '@/components/map/basemaps';
import { FLY_DURATION_S, REGENCY_BOUNDS } from '@/components/map/mapStyles';

type SheetTab = 'list' | 'layers' | 'summary';
const SHEET_TABS = [
  { value: 'list', label: 'Kecamatan' },
  { value: 'layers', label: 'Layer' },
  { value: 'summary', label: 'Ringkasan' },
] as const;

function bboxBounds(d: DistrictMetadata): L.LatLngBounds {
  const [minLng, minLat, maxLng, maxLat] = d.bbox;
  return L.latLngBounds([minLat, minLng], [maxLat, maxLng]);
}

/** Interactive map workspace (§7): full viewport below the nav; panels float over the map. */
export default function MapPage() {
  useDocumentTitle('Peta');
  const isDesktop = useIsDesktop();
  const isMd = useMediaQuery('(min-width: 768px)');
  const reducedMotion = usePrefersReducedMotion();
  const toast = useToast();

  const { k, selected, select, index, isLoading: districtsLoading } = useDistrictSelection();
  const meta = useRegencyMeta();
  const geo = useGeoJsonLayers();
  const landmarksQ = useLandmarks();

  const [basemap, setBasemapState] = useState<BasemapKey>(() => readStorage('gis.basemap', BASEMAP_KEYS, 'sat'));
  const [layers, setLayers] = useState<LayerVisibility>({ kab: true, kec: true, enc: false });
  const [coloring, setColoring] = useState<ColoringMode>('none');
  const [sidebarOpen, setSidebarOpenState] = useState(() => readStorage('gis.sidebar', ['open', 'closed'] as const, 'open') === 'open');
  const [hoverClass, setHoverClass] = useState<HoverClass>(null);
  const [searchResult, setSearchResult] = useState<GeocodePlace | null>(null);
  const [activeLandmarkId, setActiveLandmarkId] = useState<string | null>(null);
  const [map, setMap] = useState<L.Map | null>(null);
  const [hintOpen, setHintOpen] = useState(() => readStorage('gis.hint', ['show', 'dismissed'] as const, 'show') === 'show');
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>('peek');
  const [sheetTab, setSheetTab] = useState<SheetTab>('list');
  const [layersOpen, setLayersOpen] = useState(false);
  const [nextReset, setNextReset] = useState<'district' | 'regency'>('regency');
  const [shellH, setShellH] = useState(() => window.innerHeight - 64);

  const shellRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const userSelected = useRef(false);
  const skipFly = useRef(false);
  const prevSlug = useRef<string | null>(null);

  const drawerOpen = isDesktop && Boolean(selected);

  useEffect(() => {
    toast.setPlacement('map');
    return () => toast.setPlacement('page');
  }, [toast]);

  useEffect(() => {
    const el = shellRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => entry && setShellH(entry.contentRect.height));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const setBasemap = useCallback((b: BasemapKey) => {
    setBasemapState(b);
    writeStorage('gis.basemap', b);
  }, []);
  const setSidebarOpen = useCallback((open: boolean) => {
    setSidebarOpenState(open);
    writeStorage('gis.sidebar', open ? 'open' : 'closed');
  }, []);

  /* ------------------------------------------------------------ camera */

  const fitOptions = useCallback(
    (withDrawer: boolean): L.FitBoundsOptions => {
      if (isDesktop) {
        return {
          paddingTopLeft: [sidebarOpen ? 336 : 16, 80],
          paddingBottomRight: [withDrawer ? 376 : 16, 16],
          maxZoom: 13,
        };
      }
      return { paddingTopLeft: [16, 72], paddingBottomRight: [16, Math.round(window.innerHeight * 0.5) + 16], maxZoom: 13 };
    },
    [isDesktop, sidebarOpen],
  );

  const fit = useCallback(
    (bounds: L.LatLngBounds, withDrawer: boolean) => {
      if (!map) return;
      const opts = fitOptions(withDrawer);
      if (reducedMotion) map.fitBounds(bounds, { ...opts, animate: false });
      else map.flyToBounds(bounds, { ...opts, duration: FLY_DURATION_S });
    },
    [map, fitOptions, reducedMotion],
  );

  useEffect(() => {
    if (!map) return;
    const onDrag = () => setNextReset(selected ? 'district' : 'regency');
    map.on('dragstart', onDrag);
    return () => {
      map.off('dragstart', onDrag);
    };
  }, [map, selected]);

  // fly to the selection (deep link, list, search, polygon click)
  useEffect(() => {
    if (!selected) {
      prevSlug.current = null;
      return;
    }
    if (!map) return;
    setActiveLandmarkId(null);
    setNextReset('regency');
    if (skipFly.current) {
      skipFly.current = false;
    } else {
      fit(bboxBounds(selected), true);
    }
    if (userSelected.current && isDesktop) {
      window.requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }));
    }
    userSelected.current = false;
    prevSlug.current = selected.slug;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, selected?.slug]);

  /* ------------------------------------------------------------ actions */

  const handleSelect = useCallback(
    (slug: string) => {
      userSelected.current = true;
      setHintOpen(false);
      setLayersOpen(false);
      if (!isDesktop) setSheetSnap('half');
      select(slug);
    },
    [select, isDesktop],
  );

  const closeInspector = useCallback(() => {
    const prev = prevSlug.current;
    select(null);
    setSheetSnap('peek');
    if (prev) {
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLButtonElement>(`[data-district-row="${prev}"]`)?.focus();
      });
    }
  }, [select]);

  const handlePlace = useCallback(
    (place: GeocodePlace) => {
      setSearchResult(place);
      setHintOpen(false);
      if (map) {
        if (reducedMotion) map.setView([place.lat, place.lng], Math.max(map.getZoom(), 14), { animate: false });
        else map.flyTo([place.lat, place.lng], Math.max(map.getZoom(), 14), { duration: FLY_DURATION_S });
      }
      if (place.districtSlug && place.districtSlug !== selected?.slug) {
        skipFly.current = true;
        userSelected.current = true;
        if (!isDesktop) setSheetSnap('half');
        select(place.districtSlug);
      }
    },
    [map, reducedMotion, select, selected?.slug, isDesktop],
  );

  const landmarkPoints = useMemo(
    () => (selected ? (landmarksQ.data?.features ?? []).filter((f) => f.properties.districtSlug === selected.slug) : []),
    [landmarksQ.data, selected],
  );

  const handleLandmark = useCallback(
    (id: string) => {
      setActiveLandmarkId(id);
      const f = landmarkPoints.find((x) => x.properties.id === id);
      if (!f || !map) return;
      const [lng, lat] = f.geometry.coordinates;
      if (lat === undefined || lng === undefined) return;
      if (reducedMotion) map.setView([lat, lng], Math.max(map.getZoom(), 14), { animate: false });
      else map.flyTo([lat, lng], Math.max(map.getZoom(), 14), { duration: FLY_DURATION_S });
    },
    [landmarkPoints, map, reducedMotion],
  );

  const handleReset = useCallback(() => {
    if (selected && nextReset === 'district') {
      fit(bboxBounds(selected), true);
      setNextReset('regency');
    } else {
      fit(L.latLngBounds(REGENCY_BOUNDS), Boolean(selected));
      setNextReset(selected ? 'district' : 'regency');
    }
  }, [selected, nextReset, fit]);

  const onTileErrorBurst = useCallback(() => {
    if (basemap === 'osm') {
      toast.show('Gambar peta tidak dapat dimuat. Coba basemap lain');
    } else {
      toast.show('Gambar peta tidak dapat dimuat. Coba basemap lain', {
        action: { label: 'Ganti ke Jalan', onClick: () => setBasemap('osm') },
      });
    }
  }, [basemap, toast, setBasemap]);

  const dismissHint = useCallback(() => {
    setHintOpen(false);
    writeStorage('gis.hint', 'dismissed');
  }, []);

  const clearSearch = useCallback(() => setSearchResult(null), []);
  const onReady = useCallback((m: L.Map) => setMap(m), []);

  // Escape: innermost first (search popover handles its own Escape and stops it)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (layersOpen) {
        setLayersOpen(false);
        return;
      }
      if (selected) closeInspector();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [layersOpen, selected, closeInspector]);

  const districts = index?.list;
  const showHint = hintOpen && !k && !selected && !geo.isLoading;
  const resetLabel = selected && nextReset === 'district' ? 'Fokus ke kecamatan' : 'Tampilkan seluruh kabupaten';
  const errorRequestId = geo.error instanceof ApiError ? geo.error.requestId : undefined;

  const layerControls = (
    <div className="flex flex-col gap-6">
      <LayerControlPanel layers={layers} onChange={setLayers} basemap={basemap} />
      <ColoringControl value={coloring} onChange={setColoring} />
      <BasemapSwitcher value={basemap} onChange={setBasemap} />
    </div>
  );

  return (
    <div ref={shellRef} className={cn('map-shell on-map relative h-full w-full overflow-hidden', drawerOpen && 'drawer-open')}>
      <h1 className="sr-only">Peta interaktif Kabupaten Bogor</h1>

      {isDesktop ? (
        <>
          <MapSidebar
            open={sidebarOpen}
            onOpenChange={setSidebarOpen}
            districts={districts}
            districtsLoading={districtsLoading}
            meta={meta.data}
            selectedSlug={selected?.slug ?? null}
            onSelect={handleSelect}
            onSelectPlace={handlePlace}
            layers={layers}
            onLayersChange={setLayers}
            coloring={coloring}
            onColoringChange={setColoring}
            basemap={basemap}
            onBasemapChange={setBasemap}
          />
          <MapTools
            className={cn('transition-panel absolute right-4 top-4 z-controls', drawerOpen && 'shift-drawer')}
            onZoomIn={() => {
              map?.zoomIn();
              if (selected) setNextReset('district');
            }}
            onZoomOut={() => {
              map?.zoomOut();
              if (selected) setNextReset('district');
            }}
            onReset={handleReset}
            resetLabel={resetLabel}
            showLayers={false}
          />
          {selected && districts ? (
            <aside
              aria-label={`Inspektur kecamatan ${selected.nama}`}
              className="enter-drawer absolute bottom-4 right-4 top-4 z-inspector w-drawer overflow-hidden rounded-panel border border-strong bg-surface shadow-map"
            >
              <DistrictInspector
                ref={headingRef}
                variant="drawer"
                district={selected}
                allDistricts={districts}
                landmarkPoints={landmarkPoints}
                activeLandmarkId={activeLandmarkId}
                onLandmark={handleLandmark}
                onClose={closeInspector}
              />
            </aside>
          ) : null}
          <ChoroplethLegend
            coloring={coloring}
            districts={districts}
            onHoverClass={setHoverClass}
            className={cn('transition-panel legend-anchor absolute bottom-4 z-legend', !sidebarOpen && 'is-shifted')}
          />
          <CoordinateReadout
            map={map}
            showCoords
            className={cn('transition-panel absolute bottom-4 right-4 z-controls', drawerOpen && 'shift-drawer')}
          />
        </>
      ) : (
        <>
          <div className="absolute left-3 right-16 top-3 z-panel">
            <GeocodeSearchBox districts={districts} onSelectDistrict={handleSelect} onSelectPlace={handlePlace} tall enableSlash={isMd} />
          </div>
          <MapTools
            className="absolute bottom-32 right-3 z-controls"
            onZoomIn={() => map?.zoomIn()}
            onZoomOut={() => map?.zoomOut()}
            onReset={handleReset}
            resetLabel={resetLabel}
            showLayers={false}
          />
          <div className="absolute right-3 top-3 z-controls">
            <MapTools
              showLayers
              layersOnly
              layersOpen={layersOpen}
              onLayers={() => setLayersOpen((o) => !o)}
              onZoomIn={() => map?.zoomIn()}
              onZoomOut={() => map?.zoomOut()}
              onReset={handleReset}
              resetLabel={resetLabel}
            />
          </div>
          {layersOpen ? (
            <div
              role="dialog"
              aria-label="Layer dan basemap"
              className="enter-fade absolute left-3 right-3 top-16 z-dropdown ml-auto max-w-90 rounded-panel border border-strong bg-surface p-2 py-4 shadow-map"
            >
              <div className="mb-2 flex items-center justify-between px-2">
                <span className="text-body font-medium text-ink-1">Layer dan basemap</span>
                <IconButton label="Tutup" size="sm" onClick={() => setLayersOpen(false)}>
                  <X size={16} strokeWidth={1.5} aria-hidden />
                </IconButton>
              </div>
              {layerControls}
            </div>
          ) : null}
          <ChoroplethLegend
            coloring={coloring}
            districts={districts}
            onHoverClass={setHoverClass}
            collapsible
            className="absolute bottom-20 left-3 z-legend"
          />
          <CoordinateReadout map={map} showCoords={isMd} className="absolute bottom-20 right-3 z-controls" />
          <BottomSheet
            snap={sheetSnap}
            onSnapChange={setSheetSnap}
            containerHeight={shellH}
            scrollable={!selected}
            header={
              selected ? (
                <div className="flex h-10 items-center justify-between gap-2">
                  <span className="flex min-w-0 items-baseline gap-2">
                    <span className="truncate text-body-lg font-medium text-ink-1">{selected.nama}</span>
                    <span className="shrink-0 text-meta text-ink-3">{selected.kode}</span>
                  </span>
                  <IconButton label="Tutup inspektur" size="sm" onClick={closeInspector}>
                    <X size={16} strokeWidth={1.5} aria-hidden />
                  </IconButton>
                </div>
              ) : (
                <div className="flex h-10 items-center justify-between">
                  <span className="text-body-lg font-medium text-ink-1">Peta wilayah</span>
                  <span className="text-meta text-ink-3">{districts ? `${districts.length} kecamatan` : ''}</span>
                </div>
              )
            }
          >
            {selected && districts ? (
              <DistrictInspector
                ref={headingRef}
                variant="sheet"
                district={selected}
                allDistricts={districts}
                landmarkPoints={landmarkPoints}
                activeLandmarkId={activeLandmarkId}
                onLandmark={handleLandmark}
                onClose={closeInspector}
              />
            ) : (
              <div className="flex flex-col gap-4 px-2 pb-6">
                <div className="px-2">
                  <Segmented label="Isi panel" options={SHEET_TABS} value={sheetTab} onChange={setSheetTab} />
                </div>
                {sheetTab === 'list' ? (
                  <DistrictList districts={districts} isLoading={districtsLoading} selectedSlug={null} onSelect={handleSelect} />
                ) : sheetTab === 'layers' ? (
                  layerControls
                ) : (
                  <Accordion title="Ringkasan" defaultOpen>
                    <SummaryList meta={meta.data} districts={districts} />
                  </Accordion>
                )}
              </div>
            )}
          </BottomSheet>
        </>
      )}

      {showHint ? <MapHint onDismiss={dismissHint} className={cn('hint-anchor absolute z-panel', isDesktop ? 'top-4' : 'top-20')} /> : null}

      {geo.isLoading ? (
        <div className="pointer-events-none absolute inset-0 z-panel flex items-center justify-center">
          <div className="pointer-events-auto">
            <MapLoadingCard progress={geo.progress} />
          </div>
        </div>
      ) : geo.isError ? (
        <div className="pointer-events-none absolute inset-0 z-panel flex items-center justify-center px-4">
          <div className="pointer-events-auto">
            <MapErrorCard requestId={errorRequestId} onRetry={geo.retry} />
          </div>
        </div>
      ) : null}

      {/* Map last in DOM: Tab order = nav → sidebar → tools → inspector → polygons (§12) */}
      <div className="graticule absolute inset-0 isolate z-map">
        <MapCanvas
          basemap={basemap}
          layers={layers}
          coloring={coloring}
          hoverClass={hoverClass}
          kec={geo.kec}
          kab={geo.kab}
          enc={geo.enc}
          selectedSlug={selected?.slug ?? null}
          landmarks={landmarkPoints}
          activeLandmarkId={activeLandmarkId}
          searchResult={searchResult}
          onSelect={handleSelect}
          onLandmarkClick={handleLandmark}
          onClearSearch={clearSearch}
          onReady={onReady}
          onTileErrorBurst={onTileErrorBurst}
        />
      </div>
    </div>
  );
}
