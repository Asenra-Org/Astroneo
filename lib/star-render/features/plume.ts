import * as THREE from 'three';
import { SIMPLEX_GLSL } from '../glsl';
import { mulberry32 } from '../prng';
import type { FeatureHandle, RGB } from './types';

export interface PlumeParams {
  /** Photosphere radius in world units. */
  baseRadius: number;
  /** 0..1: sets both brightness and reach of the wispy outflows. */
  strength: number;
  count: number;
  /** Mean latitude of the plumes in radians (body frame). */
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
    // Soft feathered gas lobe fading out completely in every direction (no potato ball outline!)
    float along = vLocal.y * 0.5 + 0.5;
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float thick = pow(clamp(abs(dot(normalize(vWorldNormal), viewDir)), 0.0, 1.0), 2.4);

    vec3 q = vLocal * 1.9 + uSeed + vec3(0.0, -uTime * 0.07, uTime * 0.025);
    float n = fbm3(q + fbm3(q * 0.75 + 2.9) * 0.85) * 0.5 + 0.5;
    float wisp = smoothstep(0.32, 0.88, n);

    float fadeY = smoothstep(0.0, 0.25, along) * (1.0 - smoothstep(0.28, 0.96, along));
    float alpha = uStrength * thick * fadeY * wisp * 0.52;
    vec3 col = mix(uColor, uCoreColor, (1.0 - along) * 0.55);
    gl_FragColor = vec4(col * 1.1, clamp(alpha, 0.0, 0.42));
  }
`;

const UP = new THREE.Vector3(0, 1, 0);

/** Soft, glowing, ethereal mass-loss gas wisps rising off the photosphere. */
export function createPlume(p: PlumeParams): FeatureHandle {
  const rand = mulberry32(p.seed);
  const group = new THREE.Group();
  const time = { value: rand() * 100 };
  const disposables: Array<{ dispose: () => void }> = [];
  const lon0 = rand() * Math.PI * 2;

  for (let i = 0; i < p.count; i++) {
    const lat = p.latitude + (rand() - 0.5) * 0.65;
    const lon = lon0 + (i / p.count) * Math.PI * 0.9 + (rand() - 0.5) * 0.5;
    const dir = new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
    const length = p.baseRadius * (0.75 + p.strength * 0.75) * (0.75 + rand() * 0.5);
    const width = p.baseRadius * (0.42 + rand() * 0.22);

    const geo = new THREE.SphereGeometry(1, 36, 28);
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
    mesh.scale.set(width, length / 2, width);
    mesh.quaternion.setFromUnitVectors(UP, dir);
    mesh.position.copy(dir).multiplyScalar(p.baseRadius * 0.72 + length * 0.42);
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
