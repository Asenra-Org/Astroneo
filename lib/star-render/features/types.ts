import type * as THREE from 'three';

export type RGB = [number, number, number];

/** Common contract for every render feature builder. */
export interface FeatureHandle {
  object3D: THREE.Object3D;
  tick: (dt: number) => void;
  dispose: () => void;
}
