import type { StarSpec } from './schema';

const antares: StarSpec = {
  slug: 'antares',
  provenance: 'observed',
  sources: [
    'Montargès, M. et al. 2017, A&A 605, A108 — VLTI/PIONIER imaging of the convective surface of Antares',
    'Ohnaka, K. et al. 2017, Nature 548, 310 — vigorous turbulent motion in the extended atmosphere (VLTI/AMBER)',
  ],
  physics: {
    photosphereVariant: 'giantCells',
    // Huge boiling cells; the extended atmosphere is strongly inhomogeneous
    surfaceRelief: 0.9,
  },
  features: [
    {
      kind: 'dustShell',
      provenance: 'observed',
      radius: 2.0,
      opacity: 0.38,
      clumpiness: 0.55,
      asymmetry: 0.5,
      latitudeDeg: 20,
      color: '#9a4a22',
      sources: [
        'Cannon, E. et al. 2023, A&A 675, A46 — VLT/SPHERE-ZIMPOL imaging of the clumpy dusty envelope of Antares',
        "O'Gorman, E. et al. 2020, A&A 638, A65 — ALMA/VLA view of the extended, asymmetric chromosphere and wind",
      ],
      note: 'Warm, lopsided dust/wind envelope; radius compressed for display.',
    },
  ],
};

export default antares;
