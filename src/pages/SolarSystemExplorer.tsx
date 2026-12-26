/**
 * Interactive 3D Solar System & Exoplanet Star Map (`SolarSystemExplorer.tsx`)
 * Full-bleed WebGL cosmic viewport with:
 * - Solid `.cosmic-hud` floating bottom control dock (`Play/Pause`, `1x/10x/100x`, `Labels`, `Habitable Zone`, `Solar System <-> Exoplanet Star Map`)
 * - Quick Star System pill bar to leap directly between Our Solar System, TRAPPIST-1, Proxima Centauri, K2-18, Kepler-16 Binary, etc.
 * - Hover telemetry card + clicked planet Quick-Preview Slide-Over Drawer with "Enter Planet Space ->"
 */

import React, { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Globe2,
  Pause,
  Play,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import {
  CosmicWorld,
  getWorldById,
  STAR_SYSTEMS,
} from '../data/cosmosData.ts';
import { useCosmosStore } from '../store/useCosmosStore.ts';
import { SolarSystemScene } from '../components/three/SolarSystemScene.tsx';
import { PlanetOrbVisual } from '../components/ui/MagneticPlanetCard.tsx';
import { PageTransition } from '../components/layout/PageTransition.tsx';

export const SolarSystemExplorer: React.FC = () => {
  const navigate = useNavigate();
  const {
    isPlaying,
    timeSpeed,
    showLabels,
    showHabitableZone,
    explorerMode,
    activeSystemId,
    selectedWorldId,
    savedWorldIds,
    setIsPlaying,
    setTimeSpeed,
    setShowLabels,
    setShowHabitableZone,
    setExplorerMode,
    warpToStarSystem,
    setSelectedWorldId,
    toggleSaveWorld,
  } = useCosmosStore();

  const [hoveredWorld, setHoveredWorld] = useState<CosmicWorld | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const lastHoverPosRef = useRef({ x: 0, y: 0 });

  const handleHoverPointerMove = useCallback((pos: { x: number; y: number }) => {
    lastHoverPosRef.current = pos;
    const el = tooltipRef.current;
    if (!el) return;
    const tx = Math.min(window.innerWidth - 240, pos.x + 16);
    const ty = Math.max(82, pos.y - 14);
    el.style.transform = `translate3d(${Math.round(tx)}px, ${Math.round(ty)}px, 0)`;
  }, []);

  const activeSystem = STAR_SYSTEMS.find((s) => s.id === activeSystemId) ?? STAR_SYSTEMS[0];
  const activeSystemWorlds = activeSystem.worldIds
    .map((wid) => getWorldById(wid))
    .filter((w): w is CosmicWorld => Boolean(w));
  const selectedWorld = selectedWorldId ? getWorldById(selectedWorldId) ?? null : null;
  const isSelectedSaved = selectedWorld ? savedWorldIds.includes(selectedWorld.id) : false;

  const handleSelectStarSystem = (systemId: string) => {
    warpToStarSystem(systemId);
  };

  return (
    <PageTransition>
      <div className="relative w-full h-[100svh] overflow-hidden bg-[#000000]">
        {/* Full-Viewport 3D Scene */}
        <SolarSystemScene
          explorerMode={explorerMode}
          activeSystemId={activeSystemId}
          isPlaying={isPlaying}
          timeSpeed={timeSpeed}
          showLabels={showLabels}
          showHabitableZone={showHabitableZone}
          selectedWorldId={selectedWorldId}
          onSelectWorld={(id) => setSelectedWorldId(id)}
          onHoverWorld={(world) => setHoveredWorld(world)}
          onHoverPointerMove={handleHoverPointerMove}
          onSelectStarSystem={handleSelectStarSystem}
        />

        {/* Top-Left System Context Badge + Quick Warp Pills */}
        <div className="pointer-events-none fixed top-20 left-4 sm:left-6 z-30 max-w-[calc(100vw-2rem)]">
          <div className="pointer-events-auto inline-flex flex-col gap-2.5">
            <div
              className="cosmic-hud rounded-2xl px-4 py-3 border max-w-sm transition-colors duration-300"
              style={{
                borderColor:
                  explorerMode === 'exoplanet-map'
                    ? 'rgba(16,185,129,0.45)'
                    : `${activeSystem.starColor}55`,
              }}
            >
              <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor:
                      explorerMode === 'exoplanet-map' ? '#10B981' : activeSystem.starColor,
                    boxShadow: `0 0 10px ${explorerMode === 'exoplanet-map' ? '#10B981' : activeSystem.starColor}`,
                  }}
                />
                <span
                  style={{
                    color: explorerMode === 'exoplanet-map' ? '#34D399' : activeSystem.starColor,
                  }}
                >
                  {explorerMode === 'exoplanet-map'
                    ? 'Nearby Galactic Neighborhood'
                    : `${activeSystem.starType} · ${activeSystem.distanceLabel}`}
                </span>
              </div>
              <h1 className="mt-1 font-display text-xl font-bold text-white">
                {explorerMode === 'exoplanet-map' ? 'Exoplanet Star Map' : activeSystem.name}
              </h1>
              <p className="mt-0.5 text-xs text-slate-400">
                {explorerMode === 'exoplanet-map'
                  ? 'Click any glowing star system to warp inside its planetary orbits.'
                  : activeSystem.tagline}
              </p>
            </div>

            {/* Quick Star System Jump Bar */}
            <div className="flex flex-wrap gap-1.5 max-w-xl" role="tablist" aria-label="Star Systems">
              {STAR_SYSTEMS.map((sys) => {
                const isCurrent = explorerMode === 'solar-system' && activeSystemId === sys.id;
                return (
                  <button
                    key={sys.id}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    onClick={() => handleSelectStarSystem(sys.id)}
                    style={
                      isCurrent
                        ? {
                            borderColor: `${sys.starColor}CC`,
                            backgroundColor: `${sys.starColor}26`,
                            color: '#FFFFFF',
                          }
                        : undefined
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-mono transition-all border cursor-pointer ${
                      isCurrent
                        ? 'font-semibold shadow-sm'
                        : 'cosmic-hud text-slate-300 border-slate-800 hover:border-slate-500 hover:text-white'
                    }`}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: sys.starColor }}
                    />
                    <span>{sys.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Active System Worlds Quick-Focus Strip */}
            {explorerMode === 'solar-system' && activeSystemWorlds.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 max-w-xl">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 mr-0.5">
                  Worlds here:
                </span>
                {activeSystemWorlds.map((w) => {
                  const focused = selectedWorldId === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setSelectedWorldId(w.id)}
                      style={
                        focused
                          ? { borderColor: w.colors.atmosphere, color: '#FFFFFF' }
                          : undefined
                      }
                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] transition-colors border cursor-pointer ${
                        focused
                          ? 'bg-slate-900/95 font-semibold'
                          : 'bg-black/75 text-slate-300 border-slate-800/80 hover:border-slate-600 hover:text-white'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: w.colors.atmosphere }}
                      />
                      <span>{w.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Floating Hover Telemetry Tooltip (positioned via GPU translate3d ref — 0 re-renders on pointermove) */}
        {hoveredWorld && !selectedWorld && (
          <div
            ref={tooltipRef}
            className="pointer-events-none fixed top-0 left-0 z-40 cosmic-hud rounded-xl px-3.5 py-2.5 border border-slate-700/80 shadow-xl w-56"
            style={{
              transform: `translate3d(${Math.round(Math.min(window.innerWidth - 240, lastHoverPosRef.current.x + 16))}px, ${Math.round(Math.max(82, lastHoverPosRef.current.y - 14))}px, 0)`,
              willChange: 'transform',
            }}
          >
            <div className="flex items-center gap-2.5">
              <PlanetOrbVisual world={hoveredWorld} size={28} />
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">{hoveredWorld.name}</div>
                <div className="text-[10px] font-mono text-slate-400">
                  {hoveredWorld.worldType} · {hoveredWorld.surfaceTempC}°C
                </div>
              </div>
            </div>
            <div className="mt-1.5 text-[11px] text-slate-300 line-clamp-2">
              {hoveredWorld.tagline}
            </div>
          </div>
        )}

        {/* Clicked Planet Quick-Preview Slide-Over Drawer */}
        {selectedWorld && (
          <aside className="fixed top-20 right-4 sm:right-6 z-40 w-[330px] max-w-[calc(100vw-2rem)] cosmic-hud rounded-2xl border border-slate-700/80 shadow-2xl p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <PlanetOrbVisual world={selectedWorld} size={48} />
                <div>
                  <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                    {selectedWorld.worldType}
                  </span>
                  <h2 className="font-display text-xl font-bold text-white leading-tight">
                    {selectedWorld.name}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedWorldId(null)}
                aria-label="Close planet preview"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="mt-3 text-sm text-slate-300 leading-relaxed">{selectedWorld.tagline}</p>

            {/* Quick Live Stats */}
            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-2.5 text-center">
                <div className="text-[10px] font-mono text-slate-500">TEMP</div>
                <div className="text-xs font-mono font-bold text-white tabular-nums mt-0.5">
                  {selectedWorld.surfaceTempC}°C
                </div>
              </div>
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-2.5 text-center">
                <div className="text-[10px] font-mono text-slate-500">GRAVITY</div>
                <div className="text-xs font-mono font-bold text-white tabular-nums mt-0.5">
                  {selectedWorld.gravityG}g
                </div>
              </div>
              <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-2.5 text-center">
                <div className="text-[10px] font-mono text-slate-500">LIFE SCORE</div>
                <div className="text-xs font-mono font-bold text-[#10B981] tabular-nums mt-0.5">
                  {selectedWorld.lifeScore}/100
                </div>
              </div>
            </div>

            <div className="mt-3 text-xs text-slate-400 bg-slate-900/70 rounded-xl px-3 py-2 border border-slate-800">
              <span className="text-slate-200 font-medium">Weather vibe:</span>{' '}
              {selectedWorld.weatherVibe}
            </div>

            {/* Primary Actions */}
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate(`/planet/${selectedWorld.id}`)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-[#05070E] transition-colors cursor-pointer"
                style={{ backgroundColor: selectedWorld.colors.atmosphere }}
              >
                <span>Enter Planet Space</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => toggleSaveWorld(selectedWorld.id)}
                aria-label={isSelectedSaved ? 'Remove from Star Log' : 'Save to Star Log'}
                className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
                  isSelectedSaved
                    ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:text-white'
                }`}
              >
                <Bookmark className="w-4 h-4" />
              </button>
            </div>
          </aside>
        )}

        {/* Collapsible Floating Bottom Control Dock */}
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-1.5rem)]">
          <div className="cosmic-hud rounded-2xl border border-slate-700/80 shadow-2xl px-3 py-2.5">
            {dockCollapsed ? (
              <button
                type="button"
                onClick={() => setDockCollapsed(false)}
                className="flex items-center gap-2 px-2 py-0.5 text-xs font-mono text-slate-200 hover:text-white cursor-pointer"
              >
                <ChevronUp className="w-4 h-4 text-[#38BDF8]" />
                <span>Show Orbit Controls</span>
              </button>
            ) : (
              <div className="flex flex-wrap md:flex-nowrap items-center justify-center gap-2 whitespace-nowrap">
                {/* Mode Switcher: Solar System <-> Exoplanet Star Map */}
                <div className="inline-flex rounded-xl bg-slate-950/90 p-1 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setExplorerMode('solar-system')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      explorerMode === 'solar-system'
                        ? 'bg-[#38BDF8] text-[#05070E]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Globe2 className="w-3.5 h-3.5" />
                    <span>Orbit View</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExplorerMode('exoplanet-map')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      explorerMode === 'exoplanet-map'
                        ? 'bg-[#10B981] text-[#05070E]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Exoplanet Star Map</span>
                  </button>
                </div>

                {/* Play/Pause + Speed (visible in orbit view) */}
                {explorerMode === 'solar-system' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsPlaying(!isPlaying)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-medium text-white hover:border-[#38BDF8] cursor-pointer"
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{isPlaying ? 'Pause' : 'Play'}</span>
                    </button>

                    <div className="inline-flex items-center rounded-xl bg-slate-950/90 p-1 border border-slate-800">
                      {([1, 10, 100] as const).map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setTimeSpeed(spd)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-mono transition-colors cursor-pointer ${
                            timeSpeed === spd
                              ? 'bg-slate-700 text-white font-semibold'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowHabitableZone(!showHabitableZone)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                        showHabitableZone
                          ? 'bg-[#10B981]/20 border-[#10B981]/60 text-emerald-300'
                          : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                      }`}
                    >
                      {showHabitableZone ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>Habitable Ring</span>
                    </button>
                  </>
                )}

                {/* Toggle Labels */}
                <button
                  type="button"
                  onClick={() => setShowLabels(!showLabels)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                    showLabels
                      ? 'bg-[#38BDF8]/18 border-[#38BDF8]/50 text-sky-200'
                      : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                  }`}
                >
                  <Tag className="w-3.5 h-3.5" />
                  <span>Labels</span>
                </button>

                {/* Collapse Dock */}
                <button
                  type="button"
                  onClick={() => setDockCollapsed(true)}
                  aria-label="Collapse orbit controls"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </PageTransition>
  );
};
