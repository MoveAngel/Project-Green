import { cn } from '@/lib/cn';

/** Emblem (§3.6): never recoloured or tiled; 40px nav / 32px drawer, 2× WebP for crispness. */
export function Emblem({ size = 40, className }: { size?: 32 | 40; className?: string }) {
  const w = Math.round((size * 507) / 606);
  return (
    <picture>
      <source type="image/webp" srcSet="/images/logonih-40.webp 1x, /images/logonih-80.webp 2x" />
      <img
        src="/images/logonih-80.png"
        alt="Lambang Kabupaten Bogor"
        width={w}
        height={size}
        className={cn(size === 40 ? 'h-10' : 'h-8', 'w-auto', className)}
        decoding="async"
      />
    </picture>
  );
}
