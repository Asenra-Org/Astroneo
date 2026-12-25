import type { StarSpec } from './schema';

const achernar: StarSpec = {
  slug: 'achernar',
  provenance: 'observed',
  sources: [
    'Domiciano de Souza, A. et al. 2003, A&A 407, L47 — VLTI/VINCI: the "spinning-top" Be star',
    'Domiciano de Souza, A. et al. 2014, A&A 569, A10 — VLTI/PIONIER: R_eq/R_p ≈ 1.35, i ≈ 60.6°, strong gravity darkening',
  ],
  physics: {
    photosphereVariant: 'radiative',
    // Position angle of the projected rotation axis (Domiciano de Souza et al. 2014)
    axialTiltDeg: 34.9,
  },
  features: [
    {
      kind: 'oblateRotator',
      provenance: 'observed',
      oblateness: 0.26, // R_eq / R_p ≈ 1.35
      gravityDarkening: 0.9,
      inclinationDeg: 60.6,
      sources: [
        'Domiciano de Souza, A. et al. 2014, A&A 569, A10 — gravity-darkening coefficient β ≈ 0.20 from PIONIER closure phases',
        'Kervella, P. & Domiciano de Souza, A. 2006, A&A 453, 1059 — polar wind of Achernar',
      ],
    },
    {
      kind: 'decretionDisk',
      provenance: 'observed',
      innerRadius: 1.02,
      outerRadius: 3.0,
      opacity: 0.22,
      color: '#cfdcff',
      sources: [
        'Vinicius, M. M. F. et al. 2006, A&A 446, 643 — Hα variability tracing disk build-up',
        'Kanaan, S. et al. 2008, A&A 486, 785 — disk and wind evolution of Achernar',
      ],
      note: 'The Be disk comes and goes between active phases; drawn as a thin hint.',
    },
  ],
};

export default achernar;
