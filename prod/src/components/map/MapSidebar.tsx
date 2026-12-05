import { useEffect, useRef } from 'react';
import { Download, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type { BasemapKey, ColoringMode, DistrictMetadata, GeocodePlace, RegencyMeta } from '@/api/types';
import { Accordion } from '@/components/ui/Controls';
import { IconButton, LinkButton } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { DistrictList, SummaryList } from './DistrictList';
import { GeocodeSearchBox } from './GeocodeSearchBox';
import { BasemapSwitcher, ColoringControl, LayerControlPanel, type LayerVisibility } from './LayerControlPanel';

export interface SidebarProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  districts: DistrictMetadata[] | undefined;
  districtsLoading: boolean;
  meta?: RegencyMeta;
  selectedSlug: string | null;
  onSelect: (slug: string) => void;
  onSelectPlace: (p: GeocodePlace) => void;
  layers: LayerVisibility;
  onLayersChange: (l: LayerVisibility) => void;
  coloring: ColoringMode;
  onColoringChange: (c: ColoringMode) => void;
  basemap: BasemapKey;
  onBasemapChange: (b: BasemapKey) => void;
}

/**
 * Desktop map sidebar (§7.2, DEV-10, Q6): search, district list, Layer / Pewarnaan / Basemap always
 * visible, `Ringkasan` the only collapsed block. Collapses to a 44×44 button (persisted `gis.sidebar`).
 */
export function MapSidebar(props: SidebarProps) {
  const panelRef = useRef<HTMLElement>(null);
  const openBtnRef = useRef<HTMLButtonElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const first = useRef(true);

  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    if (props.open) el.removeAttribute('inert');
    else el.setAttribute('inert', '');
    if (first.current) {
      first.current = false;
      return;
    }
    (props.open ? closeBtnRef : openBtnRef).current?.focus();
  }, [props.open]);

  return (
    <>
      <button
        ref={openBtnRef}
        type="button"
        aria-label="Buka panel"
        title="Buka panel"
        aria-expanded={props.open}
        onClick={() => props.onOpenChange(true)}
        className={cn(
          'press transition-panel absolute left-4 top-4 z-panel flex h-11 w-11 items-center justify-center rounded-control border border-strong bg-surface text-ink-2 shadow-map hover:bg-raised hover:text-ink-1',
          props.open ? 'pointer-events-none opacity-0' : 'opacity-100',
        )}
        tabIndex={props.open ? -1 : 0}
      >
        <PanelLeftOpen size={18} strokeWidth={1.5} aria-hidden />
      </button>

      <aside
        ref={panelRef}
        aria-label="Panel peta"
        className={cn(
          'transition-panel absolute bottom-4 left-4 top-4 z-panel flex w-sidebar flex-col rounded-panel border border-strong bg-surface shadow-map',
          !props.open && 'sidebar-collapsed',
        )}
      >
        <div className="flex shrink-0 flex-col gap-3 border-b border-hairline p-4">
          <div className="flex h-9 items-center justify-between">
            <h2 className="text-body-lg font-medium text-ink-1">Peta wilayah</h2>
            <IconButton ref={closeBtnRef} label="Ciutkan panel" size="sm" onClick={() => props.onOpenChange(false)}>
              <PanelLeftClose size={18} strokeWidth={1.5} aria-hidden />
            </IconButton>
          </div>
          <GeocodeSearchBox districts={props.districts} onSelectDistrict={props.onSelect} onSelectPlace={props.onSelectPlace} />
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain px-2 py-4">
          <DistrictList
            districts={props.districts}
            isLoading={props.districtsLoading}
            selectedSlug={props.selectedSlug}
            onSelect={props.onSelect}
            className="sidebar-list"
          />
          <LayerControlPanel layers={props.layers} onChange={props.onLayersChange} basemap={props.basemap} />
          <ColoringControl value={props.coloring} onChange={props.onColoringChange} />
          <BasemapSwitcher value={props.basemap} onChange={props.onBasemapChange} />
          <Accordion title="Ringkasan">
            <SummaryList meta={props.meta} districts={props.districts} />
          </Accordion>
          <div className="px-2 pb-2">
            <LinkButton to="/tentang#unduh-data" variant="secondary" className="w-full">
              <Download size={16} strokeWidth={1.5} aria-hidden />
              Unduh data
            </LinkButton>
          </div>
        </div>
      </aside>
    </>
  );
}
