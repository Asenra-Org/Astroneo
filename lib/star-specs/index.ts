import { validateStarSpec, type StarSpec } from './schema';

export * from './schema';

/**
 * Lazy slug -> spec registry. Each entry is a dynamic import so a spec is only
 * downloaded when that star is viewed.
 */
const REGISTRY: Record<string, () => Promise<StarSpec>> = {
  // Batch 1 — shape & surface
  betelgeuse: () => import('./betelgeuse').then((m) => m.default),
  antares: () => import('./antares').then((m) => m.default),
  achernar: () => import('./achernar').then((m) => m.default),
  altair: () => import('./altair').then((m) => m.default),
  regulus: () => import('./regulus').then((m) => m.default),
  vega: () => import('./vega').then((m) => m.default),
};

export function hasStarSpec(slug: string | undefined): boolean {
  return !!slug && Object.prototype.hasOwnProperty.call(REGISTRY, slug.toLowerCase());
}

/** Loads and validates a curated spec; resolves to null when none exists or it is invalid. */
export async function getStarSpec(slug: string | undefined): Promise<StarSpec | null> {
  if (!slug || !hasStarSpec(slug)) return null;
  const load = REGISTRY[slug.toLowerCase()];
  const result = validateStarSpec(await load());
  if (!result.ok) {
    console.warn(`[star-specs] invalid spec "${slug}":`, result.errors);
    return null;
  }
  return result.spec;
}
