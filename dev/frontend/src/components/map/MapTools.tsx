import type { ReactNode } from 'react';
import { Layers, Maximize2, Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/cn';

function ToolButton({ label, onClick, children, pressed }: { label: string; onClick: () => void; children: ReactNode; pressed?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className="press tap flex h-11 w-11 items-center justify-center text-ink-2 hover:bg-raised hover:text-ink-1 lg:h-9 lg:w-9"
    >
      {children}
    </button>
  );
}

function Group({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col divide-y divide-hairline overflow-hidden rounded-control border border-strong bg-surface shadow-map">
      {children}
    </div>
  );
}

/**
 * Right-hand tool cluster (§7.3): zoom, reset view (district first, then regency), and the
 * `Layers` popover trigger shown only below `lg`.
 */
export function MapTools({
  onZoomIn,
  onZoomOut,
  onReset,
  resetLabel,
  onLayers,
  layersOpen,
  className,
  showLayers,
  layersOnly = false,
}: {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  resetLabel: string;
  onLayers?: () => void;
  layersOpen?: boolean;
  className?: string;
  showLayers: boolean;
  layersOnly?: boolean;
}) {
  if (layersOnly && onLayers) {
    return (
      <div className={className}>
        <Group>
          <ToolButton label="Layer dan basemap" onClick={onLayers} pressed={layersOpen}>
            <Layers size={18} strokeWidth={1.5} aria-hidden />
          </ToolButton>
        </Group>
      </div>
    );
  }
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <Group>
        <ToolButton label="Perbesar" onClick={onZoomIn}>
          <Plus size={18} strokeWidth={1.5} aria-hidden />
        </ToolButton>
        <ToolButton label="Perkecil" onClick={onZoomOut}>
          <Minus size={18} strokeWidth={1.5} aria-hidden />
        </ToolButton>
      </Group>
      <Group>
        <ToolButton label={resetLabel} onClick={onReset}>
          <Maximize2 size={18} strokeWidth={1.5} aria-hidden />
        </ToolButton>
      </Group>
      {showLayers && onLayers ? (
        <Group>
          <ToolButton label="Layer dan basemap" onClick={onLayers} pressed={layersOpen}>
            <Layers size={18} strokeWidth={1.5} aria-hidden />
          </ToolButton>
        </Group>
      ) : null}
    </div>
  );
}
