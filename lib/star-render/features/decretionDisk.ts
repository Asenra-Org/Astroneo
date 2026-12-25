import * as THREE from 'three';
import type { FeatureHandle, RGB } from './types';

export interface DecretionDiskParams {
  /** Inner / outer radii in world units, in the equatorial plane. */
  innerRadius: number;
  outerRadius: number;
  color: RGB;
  opacity: number;
  seed?: number;
}

const VERT = `
  varying vec3 vPos;
  void main() {
    vPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAG = `
  uniform float uTime;
  uniform float uInner;
  uniform float uOuter;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uPhase;
  varying vec3 vPos;
  void main() {
    float r = length(vPos.xz);
    float x = clamp((r - uInner) / (uOuter - uInner), 0.0, 1.0);
    // Viscous Keplerian disk: surface density falls off steeply with radius
    float density = pow(1.0 - x, 2.2) * smoothstep(0.0, 0.05, x);
    float ang = atan(vPos.z, vPos.x);
    float waves = 0.85 + 0.15 * sin(ang * 2.0 + log(r / uInner) * 6.0 - uTime * 0.25 + uPhase);
    gl_FragColor = vec4(uColor, clamp(density * waves * uOpacity, 0.0, 0.8));
  }
`;

/** Thin translucent equatorial gas disk of a classical Be star. */
export function createDecretionDisk(p: DecretionDiskParams): FeatureHandle {
  const geo = new THREE.RingGeometry(p.innerRadius, p.outerRadius, 128, 8);
  geo.rotateX(-Math.PI / 2);
  const uniforms = {
    uTime: { value: 0 },
    uInner: { value: p.innerRadius },
    uOuter: { value: p.outerRadius },
    uColor: { value: new THREE.Color(...p.color) },
    uOpacity: { value: p.opacity },
    uPhase: { value: ((p.seed ?? 0) % 1000) * 0.01 },
  };
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);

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
