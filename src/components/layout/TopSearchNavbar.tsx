/**
 * Persistent Top Command & Smart Search Bar (`TopSearchNavbar.tsx`)
 * Features:
 * - Brand Mark `EXOSCOPE` with subtle orbiting ring icon
 * - Clean single-line mode navigation (`Home` | `Solar System` | `Exoplanet Tracker` | `Possible Life` | `Compare Worlds`)
 * - Built-In Smart Search Bar with live categorized dropdown suggestions (Solar System / Possible Life / Wild Extreme),
 *   tiny glowing planet thumbnails, and one-click filter chips (`Earth-Like`, `Ocean Worlds`, `Habitable Zone`, etc.)
 * - My Star Log saved worlds button + slide-over drawer persisted in localStorage
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  Menu,
  Orbit,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  COSMOS_WORLDS,
  CosmicWorld,
  getWorldById,
  SEARCH_FILTER_CHIPS,
  SearchFilterChip,
} from '../../data/cosmosData.ts';
import { filterWorldsBySearch } from '../../utils/cosmosPhysics.ts';
import { useCosmosStore } from '../../store/useCosmosStore.ts';
import { PlanetOrbVisual } from '../ui/MagneticPlanetCard.tsx';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/solar-system', label: 'Solar System' },
  { to: '/tracker', label: 'Exoplanet Tracker' },
  { to: '/life', label: 'Possible Life' },
  { to: '/compare', label: 'Compare Worlds' },
];

export const TopSearchNavbar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { savedWorldIds, starLogOpen, setStarLogOpen, toggleSaveWorld } = useCosmosStore();

  const [query, setQuery] = useState('');
  const [activeChip, setActiveChip] = useState<SearchFilterChip | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Close search dropdown on outside click or Escape; open on Cmd+K / Ctrl+K
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setDropdownOpen(true);
        setTimeout(() => inputRef.current?.focus(), 20);
      } else if (e.key === 'Escape') {
        setDropdownOpen(false);
        setStarLogOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [setStarLogOpen]);

  const filteredWorlds = useMemo(
    () => filterWorldsBySearch(COSMOS_WORLDS, query, activeChip),
    [query, activeChip]
  );

  const groupedSuggestions = useMemo(() => {
    const solar = filteredWorlds.filter((w) => w.category === 'solar-system').slice(0, 6);
    const life = filteredWorlds.filter((w) => w.category === 'possible-life').slice(0, 6);
    const extreme = filteredWorlds.filter((w) => w.category === 'extreme-world').slice(0, 5);
    return [
      { key: 'solar', title: 'Solar System', items: solar },
      { key: 'life', title: 'Possible Life Worlds', items: life },
      { key: 'extreme', title: 'Wild Extreme Worlds', items: extreme },
    ].filter((g) => g.items.length > 0);
  }, [filteredWorlds]);

  const savedWorlds = useMemo(
    () => savedWorldIds.map((id) => getWorldById(id)).filter((w): w is CosmicWorld => Boolean(w)),
    [savedWorldIds]
  );

  const handleSelectWorld = (world: CosmicWorld) => {
    setDropdownOpen(false);
    setQuery('');
    setActiveChip(null);
    setMobileMenuOpen(false);
    navigate(`/planet/${world.id}`);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (filteredWorlds.length > 0) {
      handleSelectWorld(filteredWorlds[0]);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-[#03050A] border-b border-[rgba(148,163,184,0.14)]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-6">
          {/* Brand Mark */}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-2.5 text-[#F8FAFC] hover:text-[#38BDF8] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] rounded-md px-1"
          >
            <Orbit className="w-5 h-5 text-[#38BDF8] shrink-0" />
            <span className="font-display font-bold text-lg tracking-[-0.02em]">EXOSCOPE</span>
          </button>

          {/* Primary Navigation Links */}
          <nav aria-label="Main navigation" className="hidden xl:flex items-center gap-6 text-sm font-medium">
            {NAV_LINKS.map((link) => {
              const isActive =
                link.to === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(link.to);
              return (
                <button
                  key={link.to}
                  type="button"
                  onClick={() => navigate(link.to)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative py-5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive ? 'text-[#F8FAFC] font-semibold' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  {link.label}
                  {isActive && (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#38BDF8] rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Smart Search Bar + Star Log */}
          <div className="flex items-center gap-2.5 flex-1 xl:flex-initial justify-end max-w-md">
            <div ref={searchContainerRef} className="relative flex-1 min-w-0 max-w-[290px] sm:max-w-[320px]">
              <form onSubmit={handleSearchSubmit} className="relative">
                <Search className="w-4 h-4 text-[#38BDF8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onFocus={() => setDropdownOpen(true)}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setDropdownOpen(true);
                  }}
                  placeholder="Search worlds..."
                  aria-label="Search Solar System planets and exoplanets"
                  className="w-full h-10 pl-9 pr-3 sm:pr-11 rounded-xl bg-[#0C1220] border border-[rgba(148,163,184,0.18)] focus:border-[#38BDF8]/60 text-xs sm:text-sm text-[#F8FAFC] placeholder-[#64748B] focus:outline-none transition-colors"
                />
                {query || activeChip ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setActiveChip(null);
                      inputRef.current?.focus();
                    }}
                    aria-label="Clear search query"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#94A3B8] hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <kbd className="hidden sm:inline-block absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono text-[#64748B] pointer-events-none">
                    ⌘K
                  </kbd>
                )}
              </form>

              {/* Built-In Live Suggestions Dropdown */}
              {dropdownOpen && (
                <div
                  role="listbox"
                  aria-label="Smart search world suggestions"
                  className="absolute right-0 mt-2 w-[min(92vw,440px)] rounded-2xl bg-[#090F1D] border border-slate-700/90 shadow-[0_24px_64px_rgba(0,0,0,0.9)] overflow-hidden z-50"
                >
                  {/* One-Click Filter Chips */}
                  <div className="p-3 border-b border-[rgba(148,163,184,0.14)] bg-[#070B14]">
                    <div className="text-[11px] font-medium text-[#94A3B8] mb-2">
                      Quick explore filters
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {SEARCH_FILTER_CHIPS.map((chip) => {
                        const active = activeChip === chip;
                        return (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => setActiveChip(active ? null : chip)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-[#38BDF8]/20 text-[#38BDF8] border border-[#38BDF8]/50'
                                : 'bg-[#0C1220] text-[#94A3B8] border border-[rgba(148,163,184,0.14)] hover:text-[#F8FAFC] hover:border-[rgba(148,163,184,0.3)]'
                            }`}
                          >
                            {chip}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Categorized World Suggestions */}
                  <div className="max-h-[370px] overflow-y-auto divide-y divide-[rgba(148,163,184,0.1)]">
                    {groupedSuggestions.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-[#94A3B8]">
                        No worlds matched &ldquo;{query}&rdquo;. Try &ldquo;Saturn&rdquo;, &ldquo;TRAPPIST-1 e&rdquo;, or &ldquo;Glass&rdquo;.
                      </div>
                    ) : (
                      groupedSuggestions.map((group) => (
                        <div key={group.key} className="py-2">
                          <div className="px-3.5 py-1 text-[11px] font-semibold text-[#64748B]">
                            {group.title}
                          </div>
                          {group.items.map((world) => (
                            <button
                              key={world.id}
                              type="button"
                              onClick={() => handleSelectWorld(world)}
                              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#131D33] transition-colors cursor-pointer group"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <PlanetOrbVisual world={world} size={28} />
                                <div className="min-w-0">
                                  <div className="text-sm font-semibold text-[#F8FAFC] group-hover:text-[#38BDF8] truncate">
                                    {world.name}
                                  </div>
                                  <div className="text-[11px] text-[#94A3B8] truncate">
                                    {world.weatherVibe} · {world.distanceLabel}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span
                                  className="text-[11px] font-mono tabular-nums"
                                  style={{ color: world.colors.accent }}
                                >
                                  {world.surfaceTempC}°C
                                </span>
                                <ArrowRight className="w-3.5 h-3.5 text-[#64748B] group-hover:text-[#38BDF8]" />
                              </div>
                            </button>
                          ))}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* My Star Log (Saved Worlds Counter) */}
            <button
              type="button"
              onClick={() => setStarLogOpen(true)}
              aria-label={`Open My Star Log (${savedWorlds.length} saved worlds)`}
              className="inline-flex items-center gap-2 h-10 px-3 rounded-xl bg-[#0C1220] hover:bg-[#131D33] border border-[rgba(148,163,184,0.18)] hover:border-[#F59E0B]/45 text-xs font-medium text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bookmark className="w-4 h-4 text-[#F59E0B]" />
              <span className="hidden md:inline">Star Log</span>
              <span className="font-mono text-[#F59E0B] tabular-nums">{savedWorlds.length}</span>
            </button>

            {/* Mobile Hamburger */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="xl:hidden p-2 rounded-xl text-[#94A3B8] hover:text-white hover:bg-[#0C1220] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="xl:hidden px-4 py-3 border-t border-[rgba(148,163,184,0.14)] bg-[#05070E] space-y-1">
            {NAV_LINKS.map((link) => {
              const isActive =
                link.to === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(link.to);
              return (
                <button
                  key={link.to}
                  type="button"
                  onClick={() => {
                    navigate(link.to);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#0C1220] text-[#38BDF8]'
                      : 'text-[#94A3B8] hover:text-white hover:bg-[#0C1220]'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Slide-Over My Star Log Drawer */}
      {starLogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="My Star Log saved worlds"
          className="fixed inset-0 z-50 flex justify-end bg-[#05070E]/75"
          onClick={(e) => {
            if (e.target === e.currentTarget) setStarLogOpen(false);
          }}
        >
          <div className="w-full max-w-md h-full bg-[#080C17] border-l border-[rgba(148,163,184,0.16)] flex flex-col shadow-2xl">
            <div className="px-5 py-4 border-b border-[rgba(148,163,184,0.14)] flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[#F8FAFC]">My Star Log</h2>
                <p className="text-xs text-[#94A3B8]">
                  Saved worlds tracked in your personal cosmic logbook
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStarLogOpen(false)}
                aria-label="Close My Star Log"
                className="p-2 rounded-lg text-[#94A3B8] hover:text-white hover:bg-[#131D33] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {savedWorlds.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-3">
                  <p className="text-sm text-[#94A3B8]">
                    Your Star Log is empty. Explore a planet and click &ldquo;Save to Star Log&rdquo; to track it here.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setStarLogOpen(false);
                      navigate('/life');
                    }}
                    className="px-4 py-2 rounded-xl bg-[#10B981] text-[#05070E] text-xs font-semibold cursor-pointer"
                  >
                    Explore Life Candidates
                  </button>
                </div>
              ) : (
                savedWorlds.map((world) => (
                  <div
                    key={world.id}
                    className="p-3.5 rounded-xl bg-[#0C1220] border border-[rgba(148,163,184,0.14)] flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setStarLogOpen(false);
                        navigate(`/planet/${world.id}`);
                      }}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                    >
                      <PlanetOrbVisual world={world} size={36} />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#F8FAFC] group-hover:text-[#38BDF8] truncate">
                          {world.name}
                        </div>
                        <div className="text-xs text-[#94A3B8] truncate">
                          {world.worldType} · {world.distanceLabel}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleSaveWorld(world.id)}
                      aria-label={`Remove ${world.name} from Star Log`}
                      className="p-2 rounded-lg text-[#64748B] hover:text-[#F97316] hover:bg-[#131D33] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
