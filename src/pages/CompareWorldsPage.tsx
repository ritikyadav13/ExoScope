/**
 * Compare Any Two Worlds Arena (`/compare`)
 * Pick any two planets or exoplanets side-by-side to compare scaled size,
 * animated surface temperature thermometer race, gravity jump-height bars, and fun cosmic verdict.
 */

import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  ArrowRight,
  Gauge,
  HeartPulse,
  Sparkles,
  Thermometer,
} from 'lucide-react';
import { COSMOS_WORLDS, getWorldById } from '../data/cosmosData.ts';
import { compareTwoWorlds } from '../utils/cosmosPhysics.ts';
import { useCosmosStore } from '../store/useCosmosStore.ts';
import { PlanetOrbVisual } from '../components/ui/MagneticPlanetCard.tsx';
import { PageTransition } from '../components/layout/PageTransition.tsx';

const QUICK_MATCHUPS: { label: string; a: string; b: string }[] = [
  { label: 'Earth vs TRAPPIST-1 e', a: 'earth', b: 'trappist-1-e' },
  { label: 'Earth vs Jupiter', a: 'earth', b: 'jupiter' },
  { label: 'Mars vs Proxima b', a: 'mars', b: 'proxima-b' },
  { label: 'Saturn vs Kepler-16 b', a: 'saturn', b: 'kepler-16-b' },
  { label: 'Europa vs K2-18 b', a: 'europa', b: 'k2-18-b' },
];

export const CompareWorldsPage: React.FC = () => {
  const navigate = useNavigate();
  const { compareLeftId, compareRightId, setCompareLeftId, setCompareRightId, setComparePair } =
    useCosmosStore();

  const selectableWorlds = useMemo(
    () => COSMOS_WORLDS.filter((w) => w.worldType !== 'Star'),
    []
  );

  const worldA = getWorldById(compareLeftId) ?? getWorldById('earth')!;
  const worldB = getWorldById(compareRightId) ?? getWorldById('trappist-1-e')!;

  const metrics = useMemo(() => compareTwoWorlds(worldA, worldB), [worldA, worldB]);

  // Visually clear proportional orb sizing (clamped between 44px and 164px)
  const maxRadius = Math.max(worldA.radiusEarth, worldB.radiusEarth, 0.1);
  const sizeA = Math.round(44 + Math.pow(worldA.radiusEarth / maxRadius, 0.52) * 120);
  const sizeB = Math.round(44 + Math.pow(worldB.radiusEarth / maxRadius, 0.52) * 120);

  const tempBarPct = (tempC: number) =>
    Math.max(5, Math.min(100, ((tempC + 240) / 1400) * 100));

  const maxJump = Math.max(metrics.jumpA_cm, metrics.jumpB_cm, 60);

  return (
    <PageTransition>
      <div className="pt-28 pb-24 max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <header className="max-w-3xl">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-[#38BDF8] mb-2">
            <ArrowLeftRight className="w-4 h-4" />
            <span>Side-By-Side Cosmic Showdown</span>
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-[-0.035em] text-white">
            Compare Any Two Worlds
          </h1>
          <p className="mt-3 text-slate-300 text-base">
            Stack our Solar System planets against distant exoplanets — see how big they look next
            to each other, how high you could jump, and which sky is friendlier.
          </p>

          {/* Fun Preset Matchups */}
          <div className="mt-5 flex flex-wrap gap-2">
            {QUICK_MATCHUPS.map((m) => (
              <button
                key={m.label}
                type="button"
                onClick={() => setComparePair(m.a, m.b)}
                className="px-3 py-1.5 rounded-lg text-xs font-mono bg-slate-900/80 border border-slate-800 text-slate-300 hover:border-[#38BDF8] hover:text-white transition-colors cursor-pointer"
              >
                {m.label}
              </button>
            ))}
          </div>
        </header>

        {/* Planet Selectors Row */}
        <div className="mt-8 grid grid-cols-1 md:grid-cols-11 gap-4 items-center">
          <div className="md:col-span-5 cosmic-glass rounded-2xl p-4">
            <label htmlFor="compare-world-a" className="block text-[11px] font-mono uppercase text-slate-400 mb-1.5">
              World A
            </label>
            <select
              id="compare-world-a"
              value={worldA.id}
              onChange={(e) => setCompareLeftId(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm font-semibold text-white focus:border-[#38BDF8] focus:outline-none cursor-pointer"
            >
              {selectableWorlds.map((w) => (
                <option key={w.id} value={w.id} className="bg-[#0B1120]">
                  {w.name} ({w.worldType})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-1 flex justify-center">
            <button
              type="button"
              onClick={() => setComparePair(worldB.id, worldA.id)}
              aria-label="Swap worlds"
              className="w-11 h-11 rounded-full cosmic-glass border border-slate-700 flex items-center justify-center text-slate-200 hover:border-[#38BDF8] hover:text-[#38BDF8] transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          <div className="md:col-span-5 cosmic-glass rounded-2xl p-4">
            <label htmlFor="compare-world-b" className="block text-[11px] font-mono uppercase text-slate-400 mb-1.5">
              World B
            </label>
            <select
              id="compare-world-b"
              value={worldB.id}
              onChange={(e) => setCompareRightId(e.target.value)}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm font-semibold text-white focus:border-[#38BDF8] focus:outline-none cursor-pointer"
            >
              {selectableWorlds.map((w) => (
                <option key={w.id} value={w.id} className="bg-[#0B1120]">
                  {w.name} ({w.worldType})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Fun Verdict Banner */}
        <div className="mt-6 rounded-2xl cosmic-glass border border-[#10B981]/40 px-5 py-4 flex items-start gap-3">
          <Sparkles className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" />
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">
              Cosmic Showdown Verdict
            </div>
            <p className="mt-0.5 text-sm sm:text-base font-medium text-white">{metrics.verdict}</p>
          </div>
        </div>

        {/* Side-By-Side Visual Size Scaling Stage */}
        <section className="mt-6 cosmic-glass rounded-3xl p-6 sm:p-8">
          <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-slate-400 mb-6">
            <span>Relative Size Scaling</span>
            <span className="text-slate-300 tabular-nums">
              {worldB.name} is {metrics.radiusRatio}× the width of {worldA.name}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center py-4">
            {[
              { world: worldA, px: sizeA },
              { world: worldB, px: sizeB },
            ].map(({ world, px }) => (
              <div key={world.id} className="flex flex-col items-center text-center">
                <div className="h-48 flex items-center justify-center">
                  <PlanetOrbVisual world={world} size={px} />
                </div>
                <h2 className="mt-3 font-display text-2xl font-bold text-white">{world.name}</h2>
                <p className="text-xs font-mono text-slate-400 tabular-nums mt-0.5">
                  {world.radiusEarth}× Earth radius · {world.worldType} · {world.distanceLabel}
                </p>
                <p className="mt-2 text-xs text-slate-300 max-w-xs">{world.tagline}</p>
                <button
                  type="button"
                  onClick={() => navigate(`/planet/${world.id}`)}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold hover:underline cursor-pointer"
                  style={{ color: world.colors.atmosphere }}
                >
                  Open {world.name} Planet Space <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Comparison Races: Temperature, Gravity Jump, Life Score */}
        <section className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Thermometer Race */}
          <div className="cosmic-glass rounded-2xl p-5">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#F97316] mb-4">
              <Thermometer className="w-4 h-4" />
              <span>Surface Temperature Race</span>
            </div>
            <div className="space-y-4">
              {[worldA, worldB].map((w) => (
                <div key={w.id}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-white">{w.name}</span>
                    <span className="font-mono font-bold text-slate-200 tabular-nums">
                      {w.surfaceTempC > 0 ? `+${w.surfaceTempC}` : w.surfaceTempC}°C
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-900 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${tempBarPct(w.surfaceTempC)}%`,
                        backgroundColor:
                          w.surfaceTempC > 120
                            ? '#F97316'
                            : w.surfaceTempC >= -20
                              ? '#10B981'
                              : '#38BDF8',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-slate-400">
              Difference: <span className="font-mono text-white">{Math.abs(metrics.tempDiffC)}°C</span>
            </p>
          </div>

          {/* Gravity Jump-Height Comparison */}
          <div className="cosmic-glass rounded-2xl p-5">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#38BDF8] mb-4">
              <Gauge className="w-4 h-4" />
              <span>Standing Jump Height</span>
            </div>
            <div className="space-y-4">
              {[
                { w: worldA, jump: metrics.jumpA_cm },
                { w: worldB, jump: metrics.jumpB_cm },
              ].map(({ w, jump }) => (
                <div key={w.id}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-white">
                      {w.name} <span className="text-slate-400 font-mono">({w.gravityG}g)</span>
                    </span>
                    <span className="font-mono font-bold text-[#38BDF8] tabular-nums">
                      {jump} cm
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-900 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500 bg-[#38BDF8]"
                      style={{ width: `${Math.max(6, (jump / maxJump) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-slate-400">
              Lower gravity lets you leap dramatically higher off the surface.
            </p>
          </div>

          {/* Life Score Face-Off */}
          <div className="cosmic-glass rounded-2xl p-5">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#10B981] mb-4">
              <HeartPulse className="w-4 h-4" />
              <span>Life Readiness Face-Off</span>
            </div>
            <div className="space-y-4">
              {[worldA, worldB].map((w) => (
                <div key={w.id}>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-white">{w.name}</span>
                    <span className="font-mono font-bold text-[#10B981] tabular-nums">
                      {w.lifeScore}/100
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-900 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500 bg-[#10B981]"
                      style={{ width: `${Math.max(4, w.lifeScore)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-slate-400">
              Based on liquid water chance, sky shield, star calm, and gravity comfort.
            </p>
          </div>
        </section>
      </div>
    </PageTransition>
  );
};
