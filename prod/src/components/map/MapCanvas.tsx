import { useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import type { Feature } from 'geojson';
import 'leaflet/dist/leaflet.css';
import '@/styles/map.css';
import type {
  BasemapKey,
  BogorZone,
  ColoringMode,
  DistrictFeatureCollection,
  DistrictFeatureProperties,
  EnclaveGeoJsonFeature,
  GeocodePlace,
  KabupatenGeoJsonFeature,
  LandmarkGeoJsonFeature,
} from '@/api/types';
import { areaClass, SEQ_HEX, ZONE_HEX } from '@/lib/palette';
import { formatAreaKm2 } from '@/lib/format';
import { BASEMAPS } from './basemaps';
import { INITIAL_CENTER, INITIAL_ZOOM, LABEL_MIN_ZOOM, MAP_STYLES, PANES, basemapTone, type BasemapTone } from './mapStyles';
import { crosshairIcon, labelIcon, landmarkIcon, searchResultIcon, tooltipHtml } from './markers';

export type HoverClass = { kind: 'area'; index: number } | { kind: 'zone'; zona: BogorZone } | null;

export interface MapCanvasProps {
  basemap: BasemapKey;
  layers: { kab: boolean; kec: boolean; enc: boolean };
  coloring: ColoringMode;
  hoverClass: HoverClass;
  kec?: DistrictFeatureCollection;
  kab?: KabupatenGeoJsonFeature;
  enc?: EnclaveGeoJsonFeature;
  selectedSlug: string | null;
  landmarks: LandmarkGeoJsonFeature[];
  activeLandmarkId: string | null;
  searchResult: GeocodePlace | null;
  onSelect: (slug: string) => void;
  onLandmarkClick: (id: string) => void;
  onClearSearch: () => void;
  onReady: (map: L.Map) => void;
  onTileErrorBurst: () => void;
}

/** Full-viewport Leaflet canvas (§4, §7). All vector layers are imperative for exact §4 styling control. */
export function MapCanvas(props: MapCanvasProps) {
  const def = BASEMAPS[props.basemap];
  const tone = basemapTone(props.basemap);
  const tileErrors = useRef<number[]>([]);

  return (
    <MapContainer
      center={INITIAL_CENTER}
      zoom={INITIAL_ZOOM}
      zoomControl={false}
      attributionControl
      minZoom={8}
      maxZoom={def.maxZoom}
      className="h-full w-full"
      keyboard
      worldCopyJump={false}
    >
      <PaneSetup />
      <MapBridge onReady={props.onReady} />
      <TileLayer
        key={props.basemap}
        url={def.url}
        attribution={def.attribution}
        maxZoom={def.maxZoom}
        eventHandlers={{
          tileerror: () => {
            const now = Date.now();
            tileErrors.current = [...tileErrors.current.filter((t) => now - t < 5000), now];
            if (tileErrors.current.length >= 3) {
              tileErrors.current = [];
              props.onTileErrorBurst();
            }
          },
        }}
      />
      {props.enc ? <EnclaveLayer data={props.enc} tone={tone} visible={props.layers.enc} /> : null}
      {props.kec ? (
        <DistrictLayer
          data={props.kec}
          tone={tone}
          coloring={props.coloring}
          hoverClass={props.hoverClass}
          selectedSlug={props.selectedSlug}
          visible={props.layers.kec}
          onSelect={props.onSelect}
        />
      ) : null}
      {props.kab ? <KabupatenLayer data={props.kab} tone={tone} visible={props.layers.kab} /> : null}
      {props.kec ? <SelectionLayer data={props.kec} tone={tone} selectedSlug={props.selectedSlug} /> : null}
      {props.kec ? <LabelsLayer data={props.kec} tone={tone} visible={props.layers.kec} /> : null}
      <MarkersLayer
        landmarks={props.landmarks}
        activeLandmarkId={props.activeLandmarkId}
        searchResult={props.searchResult}
        centroid={props.kec?.features.find((f) => f.properties.slug === props.selectedSlug)?.properties.centroid ?? null}
        onLandmarkClick={props.onLandmarkClick}
        onClearSearch={props.onClearSearch}
      />
    </MapContainer>
  );
}

function PaneSetup() {
  const map = useMap();
  useMemo(() => {
    (Object.entries(PANES) as [keyof typeof PANES, number][]).forEach(([name, z]) => {
      if (!map.getPane(name)) {
        const pane = map.createPane(name);
        pane.style.zIndex = String(z);
        if (name === 'labels' || name === 'selCasing' || name === 'sel' || name === 'enc') pane.style.pointerEvents = 'none';
      }
    });
  }, [map]);
  return null;
}

function MapBridge({ onReady }: { onReady: (map: L.Map) => void }) {
  const map = useMap();
  useEffect(() => {
    onReady(map);
    const container = map.getContainer();
    container.setAttribute('aria-label', 'Peta interaktif Kabupaten Bogor');
    container.setAttribute('role', 'region');
    const ro = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    ro.observe(container);
    return () => ro.disconnect();
  }, [map, onReady]);
  return null;
}

/* ---------------------------------------------------------------- simple boundary layers */

function useToggleLayer(layer: L.Layer | null, visible: boolean) {
  const map = useMap();
  useEffect(() => {
    if (!layer) return;
    if (visible) layer.addTo(map);
    else layer.remove();
    return () => {
      layer.remove();
    };
  }, [layer, visible, map]);
}

function KabupatenLayer({ data, tone, visible }: { data: KabupatenGeoJsonFeature; tone: BasemapTone; visible: boolean }) {
  const layer = useMemo(() => L.geoJSON(data, { pane: 'kab', interactive: false }), [data]);
  useEffect(() => {
    layer.setStyle(MAP_STYLES[tone].kab);
  }, [layer, tone]);
  useToggleLayer(layer, visible);
  return null;
}

function EnclaveLayer({ data, tone, visible }: { data: EnclaveGeoJsonFeature; tone: BasemapTone; visible: boolean }) {
  const layer = useMemo(() => L.geoJSON(data, { pane: 'enc', interactive: false }), [data]);
  useEffect(() => {
    layer.setStyle(MAP_STYLES[tone].enc);
  }, [layer, tone]);
  useToggleLayer(layer, visible);
  return null;
}

/* ---------------------------------------------------------------- districts (interactive) */

interface DistrictLayerProps {
  data: DistrictFeatureCollection;
  tone: BasemapTone;
  coloring: ColoringMode;
  hoverClass: HoverClass;
  selectedSlug: string | null;
  visible: boolean;
  onSelect: (slug: string) => void;
}

function matchesHoverClass(p: DistrictFeatureProperties, hc: HoverClass): boolean {
  if (!hc) return true;
  return hc.kind === 'area' ? areaClass(p.luasKm2) === hc.index : p.zona === hc.zona;
}

function districtStyle(
  p: DistrictFeatureProperties,
  s: { tone: BasemapTone; coloring: ColoringMode; hoverClass: HoverClass; selectedSlug: string | null },
  hovered: boolean,
): L.PathOptions {
  const t = MAP_STYLES[s.tone];
  let style: L.PathOptions = { ...t.kec, fillColor: t.kec.color };
  if (s.coloring === 'area') {
    style = { ...style, fillColor: SEQ_HEX[areaClass(p.luasKm2)], fillOpacity: t.choroplethFillOpacity };
  } else if (s.coloring === 'zone') {
    style = { ...style, fillColor: ZONE_HEX[p.zona], fillOpacity: t.zoneFillOpacity };
  }
  if (hovered && p.slug !== s.selectedSlug) {
    style =
      s.coloring === 'none'
        ? { ...style, ...t.kecHover }
        : { ...style, color: t.kecHover.color, opacity: t.kecHover.opacity, weight: t.kecHover.weight };
  }
  if (!matchesHoverClass(p, s.hoverClass)) {
    style = { ...style, opacity: (style.opacity ?? 1) * 0.25, fillOpacity: (style.fillOpacity ?? 0) * 0.25 };
  }
  return style;
}

function DistrictLayer({ data, tone, coloring, hoverClass, selectedSlug, visible, onSelect }: DistrictLayerProps) {
  const map = useMap();
  const styleState = useRef({ tone, coloring, hoverClass, selectedSlug });
  styleState.current = { tone, coloring, hoverClass, selectedSlug };
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const hovered = useRef<string | null>(null);

  const layer = useMemo(() => {
    const restyle = (l: L.Path, p: DistrictFeatureProperties) =>
      l.setStyle(districtStyle(p, styleState.current, hovered.current === p.slug));

    return L.geoJSON(data, {
      pane: 'kec',
      style: (f) => (f ? districtStyle(f.properties as DistrictFeatureProperties, styleState.current, false) : {}),
      onEachFeature: (feature, l) => {
        const p = feature.properties as DistrictFeatureProperties;
        const path = l as L.Path;
        path.bindTooltip(tooltipHtml(p.nama, `${p.kode} · ${formatAreaKm2(p.luasKm2)}`), {
          sticky: true,
          direction: 'right',
          offset: [12, 12],
          className: 'map-tooltip',
          opacity: 1,
        });
        const enter = () => {
          hovered.current = p.slug;
          restyle(path, p);
        };
        const leave = () => {
          if (hovered.current === p.slug) hovered.current = null;
          restyle(path, p);
        };
        path.on('mouseover', enter);
        path.on('mouseout', leave);
        path.on('click', () => onSelectRef.current(p.slug));
        path.on('add', () => {
          const el = path.getElement() as SVGElement | undefined;
          if (!el || el.dataset.bound === '1') return;
          el.dataset.bound = '1';
          el.setAttribute('tabindex', '0');
          el.setAttribute('role', 'button');
          el.setAttribute('aria-label', `Kecamatan ${p.nama}, kode ${p.kode}`);
          el.addEventListener('keydown', (ev) => {
            const e = ev as KeyboardEvent;
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectRef.current(p.slug);
            }
          });
          el.addEventListener('focusin', enter);
          el.addEventListener('focusout', leave);
        });
      },
    });
  }, [data]);

  useEffect(() => {
    layer.eachLayer((l) => {
      const f = (l as L.Path & { feature?: Feature }).feature;
      if (!f) return;
      const p = f.properties as DistrictFeatureProperties;
      (l as L.Path).setStyle(districtStyle(p, styleState.current, hovered.current === p.slug));
    });
  }, [layer, tone, coloring, hoverClass, selectedSlug]);

  useEffect(() => {
    if (visible) layer.addTo(map);
    else layer.remove();
    return () => {
      layer.remove();
    };
  }, [layer, visible, map]);

  return null;
}

/** Selected district: casing + stroke pair, never a glow (§4). Brought to front via its own panes. */
function SelectionLayer({ data, tone, selectedSlug }: { data: DistrictFeatureCollection; tone: BasemapTone; selectedSlug: string | null }) {
  const map = useMap();
  const feature = useMemo(() => data.features.find((f) => f.properties.slug === selectedSlug) ?? null, [data, selectedSlug]);
  useEffect(() => {
    if (!feature) return;
    const t = MAP_STYLES[tone];
    const casing = L.geoJSON(feature, { pane: 'selCasing', interactive: false, style: () => t.selectedCasing }).addTo(map);
    const stroke = L.geoJSON(feature, { pane: 'sel', interactive: false, style: () => t.selectedStroke }).addTo(map);
    return () => {
      casing.remove();
      stroke.remove();
    };
  }, [feature, tone, map]);
  return null;
}

/** District labels at zoom ≥ 11 with greedy collision hiding (largest districts win). */
function LabelsLayer({ data, tone, visible }: { data: DistrictFeatureCollection; tone: BasemapTone; visible: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (!visible) return;
    const ordered = [...data.features].sort((a, b) => b.properties.luasKm2 - a.properties.luasKm2);
    const group = L.layerGroup(
      ordered.map((f) =>
        L.marker([f.properties.centroid.lat, f.properties.centroid.lng], {
          icon: labelIcon(f.properties.nama, tone),
          pane: 'labels',
          interactive: false,
          keyboard: false,
        }),
      ),
    );
    let raf = 0;
    const update = () => {
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(() => {
        const show = map.getZoom() >= LABEL_MIN_ZOOM;
        if (!show) {
          group.remove();
          return;
        }
        if (!map.hasLayer(group)) group.addTo(map);
        const placed: DOMRect[] = [];
        group.eachLayer((m) => {
          const el = (m as L.Marker).getElement()?.firstElementChild as HTMLElement | null | undefined;
          if (!el) return;
          el.classList.remove('is-hidden');
          const r = el.getBoundingClientRect();
          const hit = placed.some((q) => !(r.right + 4 < q.left || r.left - 4 > q.right || r.bottom + 2 < q.top || r.top - 2 > q.bottom));
          if (hit) el.classList.add('is-hidden');
          else placed.push(r);
        });
      });
    };
    map.on('zoomend moveend', update);
    update();
    return () => {
      window.cancelAnimationFrame(raf);
      map.off('zoomend moveend', update);
      group.remove();
    };
  }, [data, tone, visible, map]);
  return null;
}

/* ---------------------------------------------------------------- markers */

function MarkersLayer({
  landmarks,
  activeLandmarkId,
  searchResult,
  centroid,
  onLandmarkClick,
  onClearSearch,
}: {
  landmarks: LandmarkGeoJsonFeature[];
  activeLandmarkId: string | null;
  searchResult: GeocodePlace | null;
  centroid: { lat: number; lng: number } | null;
  onLandmarkClick: (id: string) => void;
  onClearSearch: () => void;
}) {
  const map = useMap();
  const clickRef = useRef(onLandmarkClick);
  clickRef.current = onLandmarkClick;
  const clearRef = useRef(onClearSearch);
  clearRef.current = onClearSearch;

  useEffect(() => {
    if (!centroid) return;
    const m = L.marker([centroid.lat, centroid.lng], { icon: crosshairIcon(), interactive: false, keyboard: false }).addTo(map);
    return () => {
      m.remove();
    };
  }, [centroid, map]);

  useEffect(() => {
    const group = L.layerGroup(
      landmarks.slice(0, 5).map((f) => {
        const [lng, lat] = f.geometry.coordinates;
        const m = L.marker([lat ?? 0, lng ?? 0], {
          icon: landmarkIcon(f.properties.id === activeLandmarkId),
          title: f.properties.name,
          alt: f.properties.name,
          riseOnHover: true,
        });
        m.bindTooltip(tooltipHtml(f.properties.name, f.properties.districtName), {
          direction: 'top',
          offset: [0, -14],
          className: 'map-tooltip',
          opacity: 1,
        });
        m.on('click', () => clickRef.current(f.properties.id));
        return m;
      }),
    ).addTo(map);
    return () => {
      group.remove();
    };
  }, [landmarks, activeLandmarkId, map]);

  useEffect(() => {
    if (!searchResult) return;
    const label = searchResult.displayName.split(',')[0] ?? searchResult.displayName;
    const m = L.marker([searchResult.lat, searchResult.lng], {
      icon: searchResultIcon(label),
      title: searchResult.displayName,
      keyboard: false,
      zIndexOffset: 1000,
    }).addTo(map);
    m.on('click', (e: L.LeafletMouseEvent) => {
      const target = e.originalEvent.target as HTMLElement | null;
      if (target?.closest('[data-clear]')) clearRef.current();
    });
    return () => {
      m.remove();
    };
  }, [searchResult, map]);

  return null;
}
