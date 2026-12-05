import { useCallback, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ProgressInfo } from '@/api/client';
import { getEnclaveGeo, getKabupatenGeo, getKecamatanGeo, getLandmarks } from '@/api/endpoints';

const DAY = 24 * 60 * 60 * 1000;
type LayerKey = 'kec' | 'kab' | 'enc';

/**
 * Loads the three boundary layers, reporting aggregate byte progress for the determinate
 * map-loading bar (§11). Progress is `null` (indeterminate) when sizes are unknown.
 */
export function useGeoJsonLayers() {
  const progressRef = useRef<Record<LayerKey, ProgressInfo>>({
    kec: { loaded: 0, total: null },
    kab: { loaded: 0, total: null },
    enc: { loaded: 0, total: null },
  });
  const [progress, setProgress] = useState<number | null>(null);
  const frame = useRef<number | null>(null);

  const report = useCallback((key: LayerKey) => (p: ProgressInfo) => {
    progressRef.current[key] = p;
    if (frame.current !== null) return;
    frame.current = window.requestAnimationFrame(() => {
      frame.current = null;
      const parts = Object.values(progressRef.current);
      if (parts.some((x) => x.total === null)) {
        setProgress(null);
        return;
      }
      const total = parts.reduce((s, x) => s + (x.total ?? 0), 0);
      const loaded = parts.reduce((s, x) => s + Math.min(x.loaded, x.total ?? x.loaded), 0);
      setProgress(total > 0 ? loaded / total : null);
    });
  }, []);

  const kec = useQuery({
    queryKey: ['geo', 'kec'],
    queryFn: ({ signal }) => getKecamatanGeo(signal, report('kec')),
    staleTime: DAY,
    gcTime: DAY,
  });
  const kab = useQuery({
    queryKey: ['geo', 'kab'],
    queryFn: ({ signal }) => getKabupatenGeo(signal, report('kab')),
    staleTime: DAY,
    gcTime: DAY,
  });
  const enc = useQuery({
    queryKey: ['geo', 'enc'],
    queryFn: ({ signal }) => getEnclaveGeo(signal, report('enc')),
    staleTime: DAY,
    gcTime: DAY,
  });

  const isLoading = kec.isLoading || kab.isLoading;
  const isError = kec.isError || kab.isError;
  const retry = () => {
    void kec.refetch();
    void kab.refetch();
    void enc.refetch();
  };
  const error = kec.error ?? kab.error ?? null;
  return { kec: kec.data, kab: kab.data, enc: enc.data, isLoading, isError, error, retry, progress };
}

/** Kabupaten outline only (mini-map). */
export function useKabupatenGeo() {
  return useQuery({ queryKey: ['geo', 'kab'], queryFn: ({ signal }) => getKabupatenGeo(signal), staleTime: DAY, gcTime: DAY });
}

export function useLandmarks() {
  return useQuery({ queryKey: ['landmarks'], queryFn: ({ signal }) => getLandmarks(signal), staleTime: DAY });
}
