/**
 * Dedicated "Possible Life & Habitable Worlds" Hub (`/life`)
 * Curated visual field guide studying real worlds where liquid water and life could exist,
 * featuring 4 glowing Life Readiness meters, Nature & Possible Life profiles, and instant Planet Space entry.
 */

import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Droplets,
  HeartPulse,
  Shield,
  Sparkles,
  Sun,
  Telescope,
  Wind,
} from 'lucide-react';
import { COSMOS_WORLDS, CosmicWorld } from '../data/cosmosData.ts';
import { MagneticPlanetCard, PlanetOrbVisual } from '../components/ui/MagneticPlanetCard.tsx';
import { PageTransition } from '../components/layout/PageTransition.tsx';

type LifeFilter = 'all' | 'rocky' | 'ocean' | 'solar-moons';

const FILTERS: { id: LifeFilter; label: string }[] = [
  { id: 'all', label: 'All Life Candidates' },
  { id: 'rocky', label: 'Rocky Earth-Twins' },
  { id: 'ocean', label: 'Ocean & Hycean Worlds' },
  { id: 'solar-moons', label: 'Solar System Moons' },
];

export const LifeWorldsPage: React.FC = () => {
  const navigate = useNavigate();
  const [filter, setFilter] = useState<LifeFilter>('all');

  const lifeWorlds = useMemo(() => {
    const base = COSMOS_WORLDS.filter(
      (w) => w.category === 'possible-life' || w.worldType === 'Ocean Moon'
    ).sort((a, b) => b.lifeScore - a.lifeScore);

    if (filter === 'rocky') {
      return base.filter((w) => w.worldType === 'Terrestrial' || w.worldType === 'Super-Earth');
    }
    if (filter === 'ocean') {
      return base.filter((w) => w.worldType === 'Ocean World' || w.textureStyle === 'eyeball-tidally-locked');
    }
    if (filter === 'solar-moons') {
      return base.filter((w) => w.worldType === 'Ocean Moon');
    }
    return base;
  }, [filter]);

  const meterColor = (score: number) =>
    score >= 75 ? '#10B981' : score >= 55 ? '#38BDF8' : '#F59E0B';

  return (
    <PageTransition>
      <div className="pt-28 pb-24 max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Hero Intro */}
        <header className="max-w-3xl">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-[#10B981] mb-3">
            <HeartPulse className="w-4 h-4" />
            <span>Astrobiology Field Guide</span>
          </div>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-[-0.035em] text-white">
            Worlds Where Life Could Exist
          </h1>
          <p className="mt-4 text-base sm:text-lg text-slate-300 leading-relaxed">
            From cozy red-dwarf archipelagos to ice-capped ocean moons right inside our own Solar
            System, explore the most promising alien habitats ever discovered — and imagine what
            nature might look like beneath their skies.
          </p>
        </header>

        {/* Filter Bar */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => {
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors border cursor-pointer ${
                    active
                      ? 'bg-[#10B981]/20 text-emerald-200 border-[#10B981]/70'
                      : 'bg-slate-900/60 text-slate-300 border-slate-800 hover:border-slate-600 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
          <div className="text-xs font-mono text-slate-400 tabular-nums">
            Showing {lifeWorlds.length} real worlds
          </div>
        </div>

        {/* Curated Life Candidate Grid */}
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {lifeWorlds.map((world: CosmicWorld) => {
            const meters = [
              {
                name: 'Liquid Water Chance',
                icon: Droplets,
                ...world.lifeReadiness.liquidWater,
              },
              {
                name: 'Sky & Air Shield',
                icon: Shield,
                ...world.lifeReadiness.atmosphere,
              },
              {
                name: 'Star Behavior',
                icon: Sun,
                ...world.lifeReadiness.starBehavior,
              },
              {
                name: 'Gravity Comfort',
                icon: Wind,
                ...world.lifeReadiness.gravityComfort,
              },
            ];

            return (
              <MagneticPlanetCard
                key={world.id}
                glowColor={world.colors.atmosphere}
                className="p-6 sm:p-7 flex flex-col justify-between"
              >
                <div>
                  {/* Top Identity Row */}
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <PlanetOrbVisual world={world} size={62} />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-300">
                            {world.worldType}
                          </span>
                          <span className="text-slate-600">•</span>
                          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                            {world.distanceLabel}
                          </span>
                        </div>
                        <h2 className="mt-0.5 font-display text-2xl font-bold text-white">
                          {world.name}
                        </h2>
                        <p className="text-xs text-slate-400">{world.tagline}</p>
                      </div>
                    </div>

                    {/* Overall Life Readiness Badge */}
                    <div className="shrink-0 text-right rounded-xl bg-slate-950/80 border border-emerald-500/30 px-3 py-2">
                      <div className="text-[10px] font-mono uppercase text-slate-400">Life Score</div>
                      <div className="text-xl font-mono font-bold text-[#10B981] tabular-nums">
                        {world.lifeScore}
                        <span className="text-xs text-slate-500">/100</span>
                      </div>
                    </div>
                  </div>

                  {/* 4 Animated Glowing Life Readiness Meters */}
                  <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {meters.map((m) => {
                      const Icon = m.icon;
                      const col = meterColor(m.score);
                      return (
                        <div
                          key={m.name}
                          className="rounded-xl bg-slate-950/70 border border-slate-800/80 px-3.5 py-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 text-slate-300 font-medium">
                              <Icon className="w-3.5 h-3.5" style={{ color: col }} />
                              {m.name}
                            </span>
                            <span className="font-mono font-semibold tabular-nums" style={{ color: col }}>
                              {m.score}%
                            </span>
                          </div>
                          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${m.score}%`,
                                backgroundColor: col,
                                boxShadow: `0 0 10px ${col}88`,
                              }}
                            />
                          </div>
                          <div className="mt-1 text-[11px] text-slate-400">{m.label}</div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Nature & Possible Life Story Card */}
                  <div className="mt-5 rounded-2xl bg-slate-950/55 border border-slate-800/80 p-4 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-sky-300">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Nature & Possible Life Study</span>
                    </div>
                    <div className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
                      <p>
                        <strong className="text-white">Alien Sky:</strong>{' '}
                        {world.ecosystemStory.skyAndSunset}
                      </p>
                      <p>
                        <strong className="text-white">How Life Could Adapt:</strong>{' '}
                        {world.ecosystemStory.possibleLife}
                      </p>
                    </div>

                    {/* Telescope Clues */}
                    <div className="pt-2 border-t border-slate-800/70 flex flex-wrap items-center gap-1.5">
                      <Telescope className="w-3.5 h-3.5 text-amber-400 shrink-0 mr-1" />
                      {world.ecosystemStory.telescopeClues.map((clue) => (
                        <span
                          key={clue}
                          className="text-[11px] px-2.5 py-0.5 rounded-md bg-slate-900 text-slate-300 border border-slate-800"
                        >
                          {clue}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Footer Action */}
                <div className="mt-5 pt-4 border-t border-slate-800/80 flex items-center justify-between gap-3">
                  <span className="text-xs font-mono text-slate-400 tabular-nums">
                    {world.surfaceTempC}°C · {world.gravityG}g · Discovered {world.discoveryYear} ({world.discoveryMission})
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate(`/planet/${world.id}`)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-[#05070E] transition-transform active:scale-[0.98] cursor-pointer"
                    style={{ backgroundColor: world.colors.atmosphere }}
                  >
                    <span>Enter Planet Space</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </MagneticPlanetCard>
            );
          })}
        </div>
      </div>
    </PageTransition>
  );
};
