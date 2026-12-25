import * as THREE from 'three';
import { blackBodyRGB, apparentStarRGB } from '../../star-color';
import type { FeatureHandle } from './types';

export interface CompanionParams {
  /** Orbit radius in world units (from the primary star centre). */
  separation: number;
  /** Companion radius in world units. */
  radius: number;
  /** Effective temperature in Kelvin — sets its true blackbody colour. */
  tempK: number;
  /** Visual orbital angular speed in rad/s (compressed from real periodDays). */
  orbitSpeed?: number;
  /** Starting orbital phase in radians. */
  phase?: number;
  /** Orbit tilt in radians. */
  tiltX?: number;
}

const GLOW_VERT = `
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const GLOW_FRAG = `
  uniform vec3 uColor;
  uniform float uStrength;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndv = clamp(dot(normalize(vNormal), viewDir), 0.0, 1.0);
    float alpha = pow(ndv, 2.8) * uStrength;
    gl_FragColor = vec4(uColor * 1.4, clamp(alpha, 0.0, 0.95));
  }
`;

/**
 * Orbiting companion star with true blackbody colour, crisp luminous core,
 * and soft additive corona halo. Used for resolved binaries like Antares B,
 * Sirius B, Procyon B, Capella, etc.
 */
export function createCompanion(p: CompanionParams): FeatureHandle {
  const pivot = new THREE.Group();
  pivot.rotation.x = p.tiltX ?? 0.22;

  const orbiter = new THREE.Group();
  pivot.add(orbiter);

  const coreRGB = apparentStarRGB(p.tempK, 0.52);
  const glowRGB = blackBodyRGB(p.tempK);

  const coreGeo = new THREE.SphereGeometry(p.radius, 32, 24);
  const coreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(...coreRGB).multiplyScalar(1.35),
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  orbiter.add(coreMesh);

  // Soft additive corona glow so the companion gleams like a real jewel star
  const glowGeo = new THREE.SphereGeometry(p.radius * 3.8, 28, 20);
  const glowMat = new THREE.ShaderMaterial({
    vertexShader: GLOW_VERT,
    fragmentShader: GLOW_FRAG,
    uniforms: {
      uColor: { value: new THREE.Color(...glowRGB) },
      uStrength: { value: 0.72 },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.BackSide,
  });
  const glowMesh = new THREE.Mesh(glowGeo, glowMat);
  orbiter.add(glowMesh);

  // Subtle faint orbital path ring so users immediately notice it's a binary companion
  const orbitGeo = new THREE.RingGeometry(p.separation - 0.008, p.separation + 0.008, 96);
  const orbitMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(...glowRGB),
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const orbitRing = new THREE.Mesh(orbitGeo, orbitMat);
  orbitRing.rotation.x = Math.PI / 2;
  pivot.add(orbitRing);

  let angle = p.phase ?? 0.65;
  const speed = p.orbitSpeed ?? 0.14;
  orbiter.position.set(Math.cos(angle) * p.separation, 0, Math.sin(angle) * p.separation);

  return {
    object3D: pivot,
    tick: (dt) => {
      angle += dt * speed;
      orbiter.position.set(Math.cos(angle) * p.separation, 0, Math.sin(angle) * p.separation);
    },
    dispose: () => {
      coreGeo.dispose();
      coreMat.dispose();
      glowGeo.dispose();
      glowMat.dispose();
      orbitGeo.dispose();
      orbitMat.dispose();
    },
  };
}
