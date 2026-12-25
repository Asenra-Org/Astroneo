'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import type { FeaturedStar } from '@/types/star';
import { spectralToClass, formatDistance } from '@/lib/utils';
import StarVisual from '@/components/star/StarVisual';

interface FeaturedStarsProps {
  stars: FeaturedStar[];
}

export default function FeaturedStars({ stars }: FeaturedStarsProps) {
  const displayStars = stars.slice(0, 8);
  const railRef = useRef<HTMLDivElement>(null);

  const scrollRail = (dir: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 300, behavior: 'smooth' });
  };

  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.08
      }
    }
  };

  const item = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: "easeOut" as const } }
  };

  return (
    <section className="section overflow-hidden" id="featured-stars">
      <div className="container">
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.8, ease: "easeOut" as const }}
          className="text-center mb-12"
        >
          <div className="flex items-center justify-center gap-3 mb-4">
            <div className="w-8 h-px bg-stroke" />
            <span className="text-xs text-muted uppercase tracking-[0.3em]">The Highlights</span>
            <div className="w-8 h-px bg-stroke" />
          </div>
          <h2 className="text-4xl md:text-5xl lg:text-6xl font-display text-text-primary tracking-tight mb-4">
            Featured <em className="italic text-text-primary/70">Stars</em>
          </h2>
          <p className="text-muted font-body text-sm md:text-base max-w-md mx-auto">
            Explore the most iconic and fascinating stellar objects known to humanity.
          </p>

          {/* Desktop scroll controls */}
          <div className="hidden md:flex items-center justify-center gap-2 mt-6">
            <button
              type="button"
              onClick={() => scrollRail(-1)}
              aria-label="Scroll featured stars left"
              className="liquid-glass w-9 h-9 rounded-full border border-stroke flex items-center justify-center text-muted hover:text-text-primary hover:border-white/25 transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={() => scrollRail(1)}
              aria-label="Scroll featured stars right"
              className="liquid-glass w-9 h-9 rounded-full border border-stroke flex items-center justify-center text-muted hover:text-text-primary hover:border-white/25 transition-colors"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </motion.div>

        <motion.div
          ref={railRef}
          variants={container}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-100px" }}
          className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-4 -mx-6 px-6 md:mx-0 md:px-0 scroll-smooth [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        >
          {displayStars.map((star) => (
            <motion.div
              variants={item}
              key={star.slug}
              className="shrink-0 snap-start w-[260px] sm:w-[272px] lg:w-[280px]"
            >
              <Link
                href={`/star/${star.slug}`}
                className="liquid-glass rounded-3xl p-6 block relative group hover:bg-bg/70 transition-colors duration-500 h-full"
              >
                {/* Hover arrow */}
                <div className="absolute top-6 right-6 opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-300">
                  <ArrowRight size={18} className="text-muted" />
                </div>

                {/* Visual */}
                <div className="flex justify-center mb-6">
                  <StarVisual
                    spectralClass={star.spectralClass}
                    starType={star.type}
                    name={star.commonName}
                    slug={star.slug}
                    colorIndex={star.colorIndex}
                    tempK={star.tempK}
                    absoluteMag={star.absoluteMag}
                    radiusSOL={star.radiusSOL}
                    luminositySOL={star.luminositySOL}
                    isVariable={star.isVariable}
                    size={120}
                  />
                </div>

                <div className="text-center">
                  {/* Star name */}
                  <h3 className="font-display text-2xl text-text-primary mb-1 tracking-tight">
                    {star.commonName}
                  </h3>

                  {/* Constellation */}
                  <p className="text-xs text-muted font-body mb-6">
                    {star.type === 'Planet' ? 'Planet' : star.constellation || 'Unknown'}
                  </p>

                  <div className="space-y-3 mb-6">
                    <div className="flex justify-between items-center pb-2 border-b border-stroke/50">
                      <span className="text-xs text-muted font-body">Distance</span>
                      <span className="text-sm text-text-primary font-body font-medium">
                        {star.distanceLy !== undefined ? formatDistance(star.distanceLy) : 'Unknown'}
                      </span>
                    </div>

                    {star.luminositySOL !== undefined && (
                      <div className="flex justify-between items-center pb-2 border-b border-stroke/50">
                        <span className="text-xs text-muted font-body">Luminosity</span>
                        <span className="text-sm text-text-primary font-body font-medium">
                          {star.luminositySOL >= 1000
                            ? `${(star.luminositySOL / 1000).toFixed(0)}k L☉`
                            : `${star.luminositySOL.toFixed(1)} L☉`}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Spectral badge */}
                  <div className="flex justify-center">
                    {star.spectralClass ? (
                      <span className={`badge-spectral badge-spectral-${spectralToClass(star.spectralClass)}`}>
                        Class {star.spectralClass[0]}
                      </span>
                    ) : star.type === 'Planet' ? (
                      <span className="px-3 py-1 rounded-full bg-[#88aacc]/10 border border-[#88aacc]/30 text-accent font-body text-xs font-medium">
                        Planet
                      </span>
                    ) : null}
                  </div>
                </div>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
