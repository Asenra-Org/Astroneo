import * as THREE from 'three';
import { SIMPLEX_GLSL } from '../glsl';
import type { FeatureHandle, RGB } from './types';

export interface CoronaParams {
  /** Outer shell radius in world units. */
  radius: number;
  color: RGB;
  /** Overall opacity 0..1.5. */
  strength: number;
  /** Radial streamer modulation; 0 gives a smooth halo (wind / dust haze). */
  streamerStrength?: number;
  /** Streamer drift speed. */
  speed?: number;
  /** Halo falloff exponent; higher = tighter to the limb. */
  falloff?: number;
  seed?: RGB;
  /** Non-uniform scale (oblate stars). */
  scale?: RGB;
  segments?: number;
}

const VERT = `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vObjDir;
  void main() {
    vObjDir = normalize(position);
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
  uniform float uStrength;
  uniform float uStreamers;
  uniform float uSpeed;
  uniform float uFalloff;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vObjDir;
  ${SIMPLEX_GLSL}
  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndv = clamp(dot(normalize(vWorldNormal), viewDir), 0.0, 1.0);
    float halo = pow(ndv, uFalloff);
    float streamers = 0.0;
    if (uStreamers > 0.001) {
      vec3 d = normalize(vObjDir);
      float t = uTime * uSpeed;
      float s1 = snoise(d * 3.8 + uSeed + vec3(t * 0.45, 0.0, -t * 0.35));
      float s2 = snoise(d * 7.2 - uSeed + vec3(0.0, t * 0.7, 0.0));
      streamers = smoothstep(-0.2, 0.9, s1 * 0.65 + s2 * 0.35);
    }
    float alpha = halo * uStrength * (0.55 + streamers * uStreamers * 0.9);
    gl_FragColor = vec4(uColor * (1.0 + streamers * 0.3), clamp(alpha, 0.0, 0.9));
  }
`;

/** Volumetric additive corona / wind halo shell with optional radial streamers. */
export function createCorona(p: CoronaParams): FeatureHandle {
  const geo = new THREE.SphereGeometry(p.radius, p.segments ?? 48, p.segments ?? 48);
  const uniforms = {
    uTime: { value: 0 },
    uSeed: { value: new THREE.Vector3(...(p.seed ?? [0, 0, 0])) },
    uColor: { value: new THREE.Color(...p.color) },
    uStrength: { value: p.strength },
    uStreamers: { value: p.streamerStrength ?? 0 },
    uSpeed: { value: p.speed ?? 0.08 },
    uFalloff: { value: p.falloff ?? 3.0 },
  };
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.BackSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  if (p.scale) mesh.scale.set(...p.scale);

  return {
    object3D: mesh,
    tick: (dt) => {
      uniforms.uTime.value += dt;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
