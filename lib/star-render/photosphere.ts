import * as THREE from 'three';
import type { StarPhysicsProfile } from '../star-physics';
import type { PhotosphereVariant } from '../star-specs/schema';
import { SIMPLEX_GLSL, WORLEY_GLSL } from './glsl';

const VARIANT_INDEX: Record<PhotosphereVariant, number> = {
  granular: 0,
  giantCells: 1,
  radiative: 2,
  windOpaque: 3,
  degenerate: 4,
};

/** Intensity contrast of the surface pattern and intergranular lane width, per variant. */
const VARIANT_LOOK: Record<PhotosphereVariant, { contrast: number; lane: number }> = {
  granular: { contrast: 0.42, lane: 0.1 },
  giantCells: { contrast: 0.62, lane: 0.24 },
  radiative: { contrast: 0.06, lane: 0 },
  windOpaque: { contrast: 0.32, lane: 0 },
  degenerate: { contrast: 0.0, lane: 0 },
};

/** Peak channel value at disk centre; keeps hot stars from clipping to flat white. */
const PEAK_EXPOSURE = 0.88;

const VERT = `
  uniform float uTime;
  uniform vec3 uSeed;
  uniform float uSuperScale;
  uniform float uBoilSpeed;
  uniform float uDisplacement;
  uniform float uRelief;
  uniform float uPulseAmp;
  uniform float uPulseSpeed;
  varying vec3 vObjPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying float vRelief;
  ${SIMPLEX_GLSL}
  void main() {
    vec3 dir = normalize(position);
    float disp = 0.0;
    if (uDisplacement > 0.001) {
      vec3 sp = dir * uSuperScale + uSeed + vec3(uTime * uBoilSpeed * 0.7, -uTime * uBoilSpeed * 0.5, uTime * uBoilSpeed * 0.4);
      disp = (snoise(sp) * 0.65 + snoise(sp * 2.1 + 3.7) * 0.35) * uDisplacement;
    }
    // A few huge convective lobes that bend the limb itself (resolved supergiants)
    vRelief = 0.0;
    if (uRelief > 0.001) {
      float tr = uTime * uBoilSpeed * 0.12;
      vRelief = snoise(dir * 0.85 + uSeed * 0.37 + vec3(tr, 0.0, -tr)) * 0.7
              + snoise(dir * 1.9 - uSeed * 0.53 + vec3(0.0, tr * 1.6, 0.0)) * 0.3;
      disp += vRelief * uRelief;
    }
    float pulse = 1.0 + sin(uTime * uPulseSpeed) * uPulseAmp;
    vObjPos = dir;
    vec4 worldPos = modelMatrix * vec4(position * (pulse + disp), 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRAG = `
  uniform float uTime;
  uniform vec3 uSeed;
  uniform int uVariant;
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uDeepColor;
  uniform vec3 uCoronaColor;
  uniform float uGranuleScale;
  uniform float uSuperScale;
  uniform float uBoilSpeed;
  uniform float uCellContrast;
  uniform float uLaneWidth;
  uniform float uSpotCoverage;
  uniform float uSpotContrast;
  uniform float uFaculae;
  uniform float uSoot;
  uniform float uLimbDarkening;
  uniform float uGravityDarkening;
  uniform float uRimStrength;
  uniform float uExposure;
  uniform float uPulseAmp;
  uniform float uPulseSpeed;
  uniform float uActivity;
  varying vec3 vObjPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying float vRelief;
  ${SIMPLEX_GLSL}
  ${WORLEY_GLSL}

  // Convective cells: bright domed centres, dark narrow lanes on cell borders
  float cellPattern(vec3 q, float t, float lane) {
    vec3 warp = vec3(snoise(q * 0.5 + 1.3), snoise(q * 0.5 + 7.1), snoise(q * 0.5 + 4.7)) * 0.22;
    vec2 w = worley(q + warp, t);
    float lanes = smoothstep(0.0, lane, w.y - w.x);
    float dome = 1.0 - smoothstep(0.0, 0.9, w.x);
    return lanes * (0.62 + 0.38 * dome);
  }

  void main() {
    vec3 dir = normalize(vObjPos);
    float t = uTime * uBoilSpeed * (1.0 + uActivity * 0.8);

    // 1. Surface intensity pattern (0..~1.05)
    float surf = 1.0;
    if (uVariant == 0 || uVariant == 1) {
      float cells = cellPattern(dir * uGranuleScale + uSeed, t * 6.0, uLaneWidth);
      if (uVariant == 1) {
        // Fine granules riding on top of a handful of giant convection cells
        cells *= 0.78 + 0.22 * cellPattern(dir * uGranuleScale * 4.5 + uSeed * 1.7, t * 9.0, 0.12);
      }
      float network = snoise(dir * uSuperScale + uSeed * 0.7 + vec3(0.0, t * 0.3, 0.0)) * 0.5 + 0.5;
      surf = mix(1.0, cells * (0.9 + 0.2 * network), uCellContrast);
    } else if (uVariant == 2) {
      // Radiative envelope: no convection, only a faint shimmer
      surf = 1.0 - uCellContrast * (0.5 + 0.5 * snoise(dir * uGranuleScale + uSeed + vec3(t, -t, t * 0.5)));
    } else if (uVariant == 3) {
      // Optically thick wind: turbulent, domain-warped opaque outflow
      vec3 q = dir * uGranuleScale + uSeed + vec3(t, -t * 0.7, t * 0.5);
      float n = fbm3(q + fbm3(q * 0.7 + 3.1) * 0.9) * 0.5 + 0.5;
      surf = mix(1.0, n * 1.1, uCellContrast);
    }

    vec3 color = mix(uDeepColor, uMidColor, smoothstep(0.2, 0.75, surf));
    color = mix(color, uCoreColor, smoothstep(0.75, 1.05, surf) * 0.85);
    color *= 0.85 + 0.2 * surf;
    // Rising lobes are hotter and brighter, sinking ones cooler
    color *= 1.0 + vRelief * 0.18;

    // 2. Magnetic starspots on active latitude belts (convective stars only)
    if (uSpotCoverage > 0.01) {
      float lat = abs(dir.y);
      float belt = smoothstep(0.0, 0.16, lat) * (1.0 - smoothstep(0.52, 0.86, lat));
      float spotMask = snoise(dir * 2.4 + uSeed * 2.13 + vec3(t * 0.04, 0.0, 0.0)) * 0.5 + 0.5;
      float spotDetail = fbm3(dir * 5.8 + uSeed * 3.1 + vec3(t * 0.06, 0.0, 0.0)) * 0.5 + 0.5;
      float spotVal = (spotMask * 0.62 + spotDetail * 0.38) * mix(0.55, 1.0, belt);
      float thresh = mix(0.84, 0.52, clamp(uSpotCoverage, 0.0, 1.0));
      float penumbra = smoothstep(thresh - 0.06, thresh + 0.02, spotVal);
      float umbra = smoothstep(thresh + 0.01, thresh + 0.09, spotVal);
      vec3 spotCol = uDeepColor * (1.0 - uSpotContrast * 0.82);
      color = mix(color, color * 0.52 + spotCol * 0.25, penumbra * uSpotContrast * 0.85);
      color = mix(color, spotCol, umbra * uSpotContrast);
      float faculaRing = smoothstep(thresh - 0.14, thresh - 0.04, spotVal) * (1.0 - penumbra);
      color += uCoreColor * faculaRing * uFaculae * 0.3;
    }

    // 3. Carbon-star soot veils
    if (uSoot > 0.01) {
      float sootN = fbm3(dir * 2.8 + uSeed * 4.2 + vec3(t * 0.12, -t * 0.08, 0.0)) * 0.5 + 0.5;
      color = mix(color, vec3(0.06, 0.01, 0.005), smoothstep(0.42, 0.72, sootN) * uSoot * 0.78);
    }

    // 4. von Zeipel gravity darkening (hot poles, cool equator)
    if (uGravityDarkening > 0.01) {
      color *= mix(1.0 - uGravityDarkening * 0.34, 1.0 + uGravityDarkening * 0.12, pow(abs(dir.y), 1.4));
    }

    // 5. Limb darkening: quadratic law I(mu) = 1 - u(1-mu) - 0.25u(1-mu)^2, reddened toward the limb
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float mu = clamp(dot(normalize(vWorldNormal), viewDir), 0.0, 1.0);
    float om = 1.0 - mu;
    float ld = max(1.0 - uLimbDarkening * om - 0.25 * uLimbDarkening * om * om, 0.03);
    vec3 limbTint = mix(clamp(uDeepColor * 1.8, 0.0, 1.0), vec3(1.0), sqrt(mu));
    color *= ld * mix(limbTint, vec3(1.0), 0.5);

    // 6. Thin chromospheric rim at grazing angles (convective stars)
    color += uCoronaColor * pow(om, 4.2) * uRimStrength;

    // 7. Variable-star breathing + exposure calibration
    color *= (1.0 + sin(uTime * uPulseSpeed) * uPulseAmp * 2.2) * uExposure;

    gl_FragColor = vec4(color, 1.0);
  }
`;

export interface PhotosphereHandle {
  mesh: THREE.Mesh;
  uniforms: { uTime: { value: number }; uActivity: { value: number } };
  dispose: () => void;
}

export function createPhotosphere(
  profile: StarPhysicsProfile,
  baseRadius: number,
  segments: number,
  startTime: number
): PhotosphereHandle {
  const look = VARIANT_LOOK[profile.photosphereVariant];
  const peak = Math.max(...profile.coreRGB, 0.001);

  const geo = new THREE.SphereGeometry(baseRadius, segments, segments);
  const uniforms = {
    uTime: { value: startTime },
    uSeed: { value: new THREE.Vector3(...profile.seedVec) },
    uVariant: { value: VARIANT_INDEX[profile.photosphereVariant] },
    uCoreColor: { value: new THREE.Color(...profile.coreRGB) },
    uMidColor: { value: new THREE.Color(...profile.midRGB) },
    uDeepColor: { value: new THREE.Color(...profile.deepRGB) },
    uCoronaColor: { value: new THREE.Color(...profile.coronaRGB) },
    uGranuleScale: { value: profile.granuleScale },
    uSuperScale: { value: profile.supergranuleScale },
    uBoilSpeed: { value: profile.boilSpeed },
    uDisplacement: { value: profile.displacementAmp },
    uRelief: { value: profile.reliefAmp },
    uCellContrast: { value: look.contrast },
    uLaneWidth: { value: look.lane },
    uSpotCoverage: { value: profile.spotCoverage },
    uSpotContrast: { value: profile.spotContrast },
    uFaculae: { value: profile.faculaeStrength },
    uSoot: { value: profile.sootStrength },
    uLimbDarkening: { value: profile.limbDarkening },
    uGravityDarkening: { value: profile.gravityDarkening },
    uRimStrength: { value: profile.hasConvectiveEnvelope ? 0.6 : 0.15 },
    uExposure: { value: PEAK_EXPOSURE / peak },
    uPulseAmp: { value: profile.pulseAmp },
    uPulseSpeed: { value: profile.pulseSpeed },
    uActivity: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms });
  const mesh = new THREE.Mesh(geo, mat);

  return {
    mesh,
    uniforms,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
