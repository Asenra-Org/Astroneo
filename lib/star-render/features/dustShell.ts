import * as THREE from 'three';
import { SIMPLEX_GLSL } from '../glsl';
import type { FeatureHandle, RGB } from './types';

export interface DustShellParams {
  /** Outer shell radius in world units. */
  radius: number;
  color: RGB;
  /** Peak opacity 0..1. */
  opacity: number;
  /** 0 = smooth haze, 1 = discrete dust clumps. */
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
    float ndv = abs(dot(normalize(vWorldNormal), viewDir));
    // Optically thin shell: longest column through the shell at its projected edge
    float column = 0.3 + 0.7 * pow(1.0 - ndv, 1.5);

    float t = uTime * 0.015;
    vec3 q = d * (2.1 + uLayer * 0.9) + uSeed + uLayer * 3.7 + vec3(t, -t * 0.6, t * 0.4);
    float n = fbm3(q + fbm3(q * 0.6 + 5.2) * 0.6) * 0.5 + 0.5;
    float clumps = smoothstep(0.45, 0.78, n);
    float density = mix(n * 0.8, clumps, uClump);

    float side = dot(d, uAsymDir) * 0.5 + 0.5;
    float lobe = mix(1.0, smoothstep(0.2, 1.0, side) * 1.7, uAsym);

    float alpha = uOpacity * density * lobe * column;
    gl_FragColor = vec4(uColor * (0.65 + 0.6 * n), clamp(alpha, 0.0, 0.85));
  }
`;

/**
 * Translucent, clumpy circumstellar dust envelope (evolved red supergiants).
 * Normal blending so dust in front of the disk genuinely dims and reddens it.
 */
export function createDustShell(p: DustShellParams): FeatureHandle {
  const group = new THREE.Group();
  const layers = Math.max(1, p.layers ?? 3);
  const time = { value: 0 };
  const disposables: Array<{ dispose: () => void }> = [];
  const dir = new THREE.Vector3(...(p.direction ?? [0, -1, 0])).normalize();

  for (let i = 0; i < layers; i++) {
    const r = p.radius * (1 - (0.3 * (layers - 1 - i)) / Math.max(1, layers - 1));
    const geo = new THREE.SphereGeometry(r, 64, 48);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uTime: time,
        uSeed: { value: new THREE.Vector3(...(p.seed ?? [0, 0, 0])) },
        uColor: { value: new THREE.Color(...p.color) },
        uOpacity: { value: (p.opacity * 1.4) / layers },
        uClump: { value: p.clumpiness ?? 0.5 },
        uAsym: { value: p.asymmetry ?? 0 },
        uAsymDir: { value: dir },
        uLayer: { value: i },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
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
