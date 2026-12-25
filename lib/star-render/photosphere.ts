import * as THREE from 'three';
import type { StarPhysicsProfile } from '../star-physics';
import type { PhotosphereVariant } from '../star-specs/schema';
import { SIMPLEX_GLSL } from './glsl';

const VARIANT_INDEX: Record<PhotosphereVariant, number> = {
  granular: 0,
  giantCells: 1,
  radiative: 2,
  windOpaque: 3,
  degenerate: 4,
};

/** Intensity contrast of the boiling plasma pattern per variant. */
const VARIANT_LOOK: Record<PhotosphereVariant, { contrast: number; lane: number }> = {
  granular: { contrast: 0.42, lane: 0.0 },
  giantCells: { contrast: 0.68, lane: 0.0 },
  radiative: { contrast: 0.05, lane: 0.0 },
  windOpaque: { contrast: 0.36, lane: 0.0 },
  degenerate: { contrast: 0.0, lane: 0.0 },
};

/** Peak channel value at disk centre; keeps hot stars from clipping to flat white. */
const PEAK_EXPOSURE = 0.96;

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
      vec3 sp = dir * uSuperScale + uSeed + vec3(uTime * uBoilSpeed * 0.55, -uTime * uBoilSpeed * 0.4, uTime * uBoilSpeed * 0.32);
      disp = (snoise(sp) * 0.65 + snoise(sp * 2.1 + 3.7) * 0.35) * min(uDisplacement, 0.025);
    }
    // Gentle organic convective swelling on resolved supergiants (never spiky clay lumps)
    vRelief = 0.0;
    if (uRelief > 0.001) {
      float tr = uTime * uBoilSpeed * 0.14;
      vRelief = snoise(dir * 1.15 + uSeed * 0.37 + vec3(tr, 0.0, -tr)) * 0.65
              + snoise(dir * 2.3 - uSeed * 0.53 + vec3(0.0, tr * 1.5, 0.0)) * 0.35;
      disp += vRelief * min(uRelief * 0.04, 0.032);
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

  // Organic domain-warped turbulent convection plasma (no harsh polygon borders)
  float plasmaField(vec3 p, float t) {
    vec3 w1 = vec3(
      snoise(p * 0.85 + vec3(t * 0.25, 1.3, -t * 0.18)),
      snoise(p * 0.85 + vec3(5.2, -t * 0.22, 2.7)),
      snoise(p * 0.85 + vec3(-t * 0.2, 8.1, 4.3))
    );
    vec3 p1 = p + w1 * 0.85;
    vec3 w2 = vec3(
      snoise(p1 * 1.8 + vec3(-t * 0.35, 3.1, t * 0.28)),
      snoise(p1 * 1.8 + vec3(2.4, t * 0.32, 6.5)),
      snoise(p1 * 1.8 + vec3(7.1, -t * 0.26, -t * 0.2))
    );
    float f = fbm3(p1 + w2 * 0.45);
    return clamp(f * 0.58 + 0.5, 0.0, 1.0);
  }

  void main() {
    vec3 dir = normalize(vObjPos);
    float t = uTime * uBoilSpeed * (1.0 + uActivity * 0.65);

    // 1. Surface plasma pattern (smoothly boiling, organic solar/supergiant texture)
    float surf = 0.72;
    float fine = 0.5;
    if (uVariant == 0) {
      // Main-sequence / dwarfs: tight crisp boiling solar granulation
      float pLarge = plasmaField(dir * uSuperScale + uSeed, t * 1.4);
      fine = plasmaField(dir * (uGranuleScale * 1.35) + uSeed * 1.7, t * 2.2);
      float combined = pLarge * 0.48 + fine * 0.52;
      surf = mix(0.68, smoothstep(0.14, 0.90, combined), uCellContrast * 1.35);
    } else if (uVariant == 1) {
      // Red/orange supergiants & giants: massive billowing molten plasma plumes + fine ember turbulence
      float pMacro = plasmaField(dir * (uSuperScale * 1.15) + uSeed, t * 1.1);
      float pMid = plasmaField(dir * (uGranuleScale * 1.45) + uSeed * 1.43, t * 1.7);
      fine = fbm3(dir * (uGranuleScale * 3.8) + uSeed * 2.7 + vec3(t * 0.4, -t * 0.3, t * 0.25)) * 0.5 + 0.5;
      float combined = pMacro * 0.52 + pMid * 0.34 + fine * 0.14;
      surf = mix(0.45, smoothstep(0.12, 0.88, combined), uCellContrast * 1.15);
    } else if (uVariant == 2) {
      // Radiative O/B/A envelope: silky smooth luminous surface with ultra-subtle shimmer
      float shimmer = snoise(dir * 2.6 + uSeed + vec3(t * 0.6, -t * 0.4, t * 0.3)) * 0.5 + 0.5;
      surf = 0.90 + uCellContrast * (shimmer - 0.5) * 0.7;
    } else if (uVariant == 3) {
      // Wolf-Rayet optically thick wind: swirling turbulent ionized outflow
      float w = plasmaField(dir * (uGranuleScale * 0.85) + uSeed, t * 2.5);
      surf = mix(0.65, smoothstep(0.15, 0.92, w), uCellContrast * 1.4);
    } else {
      // White dwarf: ultra-dense crisp luminous photosphere
      surf = 0.96;
    }

    // Rich incandescent blackbody temperature gradient:
    // dark ember rifts -> saturated blackbody midtone -> bright incandescent core peaks
    vec3 color = mix(uDeepColor * 0.72, uMidColor, smoothstep(0.08, 0.62, surf));
    color = mix(color, uCoreColor * 1.08, smoothstep(0.58, 0.96, surf));
    // Hot wispy plasma filaments inside rising convection cells
    color += uCoreColor * pow(smoothstep(0.70, 0.98, surf), 2.0) * 0.24;
    // Slight brightness boost on rising plumes
    color *= 1.0 + vRelief * 0.16;

    // 2. Magnetic starspots (convective stars only — soft organic umbra/penumbra)
    if (uSpotCoverage > 0.01) {
      float lat = abs(dir.y);
      float belt = smoothstep(0.0, 0.18, lat) * (1.0 - smoothstep(0.48, 0.85, lat));
      float spotMask = snoise(dir * 2.1 + uSeed * 2.13 + vec3(t * 0.03, 0.0, 0.0)) * 0.5 + 0.5;
      float spotDetail = fbm3(dir * 4.9 + uSeed * 3.1 + vec3(t * 0.05, 0.0, 0.0)) * 0.5 + 0.5;
      float spotVal = (spotMask * 0.65 + spotDetail * 0.35) * mix(0.5, 1.0, belt);
      float thresh = mix(0.86, 0.58, clamp(uSpotCoverage, 0.0, 1.0));
      float penumbra = smoothstep(thresh - 0.08, thresh + 0.03, spotVal);
      float umbra = smoothstep(thresh + 0.02, thresh + 0.12, spotVal);
      vec3 spotCol = uDeepColor * (0.42 - uSpotContrast * 0.18);
      color = mix(color, color * 0.58 + spotCol * 0.25, penumbra * uSpotContrast * 0.72);
      color = mix(color, spotCol, umbra * uSpotContrast * 0.78);
      float facula = smoothstep(thresh - 0.15, thresh - 0.04, spotVal) * (1.0 - penumbra);
      color += uCoreColor * facula * uFaculae * 0.22;
    }

    // 3. Carbon-star soot veils
    if (uSoot > 0.01) {
      float sootN = fbm3(dir * 2.6 + uSeed * 4.2 + vec3(t * 0.1, -t * 0.07, 0.0)) * 0.5 + 0.5;
      color = mix(color, vec3(0.05, 0.01, 0.004), smoothstep(0.42, 0.74, sootN) * uSoot * 0.72);
    }

    // 4. von Zeipel gravity darkening (hot poles, cooler equator)
    if (uGravityDarkening > 0.01) {
      color *= mix(1.0 - uGravityDarkening * 0.38, 1.0 + uGravityDarkening * 0.14, pow(abs(dir.y), 1.35));
    }

    // 5. Physical quadratic limb darkening with warm chromospheric edge reddening
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float mu = clamp(dot(normalize(vWorldNormal), viewDir), 0.0, 1.0);
    float om = 1.0 - mu;
    float ld = max(1.0 - uLimbDarkening * om * 0.85 - 0.22 * uLimbDarkening * om * om, 0.08);
    vec3 limbTint = mix(clamp(uMidColor * 1.15, 0.0, 1.0), vec3(1.0), sqrt(mu));
    color *= ld * mix(limbTint, vec3(1.0), 0.45);

    // 6. Luminous fiery atmospheric rim so the edge melts smoothly into its corona
    float rimGlow = pow(om, 3.0);
    color += mix(uMidColor, uCoronaColor, 0.5) * rimGlow * (0.45 + uRimStrength * 0.55);

    // 7. Variable-star breathing + exposure calibration
    color *= (1.0 + sin(uTime * uPulseSpeed) * uPulseAmp * 1.8) * uExposure;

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
    uSpotCoverage: { value: profile.spotCoverage },
    uSpotContrast: { value: profile.spotContrast },
    uFaculae: { value: profile.faculaeStrength },
    uSoot: { value: profile.sootStrength },
    uLimbDarkening: { value: profile.limbDarkening },
    uGravityDarkening: { value: profile.gravityDarkening },
    uRimStrength: { value: profile.hasConvectiveEnvelope ? 0.65 : 0.25 },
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
