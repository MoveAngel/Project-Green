import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { cn } from '@/lib/cn';

/** Keycap hint (`/`): tag radius, hairline, meta 12. */
export function Keycap({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-tag border border-hairline bg-surface px-1 font-sans text-meta text-ink-3">
      {children}
    </kbd>
  );
}

interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'onChange'> {
  value: string;
  onValueChange: (v: string) => void;
  label: string;
  showKeycap?: boolean;
  tall?: boolean;
}

/**
 * 40px search field (§7.2/§8.1): `Search` icon in a 20px box, placeholder `Cari`,
 * trailing `/` keycap, clear button once there is text.
 */
export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  { value, onValueChange, label, showKeycap = true, tall = false, className, placeholder = 'Cari', ...rest },
  ref,
) {
  return (
    <div className={cn('relative flex items-center', className)}>
      <span className="pointer-events-none absolute left-3 flex h-5 w-5 items-center justify-center text-ink-3">
        <Search size={18} strokeWidth={1.5} aria-hidden />
      </span>
      <input
        ref={ref}
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        className={cn(
          'w-full appearance-none rounded-control border border-control bg-surface pl-10 pr-12 text-body text-ink-1',
          'transition-colors hover:border-ink-3',
          tall ? 'h-11' : 'h-10 tap-h',
        )}
        {...rest}
      />
      <span className="absolute right-2 flex items-center">
        {value ? (
          <button
            type="button"
            aria-label="Hapus pencarian"
            onClick={() => onValueChange('')}
            className="tap flex h-8 w-8 items-center justify-center rounded-control text-ink-2 hover:bg-raised hover:text-ink-1"
          >
            <X size={16} strokeWidth={1.5} aria-hidden />
          </button>
        ) : showKeycap ? (
          <span className="pr-1" aria-hidden>
            <Keycap>/</Keycap>
          </span>
        ) : null}
      </span>
    </div>
  );
});

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  visibleLabel?: boolean;
  wrapperClassName?: string;
}

/** Native `<select>` styled per §11 (40px, control border). */
export function Select({ label, visibleLabel = true, className, wrapperClassName, children, id, ...rest }: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  return (
    <div className={cn('flex items-center gap-2', wrapperClassName)}>
      <label htmlFor={selectId} className={cn('text-body text-ink-2', !visibleLabel && 'sr-only')}>
        {label}
      </label>
      <div className="relative min-w-0 flex-1">
        <select
          id={selectId}
          className={cn(
            'tap-h h-10 w-full cursor-pointer appearance-none rounded-control border border-control bg-surface pl-3 pr-10 text-body text-ink-1 transition-colors hover:border-ink-3',
            className,
          )}
          {...rest}
        >
          {children}
        </select>
        <ChevronDown
          size={16}
          strokeWidth={1.5}
          aria-hidden
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-2"
        />
      </div>
    </div>
  );
}
