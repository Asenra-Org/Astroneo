import React from 'react';
import { getStarPhysics, mulberry32 } from '@/lib/star-physics';

interface StarVisualProps {
  spectralClass?: string;
  starType?: string;
  size?: number; // base container size
  name?: string; // used for matching specific planets
  slug?: string;
  colorIndex?: number;
  tempK?: number;
  absoluteMag?: number;
  radiusSOL?: number;
  luminositySOL?: number;
  isVariable?: boolean;
}

export default function StarVisual({
  spectralClass,
  starType,
  size = 100,
  name = '',
  slug,
  colorIndex,
  tempK,
  absoluteMag,
  radiusSOL,
  luminositySOL,
  isVariable,
}: StarVisualProps) {
  const isPlanet = starType === 'Planet' || starType === 'Dwarf Planet' || starType === 'Moon';
  const planetName = name.toLowerCase();

  if (isPlanet) {
    let customStyle: React.CSSProperties = { background: 'radial-gradient(circle at 35% 35%, #999, #333)' };
    let glowColor = 'transparent';
    let glowScale = 0.7;
    let afterElement: React.ReactNode = null;

    if (planetName.includes('mars')) {
      customStyle = { background: 'radial-gradient(circle at 35% 35%, #C1440E, #8B3A3A)' };
      glowColor = 'rgba(193, 68, 14, 0.2)';
    } else if (planetName.includes('venus')) {
      customStyle = { background: 'radial-gradient(circle at 35% 35%, #F5DEB3, #DAA520)' };
      glowColor = 'rgba(245, 222, 179, 0.4)';
      glowScale = 0.9;
    } else if (planetName.includes('jupiter')) {
      customStyle = { background: 'repeating-linear-gradient(0deg, #d39c7e 0%, #c88b3a 10%, #e0c9a6 20%, #d39c7e 30%)' };
      glowColor = 'rgba(200, 139, 58, 0.1)';
    } else if (planetName.includes('saturn')) {
      customStyle = { background: 'repeating-linear-gradient(0deg, #e3cdb2 0%, #d4b499 15%, #e3cdb2 30%)' };
      glowColor = 'rgba(212, 180, 153, 0.1)';
      afterElement = (
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            width: '160%',
            height: '160%',
            border: `${size * 0.15}px solid rgba(220, 200, 170, 0.6)`,
            borderRadius: '50%',
            transform: 'translate(-50%, -50%) rotateX(75deg)',
            boxShadow: '0 0 10px rgba(0,0,0,0.5) inset, 0 0 10px rgba(0,0,0,0.5)',
            pointerEvents: 'none',
          }}
        />
      );
    } else if (planetName.includes('mercury') || planetName.includes('pluto')) {
      customStyle = { background: 'radial-gradient(circle at 35% 35%, #B5B5B5, #808080)' };
    } else if (planetName.includes('earth')) {
      customStyle = {
        background: 'radial-gradient(circle at 35% 35%, #1E90FF, #228B22)',
        boxShadow: 'inset 5px 0 15px rgba(255,255,255,0.4)',
      };
      glowColor = 'rgba(30, 144, 255, 0.2)';
    } else if (planetName.includes('moon')) {
      customStyle = { background: 'radial-gradient(circle at 35% 35%, #FFFFFF, #D3D3D3)' };
      glowColor = 'rgba(255, 255, 255, 0.2)';
    } else if (planetName.includes('uranus')) {
      customStyle = { background: 'radial-gradient(circle at 35% 35%, #add8e6, #6ec1d4)' };
      glowColor = 'rgba(135, 206, 235, 0.25)';
    } else if (planetName.includes('neptune')) {
      customStyle = { background: 'radial-gradient(circle at 35% 35%, #5b82f0, #2b4598)' };
      glowColor = 'rgba(75, 112, 221, 0.28)';
    }

    return (
      <div style={{ width: size, height: size, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            width: `${size * glowScale}px`,
            height: `${size * glowScale}px`,
            transform: 'translate(-50%, -50%)',
            background: `radial-gradient(circle, ${glowColor} 0%, transparent 70%)`,
            borderRadius: '50%',
            zIndex: 2,
          }}
        />
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            width: `${size * 0.6}px`,
            height: `${size * 0.6}px`,
            transform: 'translate(-50%, -50%)',
            borderRadius: '50%',
            boxShadow: 'inset -10px -10px 20px rgba(0,0,0,0.55)',
            zIndex: 3,
            ...customStyle,
          }}
        >
          {afterElement}
        </div>
      </div>
    );
  }

  // Physically accurate star rendering from catalogue data
  const p = getStarPhysics({
    slug,
    commonName: name,
    spectralClass,
    type: starType,
    colorIndex,
    tempK,
    absoluteMag,
    radiusSOL,
    luminositySOL,
    isVariable,
  });

  const rand = mulberry32(p.seed ^ 0x51f23a);
  const spotCount =
    p.spotCoverage > 0.55 ? 3 : p.spotCoverage > 0.28 ? 2 : p.spotCoverage > 0.12 ? 1 : 0;

  const spots = Array.from({ length: spotCount }, () => ({
    x: 24 + rand() * 52,
    y: 26 + rand() * 48,
    r: 6 + rand() * (p.archetype === 'red-supergiant' || p.archetype === 'carbon' ? 16 : 9),
    opacity: 0.25 + rand() * 0.32,
  }));

  const oblateScaleY = 1 - p.oblateness * 0.9;
  const oblateScaleX = 1 + p.oblateness * 0.28;
  const coreDiam = size * p.visualSphereScale;
  const glowDiam = size * p.visualGlowScale;

  const [cr, cg, cb] = p.coronaRGB.map((v) => Math.round(v * 255));
  const [dr, dg, db] = p.deepRGB.map((v) => Math.round(v * 255));

  return (
    <div style={{ width: size, height: size, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {/* Outer ionized corona halo */}
      <div
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          width: `${glowDiam * 1.48}px`,
          height: `${glowDiam * 1.48}px`,
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, rgba(${cr},${cg},${cb},${(0.18 * p.coronaStrength + 0.08).toFixed(3)}) 0%, rgba(${dr},${dg},${db},0.04) 48%, transparent 72%)`,
          borderRadius: '50%',
          zIndex: 1,
          pointerEvents: 'none',
        }}
      />

      {/* Inner pulsing atmospheric corona */}
      <div
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          width: `${glowDiam * 1.05}px`,
          height: `${glowDiam * 1.05}px`,
          transform: 'translate(-50%, -50%)',
          background: `radial-gradient(circle, rgba(${cr},${cg},${cb},${Math.min(0.68, 0.35 + p.coronaStrength * 0.35).toFixed(3)}) 0%, rgba(${cr},${cg},${cb},0.12) 45%, transparent 70%)`,
          borderRadius: '50%',
          animation: `gentle-pulse ${(2.6 + rand() * 2.2).toFixed(2)}s infinite alternate ease-in-out`,
          zIndex: 2,
          pointerEvents: 'none',
        }}
      />

      {/* Self-luminous photosphere with physical limb darkening & oblateness */}
      <div
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          width: `${coreDiam * oblateScaleX}px`,
          height: `${coreDiam * oblateScaleY}px`,
          transform: 'translate(-50%, -50%)',
          borderRadius: '50%',
          background: `radial-gradient(circle at 44% 42%, ${p.coreHex} 0%, ${p.midHex} 54%, ${p.deepHex} 96%)`,
          boxShadow: `0 0 ${Math.round(size * 0.16)}px rgba(${cr},${cg},${cb},0.55), inset 0 0 ${Math.round(coreDiam * 0.22)}px rgba(${dr},${dg},${db},0.65)`,
          overflow: 'hidden',
          zIndex: 3,
        }}
      >
        {/* Subtle per-star granulation & convective mottling */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `radial-gradient(circle at ${28 + rand() * 44}% ${28 + rand() * 44}%, rgba(255,255,255,0.28) 0%, transparent 52%), radial-gradient(circle at ${22 + rand() * 56}% ${22 + rand() * 56}%, rgba(${dr},${dg},${db},0.35) 0%, transparent 48%)`,
            pointerEvents: 'none',
          }}
        />
        {/* Deterministic magnetic starspots / soot veils */}
        {spots.map((sp, i) => (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: `${sp.x}%`,
              top: `${sp.y}%`,
              width: `${sp.r}%`,
              height: `${sp.r * (0.75 + (i % 2) * 0.3)}%`,
              transform: 'translate(-50%, -50%)',
              borderRadius: '50%',
              background: `radial-gradient(circle, rgba(${Math.round(dr * 0.35)},${Math.round(dg * 0.25)},${Math.round(db * 0.2)},${sp.opacity}) 0%, transparent 72%)`,
              filter: 'blur(0.8px)',
              pointerEvents: 'none',
            }}
          />
        ))}
      </div>
    </div>
  );
}
