import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { geocode, getElevation, getWeather } from '@/api/endpoints';
import type { DistrictMetadata } from '@/api/types';

const MIN15 = 15 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

/** Weather around the district centroid (Open-Meteo proxy, 15 min). Never throws into the UI. */
export function useWeather(district: DistrictMetadata | null) {
  return useQuery({
    queryKey: ['weather', district?.slug],
    queryFn: ({ signal }) => getWeather(district!.slug, district!.centroid.lat, district!.centroid.lng, signal),
    enabled: Boolean(district),
    staleTime: MIN15,
    retry: 0,
  });
}

/** Elevation of the centroid (Open-Meteo proxy, 24 h). */
export function useElevation(district: DistrictMetadata | null) {
  return useQuery({
    queryKey: ['elevation', district?.slug],
    queryFn: ({ signal }) => getElevation(district!.centroid.lat, district!.centroid.lng, signal),
    enabled: Boolean(district),
    staleTime: DAY,
    retry: 0,
  });
}

/** Place search (Nominatim proxy + local matches). Caller debounces; min 2 chars (§7.2). */
export function useGeocode(q: string) {
  const term = q.trim();
  return useQuery({
    queryKey: ['geocode', term.toLocaleLowerCase('id-ID')],
    queryFn: ({ signal }) => geocode(term, signal),
    enabled: term.length >= 2,
    staleTime: DAY,
    retry: 0,
    placeholderData: keepPreviousData,
  });
}
