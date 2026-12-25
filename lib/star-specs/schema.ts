import { z } from 'zod';

/**
 * Curated per-star specifications. A spec only ever *adds or overrides* what
 * the catalogue-driven physics in lib/star-physics.ts derives, and every
 * feature carries its provenance so the UI can be honest about what is
 * measured versus artistic.
 */

export const PHOTOSPHERE_VARIANTS = ['granular', 'giantCells', 'radiative', 'windOpaque', 'degenerate'] as const;
export type PhotosphereVariant = (typeof PHOTOSPHERE_VARIANTS)[number];

const provenance = z.enum(['observed', 'inferred', 'illustrative']);
export type Provenance = z.infer<typeof provenance>;

const sources = z.array(z.string().min(1));
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const unit = z.number().min(0).max(1);
const positive = z.number().positive();
const degrees = z.number().min(-180).max(180);

const featureBase = z.object({
  provenance,
  sources,
  note: z.string().optional(),
});

/** All radii / distances are in units of the stellar photosphere radius. */
const featureSchema = z.discriminatedUnion('kind', [
  featureBase.extend({
    kind: z.literal('oblateRotator'),
    /** 1 - R_pole / R_eq */
    oblateness: z.number().min(0).max(0.4),
    gravityDarkening: unit.optional(),
    inclinationDeg: degrees.optional(),
  }),
  featureBase.extend({
    kind: z.literal('decretionDisk'),
    innerRadius: positive,
    outerRadius: positive,
    opacity: unit.optional(),
    color: hexColor.optional(),
  }),
  featureBase.extend({
    kind: z.literal('debrisRing'),
    innerRadius: positive,
    outerRadius: positive,
    inclinationDeg: degrees.optional(),
    color: hexColor.optional(),
  }),
  featureBase.extend({
    kind: z.literal('companion'),
    separation: positive,
    radiusRatio: positive,
    tempK: positive,
    periodDays: positive.optional(),
    name: z.string().optional(),
  }),
  featureBase.extend({
    kind: z.literal('rocheDistortion'),
    amount: unit,
  }),
  featureBase.extend({
    kind: z.literal('dustShell'),
    radius: positive,
    opacity: unit,
    clumpiness: unit.optional(),
    /** 0 = spherically symmetric, 1 = dust concentrated on one side. */
    asymmetry: unit.optional(),
    /** Stellar latitude the denser side of the shell faces. */
    latitudeDeg: degrees.optional(),
    color: hexColor.optional(),
  }),
  featureBase.extend({
    kind: z.literal('plume'),
    strength: unit,
    count: z.number().int().min(1).max(12).optional(),
    latitudeDeg: degrees.optional(),
  }),
  featureBase.extend({
    kind: z.literal('bipolarNebula'),
    extent: positive,
    openingAngleDeg: z.number().min(1).max(180),
    color: hexColor.optional(),
  }),
  featureBase.extend({
    kind: z.literal('bowShock'),
    standoff: positive,
    directionDeg: degrees.optional(),
  }),
  featureBase.extend({
    kind: z.literal('pinwheel'),
    arms: z.number().int().min(1).max(6),
    extent: positive,
    periodDays: positive.optional(),
  }),
  featureBase.extend({
    kind: z.literal('flareLoops'),
    count: z.number().int().min(0).max(12),
    height: positive,
    strength: unit,
  }),
]);
export type FeatureSpec = z.infer<typeof featureSchema>;
export type FeatureKind = FeatureSpec['kind'];

/** Overrides applied on top of the catalogue-derived physics profile. */
const physicsOverridesSchema = z.object({
  tempK: positive.optional(),
  radiusSOL: positive.optional(),
  luminositySOL: positive.optional(),
  photosphereVariant: z.enum(PHOTOSPHERE_VARIANTS).optional(),
  limbDarkening: unit.optional(),
  spotCoverage: unit.optional(),
  /** Large-scale silhouette relief of giant convection cells (0 = smooth limb). */
  surfaceRelief: unit.optional(),
  /** Position angle of the rotation axis on the sky. */
  axialTiltDeg: degrees.optional(),
});
export type StarPhysicsOverrides = z.infer<typeof physicsOverridesSchema>;

const starSpecSchema = z.object({
  slug: z.string().min(1),
  physics: physicsOverridesSchema.optional(),
  features: z.array(featureSchema),
  provenance,
  sources,
});
export type StarSpec = z.infer<typeof starSpecSchema>;

export type StarSpecValidation = { ok: true; spec: StarSpec } | { ok: false; errors: string[] };

export function validateStarSpec(input: unknown): StarSpecValidation {
  const result = starSpecSchema.safeParse(input);
  if (result.success) return { ok: true, spec: result.data };
  return {
    ok: false,
    errors: result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
  };
}
