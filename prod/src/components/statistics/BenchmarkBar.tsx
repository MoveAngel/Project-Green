import { cn } from '@/lib/cn';

/**
 * Benchmark bar (§9.3): caption label row, 8px raised track, accent fill (scaleX from the left on
 * first mount only), 2×16 ink tick at the reference with its label underneath.
 */
export function BenchmarkBar({
  label,
  value,
  fillPercent,
  markerPercent,
  markerLabel,
  caption,
  className,
}: {
  label: string;
  value: string;
  fillPercent: number;
  markerPercent: number;
  markerLabel: string;
  caption?: string;
  className?: string;
}) {
  const fill = Math.min(100, Math.max(0, fillPercent));
  const marker = Math.min(100, Math.max(0, markerPercent));
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-caption text-ink-2">{label}</span>
        <span className="text-caption font-medium text-ink-1">{value}</span>
      </div>
      <div
        className="relative h-2 w-full rounded-tag bg-raised"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(fill)}
        aria-valuetext={`${value}; ${markerLabel}`}
      >
        <div className="absolute inset-y-0 left-0 overflow-hidden rounded-tag" style={{ width: `${fill}%` }}>
          <div className="bar-grow h-full w-full bg-accent" />
        </div>
        <span aria-hidden className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 bg-ink-1" style={{ left: `${marker}%` }} />
      </div>
      <div className="relative h-4">
        <span
          className="absolute whitespace-nowrap text-meta text-ink-3"
          style={marker < 15 ? { left: 0 } : marker > 85 ? { right: 0 } : { left: `${marker}%`, transform: 'translateX(-50%)' }}
        >
          {markerLabel}
        </span>
      </div>
      {caption ? <span className="text-meta text-ink-3">{caption}</span> : null}
    </div>
  );
}
