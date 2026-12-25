import type { StarSpec } from './schema';

const betelgeuse: StarSpec = {
  slug: 'betelgeuse',
  provenance: 'observed',
  sources: [
    'Haubois, X. et al. 2009, A&A 508, 923 — H-band imaging of the spotty surface of Betelgeuse (IOTA)',
    'Chiavassa, A. et al. 2010, A&A 515, A12 — 3D RHD simulations of red supergiant convection',
    'Montargès, M. et al. 2016, A&A 588, A130 — VLTI/PIONIER monitoring of the convective photosphere',
  ],
  physics: {
    photosphereVariant: 'giantCells',
    // A handful of giant convection cells deform the limb at the ~10% level
    surfaceRelief: 0.8,
  },
  features: [
    {
      kind: 'plume',
      provenance: 'observed',
      strength: 0.6,
      count: 2,
      latitudeDeg: -35,
      sources: [
        'Kervella, P. et al. 2009, A&A 504, 115 — VLT/NACO detection of a plume extending ≥6 R* to the southwest',
        'Kervella, P. et al. 2011, A&A 531, A117 — VLT/VISIR mid-IR imaging of the clumpy inner envelope',
      ],
      note: 'Plume length compressed to fit the viewer; the observed plume reaches several stellar radii.',
    },
    {
      kind: 'dustShell',
      provenance: 'inferred',
      radius: 1.85,
      opacity: 0.45,
      clumpiness: 0.75,
      asymmetry: 0.7,
      latitudeDeg: -50,
      color: '#8a3a1c',
      sources: [
        'Montargès, M. et al. 2021, Nature 594, 365 — a dusty veil in the southern hemisphere caused the Great Dimming',
        'Dupree, A. K. et al. 2020, ApJ 899, 68 — HST/STIS UV spectroscopy of the 2019 southern mass ejection',
      ],
      note: 'Dust condensed from a southern gas outflow (inferred from imaging + modelling); radius is illustrative.',
    },
  ],
};

export default betelgeuse;
