import * as THREE from 'three';
import {
  parseSpectralType,
  starDisplayTemperature,
  blackBodyRGB,
  apparentStarRGB,
  type LuminosityClass,
  type SpectralLetter,
} from './star-color';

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
  spotCoverage: number; // 0..1
  spotContrast: number; // 0..1
  faculaeStrength: number; // 0..1
  sootStrength: number; // 0..1 (carbon stars)
  limbDarkening: number; // 0.35..0.95
  oblateness: number; // 0 (sphere) .. 0.24 (Achernar fast rotator)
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
  /** Short human-readable surface traits for the UI pill */
  surfaceTrait: string;
  /** Relative size hint for 2D StarVisual cards (0.3 .. 0.85) */
  visualSphereScale: number;
  visualGlowScale: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function rgbToHex([r, g, b]: [number, number, number]): string {
  const toHex = (c: number) =>
    Math.round(clamp(c, 0, 1) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** Deterministic string hash (FNV-1a 32-bit). */
export function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** Seeded PRNG returning floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FAST_ROTATORS: Record<string, number> = {
  achernar: 0.24,
  altair: 0.19,
  vega: 0.15,
  regulus: 0.21,
  fomalhaut: 0.08,
  rasalhague: 0.14,
  denebola: 0.09,
  adara: 0.06,
  castor: 0.07,
};

/**
 * Computes a complete, deterministic physical + visual profile for any star
 * in the Astroneo catalogue using its real spectral class, B-V color index,
 * absolute magnitude, explicit measurements, and unique slug seed.
 */
export function getStarPhysics(star: StarPhysicsInput): StarPhysicsProfile {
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
      tempK > 9000
        ? 'Rapidly Rotating Plasma'
        : tempK > 6000
          ? 'Fine Photospheric Cells'
          : 'Sunspots & Solar Flares';
  }

  // Physically accurate blackbody palette
  const rawBB = blackBodyRGB(tempK);
  const softBB = apparentStarRGB(tempK, 0.34);

  // Core is slightly whiter/hotter; midtone carries true blackbody hue; deep is richer & darker
  let coreRGB: [number, number, number] = [
    clamp(softBB[0] * 0.55 + 0.45, 0, 1),
    clamp(softBB[1] * 0.55 + 0.45, 0, 1),
    clamp(softBB[2] * 0.55 + 0.45, 0, 1),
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
  let granuleScale = 6.2 * vGran;
  let supergranuleScale = 2.6 * vGran;
  let boilSpeed = 0.08 * vSpeed;
  let displacementAmp = 0.006;
  let spotCoverage = 0.35 * vSpot;
  let spotContrast = 0.72;
  let faculaeStrength = 0.45;
  let sootStrength = 0;
  let limbDarkening = 0.68;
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
      granuleScale = 2.0 * vGran;
      supergranuleScale = 1.05 * vGran;
      boilSpeed = 0.032 * vSpeed;
      displacementAmp = 0.068; // visibly billowing convective plumes!
      spotCoverage = 0.58 * vSpot;
      spotContrast = 0.78;
      faculaeStrength = 0.28;
      limbDarkening = 0.82;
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
      granuleScale = 4.6 * vGran;
      supergranuleScale = 2.1 * vGran;
      boilSpeed = 0.14 * vSpeed;
      displacementAmp = 0.018;
      spotCoverage = 0.08 * vSpot;
      spotContrast = 0.35;
      faculaeStrength = 0.55;
      limbDarkening = 0.48;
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
      granuleScale = 5.4 * vGran;
      supergranuleScale = 2.4 * vGran;
      boilSpeed = 0.22 * vSpeed;
      displacementAmp = 0.026;
      spotCoverage = 0.04;
      spotContrast = 0.2;
      faculaeStrength = 0.75;
      limbDarkening = 0.42;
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
      granuleScale = 2.4 * vGran;
      supergranuleScale = 1.2 * vGran;
      boilSpeed = 0.028 * vSpeed;
      displacementAmp = 0.045;
      spotCoverage = 0.65 * vSpot;
      spotContrast = 0.88;
      faculaeStrength = 0.2;
      sootStrength = 0.85;
      limbDarkening = 0.88;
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
      granuleScale = 10.5 * vGran;
      supergranuleScale = 4.2 * vGran;
      boilSpeed = 0.12 * vSpeed;
      displacementAmp = 0.002;
      spotCoverage = 0.0;
      spotContrast = 0.0;
      faculaeStrength = 0.35;
      limbDarkening = 0.38;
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
      granuleScale = 4.2 * vGran;
      supergranuleScale = 2.0 * vGran;
      boilSpeed = 0.075 * vSpeed;
      displacementAmp = 0.014;
      spotCoverage = 0.72 * vSpot;
      spotContrast = 0.82;
      faculaeStrength = 0.65;
      limbDarkening = 0.80;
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
      granuleScale = 3.2 * vGran;
      supergranuleScale = 1.55 * vGran;
      boilSpeed = 0.046 * vSpeed;
      displacementAmp = 0.032;
      spotCoverage = 0.42 * vSpot;
      spotContrast = 0.68;
      faculaeStrength = 0.35;
      limbDarkening = 0.76;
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
      granuleScale = 4.6 * vGran;
      supergranuleScale = 2.0 * vGran;
      boilSpeed = 0.062 * vSpeed;
      displacementAmp = 0.015;
      spotCoverage = 0.32 * vSpot;
      spotContrast = 0.62;
      faculaeStrength = 0.42;
      limbDarkening = 0.70;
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
      // Main sequence smoothly interpolated by temperature
      if (tempK >= 10000) {
        // O / B / hot A
        granuleScale = 6.8 * vGran;
        supergranuleScale = 3.0 * vGran;
        boilSpeed = 0.14 * vSpeed;
        displacementAmp = 0.005;
        spotCoverage = 0.05;
        spotContrast = 0.25;
        faculaeStrength = 0.45;
        limbDarkening = 0.46;
        coronaRadius = 1.6;
        coronaStrength = 0.58;
        streamerStrength = 0.65;
        flareCount = 1 + Math.floor(rand() * 2);
        flareHeight = 0.18;
        flareStrength = 0.45;
        particleCount = 520;
        particleSpeed = 0.075;
        rotationSpeed = 0.095 * vSpeed;
        visualSphereScale = 0.42;
        visualGlowScale = 1.02;
      } else if (tempK >= 7000) {
        // A / F
        granuleScale = 6.6 * vGran;
        supergranuleScale = 2.8 * vGran;
        boilSpeed = 0.10 * vSpeed;
        displacementAmp = 0.005;
        spotCoverage = 0.14 * vSpot;
        spotContrast = 0.45;
        faculaeStrength = 0.45;
        limbDarkening = 0.56;
        coronaRadius = 1.54;
        coronaStrength = 0.48;
        streamerStrength = 0.42;
        flareCount = 1 + Math.floor(rand() * 2);
        flareHeight = 0.18;
        flareStrength = 0.5;
        particleCount = 460;
        particleSpeed = 0.055;
        rotationSpeed = 0.075 * vSpeed;
        visualSphereScale = 0.45;
        visualGlowScale = 0.98;
      } else if (tempK < 5000) {
        // K main sequence
        granuleScale = 5.2 * vGran;
        supergranuleScale = 2.3 * vGran;
        boilSpeed = 0.068 * vSpeed;
        displacementAmp = 0.009;
        spotCoverage = 0.52 * vSpot;
        spotContrast = 0.78;
        faculaeStrength = 0.55;
        limbDarkening = 0.75;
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
      }
      break;
    }
  }

  // Oblateness & von Zeipel gravity darkening for fast rotators
  const nameLower = (star.commonName || '').toLowerCase();
  const knownFast = Object.entries(FAST_ROTATORS).find(([k]) => nameLower.includes(k));
  let oblateness = knownFast ? knownFast[1] : 0;
  if (!oblateness && (letter === 'O' || letter === 'B' || letter === 'A') && !isSupergiant && !isGiant) {
    oblateness = clamp((rand() - 0.35) * 0.14, 0, 0.10);
  }
  const gravityDarkening = oblateness > 0.04 ? clamp(oblateness * 3.2, 0, 0.85) : 0;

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
    spotCoverage,
    spotContrast,
    faculaeStrength,
    sootStrength,
    limbDarkening,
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
    axialTiltRad,
    surfaceTrait,
    visualSphereScale,
    visualGlowScale,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// GLSL Shaders (3D simplex noise, vertex convection plumes, starspots,
// faculae, soot veils, gravity darkening, physical limb darkening, corona)
// ─────────────────────────────────────────────────────────────────────────────

const SIMPLEX_GLSL = `
  vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
  vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
  vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
  vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
  float snoise(vec3 v){
    const vec2 C=vec2(1.0/6.0,1.0/3.0);
    const vec4 D=vec4(0.0,0.5,1.0,2.0);
    vec3 i=floor(v+dot(v,C.yyy));
    vec3 x0=v-i+dot(i,C.xxx);
    vec3 g=step(x0.yzx,x0.xyz);
    vec3 l=1.0-g;
    vec3 i1=min(g.xyz,l.zxy);
    vec3 i2=max(g.xyz,l.zxy);
    vec3 x1=x0-i1+C.xxx;
    vec3 x2=x0-i2+C.yyy;
    vec3 x3=x0-D.yyy;
    i=mod289(i);
    vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
    float n_=0.142857142857;
    vec3 ns=n_*D.wyz-D.xzx;
    vec4 j=p-49.0*floor(p*ns.z*ns.z);
    vec4 x_=floor(j*ns.z);
    vec4 y_=floor(j-7.0*x_);
    vec4 x=x_*ns.x+ns.yyyy;
    vec4 y=y_*ns.x+ns.yyyy;
    vec4 h=1.0-abs(x)-abs(y);
    vec4 b0=vec4(x.xy,y.xy);
    vec4 b1=vec4(x.zw,y.zw);
    vec4 s0=floor(b0)*2.0+1.0;
    vec4 s1=floor(b1)*2.0+1.0;
    vec4 sh=-step(h,vec4(0.0));
    vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
    vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
    vec3 p0=vec3(a0.xy,h.x);
    vec3 p1=vec3(a0.zw,h.y);
    vec3 p2=vec3(a1.xy,h.z);
    vec3 p3=vec3(a1.zw,h.w);
    vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
    p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
    vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
    m=m*m;
    return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
  }
  float fbm3(vec3 p){
    float v=0.0;
    v+=0.52*snoise(p);
    v+=0.28*snoise(p*2.07);
    v+=0.14*snoise(p*4.13);
    v+=0.06*snoise(p*8.05);
    return v;
  }
`;

const STAR_VERT = `
  uniform float uTime;
  uniform vec3 uSeed;
  uniform float uSuperScale;
  uniform float uBoilSpeed;
  uniform float uDisplacement;
  uniform float uPulseAmp;
  uniform float uPulseSpeed;
  varying vec3 vObjPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  ${SIMPLEX_GLSL}
  void main() {
    vec3 dir = normalize(position);
    float disp = 0.0;
    if (uDisplacement > 0.001) {
      vec3 sp = dir * uSuperScale + uSeed + vec3(uTime * uBoilSpeed * 0.7, -uTime * uBoilSpeed * 0.5, uTime * uBoilSpeed * 0.4);
      float plume = snoise(sp) * 0.65 + snoise(sp * 2.1 + 3.7) * 0.35;
      disp = plume * uDisplacement;
    }
    float pulse = 1.0 + sin(uTime * uPulseSpeed) * uPulseAmp;
    vec3 newPos = position * (pulse + disp);
    vObjPos = dir;
    vec4 worldPos = modelMatrix * vec4(newPos, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const STAR_FRAG = `
  uniform float uTime;
  uniform vec3 uSeed;
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uDeepColor;
  uniform vec3 uCoronaColor;
  uniform float uGranuleScale;
  uniform float uSuperScale;
  uniform float uBoilSpeed;
  uniform float uSpotCoverage;
  uniform float uSpotContrast;
  uniform float uFaculae;
  uniform float uSoot;
  uniform float uLimbDarkening;
  uniform float uGravityDarkening;
  uniform float uPulseAmp;
  uniform float uPulseSpeed;
  uniform float uActivity;
  varying vec3 vObjPos;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  ${SIMPLEX_GLSL}

  void main() {
    vec3 dir = normalize(vObjPos);
    float spd = uBoilSpeed * (1.0 + uActivity * 0.8);
    float t = uTime * spd;

    // 1. Domain-warped supergranulation & fine photospheric convection cells
    vec3 pSuper = dir * uSuperScale + uSeed;
    vec3 warp = vec3(
      snoise(pSuper + vec3(t * 0.4, 0.0, t * 0.3)),
      snoise(pSuper + vec3(5.2, t * 0.35, 1.3)),
      snoise(pSuper + vec3(1.7, 9.2, -t * 0.32))
    );
    float superCell = snoise(pSuper + warp * 0.55 + vec3(0.0, t * 0.28, 0.0));
    superCell = superCell * 0.5 + 0.5;

    // Ridged cellular plasma look for sharp bright convection lanes
    vec3 pGran = dir * uGranuleScale + uSeed * 1.37 + warp * 0.42 + vec3(t * 0.45, -t * 0.35, t * 0.25);
    float gran = fbm3(pGran);
    gran = gran * 0.5 + 0.5;
    float cells = pow(smoothstep(0.18, 0.88, gran * 0.68 + superCell * 0.42), 1.15);

    // Subtle swirling plasma filaments
    float filament = 1.0 - abs(snoise(pGran * 1.4 - vec3(t * 0.6, t * 0.2, 0.0)));
    filament = pow(clamp(filament, 0.0, 1.0), 3.0);

    // Base photosphere color gradient (deep convective rifts -> mid blackbody -> hot granule peaks)
    vec3 color = mix(uDeepColor, uMidColor, smoothstep(0.05, 0.62, cells));
    color = mix(color, uCoreColor * 1.18, smoothstep(0.55, 0.96, cells));
    color += uCoreColor * filament * 0.20;

    // 2. Magnetic starspots (active latitude belts, realistic umbra + penumbra)
    if (uSpotCoverage > 0.01) {
      // Spots prefer low-to-mid latitudes (~10°–45°) like real solar cycles
      float lat = abs(dir.y);
      float belt = smoothstep(0.0, 0.16, lat) * (1.0 - smoothstep(0.52, 0.86, lat));
      float spotMaskNoise = snoise(dir * 2.4 + uSeed * 2.13 + vec3(t * 0.04, 0.0, 0.0)) * 0.5 + 0.5;
      float spotDetail = fbm3(dir * 5.8 + uSeed * 3.1 + vec3(t * 0.06, 0.0, 0.0)) * 0.5 + 0.5;
      float rawSpot = spotMaskNoise * 0.62 + spotDetail * 0.38;

      // Stronger coverage pushes threshold lower
      float thresh = mix(0.84, 0.52, clamp(uSpotCoverage, 0.0, 1.0));
      float spotZone = mix(0.55, 1.0, belt);
      float spotVal = rawSpot * spotZone;

      float penumbra = smoothstep(thresh - 0.06, thresh + 0.02, spotVal);
      float umbra = smoothstep(thresh + 0.01, thresh + 0.09, spotVal);

      // Darken spot regions realistically (reddish/deep umbra)
      vec3 spotCol = uDeepColor * (1.0 - uSpotContrast * 0.82);
      color = mix(color, color * 0.52 + spotCol * 0.25, penumbra * uSpotContrast * 0.85);
      color = mix(color, spotCol, umbra * uSpotContrast);

      // Bright magnetic faculae / active plage surrounding starspots
      float faculaRing = smoothstep(thresh - 0.14, thresh - 0.04, spotVal) * (1.0 - penumbra);
      color += uCoreColor * faculaRing * uFaculae * 0.45;
    }

    // 3. Carbon star soot veil pockets
    if (uSoot > 0.01) {
      float sootN = fbm3(dir * 2.8 + uSeed * 4.2 + vec3(t * 0.12, -t * 0.08, 0.0)) * 0.5 + 0.5;
      float sootMask = smoothstep(0.42, 0.72, sootN) * uSoot;
      color = mix(color, vec3(0.06, 0.01, 0.005), sootMask * 0.78);
    }

    // 4. von Zeipel gravity darkening for fast-rotating oblate stars (brighter poles, cooler equator)
    if (uGravityDarkening > 0.01) {
      float poleFactor = abs(dir.y);
      float gDark = mix(1.0 - uGravityDarkening * 0.34, 1.0 + uGravityDarkening * 0.18, pow(poleFactor, 1.4));
      color *= gDark;
    }

    // 5. Real physical solar/stellar limb darkening (Eddington-like optical depth falloff)
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float mu = clamp(dot(normalize(vWorldNormal), viewDir), 0.0, 1.0);
    float limbFactor = pow(max(mu, 0.001), uLimbDarkening * 0.62);
    // Limb shifts slightly warmer/deeper due to seeing higher, cooler photosphere layers
    vec3 limbTint = mix(uDeepColor * 0.9, vec3(1.0), 0.35 + 0.65 * limbFactor);
    color *= mix(limbTint, vec3(1.0), limbFactor * 0.75 + 0.25);

    // 6. Thin luminous chromospheric rim at exact grazing angle
    float rim = pow(1.0 - mu, 4.2);
    color += uCoronaColor * rim * 0.95;

    // 7. Variable star subtle breathing brightness
    float pulseBright = 1.0 + sin(uTime * uPulseSpeed) * uPulseAmp * 2.2;
    color *= pulseBright * 1.15;

    gl_FragColor = vec4(color, 1.0);
  }
`;

const CORONA_VERT = `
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

const CORONA_FRAG = `
  uniform float uTime;
  uniform vec3 uSeed;
  uniform vec3 uCoronaColor;
  uniform float uCoronaStrength;
  uniform float uStreamerStrength;
  uniform float uBoilSpeed;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vObjDir;
  ${SIMPLEX_GLSL}

  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float ndv = clamp(dot(normalize(vWorldNormal), viewDir), 0.0, 1.0);
    // Soft radial halo fading out cleanly to sphere edge (side: BackSide)
    float halo = pow(ndv, 3.0);

    // Animated radial streamers in object space
    vec3 d = normalize(vObjDir);
    float s1 = snoise(d * 3.8 + uSeed + vec3(uTime * uBoilSpeed * 0.45, 0.0, -uTime * uBoilSpeed * 0.35));
    float s2 = snoise(d * 7.2 - uSeed + vec3(0.0, uTime * uBoilSpeed * 0.7, 0.0));
    float streamers = smoothstep(-0.2, 0.9, s1 * 0.65 + s2 * 0.35);

    float alpha = halo * uCoronaStrength * (0.55 + streamers * uStreamerStrength * 0.9);
    gl_FragColor = vec4(uCoronaColor * (1.1 + streamers * 0.35), clamp(alpha, 0.0, 0.95));
  }
`;

const FLARE_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FLARE_FRAG = `
  uniform float uTime;
  uniform vec3 uColor;
  uniform vec3 uCoreColor;
  uniform float uStrength;
  uniform float uPhase;
  varying vec2 vUv;
  void main() {
    // Fade smoothly at anchor points (0 and 1) and brighten at apex
    float archMask = sin(vUv.x * 3.14159265);
    float flow = 0.55 + 0.45 * sin(vUv.x * 18.0 - uTime * 3.2 + uPhase);
    float flicker = 0.78 + 0.22 * sin(uTime * 1.9 + uPhase * 2.7);
    vec3 col = mix(uColor, uCoreColor, pow(archMask, 1.5) * 0.7);
    float alpha = pow(archMask, 1.35) * flow * flicker * uStrength;
    gl_FragColor = vec4(col * 1.6, clamp(alpha, 0.0, 0.9));
  }
`;

export interface RealisticStarHandle {
  group: THREE.Group;
  profile: StarPhysicsProfile;
  tick: (dt: number, activity?: number) => void;
  dispose: () => void;
}

/**
 * Builds a multi-layered, physically realistic 3D star group using the star's
 * catalogue specifications and deterministic seed.
 *
 * Layers:
 *  1. Deformable photosphere sphere with convection plumes, starspots, faculae,
 *     gravity darkening, and physical limb darkening.
 *  2. Volumetric additive corona with animated radial stellar-wind streamers.
 *  3. Procedural 3D magnetic prominence / flare arches anchored to the surface.
 *  4. Orbiting temperature-tinted coronal plasma / wind particles.
 */
export function createRealisticStarGroup(
  star: StarPhysicsInput,
  baseRadius: number,
  scene?: THREE.Scene,
  options?: { isComparisonMode?: boolean }
): RealisticStarHandle {
  const profile = getStarPhysics(star);
  const rand = mulberry32(profile.seed ^ 0x9e3779b9);

  const rootGroup = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.rotation.z = profile.axialTiltRad;
  rootGroup.add(bodyGroup);

  // Oblateness (e.g., Vega, Altair, Achernar, Regulus)
  const oblateY = 1 - profile.oblateness;
  const oblateXZ = 1 + profile.oblateness * 0.35;

  const disposables: Array<{ dispose: () => void }> = [];

  // ── Layer 1: Photosphere ──────────────────────────────────────────────────
  const segs = options?.isComparisonMode ? 72 : 96;
  const sphereGeo = new THREE.SphereGeometry(baseRadius, segs, segs);
  disposables.push(sphereGeo);

  const surfaceUniforms = {
    uTime: { value: rand() * 100 }, // unique starting phase
    uSeed: { value: new THREE.Vector3(...profile.seedVec) },
    uCoreColor: { value: new THREE.Color(...profile.coreRGB) },
    uMidColor: { value: new THREE.Color(...profile.midRGB) },
    uDeepColor: { value: new THREE.Color(...profile.deepRGB) },
    uCoronaColor: { value: new THREE.Color(...profile.coronaRGB) },
    uGranuleScale: { value: profile.granuleScale },
    uSuperScale: { value: profile.supergranuleScale },
    uBoilSpeed: { value: profile.boilSpeed },
    uDisplacement: { value: profile.displacementAmp },
    uSpotCoverage: { value: profile.spotCoverage },
    uSpotContrast: { value: profile.spotContrast },
    uFaculae: { value: profile.faculaeStrength },
    uSoot: { value: profile.sootStrength },
    uLimbDarkening: { value: profile.limbDarkening },
    uGravityDarkening: { value: profile.gravityDarkening },
    uPulseAmp: { value: profile.pulseAmp },
    uPulseSpeed: { value: profile.pulseSpeed },
    uActivity: { value: 0 },
  };

  const sphereMat = new THREE.ShaderMaterial({
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    uniforms: surfaceUniforms,
  });
  disposables.push(sphereMat);

  const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
  sphereMesh.scale.set(oblateXZ, oblateY, oblateXZ);
  bodyGroup.add(sphereMesh);

  // ── Layer 2: Volumetric Corona & Radial Streamers ─────────────────────────
  const coronaGeo = new THREE.SphereGeometry(baseRadius * profile.coronaRadius, 48, 48);
  disposables.push(coronaGeo);

  const coronaUniforms = {
    uTime: surfaceUniforms.uTime,
    uSeed: surfaceUniforms.uSeed,
    uCoronaColor: surfaceUniforms.uCoronaColor,
    uCoronaStrength: { value: profile.coronaStrength },
    uStreamerStrength: { value: profile.streamerStrength },
    uBoilSpeed: { value: profile.boilSpeed },
  };

  const coronaMat = new THREE.ShaderMaterial({
    vertexShader: CORONA_VERT,
    fragmentShader: CORONA_FRAG,
    uniforms: coronaUniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.BackSide,
  });
  disposables.push(coronaMat);

  const coronaMesh = new THREE.Mesh(coronaGeo, coronaMat);
  coronaMesh.scale.set(oblateXZ * 1.02, oblateY * 1.02, oblateXZ * 1.02);
  bodyGroup.add(coronaMesh);

  // ── Layer 3: Procedural 3D Magnetic Prominence / Solar Flare Loops ────────
  const flareUniformsList: Array<{ uTime: { value: number } }> = [];
  if (profile.flareCount > 0 && profile.flareStrength > 0.05) {
    for (let i = 0; i < profile.flareCount; i++) {
      // Spread loops around active latitude belts
      const lon = (i / profile.flareCount) * Math.PI * 2 + (rand() - 0.5) * 0.9;
      const lat = (rand() - 0.5) * 0.85; // ±25°–48° latitude
      const span = 0.24 + rand() * 0.28;
      const height = baseRadius * profile.flareHeight * (0.65 + rand() * 0.7);
      const tilt = (rand() - 0.5) * 1.1;

      const pts: THREE.Vector3[] = [];
      const steps = 16;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const angle = (t - 0.5) * span;
        const archR = baseRadius * 0.97 + Math.sin(t * Math.PI) * height;
        // Local loop in XY, then tilted & rotated onto sphere
        const v = new THREE.Vector3(
          Math.sin(angle) * archR * Math.cos(tilt),
          Math.sin(angle) * archR * Math.sin(tilt),
          Math.cos(angle) * archR
        );
        // Apply latitude then longitude
        v.applyAxisAngle(new THREE.Vector3(1, 0, 0), lat);
        v.applyAxisAngle(new THREE.Vector3(0, 1, 0), lon);
        v.set(v.x * oblateXZ, v.y * oblateY, v.z * oblateXZ);
        pts.push(v);
      }

      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeRadius = baseRadius * (0.012 + rand() * 0.014);
      const tubeGeo = new THREE.TubeGeometry(curve, 24, tubeRadius, 6, false);
      disposables.push(tubeGeo);

      const fUniforms = {
        uTime: surfaceUniforms.uTime,
        uColor: { value: new THREE.Color(...profile.coronaRGB) },
        uCoreColor: { value: new THREE.Color(...profile.coreRGB) },
        uStrength: { value: profile.flareStrength * (0.55 + rand() * 0.45) },
        uPhase: { value: rand() * Math.PI * 2 },
      };
      flareUniformsList.push(fUniforms);

      const flareMat = new THREE.ShaderMaterial({
        vertexShader: FLARE_VERT,
        fragmentShader: FLARE_FRAG,
        uniforms: fUniforms,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      disposables.push(flareMat);

      const flareMesh = new THREE.Mesh(tubeGeo, flareMat);
      bodyGroup.add(flareMesh);
    }
  }

  // ── Layer 4: Coronal Plasma / Stellar Wind Particles ──────────────────────
  const pCount = options?.isComparisonMode
    ? Math.round(profile.particleCount * 0.55)
    : profile.particleCount;
  const pGeo = new THREE.BufferGeometry();
  const posArr = new Float32Array(pCount * 3);
  const randArr = new Float32Array(pCount);

  for (let i = 0; i < pCount; i++) {
    const u = rand();
    const v = rand();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);
    const r = baseRadius * (1.06 + Math.pow(rand(), 1.8) * (profile.coronaRadius - 0.85));
    posArr[i * 3] = r * Math.sin(phi) * Math.cos(theta) * oblateXZ;
    posArr[i * 3 + 1] = r * Math.cos(phi) * oblateY;
    posArr[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) * oblateXZ;
    randArr[i] = rand();
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  pGeo.setAttribute('aRandom', new THREE.BufferAttribute(randArr, 1));
  disposables.push(pGeo);

  const pMat = new THREE.ShaderMaterial({
    vertexShader: `
      uniform float uTime;
      uniform float uPSpeed;
      uniform float uBaseSize;
      attribute float aRandom;
      varying float vAlpha;
      void main() {
        vec3 pos = position;
        float ang = uTime * uPSpeed * (0.4 + aRandom * 1.2);
        float c = cos(ang);
        float s = sin(ang);
        pos.x = position.x * c - position.z * s;
        pos.z = position.x * s + position.z * c;
        pos += normalize(pos) * sin(uTime * 1.4 + aRandom * 18.0) * 0.04;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        vAlpha = 0.25 + 0.55 * (0.5 + 0.5 * sin(uTime * 2.2 + aRandom * 25.0));
        gl_PointSize = (uBaseSize * (0.5 + aRandom)) * (1.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float soft = pow(1.0 - d * 2.0, 2.0);
        gl_FragColor = vec4(uColor * 1.2, soft * vAlpha * 0.55);
      }
    `,
    uniforms: {
      uTime: surfaceUniforms.uTime,
      uPSpeed: { value: profile.particleSpeed },
      uBaseSize: { value: Math.max(8, baseRadius * 9.5) },
      uColor: { value: new THREE.Color(...profile.coronaRGB) },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(pMat);

  const particles = new THREE.Points(pGeo, pMat);
  bodyGroup.add(particles);

  if (scene) scene.add(rootGroup);

  const tick = (dt: number, activity = 0) => {
    surfaceUniforms.uTime.value += dt;
    surfaceUniforms.uActivity.value = activity;
    // Rotate slowly so the user sees starspots, prominences & granulation in 3D!
    bodyGroup.rotation.y += dt * profile.rotationSpeed * (1 + activity * 0.35);
  };

  const dispose = () => {
    if (scene) scene.remove(rootGroup);
    for (const d of disposables) d.dispose();
  };

  return { group: rootGroup, profile, tick, dispose };
}
