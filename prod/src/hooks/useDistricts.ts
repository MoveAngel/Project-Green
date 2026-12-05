import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { slugify } from '@gis-bogor/shared/utils/slug';
import { getDistricts, getMeta } from '@/api/endpoints';
import type { DistrictMetadata } from '@/api/types';

const HOUR = 60 * 60 * 1000;

export function useRegencyMeta() {
  return useQuery({ queryKey: ['meta'], queryFn: ({ signal }) => getMeta(signal), staleTime: HOUR });
}

export function useDistricts() {
  return useQuery({ queryKey: ['districts'], queryFn: ({ signal }) => getDistricts(signal), staleTime: HOUR });
}

export interface DistrictIndex {
  list: DistrictMetadata[];
  bySlug: Map<string, DistrictMetadata>;
  /** Resolve a `?k=` value: slug, legacy name (`Babakan Madang`) or Kemendagri code. */
  resolve: (k: string | null | undefined) => DistrictMetadata | undefined;
}

export function buildDistrictIndex(list: DistrictMetadata[]): DistrictIndex {
  const bySlug = new Map(list.map((d) => [d.slug, d]));
  const byKode = new Map(list.map((d) => [d.kode, d]));
  return {
    list,
    bySlug,
    resolve: (k) => {
      if (!k) return undefined;
      const raw = k.trim();
      return bySlug.get(raw) ?? byKode.get(raw) ?? bySlug.get(slugify(raw));
    },
  };
}

export function useDistrictIndex(): { index: DistrictIndex | null; isLoading: boolean; isError: boolean; refetch: () => void } {
  const q = useDistricts();
  const index = useMemo(() => (q.data ? buildDistrictIndex(q.data) : null), [q.data]);
  return { index, isLoading: q.isLoading, isError: q.isError, refetch: () => void q.refetch() };
}
