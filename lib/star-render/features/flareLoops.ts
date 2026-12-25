import * as THREE from 'three';
import { mulberry32 } from '../prng';
import type { FeatureHandle, RGB } from './types';

export interface FlareLoopsParams {
  count: number;
  /** Photosphere radius in world units. */
  baseRadius: number;
  /** Apex height as a fraction of baseRadius. */
  height: number;
  /** Opacity 0..1.2. */
  strength: number;
  color: RGB;
  coreColor: RGB;
  seed: number;
  /** Max |latitude| of footpoints in radians (active belts). */
  maxLatitude?: number;
  /** Non-uniform scale (oblate stars). */
  scale?: RGB;
}

const VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAG = `
  uniform float uTime;
  uniform vec3 uColor;
  uniform vec3 uCoreColor;
  uniform float uStrength;
  uniform float uPhase;
  varying vec2 vUv;
  void main() {
    float archMask = sin(vUv.x * 3.14159265);
    float flow = 0.55 + 0.45 * sin(vUv.x * 18.0 - uTime * 3.2 + uPhase);
    float flicker = 0.78 + 0.22 * sin(uTime * 1.9 + uPhase * 2.7);
    vec3 col = mix(uColor, uCoreColor, pow(archMask, 1.5) * 0.7);
    float alpha = pow(archMask, 1.35) * flow * flicker * uStrength;
    gl_FragColor = vec4(col * 1.4, clamp(alpha, 0.0, 0.9));
  }
`;

const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** Procedural 3D magnetic prominence arches anchored to the photosphere. */
export function createFlareLoops(p: FlareLoopsParams): FeatureHandle {
  const rand = mulberry32(p.seed);
  const group = new THREE.Group();
  const time = { value: rand() * 100 };
  const disposables: Array<{ dispose: () => void }> = [];
  const [sx, sy, sz] = p.scale ?? [1, 1, 1];
  const maxLat = p.maxLatitude ?? 0.75;

  for (let i = 0; i < p.count; i++) {
    const lon = (i / p.count) * Math.PI * 2 + (rand() - 0.5) * 0.9;
    const lat = (rand() * 2 - 1) * maxLat;
    const span = 0.24 + rand() * 0.28;
    const height = p.baseRadius * p.height * (0.65 + rand() * 0.7);
    const tilt = (rand() - 0.5) * 1.1;

    const pts: THREE.Vector3[] = [];
    const steps = 16;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const angle = (t - 0.5) * span;
      const r = p.baseRadius * 0.97 + Math.sin(t * Math.PI) * height;
      const v = new THREE.Vector3(
        Math.sin(angle) * r * Math.cos(tilt),
        Math.sin(angle) * r * Math.sin(tilt),
        Math.cos(angle) * r
      );
      v.applyAxisAngle(X_AXIS, lat).applyAxisAngle(Y_AXIS, lon);
      pts.push(v.set(v.x * sx, v.y * sy, v.z * sz));
    }

    const geo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(pts),
      24,
      p.baseRadius * (0.012 + rand() * 0.014),
      6,
      false
    );
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uTime: time,
        uColor: { value: new THREE.Color(...p.color) },
        uCoreColor: { value: new THREE.Color(...p.coreColor) },
        uStrength: { value: p.strength * (0.55 + rand() * 0.45) },
        uPhase: { value: rand() * Math.PI * 2 },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposables.push(geo, mat);
    group.add(new THREE.Mesh(geo, mat));
  }

  return {
    object3D: group,
    tick: (dt) => {
      time.value += dt;
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
