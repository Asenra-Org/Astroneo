import * as THREE from 'three';
import { SIMPLEX_GLSL } from '../glsl';
import type { FeatureHandle, RGB } from './types';

export interface DustShellParams {
  /** Outer shell radius in world units. */
  radius: number;
  color: RGB;
  /** Peak opacity 0..1. */
  opacity: number;
  /** 0 = smooth haze, 1 = wispy dust clouds. */
  clumpiness?: number;
  /** 0 = symmetric, 1 = dust piled on the side facing `direction`. */
  asymmetry?: number;
  /** Unit vector (body frame) of the densest side. */
  direction?: RGB;
  /** Nested shells used to fake volume. */
  layers?: number;
  seed?: RGB;
}

const VERT = `
  varying vec3 vDir;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  void main() {
    vDir = normalize(position);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FRAG = `
  uniform float uTime;
  uniform vec3 uSeed;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uClump;
  uniform float uAsym;
  uniform vec3 uAsymDir;
  uniform float uLayer;
  varying vec3 vDir;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  ${SIMPLEX_GLSL}
  void main() {
    vec3 d = normalize(vDir);
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndv = clamp(abs(dot(normalize(vWorldNormal), viewDir)), 0.0, 1.0);

    // Fade smoothly to ZERO at the outer silhouette edge so there is NEVER a hard onion-ring bubble!
    float edgeFade = pow(ndv, 2.6);

    float t = uTime * 0.012;
    vec3 q = d * (1.8 + uLayer * 0.7) + uSeed + uLayer * 3.1 + vec3(t, -t * 0.5, t * 0.35);
    float n = fbm3(q + fbm3(q * 0.65 + 4.7) * 0.75) * 0.5 + 0.5;
    float wispy = smoothstep(0.32, 0.85, n);
    float density = mix(n * 0.75, wispy, uClump * 0.75);

    float side = dot(d, uAsymDir) * 0.5 + 0.5;
    float lobe = mix(1.0, smoothstep(0.18, 0.98, side) * 1.35 + 0.25, uAsym);

    float alpha = uOpacity * density * lobe * edgeFade;
    gl_FragColor = vec4(uColor * (0.95 + 0.45 * n), clamp(alpha, 0.0, 0.45));
  }
`;

/**
 * Soft, seamless volumetric dust/nebula envelope around evolved red supergiants.
 * Additive blending + edgeFade guarantees zero hard circular shell borders.
 */
export function createDustShell(p: DustShellParams): FeatureHandle {
  const group = new THREE.Group();
  const layers = Math.max(1, p.layers ?? 3);
  const time = { value: 0 };
  const disposables: Array<{ dispose: () => void }> = [];
  const dir = new THREE.Vector3(...(p.direction ?? [0, -1, 0])).normalize();

  for (let i = 0; i < layers; i++) {
    const r = p.radius * (1.15 - (0.34 * (layers - 1 - i)) / Math.max(1, layers - 1));
    const geo = new THREE.SphereGeometry(r, 48, 36);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uTime: time,
        uSeed: { value: new THREE.Vector3(...(p.seed ?? [0, 0, 0])) },
        uColor: { value: new THREE.Color(...p.color) },
        uOpacity: { value: Math.min(0.28, (p.opacity * 0.65) / layers) },
        uClump: { value: p.clumpiness ?? 0.5 },
        uAsym: { value: p.asymmetry ?? 0 },
        uAsymDir: { value: dir },
        uLayer: { value: i },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide,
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
