import { useRef, useState, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { ImageOff } from 'lucide-react';
import type { DistrictMetadata } from '@/api/types';
import { formatCoordinates } from '@/lib/format';
import { cn } from '@/lib/cn';

interface Plate {
  key: 'pakansari' | 'sentul' | 'puncak';
  slug: string;
  caption: string;
  alt: string;
  size: number;
  position: string;
}

/** Photo → district mapping (§3.6). Plates are pre-cropped 1:1 at native resolution (no upscale). */
const PLATES: readonly Plate[] = [
  {
    key: 'pakansari',
    slug: 'cibinong',
    caption: 'Stadion Pakansari, Cibinong',
    alt: 'Foto udara Stadion Pakansari di Cibinong dengan Gunung Salak di cakrawala',
    size: 495,
    position: '50% 45%',
  },
  {
    key: 'sentul',
    slug: 'babakan-madang',
    caption: 'Sirkuit Sentul, Babakan Madang',
    alt: 'Foto udara Sirkuit Sentul di Babakan Madang dengan sungai dan lapangan rumput',
    size: 495,
    position: '50% 50%',
  },
  {
    key: 'puncak',
    slug: 'cisarua',
    caption: 'Kebun teh Puncak, Cisarua',
    alt: 'Bukit kebun teh bertingkat dengan gardu pandang di Puncak, Cisarua',
    size: 386,
    position: '38% 60%',
  },
];

/**
 * Plate viewer (§6.2, DEV-4): user-driven, autoplay off. Framed 1:1 plate with a 4px mat, caption
 * below on canvas (never over the photo), three 4:3 thumbnail buttons with roving tabindex.
 */
export function HeroCarousel({ districts }: { districts: Map<string, DistrictMetadata> | null }) {
  const [active, setActive] = useState(0);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const thumbs = useRef<(HTMLButtonElement | null)[]>([]);
  const plate = PLATES[active] ?? PLATES[0]!;
  const district = districts?.get(plate.slug);

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % PLATES.length;
    if (e.key === 'ArrowLeft') next = (i - 1 + PLATES.length) % PLATES.length;
    if (next < 0) return;
    e.preventDefault();
    setActive(next);
    thumbs.current[next]?.focus();
  };

  return (
    <div className="flex w-full max-w-plate flex-col gap-4">
      <div className="relative aspect-square w-full overflow-hidden rounded-card border border-hairline bg-surface p-1">
        <div className="relative h-full w-full overflow-hidden rounded-control bg-sunken">
          {PLATES.map((p, i) =>
            failed[p.key] ? (
              <div
                key={p.key}
                className={cn(
                  'absolute inset-0 flex flex-col items-center justify-center gap-2 text-ink-3 transition-opacity duration-sheet',
                  i === active ? 'opacity-100' : 'opacity-0',
                )}
                aria-hidden={i !== active}
              >
                <ImageOff size={18} strokeWidth={1.5} aria-hidden />
                <span className="text-caption text-ink-2">Foto tidak dapat dimuat</span>
              </div>
            ) : (
              <picture key={p.key}>
                <source type="image/avif" srcSet={`/images/${p.key}.avif`} />
                <source type="image/webp" srcSet={`/images/${p.key}.webp`} />
                <img
                  src={`/images/${p.key}.jpg`}
                  alt={i === active ? p.alt : ''}
                  aria-hidden={i !== active}
                  width={p.size}
                  height={p.size}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  {...(i === 0 ? { fetchpriority: 'high' } : {})}
                  onError={() => setFailed((f) => ({ ...f, [p.key]: true }))}
                  style={{ objectPosition: p.position }}
                  className={cn(
                    'absolute inset-0 h-full w-full object-cover transition-opacity duration-sheet',
                    i === active ? 'opacity-100' : 'opacity-0',
                  )}
                />
              </picture>
            ),
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 sm:flex sm:gap-3" role="group" aria-label="Pilih foto wilayah">
        {PLATES.map((p, i) => (
          <button
            key={p.key}
            ref={(el) => {
              thumbs.current[i] = el;
            }}
            type="button"
            tabIndex={i === active ? 0 : -1}
            aria-current={i === active ? 'true' : undefined}
            aria-label={`Tampilkan foto ${i + 1}: ${p.caption}`}
            onClick={() => setActive(i)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn(
              'aspect-thumb overflow-hidden rounded-control border border-hairline bg-sunken sm:w-30',
              i === active && 'ring-2 ring-accent ring-offset-2 ring-offset-canvas',
            )}
          >
            <picture>
              <source type="image/webp" srcSet={`/images/${p.key}-thumb.webp`} />
              <img src={`/images/${p.key}-thumb.jpg`} alt="" width={240} height={180} loading="lazy" decoding="async" className="h-full w-full object-cover" />
            </picture>
          </button>
        ))}
      </div>

      <div aria-live="polite" className="flex flex-col gap-1">
        <p className="text-body font-medium text-ink-1">{plate.caption}</p>
        <p className="flex flex-wrap items-center gap-x-2 text-meta text-ink-3">
          {district ? (
            <span>
              {district.kode} · {formatCoordinates(district.centroid.lat, district.centroid.lng)}
            </span>
          ) : (
            <span aria-hidden className="inline-block h-4 w-60 rounded-tag bg-sunken" />
          )}
          <Link to={`/peta?k=${plate.slug}`} className="text-accent underline underline-offset-4 hover:text-accent-hover">
            Lihat di peta
          </Link>
        </p>
      </div>
    </div>
  );
}
