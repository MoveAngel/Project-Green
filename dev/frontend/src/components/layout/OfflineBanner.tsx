import { TriangleAlert } from 'lucide-react';
import { useConnectivity } from '@/hooks/useUtils';

/**
 * Persistent status banner under the nav (§11). Two causes, one pattern:
 * the browser is offline, or the API is unreachable and the static `/data` mirror is in use.
 */
export function OfflineBanner() {
  const { browserOnline, backend } = useConnectivity();
  if (browserOnline && backend !== 'fallback') return null;
  const message = !browserOnline
    ? 'Anda sedang offline. Data terakhir ditampilkan'
    : 'Server data tidak terjangkau. Menampilkan salinan data statis';
  return (
    <div role="status" className="border-b border-hairline bg-raised">
      <div className="mx-auto flex max-w-page items-center gap-2 px-4 py-2 text-caption text-ink-1 md:px-6 lg:px-8">
        <TriangleAlert size={16} strokeWidth={1.5} aria-hidden className="shrink-0 text-ochre-ink" />
        <span>{message}</span>
      </div>
    </div>
  );
}
