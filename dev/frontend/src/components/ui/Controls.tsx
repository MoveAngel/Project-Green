import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

/* ----------------------------------------------------------------- Segmented control */

interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

/**
 * Segmented control with radio-group semantics (§7.2): `h-9`, hairline, selected = raised + inset hairline.
 * Arrow keys move and select (roving tabindex).
 */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % options.length;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + options.length) % options.length;
    if (next < 0) return;
    e.preventDefault();
    const opt = options[next];
    if (!opt) return;
    onChange(opt.value);
    refs.current[next]?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('flex h-9 w-full rounded-control border border-hairline bg-surface p-0.5 tap-h', className)}
    >
      {options.map((o, i) => {
        const checked = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn(
              'flex-1 rounded-tag px-2 text-body transition-colors',
              checked ? 'bg-raised font-medium text-ink-1 shadow-row-active' : 'text-ink-2 hover:text-ink-1',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ----------------------------------------------------------------- Checkbox row */

/** 36px checkbox row: custom 18px box (`rounded-tag`, control border, accent when checked). */
export function CheckboxRow({
  checked,
  onChange,
  label,
  swatch,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  swatch?: ReactNode;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="tap-h flex h-9 cursor-pointer items-center gap-2 rounded-control px-2 hover:bg-raised">
      <span className="relative flex h-5 w-5 items-center justify-center">
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span
          aria-hidden
          className={cn(
            'flex h-4 w-4 items-center justify-center rounded-tag border transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent',
            checked ? 'border-accent bg-accent text-surface' : 'border-control bg-surface',
          )}
        >
          {checked ? <Check size={12} strokeWidth={2} /> : null}
        </span>
      </span>
      {swatch}
      <span className="text-body text-ink-1">{label}</span>
    </label>
  );
}

/* ----------------------------------------------------------------- Accordion */

/** Accordion (§12): instant height change, 200ms content fade, chevron rotates via transform. */
export function Accordion({ title, children, defaultOpen = false }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="tap-h flex h-9 w-full items-center justify-between rounded-control px-2 text-caption font-medium text-ink-2 hover:bg-raised hover:text-ink-1"
      >
        {title}
        <ChevronDown
          size={16}
          strokeWidth={1.5}
          aria-hidden
          className={cn('transition-transform duration-fast', open && 'rotate-180')}
        />
      </button>
      {open ? (
        <div id={id} className="enter-fade pt-2">
          {children}
        </div>
      ) : null}
    </div>
  );
}

/* ----------------------------------------------------------------- Section label */

export function SectionLabel({ children, count, id }: { children: ReactNode; count?: ReactNode; id?: string }) {
  return (
    <div className="mb-2 flex items-baseline justify-between px-2">
      <h3 id={id} className="text-caption font-medium text-ink-2">
        {children}
      </h3>
      {count !== undefined ? <span className="text-meta text-ink-3">{count}</span> : null}
    </div>
  );
}
