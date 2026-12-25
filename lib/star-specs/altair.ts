import type { StarSpec } from './schema';

const altair: StarSpec = {
  slug: 'altair',
  provenance: 'observed',
  sources: [
    'Monnier, J. D. et al. 2007, Science 317, 342 — CHARA/MIRC image of Altair: i = 55.7°, pole PA = −61.8°',
    'Peterson, D. M. et al. 2006, ApJ 636, 1087 — NPOI: rotational effects in Altair',
  ],
  physics: {
    photosphereVariant: 'radiative',
    axialTiltDeg: -61.8,
  },
  features: [
    {
      kind: 'oblateRotator',
      provenance: 'observed',
      oblateness: 0.2, // R_eq / R_p ≈ 1.25
      gravityDarkening: 0.85,
      inclinationDeg: 55.7,
      sources: [
        'Monnier, J. D. et al. 2007, Science 317, 342 — R_eq = 2.03 R☉, R_p = 1.64 R☉; pole ~8450 K, equator ~6860 K',
        'van Belle, G. T. et al. 2001, ApJ 559, 1155 — first interferometric oblateness of Altair (PTI)',
      ],
    },
  ],
};

export default altair;
