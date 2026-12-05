import type { ReactNode } from 'react';
import {
  Building2,
  CircleAlert,
  Factory,
  GraduationCap,
  Landmark,
  Mountain,
  Pickaxe,
  Sprout,
  Store,
  Train,
  Trees,
  type LucideIcon,
} from 'lucide-react';
import type { BogorZone, DistrictIconCategory } from '@/api/types';
import { ZONE_BG } from '@/lib/palette';
import { formatCoordinates } from '@/lib/format';
import { cn } from '@/lib/cn';
import { Button } from './Button';

/* ----------------------------------------------------------------- Skeleton (static, DEV-6) */

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn('block rounded-control bg-sunken', className)} />;
}

/** `Memuat {x}` caption shown when a request exceeds 1 s (§11). */
export function LoadingCaption({ label, show }: { label: string; show: boolean }) {
  return (
    <span role="status" aria-live="polite" className={cn('text-meta text-ink-3', !show && 'sr-only')}>
      {`Memuat ${label}`}
    </span>
  );
}

/* ----------------------------------------------------------------- Empty / error states */

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center gap-2 py-16 text-center', className)}>
      {icon ? <span className="text-ink-3">{icon}</span> : null}
      <p className="text-title-sm text-ink-1">{title}</p>
      {description ? <p className="max-w-prose text-caption text-ink-2">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function ErrorCard({ title, detail, onRetry }: { title: string; detail?: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-card border border-hairline bg-surface p-5">
      <div className="flex items-center gap-2 text-ink-1">
        <CircleAlert size={18} strokeWidth={1.5} aria-hidden className="text-negative" />
        <p className="text-body font-medium">{title}</p>
      </div>
      {detail ? <p className="text-meta text-ink-3">{detail}</p> : null}
      {onRetry ? (
        <Button variant="primary" onClick={onRetry}>
          Coba lagi
        </Button>
      ) : null}
    </div>
  );
}

/* ----------------------------------------------------------------- District category icon (§3.7) */

const CATEGORY_ICON: Record<DistrictIconCategory, LucideIcon> = {
  government: Landmark,
  industry: Factory,
  transit: Train,
  mountain: Mountain,
  nature: Trees,
  agriculture: Sprout,
  'urban-tourism': Building2,
  mining: Pickaxe,
  'education-health': GraduationCap,
  commerce: Store,
};

export const CATEGORY_LABEL: Record<DistrictIconCategory, string> = {
  government: 'Pemerintahan',
  industry: 'Industri',
  transit: 'Simpul transportasi',
  mountain: 'Pegunungan',
  nature: 'Alam dan wisata',
  agriculture: 'Pertanian',
  'urban-tourism': 'Kawasan kota dan wisata',
  mining: 'Pertambangan',
  'education-health': 'Pendidikan dan kesehatan',
  commerce: 'Perdagangan',
};

export function DistrictIcon({ category, size = 18, className }: { category: DistrictIconCategory; size?: number; className?: string }) {
  const Icon = CATEGORY_ICON[category] ?? Landmark;
  return <Icon size={size} strokeWidth={1.5} aria-hidden className={cn('text-ink-3', className)} />;
}

/** 48×48 silhouette (inner 40×40) from `silhouettePath` (§8.2, Q1); Lucide icon fallback. */
export function DistrictSilhouette({ path, category, name }: { path?: string | null; category: DistrictIconCategory; name: string }) {
  return (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center" aria-hidden={!path} title={path ? `Bentuk wilayah ${name}` : undefined}>
      {path ? (
        <svg viewBox="0 0 40 40" width="40" height="40" role="img" aria-label={`Bentuk wilayah ${name}`}>
          <path
            d={path}
            fill="none"
            stroke="rgb(var(--ink-3))"
            strokeWidth={1.25}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      ) : (
        <DistrictIcon category={category} size={24} />
      )}
    </span>
  );
}

/* ----------------------------------------------------------------- Zone label */

export function ZoneSwatch({ zona, className }: { zona: BogorZone; className?: string }) {
  return <span aria-hidden className={cn('inline-block h-2 w-2 shrink-0 rounded-full', ZONE_BG[zona], className)} />;
}

export function ZoneSquare({ zona }: { zona: BogorZone }) {
  return <span aria-hidden className={cn('inline-block h-2 w-2 shrink-0 border border-hairline', ZONE_BG[zona])} />;
}

export function ZoneLabel({ zona, className }: { zona: BogorZone; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <ZoneSwatch zona={zona} />
      {zona}
    </span>
  );
}

/* ----------------------------------------------------------------- Marginalia (signature, §1) */

export function Marginalia({ kode, lat, lng, className, children }: { kode: string; lat?: number; lng?: number; className?: string; children?: ReactNode }) {
  return (
    <p className={cn('text-meta text-ink-3', className)}>
      <span>{kode}</span>
      {lat !== undefined && lng !== undefined ? (
        <>
          <span aria-hidden> · </span>
          <span>{formatCoordinates(lat, lng)}</span>
        </>
      ) : null}
      {children}
    </p>
  );
}
