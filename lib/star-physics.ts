import {
  parseSpectralType,
  starDisplayTemperature,
  blackBodyRGB,
  apparentStarRGB,
  type LuminosityClass,
  type SpectralLetter,
} from './star-color';
import type { FeatureSpec, PhotosphereVariant, StarSpec } from './star-specs/schema';
import { hashString, mulberry32 } from './star-render/prng';

export { hashString, mulberry32 };
export type { PhotosphereVariant };
export {
  createRealisticStarGroup,
  createStar,
  type RealisticStarHandle,
  type CreateStarOptions,
} from './star-render/createStar';

/** What drives the circumstellar particle layer. */
export type WindMode = 'coronal' | 'ionized' | 'dust' | 'none';

export type StarArchetype =
  | 'red-supergiant'
  | 'blue-supergiant'
  | 'wolf-rayet'
  | 'carbon'
  | 'white-dwarf'
  | 'red-dwarf'
  | 'giant'
  | 'subgiant'
  | 'main-sequence';

export interface StarPhysicsInput {
  slug?: string;
  commonName?: string;
  spectralClass?: string;
  type?: string;
  colorIndex?: number;
  tempK?: number;
  absoluteMag?: number;
  apparentMag?: number;
  radiusSOL?: number;
  luminositySOL?: number;
  massSOL?: number;
  hipId?: number;
  isVariable?: boolean;
}

export interface SpectralSuffixFlags {
  /** 'nn' — very broad lines (measured very rapid rotator) */
  veryBroadLines: boolean;
  /** 'n' — broad lines (measured rapid rotator) */
  broadLines: boolean;
  /** 'e' — emission lines (Be/Ae gas disk or active Me/Ke flare star) */
  emission: boolean;
  /** 'sh' — circumstellar shell star */
  shell: boolean;
  /** 'p' — chemically peculiar magnetic star (Ap/Bp spots) */
  peculiar: boolean;
  /** 'm' — metallic-line slow rotator (Am/Fm) */
  metallic: boolean;
}

export interface StarPhysicsProfile {
  seed: number;
  seedVec: [number, number, number];
  archetype: StarArchetype;
  archetypeLabel: string;
  spectralLetter: SpectralLetter;
  luminosityClass: LuminosityClass | null;
  tempK: number;
  luminositySOL: number;
  radiusSOL: number;
  estimatedRadius: boolean;
  /** Physical blackbody core RGB (0..1) */
  coreRGB: [number, number, number];
  /** Slightly cooler photosphere midtone RGB (0..1) */
  midRGB: [number, number, number];
  /** Deep convection/limb/spot tint RGB (0..1) */
  deepRGB: [number, number, number];
  /** Corona / atmospheric emission tint RGB (0..1) */
  coronaRGB: [number, number, number];
  /** Hex strings for 2D UI / cards */
  coreHex: string;
  midHex: string;
  deepHex: string;
  coronaHex: string;
  /** Shader parameters driven by stellar physics */
  granuleScale: number;
  supergranuleScale: number;
  boilSpeed: number;
  displacementAmp: number;
  /** Low-order lobe displacement of the limb (fraction of radius); curated giants only */
  reliefAmp: number;
  spotCoverage: number; // 0..1
  spotContrast: number; // 0..1
  faculaeStrength: number; // 0..1
  sootStrength: number; // 0..1 (carbon stars)
  /** Linear limb-darkening coefficient u (V band), 0.25..0.9 */
  limbDarkening: number;
  /** Surface texture family, set by the star's energy-transport physics */
  photosphereVariant: PhotosphereVariant;
  /** Outer convection zone present: granulation, spots, corona & flares possible */
  hasConvectiveEnvelope: boolean;
  windMode: WindMode;
  oblateness: number; // 0 (sphere) unless a curated spec says otherwise
  gravityDarkening: number; // 0..1
  coronaRadius: number; // multiplier on baseRadius
  coronaStrength: number; // 0..1.5
  streamerStrength: number; // 0..1.2
  flareCount: number; // 0..5 prominence loops
  flareHeight: number; // multiplier on baseRadius
  flareStrength: number; // 0..1.2
  particleCount: number;
  particleSpeed: number;
  rotationSpeed: number;
  pulseAmp: number;
  pulseSpeed: number;
  axialTiltRad: number;
  /** Angle between rotation axis and line of sight: π/2 = equator-on, 0 = pole-on */
  inclinationRad: number;
  /** Short human-readable surface traits for the UI pill */
  surfaceTrait: string;
  /** Relative size hint for 2D StarVisual cards (0.3 .. 0.85) */
  visualSphereScale: number;
  visualGlowScale: number;
  /** Real Morgan–Keenan spectral suffix clues parsed from the catalogue string */
  spectralFlags: SpectralSuffixFlags;
  /** True when spectral class indicates a Be/Oe/Ae emission gas disk */
  autoDecretionDisk: boolean;
  /** True when spectral class indicates a circumstellar shell ('sh') */
  autoShell: boolean;
}

/**
 * Extracts real astrophysical suffix flags from a Morgan–Keenan spectral type
 * string (e.g. "B6Vep", "A3Vnn", "A0p", "B8sh", "M4Ve"). Zero guessing —
 * only flags actually recorded in the catalogue string are enabled.
 */
function parseSpectralFlags(raw: string | undefined | null): SpectralSuffixFlags {
  const s = (raw || '').trim();
  const veryBroadLines = /nn(?![a-z])/i.test(s);
  const broadLines = !veryBroadLines && /[0-9IVab]n(?![a-z])|\bn\b/i.test(s);
  const emission = /[0-9IVab]e(?=[pmshn+/\s]|$)|^(?:O|B|A|F|G|K|M)e(?=[0-9IVabpmshn+/\s]|$)/i.test(s);
  const shell = /sh(?![a-z])/i.test(s);
  const peculiar = /[0-9IVab]p(?=[emshn+/\s]|$)|^(?:A|B)p(?=[0-9IVab\s]|$)/i.test(s);
  const metallic = /^(?:A|F)m|[0-9IVab]m(?![a-z])/i.test(s);
  return { veryBroadLines, broadLines, emission, shell, peculiar, metallic };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function rgbToHex([r, g, b]: [number, number, number]): string {
  const toHex = (c: number) =>
    Math.round(clamp(c, 0, 1) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function findFeature<K extends FeatureSpec['kind']>(
  spec: StarSpec | null | undefined,
  kind: K
): Extract<FeatureSpec, { kind: K }> | undefined {
  return spec?.features.find((f): f is Extract<FeatureSpec, { kind: K }> => f.kind === kind);
}

/** Convection-zone boundary: stars hotter than ~F2 have radiative envelopes. */
const CONVECTIVE_TEMP_LIMIT = 6800;

/**
 * Computes a complete, deterministic physical + visual profile for any star
 * in the Astroneo catalogue using its real spectral class, B-V color index,
 * absolute magnitude, explicit measurements, and unique slug seed. A curated
 * StarSpec, when given, overrides the derived values.
 */
export function getStarPhysics(input: StarPhysicsInput, spec?: StarSpec | null): StarPhysicsProfile {
  const o = spec?.physics;
  const star: StarPhysicsInput = o
    ? {
        ...input,
        tempK: o.tempK ?? input.tempK,
        radiusSOL: o.radiusSOL ?? input.radiusSOL,
        luminositySOL: o.luminositySOL ?? input.luminositySOL,
      }
    : input;
  const key = (star.slug || star.commonName || String(star.hipId || 'star')).toLowerCase();
  const seed = hashString(key);
  const rand = mulberry32(seed);
  const seedVec: [number, number, number] = [
    rand() * 40 - 20,
    rand() * 40 - 20,
    rand() * 40 - 20,
  ];

  const parsed = parseSpectralType(star.spectralClass);
  const tempK = Math.round(starDisplayTemperature(star));

  // Real luminosity via absolute visual magnitude (M_v☉ = 4.83)
  let luminositySOL = star.luminositySOL && star.luminositySOL > 0 ? star.luminositySOL : 0;
  if (!luminositySOL && typeof star.absoluteMag === 'number' && Number.isFinite(star.absoluteMag)) {
    // Simple bolometric correction approximation for hot/cool stars
    const tRatio = tempK / 5778;
    const bc =
      tempK > 10000
        ? -2.8 * Math.log10(tRatio) - 0.15
        : tempK < 4000
          ? -1.8 * Math.pow(Math.max(0, 1 - tRatio), 1.6)
          : 0;
    const mBol = star.absoluteMag + clamp(bc, -4.5, 0);
    luminositySOL = clamp(Math.pow(10, 0.4 * (4.74 - mBol)), 0.0001, 2_000_000);
  }
  if (!luminositySOL) {
    luminositySOL = Math.pow(tempK / 5778, 3.8);
  }

  // Real radius via Stefan-Boltzmann law: R/R☉ = sqrt(L/L☉) / (T/5778)^2
  const hasExplicitRadius = !!(star.radiusSOL && star.radiusSOL > 0);
  let radiusSOL = hasExplicitRadius
    ? (star.radiusSOL as number)
    : Math.sqrt(luminositySOL) / Math.pow(tempK / 5778, 2);

  // Sanity clamp based on spectral class
  if (parsed.letter === 'D') radiusSOL = hasExplicitRadius ? radiusSOL : 0.012;
  radiusSOL = clamp(radiusSOL, 0.008, 2200);

  // Determine physical archetype
  const lc = parsed.luminosity;
  const letter = parsed.letter;
  const isSupergiant = lc === 'Ia0' || lc === 'Ia' || lc === 'Iab' || lc === 'Ib' || radiusSOL > 120;
  const isGiant = lc === 'II' || lc === 'III' || (radiusSOL > 8 && radiusSOL <= 120 && tempK < 6500);
  const isSubgiant = lc === 'IV';

  let archetype: StarArchetype = 'main-sequence';
  let archetypeLabel = 'Main-Sequence Star';
  let surfaceTrait = 'Convective Granulation';

  if (letter === 'W') {
    archetype = 'wolf-rayet';
    archetypeLabel = 'Wolf–Rayet Star';
    surfaceTrait = 'Extreme Stellar Winds';
  } else if (letter === 'D') {
    archetype = 'white-dwarf';
    archetypeLabel = 'White Dwarf';
    surfaceTrait = 'Ultra-Dense Photosphere';
  } else if (letter === 'C' || letter === 'S') {
    archetype = 'carbon';
    archetypeLabel = 'Carbon Star';
    surfaceTrait = 'Carbon Soot Veils';
  } else if (isSupergiant && tempK < 5200) {
    archetype = 'red-supergiant';
    archetypeLabel = 'Red Supergiant';
    surfaceTrait = 'Giant Convective Plumes';
  } else if (isSupergiant && tempK >= 5200) {
    archetype = 'blue-supergiant';
    archetypeLabel = tempK > 9500 ? 'Blue Supergiant' : 'Yellow Supergiant';
    surfaceTrait = tempK > 9500 ? 'High-Energy Wind Halo' : 'Turbulent Super-Cells';
  } else if (letter === 'M' && !isGiant && !isSubgiant && radiusSOL < 1.2) {
    archetype = 'red-dwarf';
    archetypeLabel = 'Red Dwarf';
    surfaceTrait = 'Heavy Magnetic Starspots';
  } else if (isGiant) {
    archetype = 'giant';
    archetypeLabel = tempK < 4200 ? 'Red Giant' : tempK < 5600 ? 'Orange Giant' : 'Blue/White Giant';
    surfaceTrait = 'Evolved Boiling Cells';
  } else if (isSubgiant) {
    archetype = 'subgiant';
    archetypeLabel = 'Subgiant Star';
    surfaceTrait = 'Expanding Photosphere';
  } else {
    const typeName: Record<string, string> = {
      O: 'Blue Main-Sequence',
      B: 'Blue-White Star',
      A: 'White Main-Sequence',
      F: 'Yellow-White Star',
      G: 'Solar-Type Star',
      K: 'Orange Dwarf',
      M: 'Red Dwarf',
    };
    archetypeLabel = typeName[letter] || 'Main-Sequence Star';
    surfaceTrait =
      tempK >= CONVECTIVE_TEMP_LIMIT
        ? 'Calm Radiative Envelope'
        : tempK > 6000
          ? 'Fine Photospheric Cells'
          : 'Sunspots & Solar Flares';
  }

  // Physically accurate blackbody palette
  const rawBB = blackBodyRGB(tempK);
  const softBB = apparentStarRGB(tempK, 0.34);

  // Core is slightly whiter/hotter (but keeps its hue so F/G/K/M stay distinct);
  // midtone carries true blackbody hue; deep is richer & darker
  let coreRGB: [number, number, number] = [
    clamp(softBB[0] * 0.72 + 0.28, 0, 1),
    clamp(softBB[1] * 0.72 + 0.28, 0, 1),
    clamp(softBB[2] * 0.72 + 0.28, 0, 1),
  ];
  let midRGB: [number, number, number] = [
    clamp(rawBB[0] * 0.85 + softBB[0] * 0.15, 0, 1),
    clamp(rawBB[1] * 0.85 + softBB[1] * 0.15, 0, 1),
    clamp(rawBB[2] * 0.85 + softBB[2] * 0.15, 0, 1),
  ];
  let deepRGB: [number, number, number] = [
    clamp(rawBB[0] * 0.48, 0, 1),
    clamp(rawBB[1] * Math.max(0.16, rawBB[1] * 0.28), 0, 1),
    clamp(rawBB[2] * Math.max(0.12, rawBB[2] * 0.32), 0, 1),
  ];
  let coronaRGB: [number, number, number] = [
    clamp(rawBB[0] * 0.95 + 0.05, 0, 1),
    clamp(rawBB[1] * 0.92 + 0.05, 0, 1),
    clamp(rawBB[2] * 0.95 + 0.05, 0, 1),
  ];

  // Slight artistic warmth/richness for specific physical archetypes (keeps them accurate & breathtaking)
  if (archetype === 'carbon') {
    coreRGB = [1.0, 0.52, 0.22];
    midRGB = [0.88, 0.22, 0.08];
    deepRGB = [0.22, 0.03, 0.01];
    coronaRGB = [0.95, 0.28, 0.12];
  } else if (archetype === 'red-supergiant') {
    coreRGB = [1.0, 0.72, 0.42];
    midRGB = [0.98, 0.34, 0.10];
    deepRGB = [0.34, 0.05, 0.01];
    coronaRGB = [1.0, 0.36, 0.10];
  } else if (archetype === 'wolf-rayet') {
    coreRGB = [0.94, 0.97, 1.0];
    midRGB = [0.58, 0.78, 1.0];
    deepRGB = [0.22, 0.38, 0.85];
    coronaRGB = [0.52, 0.76, 1.0];
  } else if (archetype === 'white-dwarf') {
    coreRGB = [0.98, 0.99, 1.0];
    midRGB = [0.82, 0.90, 1.0];
    deepRGB = [0.46, 0.62, 0.92];
    coronaRGB = [0.78, 0.88, 1.0];
  }

  // Per-star subtle variance so two stars of the same class still look distinct
  const vGran = 0.86 + rand() * 0.28;
  const vSpot = 0.7 + rand() * 0.6;
  const vSpeed = 0.82 + rand() * 0.36;
  const axialTiltRad = (rand() - 0.5) * 0.75;

  // Defaults (Solar G2V baseline)
  let granuleScale = 22 * vGran; // Worley cells per unit radius: fine solar granulation
  let supergranuleScale = 2.6 * vGran;
  let boilSpeed = 0.08 * vSpeed;
  let displacementAmp = 0.006;
  let spotCoverage = 0.35 * vSpot;
  let spotContrast = 0.72;
  let faculaeStrength = 0.45;
  let sootStrength = 0;
  let limbDarkening = 0.62;
  let coronaRadius = 1.52;
  let coronaStrength = 0.42;
  let streamerStrength = 0.35;
  let flareCount = 2 + Math.floor(rand() * 3); // 2..4
  let flareHeight = 0.22;
  let flareStrength = 0.65;
  let particleCount = 450;
  let particleSpeed = 0.04;
  let rotationSpeed = 0.055 * vSpeed;
  let pulseAmp = star.isVariable ? 0.025 : 0.0;
  let pulseSpeed = star.isVariable ? 1.1 + rand() * 0.7 : 0.4;
  let visualSphereScale = 0.48;
  let visualGlowScale = 0.95;

  switch (archetype) {
    case 'red-supergiant':
      granuleScale = 2.2 * vGran;
      supergranuleScale = 1.05 * vGran;
      boilSpeed = 0.032 * vSpeed;
      displacementAmp = 0.068; // visibly billowing convective plumes!
      spotCoverage = 0.58 * vSpot;
      spotContrast = 0.78;
      faculaeStrength = 0.28;
      limbDarkening = 0.85;
      coronaRadius = 1.82;
      coronaStrength = 0.62;
      streamerStrength = 0.48;
      flareCount = 3 + Math.floor(rand() * 3);
      flareHeight = 0.32;
      flareStrength = 0.85;
      particleCount = 700;
      particleSpeed = 0.022;
      rotationSpeed = 0.015 * vSpeed;
      pulseAmp = star.isVariable ? 0.032 : 0.014;
      pulseSpeed = 0.75 + rand() * 0.4;
      visualSphereScale = 0.66;
      visualGlowScale = 1.2;
      break;

    case 'blue-supergiant':
      granuleScale = (tempK < CONVECTIVE_TEMP_LIMIT ? 3.0 : 5.0) * vGran;
      supergranuleScale = 2.1 * vGran;
      boilSpeed = 0.14 * vSpeed;
      displacementAmp = 0.018;
      spotCoverage = 0.08 * vSpot;
      spotContrast = 0.35;
      faculaeStrength = 0.55;
      limbDarkening = tempK < CONVECTIVE_TEMP_LIMIT ? 0.6 : 0.4;
      coronaRadius = 1.78;
      coronaStrength = 0.72;
      streamerStrength = 0.9;
      flareCount = 2 + Math.floor(rand() * 2);
      flareHeight = 0.28;
      flareStrength = 0.6;
      particleCount = 800;
      particleSpeed = 0.09;
      rotationSpeed = 0.06 * vSpeed;
      visualSphereScale = 0.56;
      visualGlowScale = 1.18;
      break;

    case 'wolf-rayet':
      granuleScale = 2.6 * vGran;
      supergranuleScale = 2.4 * vGran;
      boilSpeed = 0.22 * vSpeed;
      displacementAmp = 0.026;
      spotCoverage = 0.04;
      spotContrast = 0.2;
      faculaeStrength = 0.75;
      limbDarkening = 0.25;
      coronaRadius = 2.05;
      coronaStrength = 0.95;
      streamerStrength = 1.15;
      flareCount = 4 + Math.floor(rand() * 2);
      flareHeight = 0.4;
      flareStrength = 0.95;
      particleCount = 1100;
      particleSpeed = 0.14;
      rotationSpeed = 0.085 * vSpeed;
      visualSphereScale = 0.46;
      visualGlowScale = 1.3;
      break;

    case 'carbon':
      granuleScale = 2.6 * vGran;
      supergranuleScale = 1.2 * vGran;
      boilSpeed = 0.028 * vSpeed;
      displacementAmp = 0.045;
      spotCoverage = 0.65 * vSpot;
      spotContrast = 0.88;
      faculaeStrength = 0.2;
      sootStrength = 0.85;
      limbDarkening = 0.85;
      coronaRadius = 1.7;
      coronaStrength = 0.5;
      streamerStrength = 0.25;
      flareCount = 2;
      flareHeight = 0.24;
      flareStrength = 0.55;
      particleCount = 550;
      particleSpeed = 0.018;
      rotationSpeed = 0.018 * vSpeed;
      pulseAmp = 0.028;
      pulseSpeed = 0.65;
      visualSphereScale = 0.62;
      visualGlowScale = 1.12;
      break;

    case 'white-dwarf':
      granuleScale = 6.0 * vGran;
      supergranuleScale = 4.2 * vGran;
      boilSpeed = 0.12 * vSpeed;
      displacementAmp = 0.002;
      spotCoverage = 0.0;
      spotContrast = 0.0;
      faculaeStrength = 0.35;
      limbDarkening = 0.3;
      coronaRadius = 1.48;
      coronaStrength = 0.65;
      streamerStrength = 0.15;
      flareCount = 0;
      flareHeight = 0;
      flareStrength = 0;
      particleCount = 220;
      particleSpeed = 0.05;
      rotationSpeed = 0.16 * vSpeed;
      visualSphereScale = 0.30;
      visualGlowScale = 0.92;
      break;

    case 'red-dwarf':
      granuleScale = 30 * vGran;
      supergranuleScale = 2.0 * vGran;
      boilSpeed = 0.075 * vSpeed;
      displacementAmp = 0.014;
      spotCoverage = 0.72 * vSpot;
      spotContrast = 0.82;
      faculaeStrength = 0.65;
      limbDarkening = 0.76;
      coronaRadius = 1.55;
      coronaStrength = 0.48;
      streamerStrength = 0.35;
      flareCount = 3 + Math.floor(rand() * 3);
      flareHeight = 0.34;
      flareStrength = 0.95;
      particleCount = 400;
      particleSpeed = 0.045;
      rotationSpeed = 0.075 * vSpeed;
      pulseAmp = star.isVariable ? 0.02 : 0.008;
      pulseSpeed = 1.3;
      visualSphereScale = 0.38;
      visualGlowScale = 0.88;
      break;

    case 'giant':
      granuleScale = 3.4 * vGran;
      supergranuleScale = 1.55 * vGran;
      boilSpeed = 0.046 * vSpeed;
      displacementAmp = 0.032;
      spotCoverage = 0.42 * vSpot;
      spotContrast = 0.68;
      faculaeStrength = 0.35;
      limbDarkening = 0.74;
      coronaRadius = 1.66;
      coronaStrength = 0.52;
      streamerStrength = 0.42;
      flareCount = 2 + Math.floor(rand() * 2);
      flareHeight = 0.26;
      flareStrength = 0.7;
      particleCount = 520;
      particleSpeed = 0.03;
      rotationSpeed = 0.026 * vSpeed;
      visualSphereScale = 0.58;
      visualGlowScale = 1.08;
      break;

    case 'subgiant':
      granuleScale = 14 * vGran;
      supergranuleScale = 2.0 * vGran;
      boilSpeed = 0.062 * vSpeed;
      displacementAmp = 0.015;
      spotCoverage = 0.32 * vSpot;
      spotContrast = 0.62;
      faculaeStrength = 0.42;
      limbDarkening = 0.64;
      coronaRadius = 1.56;
      coronaStrength = 0.45;
      streamerStrength = 0.36;
      flareCount = 2 + Math.floor(rand() * 2);
      flareHeight = 0.22;
      flareStrength = 0.6;
      particleCount = 460;
      particleSpeed = 0.036;
      rotationSpeed = 0.042 * vSpeed;
      visualSphereScale = 0.52;
      visualGlowScale = 1.0;
      break;

    default: {
      // Main sequence: each spectral band gets its own surface physics
      if (tempK >= 10000) {
        // O / B: radiative envelope, faint shimmer, weak limb darkening
        granuleScale = 5.0 * vGran;
        supergranuleScale = 3.0 * vGran;
        boilSpeed = 0.14 * vSpeed;
        displacementAmp = 0.003;
        limbDarkening = 0.36;
        rotationSpeed = 0.095 * vSpeed;
        visualSphereScale = 0.42;
        visualGlowScale = 1.02;
      } else if (tempK >= 7400) {
        // A: radiative envelope
        granuleScale = 5.0 * vGran;
        supergranuleScale = 2.8 * vGran;
        boilSpeed = 0.10 * vSpeed;
        displacementAmp = 0.003;
        limbDarkening = 0.48;
        rotationSpeed = 0.085 * vSpeed;
        visualSphereScale = 0.45;
        visualGlowScale = 0.98;
      } else if (tempK >= 6000) {
        // F: thin convective envelope, larger vigorous granules, few spots
        granuleScale = 17 * vGran;
        supergranuleScale = 2.8 * vGran;
        boilSpeed = 0.10 * vSpeed;
        displacementAmp = 0.005;
        spotCoverage = 0.14 * vSpot;
        spotContrast = 0.5;
        faculaeStrength = 0.4;
        limbDarkening = 0.56;
        coronaRadius = 1.5;
        coronaStrength = 0.36;
        streamerStrength = 0.3;
        flareCount = 1 + Math.floor(rand() * 2);
        flareHeight = 0.18;
        flareStrength = 0.5;
        particleCount = 380;
        particleSpeed = 0.05;
        rotationSpeed = 0.075 * vSpeed;
        visualSphereScale = 0.46;
        visualGlowScale = 0.96;
      } else if (tempK >= 5200) {
        // G: solar baseline (defaults above)
      } else if (tempK >= 3900) {
        // K: finer granulation, stronger limb darkening, active spot belts
        granuleScale = 26 * vGran;
        supergranuleScale = 2.3 * vGran;
        boilSpeed = 0.068 * vSpeed;
        displacementAmp = 0.006;
        spotCoverage = 0.52 * vSpot;
        spotContrast = 0.78;
        faculaeStrength = 0.5;
        limbDarkening = 0.7;
        coronaRadius = 1.52;
        coronaStrength = 0.44;
        streamerStrength = 0.34;
        flareCount = 3 + Math.floor(rand() * 2);
        flareHeight = 0.26;
        flareStrength = 0.78;
        particleCount = 420;
        particleSpeed = 0.04;
        rotationSpeed = 0.06 * vSpeed;
        visualSphereScale = 0.44;
        visualGlowScale = 0.92;
      } else {
        // M (not caught by the red-dwarf archetype): tiny cells, heavy spots, flare-prone
        granuleScale = 30 * vGran;
        supergranuleScale = 2.0 * vGran;
        boilSpeed = 0.075 * vSpeed;
        displacementAmp = 0.006;
        spotCoverage = 0.65 * vSpot;
        spotContrast = 0.82;
        faculaeStrength = 0.6;
        limbDarkening = 0.76;
        coronaRadius = 1.55;
        coronaStrength = 0.46;
        streamerStrength = 0.34;
        flareCount = 3 + Math.floor(rand() * 3);
        flareHeight = 0.32;
        flareStrength = 0.9;
        particleCount = 400;
        particleSpeed = 0.045;
        rotationSpeed = 0.07 * vSpeed;
        visualSphereScale = 0.4;
        visualGlowScale = 0.9;
      }
      break;
    }
  }

  // ── Energy transport decides which surface phenomena can physically exist ──
  const photosphereVariant: PhotosphereVariant =
    o?.photosphereVariant ??
    (archetype === 'white-dwarf'
      ? 'degenerate'
      : archetype === 'wolf-rayet'
        ? 'windOpaque'
        : tempK >= CONVECTIVE_TEMP_LIMIT
          ? 'radiative'
          : archetype === 'red-supergiant' ||
              archetype === 'carbon' ||
              archetype === 'giant' ||
              archetype === 'blue-supergiant'
            ? 'giantCells'
            : 'granular');
  const hasConvectiveEnvelope = photosphereVariant === 'granular' || photosphereVariant === 'giantCells';
  const ionizedWind =
    photosphereVariant === 'windOpaque' || (archetype === 'blue-supergiant' && tempK >= 9500);

  let windMode: WindMode = 'none';
  if (photosphereVariant === 'granular') {
    windMode = 'coronal';
  } else if (ionizedWind) {
    windMode = 'ionized';
  } else if (archetype === 'red-supergiant' || archetype === 'carbon') {
    windMode = 'dust';
  }

  // Starspots, faculae & magnetic loops need a dynamo-driven convective envelope;
  // giant convection cells dominate evolved surfaces instead of spot belts.
  if (photosphereVariant !== 'granular') {
    spotCoverage = 0;
    spotContrast = 0;
    faculaeStrength = 0;
    flareCount = 0;
    flareStrength = 0;
    streamerStrength = 0;
  }
  if (!hasConvectiveEnvelope && !ionizedWind) {
    // Radiative dwarfs & white dwarfs: no hot corona, no coronal plasma
    coronaStrength = 0;
    particleCount = 0;
  } else if (photosphereVariant === 'giantCells') {
    // Evolved giants: faint extended chromosphere / dust haze only
    coronaStrength *= windMode === 'dust' ? 0.45 : 0.3;
    if (windMode !== 'dust') particleCount = 0;
  }

  if (o?.limbDarkening !== undefined) limbDarkening = o.limbDarkening;
  if (o?.spotCoverage !== undefined) spotCoverage = o.spotCoverage;

  // Curated loops (e.g. observed flare activity) override the physics gate
  const loops = findFeature(spec, 'flareLoops');
  if (loops) {
    flareCount = loops.count;
    flareHeight = loops.height;
    flareStrength = loops.strength;
  }

  // Real Morgan–Keenan suffix clues from the catalogue string (used for 1,500+ stars)
  const spectralFlags = parseSpectralFlags(star.spectralClass);
  const isHotLetter = letter === 'O' || letter === 'B' || letter === 'A';
  const autoDecretionDisk =
    !findFeature(spec, 'decretionDisk') && spectralFlags.emission && isHotLetter;
  const autoShell = !findFeature(spec, 'dustShell') && spectralFlags.shell;

  // Chemically peculiar Ap/Bp stars have real patchy magnetic/chemical spots
  if (spectralFlags.peculiar && isHotLetter && !o?.spotCoverage) {
    spotCoverage = 0.28;
    spotContrast = 0.34;
    faculaeStrength = 0.25;
  }

  // Active cool emission stars (Me/Ke/Ge) are genuine flare stars
  if (spectralFlags.emission && !isHotLetter && photosphereVariant === 'granular') {
    spotCoverage = Math.min(0.85, spotCoverage + 0.18);
    flareCount = Math.max(flareCount, 4);
    flareStrength = Math.min(1.0, flareStrength + 0.25);
    flareHeight = Math.max(flareHeight, 0.32);
  }

  // Metallic-line Am/Fm stars are calm slow rotators
  if (spectralFlags.metallic) {
    rotationSpeed *= 0.45;
  }

  // Update human-readable surface trait with real catalogue clue when not curated
  if (!spec) {
    if (spectralFlags.shell) surfaceTrait = 'Circumstellar Gas Shell';
    else if (spectralFlags.emission && isHotLetter) surfaceTrait = 'Emission Gas Disk';
    else if (spectralFlags.emission && !isHotLetter) surfaceTrait = 'Active Flare Star';
    else if (spectralFlags.veryBroadLines) surfaceTrait = 'Very Rapid Rotator';
    else if (spectralFlags.broadLines) surfaceTrait = 'Rapid Rotator';
    else if (spectralFlags.peculiar && isHotLetter) surfaceTrait = 'Chemical / Magnetic Patches';
    else if (spectralFlags.metallic) surfaceTrait = 'Calm Metallic Photosphere';
  }

  // Oblateness & von Zeipel gravity darkening from curated spec OR measured 'n'/'nn' line broadening
  const rotator = findFeature(spec, 'oblateRotator');
  const suffixOblateness = spectralFlags.veryBroadLines
    ? 0.16
    : spectralFlags.broadLines
      ? 0.09
      : 0;
  const oblateness = rotator?.oblateness ?? suffixOblateness;
  const gravityDarkening =
    rotator?.gravityDarkening ?? (oblateness > 0.04 ? clamp(oblateness * 3.2, 0, 0.85) : 0);
  const inclinationRad =
    rotator?.inclinationDeg !== undefined ? (rotator.inclinationDeg * Math.PI) / 180 : Math.PI / 2;

  // Resolved giant-cell lobes only where imaging shows a non-spherical limb
  const reliefAmp = photosphereVariant === 'giantCells' ? (o?.surfaceRelief ?? 0) * 0.22 : 0;

  return {
    seed,
    seedVec,
    archetype,
    archetypeLabel,
    spectralLetter: letter,
    luminosityClass: lc,
    tempK,
    luminositySOL,
    radiusSOL,
    estimatedRadius: !hasExplicitRadius,
    coreRGB,
    midRGB,
    deepRGB,
    coronaRGB,
    coreHex: rgbToHex(coreRGB),
    midHex: rgbToHex(midRGB),
    deepHex: rgbToHex(deepRGB),
    coronaHex: rgbToHex(coronaRGB),
    granuleScale,
    supergranuleScale,
    boilSpeed,
    displacementAmp,
    reliefAmp,
    spotCoverage,
    spotContrast,
    faculaeStrength,
    sootStrength,
    limbDarkening,
    photosphereVariant,
    hasConvectiveEnvelope,
    windMode,
    oblateness,
    gravityDarkening,
    coronaRadius,
    coronaStrength,
    streamerStrength,
    flareCount,
    flareHeight,
    flareStrength,
    particleCount,
    particleSpeed,
    rotationSpeed,
    pulseAmp,
    pulseSpeed,
    axialTiltRad: o?.axialTiltDeg !== undefined ? (o.axialTiltDeg * Math.PI) / 180 : axialTiltRad,
    inclinationRad,
    surfaceTrait,
    visualSphereScale,
    visualGlowScale,
    spectralFlags,
    autoDecretionDisk,
    autoShell,
  };
}
