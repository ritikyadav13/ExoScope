/**
 * Live Exoplanet & Cosmic Tracker (`/tracker`)
 * Browse, search, filter, and sort every Solar System world & real exoplanet in ExoScope.
 * Includes instant search, habitat filter pills, sorting, and a 3D Visual Cards vs Compact Tracker toggle.
 */

import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { COSMOS_WORLDS, CosmicWorld } from '../data/cosmosData.ts';
import { useCosmosStore } from '../store/useCosmosStore.ts';
import { MagneticPlanetCard, PlanetOrbVisual } from '../components/ui/MagneticPlanetCard.tsx';
import { PageTransition } from '../components/layout/PageTransition.tsx';

type HabitatFilter =
  | 'All'
  | 'Habitable'
  | 'Terrestrial'
  | 'Super-Earth'
  | 'Ocean World'
  | 'Gas Giant'
  | 'Hot Lava'
  | 'Ice Giant';

type SortKey = 'closest' | 'life' | 'newest' | 'hottest' | 'largest';

const HABITAT_FILTERS: HabitatFilter[] = [
  'All',
  'Habitable',
  'Terrestrial',
  'Super-Earth',
  'Ocean World',
  'Gas Giant',
  'Hot Lava',
  'Ice Giant',
];

export const ExoplanetTrackerPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialType = (searchParams.get('type') as HabitatFilter | null) ?? 'All';

  const { savedWorldIds, toggleSaveWorld } = useCosmosStore();
  const [query, setQuery] = useState('');
  const [habitat, setHabitat] = useState<HabitatFilter>(
    HABITAT_FILTERS.includes(initialType) ? initialType : 'All'
  );
  const [sortBy, setSortBy] = useState<SortKey>('life');
  const [viewMode, setViewMode] = useState<'cards' | 'compact'>('cards');

  const worlds = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = COSMOS_WORLDS.filter((w) => {
      if (w.worldType === 'Star') return false;
      if (habitat === 'Habitable' && w.hzStatus !== 'habitable' && w.hzStatus !== 'subsurface-ocean') {
        return false;
      } else if (habitat !== 'All' && habitat !== 'Habitable' && w.worldType !== habitat) {
        return false;
      }
      if (!q) return true;
      return `${w.name} ${w.tagline} ${w.worldType} ${w.systemName} ${w.weatherVibe} ${w.discoveryMission}`
        .toLowerCase()
        .includes(q);
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'closest') return a.distanceLightYears - b.distanceLightYears;
      if (sortBy === 'life') return b.lifeScore - a.lifeScore;
      if (sortBy === 'newest') return b.discoveryYear - a.discoveryYear;
      if (sortBy === 'hottest') return b.surfaceTempC - a.surfaceTempC;
      return b.radiusEarth - a.radiusEarth;
    });
  }, [query, habitat, sortBy]);

  return (
    <PageTransition>
      <div className="pt-28 pb-24 max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-[#38BDF8] mb-2">
              Live Cosmic Directory
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-[-0.035em] text-white">
              Exoplanet & World Tracker
            </h1>
            <p className="mt-2.5 text-slate-300 text-base">
              Track real confirmed exoplanets alongside our Solar System neighbors. Filter by
              environment, sort by life potential or distance, and jump straight into any 3D world.
            </p>
          </div>

          <div className="inline-flex items-center rounded-xl bg-slate-900/90 p-1 border border-slate-800 self-start">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                viewMode === 'cards' ? 'bg-[#38BDF8] text-[#05070E]' : 'text-slate-300 hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Visual Cards</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('compact')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                viewMode === 'compact' ? 'bg-[#38BDF8] text-[#05070E]' : 'text-slate-300 hover:text-white'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Compact Tracker</span>
            </button>
          </div>
        </header>

        {/* Controls Bar */}
        <div className="mt-7 cosmic-glass rounded-2xl p-4 space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="flex-1 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 focus-within:border-[#38BDF8]">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by planet name, weather, mission (JWST, TESS, Kepler)..."
                className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-950/80 border border-slate-800">
              <SlidersHorizontal className="w-4 h-4 text-slate-400 shrink-0" />
              <label htmlFor="tracker-sort" className="text-xs font-mono text-slate-400">
                Sort:
              </label>
              <select
                id="tracker-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="bg-transparent text-xs sm:text-sm text-white font-medium focus:outline-none cursor-pointer"
              >
                <option value="life" className="bg-[#0B1120]">Highest Life Score</option>
                <option value="closest" className="bg-[#0B1120]">Closest to Earth</option>
                <option value="newest" className="bg-[#0B1120]">Newest Discovery</option>
                <option value="hottest" className="bg-[#0B1120]">Hottest Surface</option>
                <option value="largest" className="bg-[#0B1120]">Largest Size</option>
              </select>
            </div>
          </div>

          {/* Habitat Filter Pills */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {HABITAT_FILTERS.map((tag) => {
                const active = habitat === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setHabitat(tag)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#38BDF8]/20 text-sky-200 border-[#38BDF8]/70'
                        : 'bg-slate-900/70 text-slate-300 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
            <span className="text-xs font-mono text-slate-400 tabular-nums">
              {worlds.length} worlds tracked
            </span>
          </div>
        </div>

        {/* Results Grid OR Compact Tracker Table */}
        {worlds.length === 0 ? (
          <div className="mt-12 cosmic-glass rounded-2xl p-12 text-center">
            <p className="text-slate-300 font-medium">No worlds match your current filters.</p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setHabitat('All');
              }}
              className="mt-4 px-4 py-2 rounded-xl bg-[#38BDF8] text-[#05070E] text-xs font-bold cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : viewMode === 'cards' ? (
          <div className="mt-7 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {worlds.map((world: CosmicWorld) => {
              const saved = savedWorldIds.includes(world.id);
              return (
                <MagneticPlanetCard
                  key={world.id}
                  glowColor={world.colors.atmosphere}
                  onClick={() => navigate(`/planet/${world.id}`)}
                  className="p-5 flex flex-col justify-between min-h-[240px]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5">
                        <PlanetOrbVisual world={world} size={54} />
                        <div>
                          <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                            {world.worldType}
                          </span>
                          <h2 className="font-display text-xl font-bold text-white leading-tight">
                            {world.name}
                          </h2>
                          <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                            {world.distanceLabel} · {world.discoveryMission}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSaveWorld(world.id);
                        }}
                        aria-label={saved ? `Unsave ${world.name}` : `Save ${world.name}`}
                        className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                          saved
                            ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                            : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="mt-3.5 text-sm text-slate-300 line-clamp-2">{world.tagline}</p>
                  </div>

                  <div className="mt-4 pt-3.5 border-t border-slate-800/80 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span className="text-slate-300">{world.surfaceTempC}°C</span>
                      <span className="text-slate-600">•</span>
                      <span className="text-slate-300">{world.radiusEarth}× Earth</span>
                      <span className="text-slate-600">•</span>
                      <span className="text-[#10B981] font-semibold">Life {world.lifeScore}</span>
                    </div>
                    <span
                      className="inline-flex items-center gap-1 font-semibold"
                      style={{ color: world.colors.atmosphere }}
                    >
                      Open <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </MagneticPlanetCard>
              );
            })}
          </div>
        ) : (
          <div className="mt-7 cosmic-glass rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] font-mono uppercase tracking-wider text-slate-400">
                    <th className="py-3.5 px-4">World</th>
                    <th className="py-3.5 px-4">Type</th>
                    <th className="py-3.5 px-4">Distance</th>
                    <th className="py-3.5 px-4">Temp</th>
                    <th className="py-3.5 px-4">Size</th>
                    <th className="py-3.5 px-4">Life Score</th>
                    <th className="py-3.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-sm">
                  {worlds.map((world) => (
                    <tr
                      key={world.id}
                      onClick={() => navigate(`/planet/${world.id}`)}
                      className="hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <PlanetOrbVisual world={world} size={30} />
                          <div>
                            <div className="font-semibold text-white">{world.name}</div>
                            <div className="text-xs text-slate-400">{world.weatherVibe}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-300">{world.worldType}</td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-300 tabular-nums">
                        {world.distanceLabel}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-200 tabular-nums">
                        {world.surfaceTempC}°C
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-200 tabular-nums">
                        {world.radiusEarth}× Earth
                      </td>
                      <td className="py-3 px-4 text-xs font-mono font-bold text-[#10B981] tabular-nums">
                        {world.lifeScore}/100
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#38BDF8]">
                          Enter <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </PageTransition>
  );
};
