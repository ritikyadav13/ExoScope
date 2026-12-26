/**
 * View A: Editorial Discovery Landing (Scroll-Driven Story)
 * 1. 100vh Full-Bleed Hero Viewport with interactive Three.js transiting exoplanet + live light-curve dip strip,
 *    Space Grotesk editorial typography, Cmd+K Target Search Bar, and quick-launch iconic targets.
 * 2. Scroll-Choreographed 3-Step Vetting Physics Science Strip powered by Lenis smooth scroll + Motion useScroll.
 */

import React, { useEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import { motion, useScroll, useTransform } from 'motion/react';
import { ArrowRight, Search, ArrowDown, Crosshair, Activity, ShieldAlert } from 'lucide-react';
import { HeroTransitScene } from '../three/HeroTransitScene.tsx';
import { SpotlightCard } from '../workbench/SpotlightCard.tsx';

interface EditorialLandingProps {
  onOpenResolver: () => void;
  onLaunchTarget: (targetId: string) => void;
  onEnterWorkbench: () => void;
}

const HERO_QUICK_TARGETS = [
  { id: 'TOI-700 d', meta: 'TESS HZ · 1.14 R⊕' },
  { id: 'TRAPPIST-1 e', meta: 'M8V · 0.92 R⊕' },
  { id: 'Kepler-186 f', meta: 'Outer HZ · 1.17 R⊕' },
  { id: 'K2-18 b', meta: 'Hycean · 2.61 R⊕' },
];

const SCIENCE_STEPS = [
  {
    index: '01',
    title: 'Raw TESS Photometry → Wotan Biweight Detrending',
    subtitle: 'Asymmetric (+3σ / −10σ) flare rejection & 3× duration Tukey slider',
    body: 'Spacecraft thermal drift, scattered Earthlight, and M-dwarf starspot rotation can exceed a terrestrial transit dip by an order of magnitude. ExoScope clips upward flares at +3σ while protecting deep dips down to −10σ, then removes stellar variability with a Tukey biweight slider that preserves exact ingress slopes.',
    metric: '−84.7% LTTB Decimation · 2,200 / 14,400 pts',
    accent: '#38BDF8',
    icon: Activity,
  },
  {
    index: '02',
    title: 'Transit Least Squares (TLS) & Linked Brushing',
    subtitle: 'Quadratic limb-darkened matched filtering (+13% small-planet SDE)',
    body: 'Instead of assuming a flat rectangular dip like Box Least Squares, TLS searches with Claret quadratic limb-darkening templates tailored to host Teff. Click any primary or secondary peak in the live periodogram to refold the entire transit workspace in under 10 milliseconds and uncover multi-planet companions.',
    metric: 'SDE Peak Resolution · <10 ms Live Refold',
    accent: '#F59E0B',
    icon: Crosshair,
  },
  {
    index: '03',
    title: 'U-Shaped Planet vs. V-Shaped Binary & Gaia DR3 RUWE',
    subtitle: '4-branch multi-modal vetting + 7×7 TPF centroid localization',
    body: 'Grazing eclipsing binaries and blended background stars mimic planets in tabular catalogs. ExoScope pairs Mandel-Agol U-vs-V ingress curvature, Odd-Even parity splits, Phase 0.5 secondary checks, 21″ TPF difference-image centroids, and ESA Gaia DR3 RUWE alerts (≥ 1.4) to flag unresolved binary dilution before claiming Earth-sized worlds.',
    metric: 'PR-AUC 0.941 · Calibrated ECE 0.031',
    accent: '#F43F5E',
    icon: ShieldAlert,
  },
];

/** Visual Physics Telemetry Diagram for the Sticky Scroll Showcase */
const ScienceStepFigure: React.FC<{ activeStep: number }> = ({ activeStep }) => {
  return (
    <SpotlightCard reticles className="p-6 h-full flex flex-col justify-between min-h-[380px]">
      <div className="flex items-center justify-between text-xs font-mono text-[#94A3B8] pb-3 border-b border-[rgba(148,163,184,0.14)]">
        <span className="text-[#F8FAFC]">
          {activeStep === 0
            ? 'Stage A · Wotan Biweight Detrending'
            : activeStep === 1
            ? 'Stage B · TLS Periodogram Linked Brushing'
            : 'Stage C · Morphology & Gaia DR3 RUWE Vetting'}
        </span>
        <span className="text-[#64748B]">STEP 0{activeStep + 1} / 03</span>
      </div>

      {/* Crisp domain-authentic SVG scientific plot matching the active scroll chapter */}
      <div className="my-5 flex-1 flex items-center justify-center">
        {activeStep === 0 && (
          <svg viewBox="0 0 520 220" className="w-full h-56" aria-label="Wotan Biweight Detrending visualization">
            <rect width="520" height="220" rx="8" fill="#060911" stroke="rgba(148,163,184,0.14)" />
            {/* Grid */}
            {[45, 95, 145, 190].map((y) => (
              <line key={y} x1="20" y1={y} x2="500" y2={y} stroke="rgba(148,163,184,0.08)" />
            ))}
            {/* Raw drifting sine flux + transit dips */}
            <path
              d="M 24 88 Q 84 42 144 80 T 264 96 T 384 70 T 496 84"
              fill="none"
              stroke="#F59E0B"
              strokeWidth="2"
              strokeDasharray="5 4"
            />
            <path
              d="M 24 90 Q 52 60 80 62 L 88 106 L 96 62 Q 120 66 144 80 Q 174 102 204 102 L 212 142 L 220 100 Q 242 98 264 96 Q 294 84 324 72 L 332 114 L 340 70 Q 362 66 384 70 Q 418 82 452 84 L 460 124 L 468 84 L 496 84"
              fill="none"
              stroke="#38BDF8"
              strokeWidth="1.8"
            />
            {/* Clipped upward flare marker */}
            <line x1="168" y1="68" x2="168" y2="28" stroke="#F43F5E" strokeWidth="1.5" strokeDasharray="2 2" />
            <circle cx="168" cy="28" r="4" fill="#F43F5E" />
            <text x="178" y="32" fill="#F43F5E" fontSize="10" fontFamily="JetBrains Mono, monospace">
              +3σ Flare Clipped
            </text>
            {/* Flattened Detrended trace below */}
            <path
              d="M 24 166 L 80 166 L 88 198 L 96 166 L 204 166 L 212 198 L 220 166 L 324 166 L 332 198 L 340 166 L 452 166 L 460 198 L 468 166 L 496 166"
              fill="none"
              stroke="#10B981"
              strokeWidth="2"
            />
            <text x="28" y="212" fill="#10B981" fontSize="10" fontFamily="JetBrains Mono, monospace">
              Wotan Detrended Flux · Transit Depth Preserved (−10σ Bound)
            </text>
          </svg>
        )}

        {activeStep === 1 && (
          <svg viewBox="0 0 520 220" className="w-full h-56" aria-label="TLS Periodogram peak detection visualization">
            <rect width="520" height="220" rx="8" fill="#060911" stroke="rgba(148,163,184,0.14)" />
            {[50, 100, 150, 190].map((y) => (
              <line key={y} x1="20" y1={y} x2="500" y2={y} stroke="rgba(148,163,184,0.08)" />
            ))}
            {/* SDE = 7.0 detection threshold */}
            <line x1="20" y1="128" x2="500" y2="128" stroke="#F43F5E" strokeOpacity="0.55" strokeDasharray="4 4" />
            <text x="415" y="122" fill="#F43F5E" fontSize="10" fontFamily="JetBrains Mono, monospace">
              SDE = 7.0
            </text>
            {/* TLS Spectrum */}
            <path
              d="M 24 185 L 60 182 L 84 176 L 106 105 L 114 178 L 155 184 L 210 180 L 258 176 L 274 36 L 288 176 L 340 182 L 388 148 L 398 182 L 455 184 L 496 185"
              fill="none"
              stroke="#38BDF8"
              strokeWidth="2"
            />
            {/* Active Clicked Peak Marker */}
            <line x1="274" y1="24" x2="274" y2="195" stroke="#F59E0B" strokeWidth="1.5" />
            <circle cx="274" cy="36" r="5" fill="#F59E0B" />
            <text x="284" y="42" fill="#F59E0B" fontSize="11" fontFamily="JetBrains Mono, monospace">
              P1 = 37.424 d (TOI-700 d)
            </text>
            <circle cx="106" cy="105" r="4" fill="#38BDF8" />
            <text x="48" y="96" fill="#38BDF8" fontSize="10" fontFamily="JetBrains Mono, monospace">
              P2 = 9.98 d (TOI-700 b)
            </text>
            <text x="28" y="210" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
              Click any peak → refolds Local Transit &amp; Odd/Even in &lt;10 ms
            </text>
          </svg>
        )}

        {activeStep === 2 && (
          <svg viewBox="0 0 520 220" className="w-full h-56" aria-label="U-shaped planet versus V-shaped eclipsing binary comparison">
            <rect width="520" height="220" rx="8" fill="#060911" stroke="rgba(148,163,184,0.14)" />
            {/* Left half: U-Shape Planet */}
            <text x="40" y="30" fill="#10B981" fontSize="11" fontFamily="JetBrains Mono, monospace">
              U-SHAPE PLANET · b = 0.22 · RUWE 1.01
            </text>
            <path
              d="M 36 58 L 90 58 C 106 58 112 162 128 166 L 178 166 C 194 162 200 58 216 58 L 248 58"
              fill="none"
              stroke="#10B981"
              strokeWidth="2.5"
            />
            <line x1="260" y1="20" x2="260" y2="200" stroke="rgba(148,163,184,0.16)" strokeDasharray="3 3" />
            {/* Right half: V-Shape Grazing Binary */}
            <text x="278" y="30" fill="#F43F5E" fontSize="11" fontFamily="JetBrains Mono, monospace">
              V-SHAPE BINARY · b = 1.14 · RUWE 2.14
            </text>
            <path
              d="M 276 58 L 326 58 L 386 176 L 446 58 L 494 58"
              fill="none"
              stroke="#F43F5E"
              strokeWidth="2.5"
            />
            <path
              d="M 276 58 L 332 58 L 386 140 L 440 58 L 494 58"
              fill="none"
              stroke="#F59E0B"
              strokeWidth="1.6"
              strokeDasharray="4 3"
            />
            <text x="284" y="204" fill="#F59E0B" fontSize="10" fontFamily="JetBrains Mono, monospace">
              Odd vs. Even Depth Mismatch (Δδ &gt; 5σ)
            </text>
            <text x="40" y="204" fill="#94A3B8" fontSize="10" fontFamily="JetBrains Mono, monospace">
              Flat Limb-Darkened Floor · On-Target TPF
            </text>
          </svg>
        )}
      </div>

      <div className="pt-3 border-t border-[rgba(148,163,184,0.14)] flex items-center justify-between text-[11px] font-mono text-[#94A3B8]">
        <span>{SCIENCE_STEPS[activeStep].metric}</span>
        <span className="text-[#38BDF8]">Verified Physics Pipeline</span>
      </div>
    </SpotlightCard>
  );
};

export const EditorialLanding: React.FC<EditorialLandingProps> = ({
  onOpenResolver,
  onLaunchTarget,
  onEnterWorkbench,
}) => {
  const [heroQuery, setHeroQuery] = useState('');
  const [activeStep, setActiveStep] = useState(0);
  const scienceRef = useRef<HTMLDivElement>(null);

  // Initialize Lenis silky smooth scroll while on Editorial Landing
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const lenis = new Lenis({
      duration: 1.05,
      smoothWheel: true,
    });
    let rafId = 0;
    function raf(time: number) {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    }
    rafId = requestAnimationFrame(raf);
    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, []);

  // Scroll-choreographed chapter index via motion/react useScroll
  const { scrollYProgress } = useScroll({
    target: scienceRef,
    offset: ['start center', 'end center'],
  });
  const progressBarScaleX = useTransform(scrollYProgress, [0, 1], [0, 1]);

  useEffect(() => {
    const unsub = scrollYProgress.on('change', (v) => {
      if (v < 0.34) setActiveStep(0);
      else if (v < 0.68) setActiveStep(1);
      else setActiveStep(2);
    });
    return () => unsub();
  }, [scrollYProgress]);

  const handleHeroSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (heroQuery.trim()) {
      onLaunchTarget(heroQuery.trim());
    } else {
      onOpenResolver();
    }
  };

  return (
    <div className="bg-[#060911] celestial-grid">
      {/* =================================================================
          SECTION 1: 100vh Full-Bleed Editorial Hero Viewport
          ================================================================= */}
      <section className="relative min-h-[calc(100vh-56px)] flex items-center overflow-hidden border-b border-[rgba(148,163,184,0.14)]">
        {/* Live Interactive 3D Transiting Star + Synchronized Bottom Light-Curve Strip */}
        <HeroTransitScene />

        {/* Editorial Foreground Content */}
        <div className="relative z-10 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-36">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-2xl"
          >
            {/* Unboxed Live Catalog Metadata Line */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-[#94A3B8]">
              <span className="text-[#10B981]">5,800+ Confirmed Worlds</span>
              <span aria-hidden="true">·</span>
              <span>Live TESS Sectors</span>
              <span aria-hidden="true">·</span>
              <span>ESA Gaia DR3 Astrometry</span>
            </div>

            <h1 className="mt-4 font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-[-0.03em] leading-[1.06] text-[#F8FAFC]">
              Research-grade exoplanet transit vetting in your browser.
            </h1>

            <p className="mt-4 text-sm sm:text-base text-[#94A3B8] leading-relaxed max-w-xl">
              Inspect multi-sector photometry with Wotan biweight detrending, probe multi-planet harmonics via live
              Transit Least Squares linked brushing, and verify candidates against Gaia DR3 RUWE and Kopparapu
              habitable zone physics.
            </p>

            {/* Prominent Cmd+K Target Search Bar */}
            <form
              onSubmit={handleHeroSearchSubmit}
              className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 max-w-xl"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#38BDF8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={heroQuery}
                  onChange={(e) => setHeroQuery(e.target.value)}
                  placeholder="Enter planet, TIC/KIC ID, or RA/Dec (e.g. TOI-700 d)..."
                  aria-label="Search target to vet in workbench"
                  className="w-full pl-10 pr-14 py-3 rounded-xl bg-[#0D1320]/95 border border-[rgba(148,163,184,0.2)] focus:border-[#38BDF8] text-sm text-[#F8FAFC] placeholder-[#64748B] focus:outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={onOpenResolver}
                  aria-label="Open Command Palette"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-1 rounded bg-[#060911] border border-[rgba(148,163,184,0.18)] text-[10px] font-mono text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                >
                  ⌘K
                </button>
              </div>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#060911] font-semibold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Open Workbench</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Quick-Launch Iconic Targets */}
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono text-[#64748B] mr-1">Quick launch:</span>
              {HERO_QUICK_TARGETS.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => onLaunchTarget(t.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D1320]/95 hover:bg-[#162033] border border-[rgba(148,163,184,0.16)] hover:border-[rgba(56,189,248,0.45)] text-xs transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span className="font-medium text-[#F8FAFC]">{t.id}</span>
                  <span className="font-mono text-[10px] text-[#94A3B8]">{t.meta}</span>
                </button>
              ))}
            </div>

            {/* Subtle Scroll Hint */}
            <div className="mt-8">
              <a
                href="#vetting-physics"
                className="inline-flex items-center gap-1.5 text-xs font-mono text-[#64748B] hover:text-[#38BDF8] transition-colors"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                <span>Explore 3-step vetting physics</span>
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      {/* =================================================================
          SECTION 2: Scroll-Choreographed 3-Step Vetting Physics Strip
          ================================================================= */}
      <section
        id="vetting-physics"
        ref={scienceRef}
        className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[rgba(148,163,184,0.14)]">
          <div>
            <div className="text-xs font-mono text-[#38BDF8]">Observatory Signal Pipeline</div>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[#F8FAFC]">
              From raw multi-sector flux to calibrated disposition.
            </h2>
          </div>
          <div className="w-full md:w-56">
            <div className="flex items-center justify-between text-[11px] font-mono text-[#94A3B8] mb-1.5">
              <span>Pipeline Walkthrough</span>
              <span>0{activeStep + 1} / 03</span>
            </div>
            <div className="h-1 rounded-full bg-[#0D1320] overflow-hidden">
              <motion.div
                style={{ scaleX: progressBarScaleX, transformOrigin: '0% 50%' }}
                className="h-full bg-[#38BDF8]"
              />
            </div>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left 6 cols: Interactive Scroll Step Cards */}
          <div className="lg:col-span-6 space-y-5">
            {SCIENCE_STEPS.map((step, idx) => {
              const Icon = step.icon;
              const isActive = activeStep === idx;
              return (
                <button
                  type="button"
                  key={step.index}
                  onClick={() => setActiveStep(idx)}
                  onMouseEnter={() => setActiveStep(idx)}
                  className={`w-full text-left rounded-xl p-5 border transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#0D1320] border-[rgba(56,189,248,0.45)]'
                      : 'bg-[#0D1320]/45 border-[rgba(148,163,184,0.12)] hover:border-[rgba(148,163,184,0.28)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-semibold" style={{ color: step.accent }}>
                        {step.index}.
                      </span>
                      <h3 className="font-display text-base sm:text-lg font-semibold text-[#F8FAFC]">
                        {step.title}
                      </h3>
                    </div>
                    <Icon className="w-4 h-4 shrink-0" style={{ color: step.accent }} />
                  </div>
                  <div className="mt-1 text-xs font-mono text-[#94A3B8]">{step.subtitle}</div>
                  <p className="mt-2.5 text-sm text-[#94A3B8] leading-relaxed">{step.body}</p>
                </button>
              );
            })}
          </div>

          {/* Right 6 cols: Sticky Physics Figure */}
          <div className="lg:col-span-6 lg:sticky lg:top-24">
            <ScienceStepFigure activeStep={activeStep} />
          </div>
        </div>

        {/* Bottom Direct Workbench Launch Banner */}
        <SpotlightCard className="mt-16 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="text-xs font-mono text-[#10B981]">Ready for Live Inspection</div>
            <h3 className="mt-1 font-display text-2xl font-bold text-[#F8FAFC]">
              Launch the Full-Screen Vetting Workbench
            </h3>
            <p className="mt-1.5 text-sm text-[#94A3B8] max-w-2xl">
              Compare a confirmed habitable-zone planet against a grazing eclipsing binary with Gaia DR3 RUWE = 2.14,
              brush TLS periodograms live, and export reproducible Jupyter Notebooks.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onLaunchTarget('Grazing EB (TIC 307210830)')}
              className="px-4 py-2.5 rounded-xl bg-[#060911] hover:bg-[#162033] border border-[#F43F5E]/40 text-xs font-mono text-[#F43F5E] transition-colors whitespace-nowrap cursor-pointer"
            >
              Inspect Binary FP (RUWE 2.14)
            </button>
            <button
              type="button"
              onClick={onEnterWorkbench}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#060911] font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Enter Workbench</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </SpotlightCard>
      </section>
    </div>
  );
};
