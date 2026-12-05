import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { getDistrictDetail, getDistrictStats, getStatsSummary } from '@/api/endpoints';

const HOUR = 60 * 60 * 1000;

export function useStatisticsSummary() {
  return useQuery({ queryKey: ['stats', 'summary'], queryFn: ({ signal }) => getStatsSummary(signal), staleTime: HOUR });
}

export function useDistrictStatistics(slug: string | null) {
  return useQuery({
    queryKey: ['stats', 'district', slug],
    queryFn: ({ signal }) => getDistrictStats(slug as string, signal),
    enabled: Boolean(slug),
    staleTime: HOUR,
    placeholderData: keepPreviousData,
  });
}

export function useDistrictDetail(slug: string | null, includeGeometry: boolean) {
  return useQuery({
    queryKey: ['district', slug, includeGeometry],
    queryFn: ({ signal }) => getDistrictDetail(slug as string, includeGeometry, signal),
    enabled: Boolean(slug),
    staleTime: HOUR,
    placeholderData: keepPreviousData,
  });
}
