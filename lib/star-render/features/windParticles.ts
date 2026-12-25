import * as THREE from 'three';
import { mulberry32 } from '../prng';
import type { FeatureHandle, RGB } from './types';

export interface WindParticlesParams {
  count: number;
  /** Inner / outer shell radii in world units. */
  innerRadius: number;
  outerRadius: number;
  color: RGB;
  /** Angular orbit speed (rad/s scale). */
  orbitSpeed: number;
  /**
   * Radial outflow rate in shell-crossings per second. 0 = bound coronal
   * plasma / dust drifting in place; > 0 = escaping ionised wind.
   */
  outflowSpeed?: number;
  /** Point size in world-ish units. */
  size: number;
  opacity?: number;
  seed: number;
  /** Non-uniform scale (oblate stars). */
  scale?: RGB;
}

const VERT = `
  uniform float uTime;
  uniform float uOrbit;
  uniform float uOutflow;
  uniform float uInner;
  uniform float uOuter;
  uniform float uSize;
  attribute float aRandom;
  varying float vAlpha;
  void main() {
    vec3 dir = normalize(position);
    float r = length(position);
    float fade = 1.0;
    if (uOutflow > 0.0) {
      // Particles stream outward and recycle at the base of the wind
      float f = fract(aRandom * 7.31 + uTime * uOutflow * (0.6 + aRandom * 0.8));
      r = mix(uInner, uOuter, f);
      fade = smoothstep(0.0, 0.08, f) * (1.0 - f);
    }
    float ang = uTime * uOrbit * (0.4 + aRandom * 1.2);
    float c = cos(ang);
    float s = sin(ang);
    vec3 pos = vec3(dir.x * c - dir.z * s, dir.y, dir.x * s + dir.z * c) * r;
    pos += dir * sin(uTime * 1.4 + aRandom * 18.0) * 0.02 * uInner;
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    vAlpha = fade * (0.25 + 0.55 * (0.5 + 0.5 * sin(uTime * 2.2 + aRandom * 25.0)));
    gl_PointSize = (uSize * (0.5 + aRandom)) / max(1.0, -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float soft = pow(1.0 - d * 2.0, 2.0);
    gl_FragColor = vec4(uColor, soft * vAlpha * uOpacity);
  }
`;

/** Orbiting coronal plasma, outflowing ionised wind, or circumstellar dust motes. */
export function createWindParticles(p: WindParticlesParams): FeatureHandle {
  const rand = mulberry32(p.seed);
  const [sx, sy, sz] = p.scale ?? [1, 1, 1];
  const pos = new Float32Array(p.count * 3);
  const rnd = new Float32Array(p.count);
  const span = p.outerRadius - p.innerRadius;

  for (let i = 0; i < p.count; i++) {
    const theta = 2 * Math.PI * rand();
    const phi = Math.acos(2 * rand() - 1);
    const r = p.innerRadius + Math.pow(rand(), 1.8) * span;
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta) * sx;
    pos[i * 3 + 1] = r * Math.cos(phi) * sy;
    pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) * sz;
    rnd[i] = rand();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aRandom', new THREE.BufferAttribute(rnd, 1));

  const uniforms = {
    uTime: { value: rand() * 100 },
    uOrbit: { value: p.orbitSpeed },
    uOutflow: { value: p.outflowSpeed ?? 0 },
    uInner: { value: p.innerRadius },
    uOuter: { value: p.outerRadius },
    uSize: { value: p.size },
    uColor: { value: new THREE.Color(...p.color) },
    uOpacity: { value: p.opacity ?? 0.6 },
  };
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);
  // Outflow moves vertices beyond the initial bounds; skip CPU culling.
  points.frustumCulled = false;

  return {
    object3D: points,
    tick: (dt) => {
      uniforms.uTime.value += dt;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
