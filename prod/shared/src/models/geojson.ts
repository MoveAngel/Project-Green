import type { BBox, Feature, FeatureCollection, MultiPolygon, Point, Polygon } from 'geojson';
import type { DistrictMetadata, LandmarkProperties } from './district.js';

/** GeoJSON Properties for a Kecamatan Feature */
export interface DistrictFeatureProperties extends DistrictMetadata {
  featureType: 'kec';
}

export type DistrictGeoJsonFeature = Feature<MultiPolygon, DistrictFeatureProperties> & {
  id: string;
  bbox: [number, number, number, number];
};

export interface DistrictFeatureCollection
  extends FeatureCollection<MultiPolygon, DistrictFeatureProperties> {
  bbox: [number, number, number, number];
  features: DistrictGeoJsonFeature[];
}

/** GeoJSON Feature for Kabupaten Bogor outer boundary */
export interface KabupatenFeatureProperties {
  featureType: 'kab';
  nama: string;
  kode: string;
  luasKm2: number;
}

export type KabupatenGeoJsonFeature = Feature<MultiPolygon, KabupatenFeatureProperties> & {
  id: string;
  bbox: [number, number, number, number];
};

/** GeoJSON Feature for Kota Bogor enclave (legacy feature #42) */
export interface EnclaveFeatureProperties {
  featureType: 'enc';
  nama: string;
  kode: string;
  centroid: {
    lat: number;
    lng: number;
  };
}

export type EnclaveGeoJsonFeature = Feature<Polygon, EnclaveFeatureProperties> & {
  id: string;
  bbox: [number, number, number, number];
};

/** Combined administrative boundaries FeatureCollection */
export type AdministrativeBoundaryFeature =
  | DistrictGeoJsonFeature
  | KabupatenGeoJsonFeature
  | EnclaveGeoJsonFeature;

export interface AdministrativeBoundaryCollection
  extends FeatureCollection<
    MultiPolygon | Polygon,
    DistrictFeatureProperties | KabupatenFeatureProperties | EnclaveFeatureProperties
  > {
  bbox: [number, number, number, number];
  features: AdministrativeBoundaryFeature[];
}

/** GeoJSON Point Feature for regional landmarks */
export type LandmarkGeoJsonFeature = Feature<Point, LandmarkProperties> & {
  id: string;
  bbox?: BBox;
};

export interface LandmarkFeatureCollection
  extends FeatureCollection<Point, LandmarkProperties> {
  bbox: [number, number, number, number];
  features: LandmarkGeoJsonFeature[];
}
