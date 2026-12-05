import type { BogorZone, DistrictMetadata } from './district.js';

/** Compact district ranking item */
export type DistrictRankingItem = Pick<
  DistrictMetadata,
  'kode' | 'slug' | 'nama' | 'luasKm2' | 'zona' | 'rank'
>;

/** Aggregated zone statistics */
export interface ZoneStatistic {
  zona: BogorZone;
  label: string;
  districtCount: number;
  totalAreaKm2: number;
  sharePercent: number;
}

/** Pre-aggregated statistics for /statistik overview charts */
export interface RegencyStatisticsSummary {
  districtCount: number;
  totalAreaKm2: number;
  averageAreaKm2: number;
  medianRank: number;
  largest: DistrictRankingItem;
  smallest: DistrictRankingItem;
  top10ByArea: DistrictRankingItem[];
  bottom5ByArea: DistrictRankingItem[];
  zoneBreakdown: ZoneStatistic[];
}

/** Single-district benchmark payload for /statistik detail panel */
export interface DistrictStatisticsComparison {
  district: DistrictMetadata;
  maxAreaKm2: number;
  averageAreaKm2: number;
  medianRank: number;
  areaPercentOfMax: number;
  averageMarkerPercent: number;
  areaDeltaVsAverageKm2: number;
  areaDeltaVsAveragePercent: number;
  rankProgressPercent: number;
  medianMarkerPercent: number;
  zoneSharePercent: number;
  regencySharePercent: number;
  inTop10: boolean;
}
