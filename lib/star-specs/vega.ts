import type { StarSpec } from './schema';

const vega: StarSpec = {
  slug: 'vega',
  provenance: 'observed',
  sources: [
    'Aufdenberg, J. P. et al. 2006, ApJ 645, 664 — CHARA: Vega is a pole-on rapid rotator',
    'Peterson, D. M. et al. 2006, Nature 440, 896 — NPOI: Vega is a rapidly rotating star seen nearly pole-on',
  ],
  physics: {
    photosphereVariant: 'radiative',
  },
  features: [
    {
      kind: 'oblateRotator',
      provenance: 'observed',
      oblateness: 0.17, // R_eq / R_p ≈ 1.2
      gravityDarkening: 0.85,
      // Pole points ~5° from our line of sight: a bright hot pole framed by a cooler rim
      inclinationDeg: 5,
      sources: [
        'Aufdenberg, J. P. et al. 2006, ApJ 645, 664 — i ≈ 4.5°, pole ~10150 K vs equator ~7900 K',
        'Peterson, D. M. et al. 2006, Nature 440, 896 — i ≈ 4.7°, R_eq / R_p ≈ 1.2',
        'Monnier, J. D. et al. 2012, ApJ 761, L3 — CHARA/MIRC: i ≈ 5°, smaller oblateness (~1.13)',
      ],
    },
  ],
};

export default vega;
