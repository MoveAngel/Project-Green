import { CircleAlert, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

/** First-load hint card (§7.7): top-centre, dismiss persisted in `gis.hint`. */
export function MapHint({ onDismiss, className }: { onDismiss: () => void; className?: string }) {
  return (
    <div
      role="note"
      className={cn(
        'enter-fade flex max-w-90 items-center gap-3 rounded-card border border-strong bg-surface py-3 pl-4 pr-2 text-body text-ink-1 shadow-map',
        className,
      )}
    >
      <span>Pilih kecamatan di peta atau cari namanya</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Tutup petunjuk"
        className="tap flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-ink-2 hover:bg-raised hover:text-ink-1"
      >
        <X size={16} strokeWidth={1.5} aria-hidden />
      </button>
    </div>
  );
}

/**
 * Map loading card over a static graticule (§11): determinate 4px progress from bytes received;
 * when the size is unknown the fill rests at a static 40% (no motion).
 */
export function MapLoadingCard({ progress }: { progress: number | null }) {
  const value = progress === null ? 0.4 : Math.max(0.04, Math.min(1, progress));
  return (
    <div role="status" aria-busy="true" className="flex w-60 flex-col gap-3 rounded-card border border-hairline bg-surface p-4 shadow-map">
      <span className="text-body text-ink-1">Memuat batas wilayah</span>
      <span
        className="block h-1 w-full overflow-hidden rounded-tag bg-raised"
        role="progressbar"
        aria-label="Kemajuan memuat batas wilayah"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress === null ? undefined : Math.round(value * 100)}
      >
        <span className="progress-fill block h-full w-full bg-accent" style={{ transform: `scaleX(${value})` }} />
      </span>
    </div>
  );
}

export function MapErrorCard({ requestId, onRetry }: { requestId?: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex w-full max-w-90 flex-col items-start gap-3 rounded-card border border-hairline bg-surface p-4 shadow-map">
      <span className="flex items-center gap-2 text-body font-medium text-ink-1">
        <CircleAlert size={18} strokeWidth={1.5} aria-hidden className="text-negative" />
        Batas wilayah tidak dapat dimuat
      </span>
      <span className="text-caption text-ink-2">{requestId ? `Kode permintaan ${requestId}` : 'Periksa sambungan lalu coba lagi'}</span>
      <Button variant="primary" onClick={onRetry}>
        Coba lagi
      </Button>
    </div>
  );
}
