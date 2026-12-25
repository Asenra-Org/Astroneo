import * as THREE from 'three';
import { getStarPhysics, type StarPhysicsInput, type StarPhysicsProfile } from '../star-physics';
import type { FeatureSpec, StarSpec } from '../star-specs/schema';
import { createCompanion } from './features/companion';
import { createCorona } from './features/corona';
import { createDecretionDisk } from './features/decretionDisk';
import { createDustShell } from './features/dustShell';
import { createFlareLoops } from './features/flareLoops';
import { createPlume } from './features/plume';
import { createWindParticles } from './features/windParticles';
import type { FeatureHandle, RGB } from './features/types';
import { createPhotosphere } from './photosphere';
import { mulberry32 } from './prng';

export interface CreateStarOptions {
  /** Lower geometry / particle budget when two stars render side by side. */
  isComparisonMode?: boolean;
  /** Curated per-star overrides (see lib/star-specs). */
  spec?: StarSpec | null;
}

export interface RealisticStarHandle {
  group: THREE.Group;
  profile: StarPhysicsProfile;
  tick: (dt: number, activity?: number) => void;
  dispose: () => void;
}

/** Dust grains condense far out and glow faint and reddish, not in the photosphere's hue. */
const DUST_RGB: RGB = [0.55, 0.22, 0.1];

/**
 * Builds the circumstellar layers a star of this physical type can actually
 * have: a hot streamer corona, prominences and coronal plasma only around
 * convective (granular) stars; an ionised wind halo for Wolf–Rayet / hot
 * supergiants; a dust haze for red supergiants and carbon stars; nothing
 * around radiative dwarfs or white dwarfs.
 */
function buildExtras(
  profile: StarPhysicsProfile,
  baseRadius: number,
  scale: RGB,
  isComparisonMode: boolean
): FeatureHandle[] {
  const extras: FeatureHandle[] = [];
  const { windMode, seedVec, seed } = profile;
  const coronaRGB = windMode === 'dust' ? DUST_RGB : profile.coronaRGB;
  const coronaScale: RGB = [scale[0] * 1.02, scale[1] * 1.02, scale[2] * 1.02];

  if (profile.coronaStrength > 0) {
    extras.push(
      createCorona({
        radius: baseRadius * profile.coronaRadius,
        color: coronaRGB,
        strength: profile.coronaStrength,
        streamerStrength: profile.streamerStrength,
        speed: profile.boilSpeed,
        // Winds and dust extend smoothly; a corona hugs the limb
        falloff: windMode === 'coronal' ? 3.0 : 2.0,
        seed: seedVec,
        scale: coronaScale,
      })
    );
  }

  if (profile.flareCount > 0 && profile.flareStrength > 0.05) {
    extras.push(
      createFlareLoops({
        count: profile.flareCount,
        baseRadius,
        height: profile.flareHeight,
        strength: profile.flareStrength,
        color: profile.coronaRGB,
        coreColor: profile.coreRGB,
        seed: seed ^ 0x9e3779b9,
        scale,
      })
    );
  }

  const count = Math.round(profile.particleCount * (isComparisonMode ? 0.55 : 1));
  if (count > 0 && windMode !== 'none') {
    const outer = windMode === 'ionized' ? 2.6 : profile.coronaRadius + 0.15;
    extras.push(
      createWindParticles({
        count,
        innerRadius: baseRadius * 1.06,
        outerRadius: baseRadius * outer,
        color: windMode === 'dust' ? DUST_RGB : profile.coronaRGB,
        orbitSpeed: profile.particleSpeed,
        outflowSpeed: windMode === 'ionized' ? 0.12 : 0,
        size: Math.max(8, baseRadius * 9.5),
        opacity: windMode === 'dust' ? 0.35 : 0.6,
        seed: seed ^ 0x85ebca6b,
        scale,
      })
    );
  }

  if (profile.autoDecretionDisk) {
    extras.push(
      createDecretionDisk({
        innerRadius: baseRadius * scale[0] * 1.18,
        outerRadius: baseRadius * scale[0] * 2.55,
        color: profile.coronaRGB,
        opacity: 0.24,
        seed: seed ^ 0x517cc1b7,
      })
    );
  }

  if (profile.autoShell) {
    extras.push(
      createDustShell({
        radius: baseRadius * 2.0,
        color: profile.coronaRGB,
        opacity: 0.26,
        clumpiness: 0.45,
        asymmetry: 0.25,
        seed: seedVec,
      })
    );
  }

  return extras;
}

const DEG = Math.PI / 180;

function hexToRGB(hex: string | undefined, fallback: RGB): RGB {
  if (!hex) return fallback;
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

/**
 * Builds a curated spec feature. Features without a render object of their own
 * (oblateRotator, flareLoops, ...) are folded into the physics profile instead.
 */
function buildSpecFeature(
  feature: FeatureSpec,
  index: number,
  profile: StarPhysicsProfile,
  baseRadius: number,
  scale: RGB
): FeatureHandle | null {
  const seed = profile.seed ^ Math.imul(index + 1, 0x27d4eb2d);
  switch (feature.kind) {
    case 'dustShell': {
      const lat = (feature.latitudeDeg ?? -90) * DEG;
      const lon = mulberry32(seed)() * Math.PI * 2;
      return createDustShell({
        radius: baseRadius * feature.radius,
        color: hexToRGB(feature.color, DUST_RGB),
        opacity: feature.opacity,
        clumpiness: feature.clumpiness,
        asymmetry: feature.asymmetry,
        direction: [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)],
        seed: profile.seedVec,
      });
    }
    case 'plume':
      return createPlume({
        baseRadius,
        strength: feature.strength,
        count: feature.count ?? 2,
        latitude: (feature.latitudeDeg ?? 0) * DEG,
        color: profile.coronaRGB,
        coreColor: profile.coreRGB,
        seed,
      });
    case 'decretionDisk':
      return createDecretionDisk({
        // Disk radii are measured from the (bulged) equator
        innerRadius: baseRadius * scale[0] * feature.innerRadius,
        outerRadius: baseRadius * scale[0] * feature.outerRadius,
        color: hexToRGB(feature.color, profile.coronaRGB),
        opacity: feature.opacity ?? 0.25,
        seed,
      });
    case 'companion': {
      // Compress visual separation and period smoothly for interactive viewing
      const orbitR = baseRadius * feature.separation;
      const compR = Math.max(baseRadius * 0.06, baseRadius * feature.radiusRatio);
      const speed = feature.periodDays
        ? Math.min(0.45, Math.max(0.05, 8 / Math.sqrt(feature.periodDays)))
        : 0.14;
      return createCompanion({
        separation: orbitR,
        radius: compR,
        tempK: feature.tempK,
        orbitSpeed: speed,
        phase: mulberry32(seed)() * Math.PI * 2,
      });
    }
    default:
      return null;
  }
}

/**
 * Unified physically-gated star builder:
 *  1. Photosphere (Worley granulation / giant cells / radiative shimmer /
 *     opaque wind / degenerate) with spots, gravity & limb darkening.
 *  2. Physics-appropriate circumstellar extras (see buildExtras).
 *  3. Curated spec features (see buildSpecFeature), oriented on the sky.
 */
export function createStar(
  star: StarPhysicsInput,
  baseRadius: number,
  scene?: THREE.Scene,
  options: CreateStarOptions = {}
): RealisticStarHandle {
  const profile = getStarPhysics(star, options.spec);
  const rand = mulberry32(profile.seed ^ 0x9e3779b9);
  const isComparisonMode = !!options.isComparisonMode;

  // Sky orientation: tip the spin axis toward the camera (+z) until it sits at
  // the measured inclination, then roll it to its position angle. The body
  // spins about its own (tilted) pole.
  const rootGroup = new THREE.Group();
  const orientGroup = new THREE.Group();
  orientGroup.rotation.set(Math.PI / 2 - profile.inclinationRad, 0, profile.axialTiltRad, 'ZYX');
  const bodyGroup = new THREE.Group();
  orientGroup.add(bodyGroup);
  rootGroup.add(orientGroup);

  // Volume-preserving spheroid with R_eq / R_pole = 1 / (1 - oblateness)
  const eq = Math.pow(1 - profile.oblateness, -1 / 3);
  const scale: RGB = [eq, eq * (1 - profile.oblateness), eq];

  const photosphere = createPhotosphere(profile, baseRadius, isComparisonMode ? 72 : 96, rand() * 100);
  photosphere.mesh.scale.set(...scale);
  bodyGroup.add(photosphere.mesh);

  const extras = buildExtras(profile, baseRadius, scale, isComparisonMode);
  options.spec?.features.forEach((f, i) => {
    const handle = buildSpecFeature(f, i, profile, baseRadius, scale);
    if (handle) extras.push(handle);
  });
  for (const e of extras) bodyGroup.add(e.object3D);

  if (scene) scene.add(rootGroup);

  const tick = (dt: number, activity = 0) => {
    photosphere.uniforms.uTime.value += dt;
    photosphere.uniforms.uActivity.value = activity;
    for (const e of extras) e.tick(dt);
    bodyGroup.rotation.y += dt * profile.rotationSpeed * (1 + activity * 0.35);
  };

  const dispose = () => {
    if (scene) scene.remove(rootGroup);
    photosphere.dispose();
    for (const e of extras) e.dispose();
  };

  return { group: rootGroup, profile, tick, dispose };
}

/** Backwards-compatible alias used by existing viewers. */
export { createStar as createRealisticStarGroup };
