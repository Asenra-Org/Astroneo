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
    // Cooler, deeper crimson-ember supergiant than Antares
    tempK: 3350,
    surfaceRelief: 0.38,
  },
  features: [
    {
      kind: 'plume',
      provenance: 'observed',
      strength: 0.85,
      count: 3,
      latitudeDeg: -38,
      sources: [
        'Kervella, P. et al. 2009, A&A 504, 115 — VLT/NACO detection of a plume extending ≥6 R* to the southwest',
        'Kervella, P. et al. 2011, A&A 531, A117 — VLT/VISIR mid-IR imaging of the clumpy inner envelope',
      ],
      note: 'Plume length compressed to fit the viewer; the observed plume reaches several stellar radii.',
    },
    {
      kind: 'dustShell',
      provenance: 'inferred',
      radius: 1.88,
      opacity: 0.40,
      clumpiness: 0.78,
      asymmetry: 0.85,
      latitudeDeg: -55,
      color: '#c92f14',
      sources: [
        'Montargès, M. et al. 2021, Nature 594, 365 — a dusty veil in the southern hemisphere caused the Great Dimming',
        'Dupree, A. K. et al. 2020, ApJ 899, 68 — HST/STIS UV spectroscopy of the 2019 southern mass ejection',
      ],
      note: 'Dust condensed from a southern gas outflow (inferred from imaging + modelling); radius is illustrative.',
    },
  ],
};

export default betelgeuse;
