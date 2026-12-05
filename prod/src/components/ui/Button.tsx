import { forwardRef, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet';
export type ButtonSize = 'default' | 'hero';

const base =
  'press inline-flex items-center justify-center gap-2 rounded-control font-medium text-body whitespace-nowrap select-none disabled:cursor-not-allowed';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-surface hover:bg-accent-hover disabled:bg-raised disabled:text-ink-3',
  secondary: 'border border-strong bg-surface text-ink-1 hover:bg-raised disabled:text-ink-3',
  quiet: 'text-ink-2 hover:text-ink-1 hover:underline underline-offset-4',
};

const sizes: Record<ButtonSize, string> = {
  default: 'h-9 px-4 tap-h',
  hero: 'h-11 px-5',
};

export function buttonClass(variant: ButtonVariant = 'secondary', size: ButtonSize = 'default', extra?: string) {
  return cn(base, variants[variant], variant === 'quiet' ? 'h-9 px-0 tap-h' : sizes[size], extra);
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'default', className, type = 'button', ...rest },
  ref,
) {
  return <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...rest} />;
});

interface LinkButtonProps extends LinkProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function LinkButton({ variant = 'secondary', size = 'default', className, ...rest }: LinkButtonProps) {
  return <Link className={buttonClass(variant, size, className)} {...rest} />;
}

/** Quiet text link with a trailing `ChevronRight` (§11 Quiet / link). */
export function TextLink({ to, children, className }: { to: LinkProps['to']; children: ReactNode; className?: string }) {
  return (
    <Link
      to={to}
      className={cn(
        'press tap-h inline-flex items-center gap-1 rounded-control text-body font-medium text-ink-2 underline-offset-4 hover:text-ink-1 hover:underline',
        className,
      )}
    >
      {children}
      <ChevronRight size={16} strokeWidth={1.5} aria-hidden />
    </Link>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  size?: 'sm' | 'md';
}

/** Icon-only button: 36×36 fine pointer (32 in compact rows), 44×44 coarse. Always labelled. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, size = 'md', className, type = 'button', children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'press tap inline-flex shrink-0 items-center justify-center rounded-control text-ink-2 hover:bg-raised hover:text-ink-1',
        size === 'sm' ? 'h-8 w-8' : 'h-9 w-9',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
});

export function ExternalLink({ className, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      target="_blank"
      rel="noreferrer noopener"
      className={cn('text-accent underline underline-offset-4 hover:text-accent-hover', className)}
      {...rest}
    />
  );
}
