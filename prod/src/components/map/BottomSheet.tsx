import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type SheetSnap = 'peek' | 'half' | 'full';
const ORDER: SheetSnap[] = ['peek', 'half', 'full'];
const PEEK = 72;

/**
 * Mobile/tablet bottom sheet (§7.6): snap points peek 72px · half 50dvh · full (container − 12px).
 * Drag via pointer events on the handle, transforms only, velocity snapping; the handle is a
 * button whose Enter/Space cycles the snap points.
 */
export function BottomSheet({
  snap,
  onSnapChange,
  containerHeight,
  header,
  children,
  scrollable = true,
}: {
  snap: SheetSnap;
  onSnapChange: (s: SheetSnap) => void;
  containerHeight: number;
  header: ReactNode;
  children: ReactNode;
  scrollable?: boolean;
}) {
  const full = Math.max(PEEK + 120, containerHeight - 12);
  const half = Math.min(full, Math.round(window.innerHeight * 0.5));
  const heights: Record<SheetSnap, number> = { peek: PEEK, half, full };
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ y: number; t: number; offset: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  const restOffset = full - heights[snap];
  const offset = drag ?? restOffset;
  const visibleHeight = full - offset;

  useEffect(() => {
    setDrag(null);
  }, [snap]);

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { y: e.clientY, t: performance.now(), offset: restOffset, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const s = start.current;
    if (!s) return;
    const dy = e.clientY - s.y;
    if (Math.abs(dy) > 4) s.moved = true;
    if (!s.moved) return;
    setDrag(Math.min(full - PEEK, Math.max(0, s.offset + dy)));
  };
  const onPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const s = start.current;
    start.current = null;
    if (!s || !s.moved) return;
    suppressClick.current = true;
    const dy = e.clientY - s.y;
    const v = dy / Math.max(1, performance.now() - s.t); // px per ms, + = down
    const current = Math.min(full - PEEK, Math.max(0, s.offset + dy));
    const visible = full - current;
    let next: SheetSnap;
    if (Math.abs(v) > 0.5) {
      const idx = ORDER.indexOf(snap);
      next = ORDER[Math.min(2, Math.max(0, idx + (v < 0 ? 1 : -1)))] ?? snap;
    } else {
      next = ORDER.reduce((best, k) => (Math.abs(heights[k] - visible) < Math.abs(heights[best] - visible) ? k : best), 'peek' as SheetSnap);
    }
    setDrag(null);
    onSnapChange(next);
  };
  const cycle = () => {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    const idx = ORDER.indexOf(snap);
    onSnapChange(ORDER[(idx + 1) % ORDER.length] ?? 'peek');
  };

  return (
    <section
      aria-label="Panel peta"
      className={cn(
        'sheet-panel absolute bottom-0 left-0 right-0 z-sheet flex flex-col rounded-t-panel border border-b-0 border-strong bg-surface shadow-map md:left-4 md:right-auto md:w-full md:max-w-120',
        drag !== null && 'is-dragging',
      )}
      style={{ height: `${full}px`, transform: `translateY(${offset}px)` }}
    >
      <button
        type="button"
        aria-label="Ubah tinggi panel"
        aria-expanded={snap !== 'peek'}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          start.current = null;
          setDrag(null);
        }}
        onClick={cycle}
        className="flex h-6 w-full shrink-0 cursor-grab items-center justify-center rounded-t-panel active:cursor-grabbing"
      >
        <span aria-hidden className="h-1 w-10 rounded-tag bg-ink-1/20" />
      </button>
      <div className="shrink-0 px-4 pb-2">{header}</div>
      <div
        className={cn('min-h-0', scrollable ? 'overflow-y-auto overscroll-contain' : 'overflow-hidden')}
        style={{ height: `${Math.max(0, visibleHeight - PEEK)}px` }}
      >
        {children}
      </div>
    </section>
  );
}
