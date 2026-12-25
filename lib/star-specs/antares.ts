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
    // Slightly hotter amber-orange supergiant than Betelgeuse
    tempK: 3660,
    surfaceRelief: 0.24,
  },
  features: [
    {
      kind: 'companion',
      name: 'Antares B',
      provenance: 'observed',
      // Real separation is ~529 AU (~2.7"); compressed for display inside the viewer
      separation: 1.92,
      radiusRatio: 0.11,
      tempK: 18500, // Hot B2.5V blue-white companion shining inside Antares A's red wind!
      periodDays: 900000,
      sources: [
        'Reimers, D. et al. 2008, A&A 488, 1025 — UV/optical properties of the B2.5V companion Antares B',
        'Kudritzki, R. P. & Reimers, D. 1978, A&A 70, 227 — mass loss and Antares B embedded in the wind of Antares A',
      ],
      note: 'Binary separation and size ratio are compressed for visibility (not to scale).',
    },
    {
      kind: 'dustShell',
      provenance: 'observed',
      radius: 2.2,
      opacity: 0.34,
      clumpiness: 0.45,
      asymmetry: 0.45,
      latitudeDeg: 25,
      color: '#e88235',
      sources: [
        'Cannon, E. et al. 2023, A&A 675, A46 — VLT/SPHERE-ZIMPOL imaging of the clumpy dusty envelope of Antares',
        "O'Gorman, E. et al. 2020, A&A 638, A65 — ALMA/VLA view of the extended, asymmetric chromosphere and wind",
      ],
      note: 'Warm, lopsided dust/wind envelope; radius compressed for display.',
    },
  ],
};

export default antares;
