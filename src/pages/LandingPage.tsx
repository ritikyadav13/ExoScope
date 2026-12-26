/**
 * ExoScope Interactive Cosmic Landing Page (`LandingPage.tsx`)
 * Sections:
 * 1. 100vh Full-Screen Live 3D Hero (HeroOrbitScene + Editorial Headline + Hero Smart Search + Quick Chips + CTAs + Live Ticker)
 * 2. Scroll-Interactive "How Exoplanets Work" 3-Step Visual Strip (zero formulas, friendly visual demos)
 * 3. Interactive "Habitable Zone Playground" Slider ("Drag a Planet Around a Star")
 * 4. Live Featured Worlds Showcase (6 hover-reactive 3D magnetic planet cards)
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Compass,
  Flame,
  HeartPulse,
  Orbit,
  Search,
  Snowflake,
  Sparkles,
  Sun,
  Waves,
} from 'lucide-react';
import {
  COSMOS_WORLDS,
  CosmicWorld,
  getFeaturedWorlds,
} from '../data/cosmosData.ts';
import { evaluateHzPlayground, filterWorldsBySearch } from '../utils/cosmosPhysics.ts';
import { HeroOrbitScene } from '../components/three/HeroOrbitScene.tsx';
import { CosmicReactiveBackdrop } from '../components/ui/CosmicReactiveBackdrop.tsx';
import { MagneticPlanetCard, PlanetOrbVisual } from '../components/ui/MagneticPlanetCard.tsx';
import { PageTransition } from '../components/layout/PageTransition.tsx';

const HERO_QUICK_CHIPS = [
  { label: 'TRAPPIST-1 e', target: '/planet/trappist-1-e', color: '#10B981' },
  { label: 'Saturn', target: '/planet/saturn', color: '#F59E0B' },
  { label: 'K2-18 b', target: '/planet/k2-18-b', color: '#38BDF8' },
  { label: 'Lava Worlds', target: '/tracker?type=Hot%20Lava', color: '#F97316' },
];

const TICKER_ITEMS = [
  '5,800+ Real Exoplanets Discovered',
  '60+ Potentially Habitable Worlds',
  'Live NASA / TESS / JWST Catalog',
  '8 Solar System Planets & Ocean Moons',
  'Interactive 3D Planet Spaces & Weight Calculator',
];

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'The Blink Test',
    accent: '#38BDF8',
    tagline: 'Catching a planet by its tiny shadow.',
    copy: 'When a distant planet crosses in front of its star, the starlight dims for a few hours — like a tiny firefly passing in front of a lighthouse.',
  },
  {
    step: '02',
    title: 'The Goldilocks Ring',
    accent: '#10B981',
    tagline: 'Not too roasting, not too frozen.',
    copy: 'Every star has a cozy green sweet spot where temperatures allow liquid oceans, rain clouds, and lakes to stay pooled on the surface.',
  },
  {
    step: '03',
    title: 'Reading Alien Skies',
    accent: '#F59E0B',
    tagline: 'Starlight filters through alien air.',
    copy: 'As starlight skims through an exoplanet’s sky, telescopes like JWST split that rainbow to sniff out water vapor, methane, and carbon dioxide.',
  },
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const [heroQuery, setHeroQuery] = useState('');
  const [heroDropdown, setHeroDropdown] = useState(false);
  const [activeStoryStep, setActiveStoryStep] = useState(0);
  const [orbitSlider, setOrbitSlider] = useState(0.42); // Starts comfortably inside Habitable Zone!

  const heroSearchRef = useRef<HTMLDivElement>(null);

  // Close hero dropdown on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (heroSearchRef.current && !heroSearchRef.current.contains(e.target as Node)) {
        setHeroDropdown(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, []);

  const heroResults = useMemo(() => {
    const list = filterWorldsBySearch(COSMOS_WORLDS, heroQuery, null);
    return list.slice(0, 6);
  }, [heroQuery]);

  const hzState = useMemo(() => evaluateHzPlayground(orbitSlider), [orbitSlider]);
  const featuredWorlds = useMemo(() => getFeaturedWorlds(), []);

  const openWorld = (world: CosmicWorld) => {
    setHeroDropdown(false);
    setHeroQuery('');
    navigate(`/planet/${world.id}`);
  };

  return (
    <PageTransition>
      {/* Responsive Scroll-Warp & Cursor-Constellation Cosmic Backdrop */}
      <CosmicReactiveBackdrop />

      {/* SECTION 1: 100VH FULL-SCREEN LIVE 3D HERO */}
      <section className="relative z-10 h-[100svh] min-h-[700px] flex flex-col justify-between overflow-hidden pt-16 pb-0">
        {/* Continuous 60 FPS Live 3D Star & Orbiting Exoplanet Canvas */}
        <div className="absolute inset-0 w-full h-full">
          <HeroOrbitScene />
        </div>

        {/* Editorial readability scrim */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(5,7,14,0.90) 0%, rgba(5,7,14,0.68) 48%, rgba(5,7,14,0.12) 100%)',
          }}
        />

        {/* Hero Foreground Content */}
        <div className="relative z-10 max-w-[1380px] w-full mx-auto px-4 sm:px-6 lg:px-8 flex-1 flex flex-col justify-center py-6 sm:py-10">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-2xl"
          >
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-[#38BDF8] mb-4">
              <Orbit className="w-3.5 h-3.5" />
              <span>Interactive 3D Cosmic Atlas</span>
            </div>

            <h1 className="font-display text-4xl sm:text-6xl lg:text-[68px] font-bold tracking-[-0.035em] leading-[1.03] text-white">
              Explore Worlds Beyond Our Sun.
            </h1>

            <p className="mt-5 text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
              Fly across our Solar System, leap to distant alien star systems, and step onto real
              exoplanets where liquid oceans, twin suns, or molten skies await.
            </p>

            {/* Built-in Interactive Hero Search Bar */}
            <div ref={heroSearchRef} className="relative mt-7 max-w-xl">
              <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl cosmic-hud border border-slate-700/80 focus-within:border-[#38BDF8] shadow-2xl">
                <Search className="w-5 h-5 text-[#38BDF8] shrink-0" />
                <input
                  type="text"
                  value={heroQuery}
                  onFocus={() => setHeroDropdown(true)}
                  onChange={(e) => {
                    setHeroQuery(e.target.value);
                    setHeroDropdown(true);
                  }}
                  placeholder="Jump to Mars, Saturn, TRAPPIST-1 e, ocean worlds..."
                  aria-label="Search any planet or exoplanet"
                  className="w-full bg-transparent text-sm sm:text-base text-white placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (heroResults[0]) openWorld(heroResults[0]);
                    else navigate('/tracker');
                  }}
                  className="shrink-0 px-3.5 py-1.5 rounded-xl bg-[#38BDF8] text-[#05070E] text-xs font-bold hover:bg-[#7DD3FC] transition-colors cursor-pointer"
                >
                  Go
                </button>
              </div>

              {/* Instant Live Suggestions Dropdown */}
              {heroDropdown && (
                <div className="absolute left-0 right-0 mt-2 rounded-2xl cosmic-hud border border-slate-700/80 shadow-2xl overflow-hidden z-40">
                  <div className="p-2 max-h-72 overflow-y-auto divide-y divide-slate-800/70">
                    {heroResults.length === 0 ? (
                      <div className="px-4 py-5 text-sm text-slate-400 text-center">
                        No planets matched “{heroQuery}”. Try “Earth”, “Lava”, or “TRAPPIST”.
                      </div>
                    ) : (
                      heroResults.map((world) => (
                        <button
                          key={world.id}
                          type="button"
                          onClick={() => openWorld(world)}
                          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-800/70 text-left transition-colors cursor-pointer"
                        >
                          <PlanetOrbVisual world={world} size={32} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-white">{world.name}</span>
                              <span className="text-[11px] font-mono text-slate-400">
                                {world.worldType}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400 truncate">{world.tagline}</p>
                          </div>
                          <span className="text-[11px] font-mono text-slate-300 shrink-0">
                            {world.distanceLabel}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* Quick Suggestion Chips */}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mr-1">
                  Try:
                </span>
                {HERO_QUICK_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => navigate(chip.target)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium text-slate-200 bg-slate-900/80 border border-slate-700/70 hover:border-slate-400 transition-colors cursor-pointer"
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: chip.color }}
                    />
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Dual Action CTAs */}
            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => navigate('/solar-system')}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-white text-[#05070E] font-semibold text-sm hover:bg-slate-100 transition-transform active:scale-[0.98] shadow-lg cursor-pointer"
              >
                <Compass className="w-4 h-4" />
                <span>Enter the Solar System</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => navigate('/life')}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl cosmic-hud border border-[#10B981]/50 text-emerald-300 font-semibold text-sm hover:bg-[#10B981]/15 hover:border-[#10B981] transition-colors cursor-pointer"
              >
                <HeartPulse className="w-4 h-4" />
                <span>Explore Life Candidates</span>
              </button>
            </div>
          </motion.div>
        </div>

        {/* Live Animated Cosmic Ticker Strip */}
        <div className="relative z-10 border-y border-slate-800/80 bg-[#05070E]/85 py-3 overflow-hidden">
          <div className="cosmic-ticker-track">
            {[...TICKER_ITEMS, ...TICKER_ITEMS].map((item, idx) => (
              <div
                key={`${item}-${idx}`}
                className="inline-flex items-center gap-3 px-6 text-xs sm:text-sm font-mono text-slate-300 whitespace-nowrap"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8]" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 2: "HOW EXOPLANETS WORK" (3 CONTINUOUS VISUAL STEPS, ZERO FORMULAS) */}
      <section className="relative z-10 py-20 sm:py-28 max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-12">
          <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#38BDF8] mb-2">
            Cosmic Field Guide
          </p>
          <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-[-0.03em] text-white">
            How We Spot Hidden Worlds
          </h2>
          <p className="mt-3 text-slate-400 text-base">
            Even our biggest telescopes can’t easily take a snapshot of an exoplanet’s surface.
            Here are the three clever space tricks astronomers use instead.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Interactive Step Selector Column */}
          <div className="lg:col-span-5 space-y-3.5">
            {HOW_IT_WORKS_STEPS.map((item, idx) => {
              const active = activeStoryStep === idx;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => setActiveStoryStep(idx)}
                  className={`w-full text-left p-5 rounded-2xl border transition-all cursor-pointer ${
                    active
                      ? 'cosmic-glass border-slate-600 shadow-lg'
                      : 'bg-slate-900/35 border-slate-800/70 hover:border-slate-700'
                  }`}
                  style={{
                    borderLeftWidth: active ? '3px' : '1px',
                    borderLeftColor: active ? item.accent : undefined,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-xs font-mono font-semibold tracking-wider"
                      style={{ color: item.accent }}
                    >
                      STEP {item.step}
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono">
                      {active ? 'Active Visual' : 'Click to preview'}
                    </span>
                  </div>
                  <h3 className="mt-1 font-display text-xl font-bold text-white">{item.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-300 leading-relaxed">{item.copy}</p>
                </button>
              );
            })}
          </div>

          {/* Animated Live Visual Stage */}
          <div className="lg:col-span-7">
            <div className="cosmic-glass rounded-3xl p-6 sm:p-8 min-h-[340px] flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-mono uppercase tracking-wider text-slate-400">
                  {HOW_IT_WORKS_STEPS[activeStoryStep].title} · Live Demo
                </span>
                <span
                  className="text-xs font-mono font-semibold"
                  style={{ color: HOW_IT_WORKS_STEPS[activeStoryStep].accent }}
                >
                  {HOW_IT_WORKS_STEPS[activeStoryStep].tagline}
                </span>
              </div>

              {/* Step 1: The Blink Test (Transit Shadow + Brightness Dip) */}
              {activeStoryStep === 0 && (
                <div className="my-6 flex flex-col items-center justify-center gap-6">
                  <div className="relative w-full h-36 flex items-center justify-center">
                    <div
                      className="w-28 h-28 rounded-full"
                      style={{
                        background: 'radial-gradient(circle at 38% 38%, #FFFBEB, #F59E0B 60%, #EA580C 100%)',
                        boxShadow: '0 0 65px rgba(245,158,11,0.55)',
                      }}
                    />
                    <div className="animate-transit-sweep absolute w-8 h-8 rounded-full bg-[#060911] border border-[#38BDF8]/80 shadow-[0_0_14px_rgba(56,189,248,0.65)]" />
                  </div>
                  {/* Friendly Star Brightness Line */}
                  <div className="w-full max-w-md">
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1.5">
                      <span>Star Brightness</span>
                      <span className="text-[#38BDF8]">Tiny dip = Planet detected!</span>
                    </div>
                    <svg viewBox="0 0 320 68" className="w-full h-16 overflow-visible">
                      <path
                        d="M 8 18 L 118 18 C 128 18, 134 52, 146 52 L 174 52 C 186 52, 192 18, 202 18 L 312 18"
                        fill="none"
                        stroke="#38BDF8"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                      <circle cx="160" cy="52" r="5" fill="#F59E0B" />
                    </svg>
                  </div>
                </div>
              )}

              {/* Step 2: The Goldilocks Ring */}
              {activeStoryStep === 1 && (
                <div className="my-6 flex flex-col items-center justify-center gap-5">
                  <div className="relative w-64 h-64 flex items-center justify-center">
                    {/* Cold outer ring */}
                    <div className="absolute inset-0 rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/5" />
                    {/* Cozy green habitable ring */}
                    <div className="absolute inset-7 rounded-full border-2 border-[#10B981]/60 bg-[#10B981]/14 shadow-[0_0_30px_rgba(16,185,129,0.22)]" />
                    {/* Hot inner ring */}
                    <div className="absolute inset-16 rounded-full border border-[#F97316]/45 bg-[#F97316]/10" />
                    {/* Star center */}
                    <div
                      className="w-12 h-12 rounded-full"
                      style={{
                        background: 'radial-gradient(circle, #FFFBEB, #F59E0B 65%, #EA580C)',
                        boxShadow: '0 0 30px rgba(251,191,36,0.8)',
                      }}
                    />
                    {/* Orbiting green-zone ocean planet — GPU CSS rotation, never freezes during scroll */}
                    <div className="animate-goldilocks-orbit absolute inset-9">
                      <div className="w-5 h-5 rounded-full bg-[#38BDF8] border-2 border-[#10B981] shadow-[0_0_12px_#10B981]" />
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-center gap-4 text-xs font-mono">
                    <span className="text-[#F97316]">Inner: Too Hot</span>
                    <span className="text-[#10B981] font-semibold">Middle Ring: Liquid Water!</span>
                    <span className="text-[#38BDF8]">Outer: Frozen Ice</span>
                  </div>
                </div>
              )}

              {/* Step 3: Reading Alien Skies (Light Rainbow Fingerprint) */}
              {activeStoryStep === 2 && (
                <div className="my-6 flex flex-col items-center justify-center gap-5">
                  <div className="w-full max-w-md space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="w-12 h-12 rounded-full bg-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.75)] shrink-0" />
                      <div className="flex-1 h-2 rounded-full bg-gradient-to-r from-amber-300 via-sky-300 to-emerald-400 opacity-85" />
                      <div className="w-16 h-16 rounded-full bg-sky-900 border-4 border-[#38BDF8]/80 shadow-[0_0_22px_rgba(56,189,248,0.5)] shrink-0" />
                    </div>
                    {/* Alien Sky Color Fingerprint Bar */}
                    <div className="rounded-xl p-4 bg-slate-950/80 border border-slate-800">
                      <div className="text-[11px] font-mono text-slate-400 mb-2">
                        Alien Sky Light Barcode (JWST Infrared Clues)
                      </div>
                      <div className="relative h-8 rounded-lg overflow-hidden bg-gradient-to-r from-[#38BDF8] via-[#10B981] via-55% to-[#F59E0B]">
                        <div className="absolute top-0 bottom-0 left-[22%] w-1.5 bg-[#05070E]" />
                        <div className="absolute top-0 bottom-0 left-[48%] w-2 bg-[#05070E]" />
                        <div className="absolute top-0 bottom-0 left-[76%] w-1.5 bg-[#05070E]" />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-slate-300">
                        <span>H₂O Water Vapor</span>
                        <span>CH₄ Methane</span>
                        <span>CO₂ Air Blanket</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-slate-800/80 text-xs text-slate-400">
                <span>Zero math required — explore real worlds below</span>
                <button
                  type="button"
                  onClick={() => navigate('/life')}
                  className="inline-flex items-center gap-1 text-[#38BDF8] hover:text-white font-medium cursor-pointer"
                >
                  See Habitable Worlds <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: INTERACTIVE "HABITABLE ZONE PLAYGROUND" WIDGET */}
      <section className="relative z-10 py-12 sm:py-20 max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8">
        <div
          className="cosmic-glass rounded-3xl p-6 sm:p-10 border transition-colors duration-300"
          style={{
            borderColor: `${hzState.accentColor}55`,
            boxShadow: `0 0 60px ${hzState.accentColor}16`,
          }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-5">
              <div
                className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider font-semibold mb-2"
                style={{ color: hzState.accentColor }}
              >
                {hzState.zone === 'lava' && <Flame className="w-4 h-4" />}
                {hzState.zone === 'habitable' && <Waves className="w-4 h-4" />}
                {hzState.zone === 'frozen' && <Snowflake className="w-4 h-4" />}
                <span>{hzState.badge}</span>
              </div>

              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-white">
                Drag a Planet Around a Star
              </h2>

              <p className="mt-3 text-lg font-semibold text-white tabular-nums">
                {hzState.headline}
              </p>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed">{hzState.description}</p>

              {/* Live Readout Strip */}
              <div className="mt-6 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-950/75 border border-slate-800 px-4 py-3">
                  <div className="text-[11px] font-mono uppercase text-slate-500">Star Distance</div>
                  <div className="mt-0.5 text-xl font-mono font-bold text-white tabular-nums">
                    {hzState.distanceAu.toFixed(2)} AU
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950/75 border border-slate-800 px-4 py-3">
                  <div className="text-[11px] font-mono uppercase text-slate-500">Surface Temp</div>
                  <div
                    className="mt-0.5 text-xl font-mono font-bold tabular-nums"
                    style={{ color: hzState.accentColor }}
                  >
                    {hzState.tempC > 0 ? `+${hzState.tempC}` : hzState.tempC}°C
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Orbit Track + Morphing Planet Visual */}
            <div className="lg:col-span-7">
              <div className="relative rounded-2xl bg-[#060A14] border border-slate-800/90 p-5 sm:p-7 overflow-hidden">
                {/* Visual Star-to-Outer-Orbit Runway */}
                <div className="relative h-36 flex items-center">
                  {/* Star on the left */}
                  <div
                    className="w-20 h-20 -ml-8 rounded-full shrink-0 flex items-center justify-end pr-2"
                    style={{
                      background: 'radial-gradient(circle, #FFFBEB, #F59E0B 60%, #EA580C 100%)',
                      boxShadow: '0 0 55px rgba(245,158,11,0.7)',
                    }}
                  >
                    <Sun className="w-5 h-5 text-amber-950/70" />
                  </div>

                  {/* Three Climate Zone Colored Track */}
                  <div className="relative flex-1 mx-4 h-16 flex items-center">
                    <div className="absolute inset-x-0 h-3 rounded-full overflow-hidden flex">
                      <div className="w-[23%] bg-[#F97316]/35 border-r border-slate-900" />
                      <div className="w-[30%] bg-[#10B981]/40 border-r border-slate-900" />
                      <div className="flex-1 bg-[#38BDF8]/30" />
                    </div>

                    {/* Green Habitable Zone Band Marker */}
                    <div className="absolute left-[23%] w-[30%] -top-1 text-center text-[10px] font-mono uppercase tracking-wider text-[#10B981]">
                      Habitable Zone
                    </div>

                    {/* Morphing Live Planet Positioned Along Track */}
                    <div
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 transition-all duration-150"
                      style={{ left: `${Math.max(4, Math.min(96, orbitSlider * 100))}%` }}
                    >
                      <div
                        className="w-16 h-16 rounded-full transition-colors duration-200"
                        style={{
                          background: `radial-gradient(circle at 32% 32%, ${hzState.primaryColor}, ${hzState.secondaryColor} 68%, #070B14 100%)`,
                          boxShadow: `0 0 28px ${hzState.atmosphereColor}88, inset -8px -6px 14px rgba(2,6,16,0.72)`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Accessible Range Slider */}
                <div className="mt-4">
                  <label
                    htmlFor="hz-playground-slider"
                    className="flex items-center justify-between text-xs font-mono text-slate-400 mb-2"
                  >
                    <span>Scorching Close (0.25 AU)</span>
                    <span className="text-white font-semibold">Slide to move orbit</span>
                    <span>Deep Freeze (2.60 AU)</span>
                  </label>
                  <input
                    id="hz-playground-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={orbitSlider}
                    onChange={(e) => setOrbitSlider(parseFloat(e.target.value))}
                    className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-slate-800 accent-[#10B981]"
                  />
                  {/* Quick Jump Presets */}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setOrbitSlider(0.08)}
                      className="px-3 py-1 rounded-lg text-xs font-mono bg-slate-900 border border-slate-800 text-orange-300 hover:border-orange-400 cursor-pointer"
                    >
                      Lava World
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrbitSlider(0.36)}
                      className="px-3 py-1 rounded-lg text-xs font-mono bg-slate-900 border border-slate-800 text-emerald-300 hover:border-emerald-400 cursor-pointer"
                    >
                      Earth Sweet Spot
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrbitSlider(0.84)}
                      className="px-3 py-1 rounded-lg text-xs font-mono bg-slate-900 border border-slate-800 text-sky-300 hover:border-sky-400 cursor-pointer"
                    >
                      Snowball Ice
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: LIVE FEATURED WORLDS SHOWCASE (6 MAGNETIC 3D CARDS) */}
      <section className="relative z-10 py-14 sm:py-24 max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-[0.18em] text-[#F59E0B] mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Curated Destinations</span>
            </div>
            <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-[-0.03em] text-white">
              Step Onto Real Worlds
            </h2>
          </div>

          <button
            type="button"
            onClick={() => navigate('/tracker')}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#38BDF8] hover:text-white transition-colors cursor-pointer self-start sm:self-auto"
          >
            <span>Browse all {COSMOS_WORLDS.length} worlds</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {featuredWorlds.map((world) => (
            <MagneticPlanetCard
              key={world.id}
              glowColor={world.colors.atmosphere}
              onClick={() => navigate(`/planet/${world.id}`)}
              ariaLabel={`Open ${world.name} Planet Space`}
              className="p-6 flex flex-col justify-between min-h-[250px]"
            >
              <div>
                <div className="flex items-start justify-between gap-4">
                  <PlanetOrbVisual world={world} size={64} />
                  <div className="text-right">
                    <span
                      className="inline-block text-[11px] font-mono uppercase tracking-wider px-2.5 py-1 rounded-md border"
                      style={{
                        color: world.colors.accent,
                        borderColor: `${world.colors.accent}44`,
                        backgroundColor: `${world.colors.accent}14`,
                      }}
                    >
                      {world.statusTag ?? world.worldType}
                    </span>
                    <div className="mt-1.5 text-xs font-mono text-slate-400 tabular-nums">
                      {world.distanceLabel}
                    </div>
                  </div>
                </div>

                <h3 className="mt-5 font-display text-2xl font-bold text-white">{world.name}</h3>
                <p className="mt-1 text-sm text-slate-300 leading-relaxed">{world.tagline}</p>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs">
                <div className="flex items-center gap-3 font-mono text-slate-400 tabular-nums">
                  <span>{world.surfaceTempC}°C</span>
                  <span>•</span>
                  <span>{world.gravityG}g</span>
                </div>
                <span
                  className="inline-flex items-center gap-1 font-semibold"
                  style={{ color: world.colors.atmosphere }}
                >
                  Enter Space <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </MagneticPlanetCard>
          ))}
        </div>
      </section>
    </PageTransition>
  );
};
