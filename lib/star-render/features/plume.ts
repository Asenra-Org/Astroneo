import * as THREE from 'three';
import { SIMPLEX_GLSL } from '../glsl';
import { mulberry32 } from '../prng';
import type { FeatureHandle, RGB } from './types';

export interface PlumeParams {
  /** Photosphere radius in world units. */
  baseRadius: number;
  /** 0..1: sets both brightness and reach of the lobes. */
  strength: number;
  count: number;
  /** Mean latitude of the lobes in radians (body frame). */
  latitude: number;
  color: RGB;
  coreColor: RGB;
  seed: number;
}

const VERT = `
  varying vec3 vLocal;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  void main() {
    vLocal = position;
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
  uniform vec3 uCoreColor;
  uniform float uStrength;
  varying vec3 vLocal;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  ${SIMPLEX_GLSL}
  void main() {
    // Local lobe frame: y runs from the stellar surface (-1) to the tip (+1)
    float along = vLocal.y * 0.5 + 0.5;
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float thick = pow(abs(dot(normalize(vWorldNormal), viewDir)), 1.3);
    vec3 q = vLocal * 2.3 + uSeed + vec3(0.0, -uTime * 0.06, uTime * 0.02);
    float n = fbm3(q + fbm3(q * 0.7 + 2.9) * 0.7) * 0.5 + 0.5;
    float fade = (1.0 - smoothstep(0.35, 1.0, along)) * smoothstep(0.0, 0.12, along);
    float alpha = uStrength * thick * fade * smoothstep(0.25, 0.75, n);
    vec3 col = mix(uColor, uCoreColor, (1.0 - along) * 0.45);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.8));
  }
`;

const UP = new THREE.Vector3(0, 1, 0);

/** Asymmetric, directional mass-loss plumes: noisy gas lobes rooted in the photosphere. */
export function createPlume(p: PlumeParams): FeatureHandle {
  const rand = mulberry32(p.seed);
  const group = new THREE.Group();
  const time = { value: rand() * 100 };
  const disposables: Array<{ dispose: () => void }> = [];
  const lon0 = rand() * Math.PI * 2;

  for (let i = 0; i < p.count; i++) {
    const lat = p.latitude + (rand() - 0.5) * 0.7;
    const lon = lon0 + (i / p.count) * Math.PI * 0.9 + (rand() - 0.5) * 0.5;
    const dir = new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
    const length = p.baseRadius * (0.45 + p.strength * 0.65) * (0.7 + rand() * 0.6);
    const width = p.baseRadius * (0.28 + rand() * 0.2);

    const geo = new THREE.SphereGeometry(1, 40, 28);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        uTime: time,
        uSeed: { value: new THREE.Vector3(rand() * 40, rand() * 40, rand() * 40) },
        uColor: { value: new THREE.Color(...p.color) },
        uCoreColor: { value: new THREE.Color(...p.coreColor) },
        uStrength: { value: p.strength * (0.7 + rand() * 0.3) },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    // Root the lobe just under the limb so the star hides its base
    mesh.scale.set(width, length / 2, width);
    mesh.quaternion.setFromUnitVectors(UP, dir);
    mesh.position.copy(dir).multiplyScalar(p.baseRadius * 0.85 + length / 2);
    disposables.push(geo, mat);
    group.add(mesh);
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
