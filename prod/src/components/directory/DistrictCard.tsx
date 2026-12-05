import { Link } from 'react-router-dom';
import { ChevronRight, MapPin } from 'lucide-react';
import type { DistrictMetadata } from '@/api/types';
import { formatAreaKm2 } from '@/lib/format';
import { DistrictSilhouette, ZoneLabel } from '@/components/ui/Display';
import { cn } from '@/lib/cn';

/**
 * Directory card (§8.2): the card itself is not a link; two explicit links inside.
 * Hover only strengthens the border. Silhouette from `silhouettePath` (Q1), icon fallback.
 */
export function DistrictCard({
  district,
  total,
  featured,
  className,
  style,
}: {
  district: DistrictMetadata;
  total: number;
  featured: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  const lms = district.landmarks.map((l) => l.name);
  const extra = lms.length - 2;
  return (
    <article
      className={cn('flex flex-col gap-3 rounded-card border border-hairline bg-surface p-5 transition-colors hover:border-strong', className)}
      style={style}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-title-sm text-ink-1">{district.nama}</h2>
          <p className="text-meta text-ink-3">
            {district.kode}
            {featured ? <span> · Unggulan</span> : null}
          </p>
        </div>
        <DistrictSilhouette path={district.silhouettePath} category={district.iconCategory} name={district.nama} />
      </div>
      <p className="flex flex-wrap items-center gap-x-2 text-caption text-ink-2">
        <ZoneLabel zona={district.zona} />
        <span aria-hidden>·</span>
        <span>{formatAreaKm2(district.luasKm2)}</span>
        <span aria-hidden>·</span>
        <span>
          <span className="sr-only">Peringkat </span>#{district.rank} / {total}
        </span>
      </p>
      <p className="line-clamp-3 text-caption text-ink-2">{district.profileSummary}</p>
      {lms.length > 0 ? (
        <p className="text-meta text-ink-3">
          {lms.slice(0, 2).join(' · ')}
          {extra > 0 ? ` +${extra}` : ''}
        </p>
      ) : null}
      <div className="mt-auto flex flex-wrap items-center gap-4 pt-2">
        <Link
          to={`/peta?k=${district.slug}`}
          className="press tap-h inline-flex h-9 items-center gap-2 rounded-control border border-accent bg-surface px-4 text-body font-medium text-accent hover:bg-accent-tint"
          aria-label={`Lihat ${district.nama} di peta`}
        >
          <MapPin size={16} strokeWidth={1.5} aria-hidden />
          Lihat di peta
        </Link>
        <Link
          to={`/statistik?k=${district.slug}`}
          className="tap-h inline-flex items-center gap-1 text-body font-medium text-ink-2 underline-offset-4 hover:text-ink-1 hover:underline"
          aria-label={`Statistik ${district.nama}`}
        >
          Statistik
          <ChevronRight size={16} strokeWidth={1.5} aria-hidden />
        </Link>
      </div>
    </article>
  );
}

export function DistrictCardSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-3 rounded-card border border-hairline bg-surface p-5">
      <div className="flex items-start justify-between">
        <span className="block h-5 w-1/2 rounded-control bg-sunken" />
        <span className="block h-12 w-12 rounded-control bg-sunken" />
      </div>
      <span className="block h-3 w-1/3 rounded-control bg-sunken" />
      <span className="block h-3 w-3/4 rounded-control bg-sunken" />
    </div>
  );
}
