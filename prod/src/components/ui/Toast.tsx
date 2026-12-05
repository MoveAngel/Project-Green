import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

interface ToastAction {
  label: string;
  onClick: () => void;
}
interface ToastItem {
  id: number;
  message: string;
  action?: ToastAction;
  persistent?: boolean;
}
type Placement = 'page' | 'map';

interface ToastApi {
  show: (message: string, opts?: { action?: ToastAction; persistent?: boolean }) => void;
  setPlacement: (p: Placement) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/**
 * Toasts (§11): bottom-centre on mobile, bottom-left on desktop (beside the sidebar / above the
 * legend on `/peta`). `role="status"`, 4 s auto-dismiss unless the toast carries an action.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const [placement, setPlacement] = useState<Placement>('page');
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);

  const show = useCallback<ToastApi['show']>((message, opts = {}) => {
    seq.current += 1;
    const id = seq.current;
    setItems((xs) => [...xs.filter((x) => x.message !== message).slice(-2), { id, message, ...opts }]);
  }, []);

  const api = useMemo(() => ({ show, setPlacement }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className={cn(
          'pointer-events-none fixed z-toast flex flex-col gap-2',
          placement === 'map' ? 'toast-region-map' : 'toast-region-page',
        )}
        role="status"
        aria-live="polite"
      >
        {items.map((t) => (
          <ToastView key={t.id} item={t} onDismiss={() => dismiss(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({ item, onDismiss }: { item: ToastItem; onDismiss: () => void }) {
  useEffect(() => {
    if (item.action || item.persistent) return;
    const t = window.setTimeout(onDismiss, 4000);
    return () => window.clearTimeout(t);
  }, [item, onDismiss]);

  return (
    <div className="enter-fade pointer-events-auto flex max-w-90 items-center gap-3 rounded-control border border-strong bg-surface px-4 py-3 text-body text-ink-1 shadow-float">
      <span className="min-w-0 flex-1">{item.message}</span>
      {item.action ? (
        <button
          type="button"
          className="press tap-h shrink-0 rounded-control px-2 font-medium text-accent hover:bg-raised"
          onClick={() => {
            item.action?.onClick();
            onDismiss();
          }}
        >
          {item.action.label}
        </button>
      ) : null}
      <button
        type="button"
        aria-label="Tutup pemberitahuan"
        className="tap -mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-ink-2 hover:bg-raised hover:text-ink-1"
        onClick={onDismiss}
      >
        <X size={16} strokeWidth={1.5} aria-hidden />
      </button>
    </div>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
