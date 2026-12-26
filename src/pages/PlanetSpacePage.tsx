/**
 * Frameless Pure-Black Editorial Scrollytelling Planet Space (`/planet/:id`)
 * Layout:
 * - Pure pitch-black `#000000` cosmic void with subtle planet-themed ambient light radiating behind the world
 * - Sticky middle-left frameless 3D Planet (`PlanetSphere3D`) that dynamically rotates & tilts as you scroll
 * - Right-side editorial scroll chapters revealing atmosphere, weather, interactive Weight & Age passport,
 *   host star & habitable zone, possible life story, and telescope blink signal with zero boxy clutter
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Telescope,
} from 'lucide-react';
import { COSMOS_WORLDS, getWorldById } from '../data/cosmosData.ts';
import { buildSimpleTransitSignal, computeWeightAndAge } from '../utils/cosmosPhysics.ts';
import { useCosmosStore } from '../store/useCosmosStore.ts';
import { PlanetCameraPreset, PlanetSphere3D } from '../components/three/PlanetSphere3D.tsx';
import { getPlanetTheme } from '../components/three/planetTextures.ts';
import { PlanetOrbVisual } from '../components/ui/MagneticPlanetCard.tsx';
import { PageTransition } from '../components/layout/PageTransition.tsx';

const CHAPTER_LABELS = ['Overview', 'Sky & Weather', 'Weight & Age', 'Star & Life', 'Signal'];

export const PlanetSpacePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { savedWorldIds, toggleSaveWorld, setComparePair } = useCosmosStore();

  const world = useMemo(
    () => (id ? getWorldById(id) : undefined) ?? getWorldById('trappist-1-e')!,
    [id]
  );
  const theme = useMemo(() => getPlanetTheme(world), [world]);

  const [cameraPreset, setCameraPreset] = useState<PlanetCameraPreset>('orbit');
  const [earthWeightKg, setEarthWeightKg] = useState(68);
  const [earthAge, setEarthAge] = useState(25);
  const [signalOpen, setSignalOpen] = useState(false);
  const [activeChapter, setActiveChapter] = useState(0);

  const pageRef = useRef<HTMLDivElement>(null);
  const chapterRef = useRef(0);

  // Passive native scroll chapter tracking — updates React state ONLY when crossing a chapter boundary (0 per-pixel re-renders)
  useEffect(() => {
    setCameraPreset('orbit');
    chapterRef.current = 0;
    setActiveChapter(0);

    let maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    let scrollRaf = 0;

    const recalcMaxScroll = () => {
      maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    };

    const syncChapter = () => {
      scrollRaf = 0;
      const p = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      const nextChapter = Math.min(CHAPTER_LABELS.length - 1, Math.floor(p * CHAPTER_LABELS.length));
      if (nextChapter !== chapterRef.current) {
        chapterRef.current = nextChapter;
        setActiveChapter(nextChapter);
      }
    };

    const onScroll = () => {
      if (!scrollRaf) {
        scrollRaf = requestAnimationFrame(syncChapter);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', recalcMaxScroll, { passive: true });
    syncChapter();

    return () => {
      if (scrollRaf) cancelAnimationFrame(scrollRaf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', recalcMaxScroll);
    };
  }, [world.id]);

  const isSaved = savedWorldIds.includes(world.id);
  const weightAge = useMemo(
    () => computeWeightAndAge(earthWeightKg, earthAge, world),
    [earthWeightKg, earthAge, world]
  );
  const transitPoints = useMemo(() => buildSimpleTransitSignal(world), [world]);

  const siblingWorlds = useMemo(() => {
    const sameSystem = COSMOS_WORLDS.filter(
      (w) => w.systemId === world.systemId && w.id !== world.id
    );
    if (sameSystem.length > 0) return sameSystem.slice(0, 4);
    return COSMOS_WORLDS.filter((w) => w.category === world.category && w.id !== world.id).slice(
      0,
      4
    );
  }, [world]);

  const tempMarkerPct = Math.max(4, Math.min(96, ((world.surfaceTempC + 220) / 820) * 100));

  const transitSvgPath = useMemo(() => {
    if (transitPoints.length === 0) return { modelPath: '', dots: [] as { cx: number; cy: number }[] };
    const minY = Math.min(...transitPoints.map((p) => Math.min(p.y, p.model)));
    const maxY = Math.max(...transitPoints.map((p) => Math.max(p.y, p.model)));
    const pad = Math.max(0.0004, (maxY - minY) * 0.2);
    const y0 = minY - pad;
    const y1 = maxY + pad;

    const toX = (phase: number) => (phase + 0.5) * 440 + 20;
    const toY = (val: number) => 128 - ((val - y0) / Math.max(1e-6, y1 - y0)) * 106;

    const modelPath = transitPoints
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.x).toFixed(1)} ${toY(p.model).toFixed(1)}`)
      .join(' ');
    const dots = transitPoints.map((p) => ({ cx: toX(p.x), cy: toY(p.y) }));
    return { modelPath, dots };
  }, [transitPoints]);

  const handleCompare = () => {
    setComparePair(world.id, world.id === 'earth' ? 'trappist-1-e' : 'earth');
    navigate('/compare');
  };

  const formatPeriod = (days: number) => {
    if (days <= 0) return 'Central Star';
    if (days < 2) return `${(days * 24).toFixed(1)} hours`;
    if (days < 450) return `${days.toFixed(1)} Earth days`;
    return `${(days / 365.25).toFixed(1)} Earth years`;
  };

  const revealProps = {
    initial: { opacity: 0, y: 28 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.25 },
    transition: { duration: 0.65, ease: [0.22, 1, 0.36, 1] as const },
  };

  return (
    <PageTransition>
      {/* Pure Pitch-Black #000000 Cosmic Void */}
      <div ref={pageRef} className="relative bg-[#000000] text-slate-100 min-h-screen">
        {/* Ambient Planet-Themed Radial Aura anchored behind the middle-left 3D planet */}
        <div
          className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-700"
          style={{
            background: `radial-gradient(circle 42vw at 26% 52%, ${theme.auraPrimary}1F 0%, ${theme.auraSecondary}0A 44%, rgba(0,0,0,0) 74%)`,
          }}
        />

        {/* Slim Vertical Chapter Progress Indicator on far right edge (desktop) */}
        <div className="hidden xl:flex fixed right-7 top-1/2 -translate-y-1/2 z-30 flex-col items-end gap-3">
          {CHAPTER_LABELS.map((label, idx) => {
            const active = activeChapter === idx;
            return (
              <div key={label} className="flex items-center gap-2.5">
                <span
                  className={`text-[10px] font-mono uppercase tracking-[0.16em] transition-colors ${
                    active ? 'text-white' : 'text-slate-600'
                  }`}
                >
                  {active ? label : ''}
                </span>
                <span
                  className="block rounded-full transition-all duration-300"
                  style={{
                    width: active ? '22px' : '6px',
                    height: '4px',
                    backgroundColor: active ? theme.auraPrimary : 'rgba(148,163,184,0.28)',
                  }}
                />
              </div>
            );
          })}
        </div>

        {/* TWO-COLUMN FRAMELESS STAGE: Sticky Middle-Left 3D Planet + Right Scrollytelling Narrative */}
        <div className="relative z-10 max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12">
          <div className="lg:flex lg:items-start lg:gap-12">
            {/* LEFT COLUMN: STICKY FRAMELESS 3D PLANET FLOATING IN PURE BLACK */}
            <aside className="lg:sticky lg:top-0 lg:h-[100svh] lg:w-[48%] flex flex-col justify-between pt-20 pb-6 lg:py-24">
              {/* Minimal Back & Theme Tag */}
              <div className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => navigate(-1)}
                  className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <span
                  className="text-[11px] font-mono uppercase tracking-[0.18em]"
                  style={{ color: theme.textAccent }}
                >
                  {theme.name}
                </span>
              </div>

              {/* Frameless 3D Planet Canvas — ZERO border, ZERO box */}
              <div className="relative w-full h-[370px] sm:h-[460px] lg:flex-1 lg:min-h-[420px] flex items-center justify-center">
                <PlanetSphere3D world={world} preset={cameraPreset} />
              </div>

              {/* Minimal Floating View Controls directly in black space */}
              <div className="flex flex-col items-center gap-2.5">
                {cameraPreset === 'compare-earth' && world.id !== 'earth' && (
                  <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {world.name} ({world.radiusEarth}× Earth) beside Earth
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {(
                    [
                      { id: 'orbit', label: 'Orbit View' },
                      { id: 'surface', label: 'Close-Up Glow' },
                      ...(world.id !== 'earth'
                        ? [{ id: 'compare-earth' as const, label: 'Compare vs Earth' }]
                        : []),
                    ] as { id: PlanetCameraPreset; label: string }[]
                  ).map((btn) => {
                    const active = cameraPreset === btn.id;
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => setCameraPreset(btn.id)}
                        className="px-3.5 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer border"
                        style={
                          active
                            ? {
                                backgroundColor: theme.auraPrimary,
                                color: '#000000',
                                borderColor: theme.auraPrimary,
                                fontWeight: 600,
                              }
                            : {
                                backgroundColor: 'rgba(255,255,255,0.03)',
                                color: '#CBD5E1',
                                borderColor: 'rgba(255,255,255,0.14)',
                              }
                        }
                      >
                        {btn.label}
                      </button>
                    );
                  })}
                </div>
                <span className="text-[11px] font-mono text-slate-600">
                  Drag planet to spin · Scroll right side to explore
                </span>
              </div>
            </aside>

            {/* RIGHT COLUMN: EDITORIAL SCROLLYTELLING STORY CHAPTERS (NO BOXES!) */}
            <div className="lg:w-[52%] pb-28">
              {/* CHAPTER 01: FIRST CONTACT HERO */}
              <section className="min-h-[78svh] lg:min-h-[96svh] flex flex-col justify-center py-12 lg:py-24">
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono uppercase tracking-[0.2em]">
                    <span style={{ color: theme.textAccent }}>01 · {world.worldType}</span>
                    <span className="text-slate-700">/</span>
                    <span className="text-slate-400">{world.systemName}</span>
                    <span className="text-slate-700">/</span>
                    <span className="text-slate-400 tabular-nums">{world.distanceLabel}</span>
                  </div>

                  <h1 className="mt-4 font-display text-5xl sm:text-6xl xl:text-7xl font-bold tracking-[-0.04em] leading-[1.0] text-white">
                    {world.name}
                  </h1>

                  <p className="mt-5 text-lg sm:text-xl text-slate-300 leading-relaxed max-w-xl font-light">
                    {world.tagline}
                  </p>

                  {/* Open Hairline Telemetry Bar (No Boxes!) */}
                  <div className="mt-10 pt-8 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-y-6 gap-x-6">
                    <div>
                      <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                        Temperature
                      </div>
                      <div
                        className="mt-1 font-display text-3xl font-bold tabular-nums"
                        style={{ color: theme.textAccent }}
                      >
                        {world.surfaceTempC > 0 ? `+${world.surfaceTempC}` : world.surfaceTempC}°C
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                        Gravity
                      </div>
                      <div className="mt-1 font-display text-3xl font-bold text-white tabular-nums">
                        {world.gravityG}g
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                        Radius
                      </div>
                      <div className="mt-1 font-display text-3xl font-bold text-white tabular-nums">
                        {world.radiusEarth}×
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                        Life Potential
                      </div>
                      <div className="mt-1 font-display text-3xl font-bold text-[#10B981] tabular-nums">
                        {world.lifeScore}
                        <span className="text-sm text-slate-600 font-mono">/100</span>
                      </div>
                    </div>
                  </div>

                  {/* Clean Action Row */}
                  <div className="mt-10 flex flex-wrap items-center gap-3.5">
                    <button
                      type="button"
                      onClick={() => toggleSaveWorld(world.id)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-medium border transition-colors cursor-pointer"
                      style={
                        isSaved
                          ? {
                              borderColor: '#F59E0B',
                              backgroundColor: 'rgba(245,158,11,0.16)',
                              color: '#FDE68A',
                            }
                          : {
                              borderColor: 'rgba(255,255,255,0.18)',
                              color: '#E2E8F0',
                            }
                      }
                    >
                      <Bookmark className="w-4 h-4" />
                      <span>{isSaved ? 'Saved in Star Log' : 'Save to Star Log'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCompare}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold bg-white text-black hover:bg-slate-200 transition-colors cursor-pointer"
                    >
                      <ArrowLeftRight className="w-4 h-4" />
                      <span>Compare World</span>
                    </button>
                  </div>

                  <div className="mt-14 hidden lg:inline-flex items-center gap-2 text-xs font-mono text-slate-500">
                    <ArrowDown className="w-3.5 h-3.5" style={{ color: theme.auraPrimary }} />
                    <span>Scroll down to reveal atmosphere, gravity & alien skies</span>
                  </div>
                </motion.div>
              </section>

              {/* CHAPTER 02: STEPPING ONTO THE SURFACE — SKY, WEATHER & TEMPERATURE */}
              <motion.section
                {...revealProps}
                className="py-20 border-t border-white/10 space-y-8"
              >
                <div className="text-xs font-mono uppercase tracking-[0.2em]" style={{ color: theme.textAccent }}>
                  02 · Atmosphere & Sky
                </div>

                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-white">
                  {world.weatherVibe}
                </h2>

                <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
                  {world.weatherSummary}
                </p>

                <p className="text-base text-slate-400 leading-relaxed border-l-2 pl-5" style={{ borderColor: theme.auraPrimary }}>
                  <span className="text-white font-medium">Looking Up: </span>
                  {world.ecosystemStory.skyAndSunset}
                </p>

                {/* Open Horizontal Surface Temperature Scale */}
                <div className="pt-4">
                  <div className="flex items-center justify-between text-xs font-mono mb-3">
                    <span className="text-slate-400 uppercase tracking-wider">Thermal Spectrum</span>
                    <span className="font-bold tabular-nums" style={{ color: theme.textAccent }}>
                      {world.surfaceTempC > 0 ? `+${world.surfaceTempC}` : world.surfaceTempC}°C average
                    </span>
                  </div>
                  <div className="relative h-2 rounded-full bg-gradient-to-r from-[#38BDF8] via-[#10B981] via-35% via-[#F59E0B] to-[#F97316]">
                    <div
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-white shadow-[0_0_16px_rgba(255,255,255,0.9)]"
                      style={{ left: `${tempMarkerPct}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-slate-500">
                    <span>-200°C Deep Freeze</span>
                    <span>20°C Earth Room</span>
                    <span>100°C Boiling</span>
                    <span>600°C+ Molten</span>
                  </div>
                </div>

                {/* Open Editorial Fun Facts List */}
                <ul className="pt-4 space-y-3.5">
                  {world.funFacts.map((fact) => (
                    <li key={fact} className="flex items-start gap-3 text-sm sm:text-base text-slate-300">
                      <span
                        className="mt-2 w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: theme.auraPrimary }}
                      />
                      <span>{fact}</span>
                    </li>
                  ))}
                </ul>
              </motion.section>

              {/* CHAPTER 03: INTERACTIVE COSMIC PASSPORT (WEIGHT & AGE CALCULATOR) */}
              <motion.section
                {...revealProps}
                className="py-20 border-t border-white/10 space-y-8"
              >
                <div className="text-xs font-mono uppercase tracking-[0.2em]" style={{ color: theme.textAccent }}>
                  03 · Time, Gravity & You
                </div>

                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-white">
                  What It Feels Like To Stand Here
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 pt-2">
                  <div>
                    <div className="flex items-center justify-between text-xs font-mono mb-3">
                      <label htmlFor="earth-weight-slider" className="text-slate-400 uppercase">
                        Your Earth Weight
                      </label>
                      <span className="text-white font-bold text-sm tabular-nums">{earthWeightKg} kg</span>
                    </div>
                    <input
                      id="earth-weight-slider"
                      type="range"
                      min={25}
                      max={150}
                      value={earthWeightKg}
                      onChange={(e) => setEarthWeightKg(Number(e.target.value))}
                      className="w-full h-1.5 rounded-lg bg-white/15 cursor-pointer"
                      style={{ accentColor: theme.auraPrimary }}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs font-mono mb-3">
                      <label htmlFor="earth-age-slider" className="text-slate-400 uppercase">
                        Your Earth Age
                      </label>
                      <span className="text-white font-bold text-sm tabular-nums">{earthAge} yrs</span>
                    </div>
                    <input
                      id="earth-age-slider"
                      type="range"
                      min={5}
                      max={95}
                      value={earthAge}
                      onChange={(e) => setEarthAge(Number(e.target.value))}
                      className="w-full h-1.5 rounded-lg bg-white/15 cursor-pointer"
                      style={{ accentColor: '#10B981' }}
                    />
                  </div>
                </div>

                {/* Big Open Readouts (Zero Boxes) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-4">
                  <div className="border-l border-white/15 pl-4">
                    <div className="text-[11px] font-mono uppercase text-slate-500">Weight Here</div>
                    <div className="mt-1 font-display text-3xl font-bold text-white tabular-nums">
                      {weightAge.weightKg.toLocaleString()} kg
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      {weightAge.weightDeltaPct === 0
                        ? 'Matches Earth'
                        : weightAge.weightDeltaPct > 0
                          ? `+${weightAge.weightDeltaPct}% heavier`
                          : `${weightAge.weightDeltaPct}% lighter`}
                    </div>
                  </div>

                  <div className="border-l border-white/15 pl-4">
                    <div className="text-[11px] font-mono uppercase text-slate-500">Your Alien Age</div>
                    <div className="mt-1 font-display text-3xl font-bold text-[#10B981] tabular-nums">
                      {weightAge.alienAgeYears !== null
                        ? `${weightAge.alienAgeYears.toLocaleString()} yrs`
                        : 'N/A'}
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      Birthday {weightAge.birthdayIntervalLabel}
                    </div>
                  </div>

                  <div className="border-l border-white/15 pl-4">
                    <div className="text-[11px] font-mono uppercase text-slate-500">Vertical Jump</div>
                    <div
                      className="mt-1 font-display text-3xl font-bold tabular-nums"
                      style={{ color: theme.textAccent }}
                    >
                      {weightAge.jumpHeightCm} cm
                    </div>
                    <div className="mt-1 text-xs text-slate-400">vs ~50 cm on Earth</div>
                  </div>
                </div>

                <p className="text-sm sm:text-base text-slate-300 leading-relaxed pt-2">
                  {weightAge.summary}
                </p>
              </motion.section>

              {/* CHAPTER 04: HOST STAR, HABITABLE ZONE, TRAVEL TIMES & LIFE STUDY */}
              <motion.section
                {...revealProps}
                className="py-20 border-t border-white/10 space-y-8"
              >
                <div className="text-xs font-mono uppercase tracking-[0.2em]" style={{ color: theme.textAccent }}>
                  04 · Starlight & Possible Life
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-white">
                      Orbiting {world.hostStar.name}
                    </h2>
                    <p className="mt-1 text-sm text-slate-400">
                      {world.hostStar.type} · One year lasts {formatPeriod(world.orbitalPeriodDays)}
                    </p>
                  </div>
                  <div
                    className="w-12 h-12 rounded-full shrink-0"
                    style={{
                      background: `radial-gradient(circle, #FFFBEB, ${world.hostStar.color} 72%)`,
                      boxShadow: `0 0 32px ${world.hostStar.color}88`,
                    }}
                  />
                </div>

                {/* Open Habitable Zone Orbit Bar */}
                <div>
                  <div className="relative h-2 rounded-full overflow-hidden flex bg-white/10">
                    <div className="w-[30%] bg-[#F97316]/55" />
                    <div className="w-[34%] bg-[#10B981]/60" />
                    <div className="flex-1 bg-[#38BDF8]/45" />
                    <div
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full border-2 border-black"
                      style={{
                        left: `${Math.max(6, Math.min(94, world.hzPosition * 100))}%`,
                        backgroundColor: theme.auraPrimary,
                        boxShadow: `0 0 14px ${theme.auraPrimary}`,
                      }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-slate-500">
                    <span>Scorching Close</span>
                    <span className="text-[#10B981]">Green Habitable Ring</span>
                    <span>Deep Freeze</span>
                  </div>
                </div>

                <p className="text-base text-slate-300 leading-relaxed">
                  <strong className="text-white">How Life Could Adapt: </strong>
                  {world.ecosystemStory.possibleLife}
                </p>

                {/* Open Journey Times Row */}
                <div className="grid grid-cols-3 gap-5 pt-4 border-t border-white/10">
                  <div>
                    <div className="text-[11px] font-mono uppercase text-slate-500">By Jet</div>
                    <div className="mt-1 font-mono text-base sm:text-lg font-bold text-white tabular-nums">
                      {world.travelTime.jet}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-mono uppercase text-slate-500">By Voyager</div>
                    <div className="mt-1 font-mono text-base sm:text-lg font-bold text-white tabular-nums">
                      {world.travelTime.voyager}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-mono uppercase text-slate-500">At Light Speed</div>
                    <div
                      className="mt-1 font-mono text-base sm:text-lg font-bold tabular-nums"
                      style={{ color: theme.textAccent }}
                    >
                      {world.travelTime.light}
                    </div>
                  </div>
                </div>
              </motion.section>

              {/* CHAPTER 05: TELESCOPE BLINK SIGNAL & NEARBY WORLDS */}
              <motion.section
                {...revealProps}
                className="py-16 border-t border-white/10 space-y-10"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => setSignalOpen(!signalOpen)}
                    className="w-full py-3 flex items-center justify-between gap-4 text-left group cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <Telescope className="w-5 h-5" style={{ color: theme.auraPrimary }} />
                      <div>
                        <div className="font-display text-lg font-bold text-white group-hover:underline">
                          Peek at the Telescope Blink Signal
                        </div>
                        <div className="text-xs font-mono text-slate-500">
                          {world.transitDepthPpm.toLocaleString()} ppm starlight dip · {world.transitDurationHr}h pass · {world.discoveryMission} ({world.discoveryYear})
                        </div>
                      </div>
                    </div>
                    {signalOpen ? (
                      <ChevronUp className="w-5 h-5 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-slate-400" />
                    )}
                  </button>

                  {signalOpen && (
                    <div className="mt-4 pt-4 border-t border-white/10">
                      <svg viewBox="0 0 480 148" className="w-full h-36 sm:h-44">
                        <line x1="20" y1="22" x2="460" y2="22" stroke="rgba(255,255,255,0.08)" />
                        <line x1="20" y1="75" x2="460" y2="75" stroke="rgba(255,255,255,0.08)" />
                        <line x1="20" y1="128" x2="460" y2="128" stroke="rgba(255,255,255,0.08)" />
                        {transitSvgPath.dots.map((d, idx) => (
                          <circle key={idx} cx={d.cx} cy={d.cy} r="2.3" fill="#38BDF8" opacity="0.72" />
                        ))}
                        <path
                          d={transitSvgPath.modelPath}
                          fill="none"
                          stroke={theme.auraPrimary}
                          strokeWidth="2.8"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>
                  )}
                </div>

                {/* Jump to Neighboring Worlds (Clean frameless rows) */}
                {siblingWorlds.length > 0 && (
                  <div className="pt-8 border-t border-white/10">
                    <div className="flex items-center justify-between mb-6">
                      <span className="text-xs font-mono uppercase tracking-[0.2em] text-slate-400">
                        Continue Exploring
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate('/solar-system')}
                        className="text-xs font-mono hover:text-white transition-colors cursor-pointer"
                        style={{ color: theme.textAccent }}
                      >
                        Open 3D Star Systems →
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {siblingWorlds.map((sib) => (
                        <button
                          key={sib.id}
                          type="button"
                          onClick={() => navigate(`/planet/${sib.id}`)}
                          className="group flex items-center gap-4 py-3 px-3 rounded-2xl hover:bg-white/[0.04] transition-colors text-left cursor-pointer"
                        >
                          <PlanetOrbVisual world={sib} size={46} />
                          <div className="min-w-0 flex-1">
                            <div className="font-display text-lg font-bold text-white group-hover:translate-x-0.5 transition-transform truncate">
                              {sib.name}
                            </div>
                            <div className="text-xs text-slate-400 truncate">
                              {sib.worldType} · {sib.surfaceTempC}°C
                            </div>
                          </div>
                          <ArrowRight className="w-4 h-4 text-slate-600 group-hover:text-white transition-colors shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </motion.section>
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  );
};
