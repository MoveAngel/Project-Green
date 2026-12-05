import { useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDistrictIndex } from './useDistricts';
import { useToast } from '@/components/ui/Toast';

interface Options {
  /** Slug used when `?k` is absent (statistics page: `cibinong`, §9.5). Map has none (DEV-11). */
  defaultSlug?: string;
}

/**
 * Two-way binding between `?k=` and the selected district (TD-03). Accepts slugs, legacy names
 * (`?k=Babakan%20Madang`) and Kemendagri codes, normalising the URL to the slug with `replace`.
 * Unknown values show the §11 toast and drop back to the default view.
 */
export function useDistrictSelection({ defaultSlug }: Options = {}) {
  const [params, setParams] = useSearchParams();
  const k = params.get('k');
  const { index, isLoading, isError, refetch } = useDistrictIndex();
  const toast = useToast();
  const warned = useRef<string | null>(null);

  const resolved = index?.resolve(k);
  const selected = resolved ?? (!k && defaultSlug ? index?.bySlug.get(defaultSlug) : undefined) ?? null;

  const select = useCallback(
    (slug: string | null, opts: { replace?: boolean } = {}) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (slug) next.set('k', slug);
          else next.delete('k');
          return next;
        },
        { replace: opts.replace ?? false, preventScrollReset: true },
      );
    },
    [setParams],
  );

  useEffect(() => {
    if (!index) return;
    if (k && resolved && resolved.slug !== k) {
      select(resolved.slug, { replace: true });
    } else if (k && !resolved) {
      if (warned.current !== k) {
        warned.current = k;
        toast.show(`Kecamatan "${k}" tidak ditemukan`);
      }
      select(defaultSlug ?? null, { replace: true });
    } else if (!k && defaultSlug) {
      select(defaultSlug, { replace: true });
    }
  }, [index, k, resolved, defaultSlug, select, toast]);

  return { k, selected, select, index, isLoading, isError, refetch };
}
