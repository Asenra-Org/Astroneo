import type { StarSpec } from './schema';

const regulus: StarSpec = {
  slug: 'regulus',
  provenance: 'observed',
  sources: [
    'McAlister, H. A. et al. 2005, ApJ 628, 439 — first CHARA results: Regulus rotates near critical velocity',
    'Che, X. et al. 2011, ApJ 732, 68 — CHARA/MIRC imaging of α Leo: i ≈ 86°',
  ],
  physics: {
    photosphereVariant: 'radiative',
    // Projected spin axis (McAlister et al. 2005); seen almost exactly equator-on
    axialTiltDeg: 85.5,
  },
  features: [
    {
      kind: 'oblateRotator',
      provenance: 'observed',
      oblateness: 0.23, // R_eq / R_p ≈ 1.30
      gravityDarkening: 0.9,
      inclinationDeg: 86.3,
      sources: [
        'McAlister, H. A. et al. 2005, ApJ 628, 439 — R_eq = 4.16 R☉, R_p = 3.14 R☉; pole ~15400 K, equator ~10300 K',
        'Che, X. et al. 2011, ApJ 732, 68 — gravity-darkening coefficient and inclination from closure-phase imaging',
        'Cotton, D. V. et al. 2017, Nature Astronomy 1, 690 — rotational polarisation confirms the distorted shape',
      ],
    },
  ],
};

export default regulus;
