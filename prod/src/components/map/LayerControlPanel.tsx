import type { BasemapKey, ColoringMode } from '@/api/types';
import { CheckboxRow, Segmented, SectionLabel } from '@/components/ui/Controls';
import { BASEMAP_OPTIONS } from './basemaps';
import { MAP_STYLES, basemapTone } from './mapStyles';

export interface LayerVisibility {
  kab: boolean;
  kec: boolean;
  enc: boolean;
}

/** 16px line sample matching the §4 style for the current basemap tone (a legend entry, not an icon). */
function LineSwatch({ color, weight, dashed, opacity = 1 }: { color: string; weight: number; dashed?: boolean; opacity?: number }) {
  return (
    <svg width="16" height="8" viewBox="0 0 16 8" aria-hidden className="shrink-0">
      <line x1="0" y1="4" x2="16" y2="4" stroke={color} strokeOpacity={opacity} strokeWidth={weight} strokeDasharray={dashed ? '4 4' : undefined} />
    </svg>
  );
}

/** Layer group (§7.2): three toggles with line swatches. */
export function LayerControlPanel({
  layers,
  onChange,
  basemap,
}: {
  layers: LayerVisibility;
  onChange: (next: LayerVisibility) => void;
  basemap: BasemapKey;
}) {
  const t = MAP_STYLES[basemapTone(basemap)];
  // on a dark basemap the white/yellow strokes are drawn as their light-tone counterparts on paper
  const paper = MAP_STYLES.light;
  const kabColor = basemap === 'sat' ? '#B8721A' : (t.kab.color as string);
  return (
    <section aria-labelledby="layer-label">
      <SectionLabel id="layer-label">Layer</SectionLabel>
      <div className="flex flex-col gap-0.5">
        <CheckboxRow
          label="Batas kabupaten"
          checked={layers.kab}
          onChange={(v) => onChange({ ...layers, kab: v })}
          swatch={<LineSwatch color={kabColor} weight={2.5} />}
        />
        <CheckboxRow
          label="Batas 40 kecamatan"
          checked={layers.kec}
          onChange={(v) => onChange({ ...layers, kec: v })}
          swatch={<LineSwatch color={paper.kec.color as string} weight={1.5} />}
        />
        <CheckboxRow
          label="Enklave Kota Bogor"
          checked={layers.enc}
          onChange={(v) => onChange({ ...layers, enc: v })}
          swatch={<LineSwatch color={paper.enc.color as string} weight={1.5} dashed />}
        />
      </div>
    </section>
  );
}

const COLORING_OPTIONS = [
  { value: 'none', label: 'Tanpa isi' },
  { value: 'area', label: 'Luas' },
  { value: 'zone', label: 'Zona' },
] as const satisfies readonly { value: ColoringMode; label: string }[];

export function ColoringControl({ value, onChange }: { value: ColoringMode; onChange: (v: ColoringMode) => void }) {
  return (
    <section aria-labelledby="coloring-label">
      <SectionLabel id="coloring-label">Pewarnaan peta</SectionLabel>
      <div className="px-2">
        <Segmented label="Pewarnaan peta" options={COLORING_OPTIONS} value={value} onChange={onChange} />
      </div>
    </section>
  );
}

export function BasemapSwitcher({ value, onChange }: { value: BasemapKey; onChange: (v: BasemapKey) => void }) {
  return (
    <section aria-labelledby="basemap-label">
      <SectionLabel id="basemap-label">Basemap</SectionLabel>
      <div className="px-2">
        <Segmented label="Basemap" options={BASEMAP_OPTIONS} value={value} onChange={onChange} />
      </div>
    </section>
  );
}
