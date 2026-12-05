import { useEffect, useState, useSyncExternalStore } from 'react';
import { connectivityStore } from '@/api/client';

export function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useMediaQuery(query: string): boolean {
  const get = () => (typeof window === 'undefined' ? false : window.matchMedia(query).matches);
  return useSyncExternalStore(
    (cb) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', cb);
      return () => mql.removeEventListener('change', cb);
    },
    get,
    () => false,
  );
}

export function usePrefersReducedMotion(): boolean {
  return useMediaQuery('(prefers-reduced-motion: reduce)');
}

export function useIsDesktop(): boolean {
  return useMediaQuery('(min-width: 1024px)');
}

export function useConnectivity() {
  return useSyncExternalStore(connectivityStore.subscribe, connectivityStore.getSnapshot, connectivityStore.getSnapshot);
}

/** `{Halaman} · WebGIS Kabupaten Bogor` (§5.1) */
export function useDocumentTitle(page: string | null) {
  useEffect(() => {
    document.title = page ? `${page} · WebGIS Kabupaten Bogor` : 'WebGIS Kabupaten Bogor';
  }, [page]);
}

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

/** Global `/` shortcut focusing a search field (§7.2, §8.1, §12). */
export function useSlashFocus(ref: React.RefObject<HTMLInputElement | null>, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      const el = ref.current;
      if (!el || el.offsetParent === null) return;
      e.preventDefault();
      el.focus();
      el.select();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ref, enabled]);
}

/** Close a popover when focus or a pointer press lands outside `ref`. */
export function useDismissOutside(ref: React.RefObject<HTMLElement | null>, open: boolean, onDismiss: () => void) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: Event) => {
      const el = ref.current;
      if (el && e.target instanceof Node && !el.contains(e.target)) onDismiss();
    };
    document.addEventListener('pointerdown', handler);
    document.addEventListener('focusin', handler);
    return () => {
      document.removeEventListener('pointerdown', handler);
      document.removeEventListener('focusin', handler);
    };
  }, [ref, open, onDismiss]);
}

/** True once a request has been pending for more than `ms` (shows `Memuat {x}`, §11). */
export function useSlowFlag(pending: boolean, ms = 1000): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!pending) {
      setSlow(false);
      return;
    }
    const t = window.setTimeout(() => setSlow(true), ms);
    return () => window.clearTimeout(t);
  }, [pending, ms]);
  return slow;
}
