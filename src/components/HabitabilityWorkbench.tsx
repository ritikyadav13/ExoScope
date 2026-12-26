import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Search,
  RotateCcw,
  Sliders,
  ArrowUpRight,
  Thermometer,
  Sun,
  Orbit,
  Sparkles,
} from 'lucide-react';
import { HabitabilityResult } from '../types.ts';
import {
  fetchHabitabilityByName,
  scoreManualHabitability,
  searchPlanetNames,
} from '../services/api.ts';
import { System3DView } from './System3DView.tsx';

interface HabitabilityWorkbenchProps {
  initialPlanetName: string;
  onInspectVetting: (targetName: string) => void;
}

const HZ_BENCHMARKS = [
  { name: 'TOI-700 d', sub: 'TESS · 1.14 R⊕' },
  { name: 'TRAPPIST-1 e', sub: 'M8V · 0.92 R⊕' },
  { name: 'Kepler-186 f', sub: 'Outer HZ · 1.17 R⊕' },
  { name: 'Kepler-442 b', sub: 'K5V · 1.34 R⊕' },
  { name: 'LHS 1140 b', sub: 'Ocean Cand · 1.73 R⊕' },
  { name: 'Proxima Cen b', sub: '4.2 ly · 1.07 R⊕' },
];

export const HabitabilityWorkbench: React.FC<HabitabilityWorkbenchProps> = ({
  initialPlanetName,
  onInspectVetting,
}) => {
  const [selectedName, setSelectedName] = useState(initialPlanetName || 'TOI-700 d');
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<{ pl_name: string; hostname: string; label?: string }[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const [result, setResult] = useState<HabitabilityResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Interactive "What-If" sandbox overrides
  const [sandboxActive, setSandboxActive] = useState(false);
  const [simAu, setSimAu] = useState(0.163);
  const [simRadiusRe, setSimRadiusRe] = useState(1.14);
  const [simStarTeff, setSimStarTeff] = useState(3480);
  const [simStarRad, setSimStarRad] = useState(0.42);
  const simTimerRef = useRef<number | null>(null);

  const loadPlanet = useCallback(async (name: string) => {
    setLoading(true);
    setError(null);
    setSandboxActive(false);
    try {
      const data = await fetchHabitabilityByName(name);
      setResult(data);
      setSelectedName(data.planet_name);
      setSimAu(data.planet_parameters.semi_major_axis_au);
      setSimRadiusRe(data.planet_parameters.radius_re);
      setSimStarTeff(data.star_parameters.teff_k);
      setSimStarRad(data.star_parameters.radius_rsun);
    } catch (err: any) {
      setError(err?.message || `Unable to load habitability profile for "${name}"`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlanet(initialPlanetName || 'TOI-700 d');
  }, [initialPlanetName, loadPlanet]);

  // Autocomplete search
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(() => {
      searchPlanetNames(searchQuery.trim())
        .then(setSuggestions)
        .catch(() => setSuggestions([]));
    }, 120);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Recalculate habitability live when user drags What-If sliders
  const triggerManualSim = useCallback(
    (nextAu: number, nextRe: number, nextTeff: number, nextStarRad: number) => {
      setSandboxActive(true);
      if (simTimerRef.current) window.clearTimeout(simTimerRef.current);
      simTimerRef.current = window.setTimeout(async () => {
        try {
          const lum = Math.pow(nextStarRad, 2) * Math.pow(nextTeff / 5778, 4);
          const insol = lum / Math.max(0.0001, nextAu * nextAu);
          const eqt = Math.round(nextTeff * Math.sqrt((nextStarRad * 0.00465047) / (2 * Math.max(0.002, nextAu))) * Math.pow(1 - 0.3, 0.25));
          const scored = await scoreManualHabitability({
            planet_name: `${selectedName} (What-If)`,
            hostname: result?.hostname || 'Simulated Host',
            pl_rade: nextRe,
            pl_orbsmax: nextAu,
            pl_insol: Number(insol.toFixed(4)),
            pl_eqt: eqt,
            st_teff: nextTeff,
            st_rad: nextStarRad,
            st_mass: result?.star_parameters.mass_msun ?? Math.max(0.08, Math.pow(nextStarRad, 1.15)),
            pl_orbper: result?.planet_parameters.orbit_period_days ?? Math.round(Math.pow(nextAu, 1.5) * 365.25),
          });
          setResult(scored);
        } catch {
          // ignore transient slider recalculation errors
        }
      }, 65);
    },
    [selectedName, result?.hostname, result?.star_parameters.mass_msun, result?.planet_parameters.orbit_period_days]
  );

  const bounds = result?.hz_position.kopparapu_au;
  const hzAccent =
    result?.hz_position.zone === 'conservative_hz'
      ? 'text-[#10B981]'
      : result?.hz_position.zone === 'optimistic_hz'
      ? 'text-[#38BDF8]'
      : result?.hz_position.zone === 'too_hot'
      ? 'text-[#F43F5E]'
      : 'text-[#94A3B8]';

  // Compute safe slider max AU dynamically around star's Early Mars boundary
  const sliderMaxAu = Math.max(2.5, Number(((bounds?.early_mars_au ?? 1.8) * 1.6).toFixed(2)));
  const sliderMinAu = Math.min(0.01, Number(((bounds?.recent_venus_au ?? 0.05) * 0.3).toFixed(3)));

  return (
    <div className="space-y-6">
      {/* Top Target Header & Quick Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#1E293B]">
        <div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F8FAFC]">
              {result ? result.planet_name : selectedName}
            </h1>
            {result && (
              <span className={`font-mono text-xs font-semibold ${hzAccent}`}>
                {result.hz_position.label}
              </span>
            )}
            {sandboxActive && (
              <span className="font-mono text-xs text-[#F59E0B]">· Interactive What-If Active</span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs font-mono text-[#94A3B8]">
            <span>Kopparapu (2013/2014) 1D Cloud-Free Climate HZ</span>
            <span aria-hidden="true">·</span>
            <span>Schulze-Makuch (2011) ESI</span>
            {result?.star_parameters.distance_ly && (
              <>
                <span aria-hidden="true">·</span>
                <span>{result.star_parameters.distance_ly.toFixed(1)} ly</span>
              </>
            )}
            {result && (
              <>
                <span aria-hidden="true">·</span>
                <span>Host {result.star_parameters.spectral_type} ({Math.round(result.star_parameters.teff_k)} K)</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Autocomplete Planet Search */}
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setDropdownOpen(true)}
              onBlur={() => window.setTimeout(() => setDropdownOpen(false), 160)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setDropdownOpen(true);
              }}
              placeholder="Lookup catalog planet..."
              aria-label="Search planet for 3D habitability analysis"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#111827] border border-[#1E293B] focus:border-[#38BDF8] text-xs text-[#F8FAFC] placeholder-[#64748B] focus:outline-none"
            />
            {dropdownOpen && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 mt-1 rounded-lg bg-[#111827] border border-[#1E293B] shadow-xl z-30 max-h-64 overflow-y-auto divide-y divide-[#1E293B]">
                {suggestions.map((s) => (
                  <button
                    type="button"
                    key={s.pl_name}
                    onMouseDown={() => {
                      setSearchQuery('');
                      setDropdownOpen(false);
                      loadPlanet(s.pl_name);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-[#162033] text-xs flex items-center justify-between cursor-pointer"
                  >
                    <span className="font-medium text-[#F8FAFC]">{s.pl_name}</span>
                    <span className="font-mono text-[11px] text-[#94A3B8]">{s.hostname}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onInspectVetting(selectedName)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111827] hover:bg-[#162033] border border-[#1E293B] hover:border-[#38BDF8]/50 text-xs font-medium text-[#38BDF8] transition-colors cursor-pointer"
          >
            <span>Vet Light Curve</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Benchmark Systems Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-mono uppercase tracking-wider text-[#64748B] mr-1">
          Benchmarks:
        </span>
        {HZ_BENCHMARKS.map((b) => {
          const active = selectedName.toLowerCase() === b.name.toLowerCase();
          return (
            <button
              type="button"
              key={b.name}
              onClick={() => loadPlanet(b.name)}
              className={`px-2.5 py-1 rounded-md text-xs border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#162033] border-[#10B981]/60 text-[#F8FAFC]'
                  : 'bg-[#111827] border-[#1E293B] text-[#94A3B8] hover:text-white hover:border-[#334155]'
              }`}
            >
              <span className="font-medium">{b.name}</span>
              <span className="ml-1.5 font-mono text-[10px] text-[#64748B]">{b.sub}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#111827] border border-[#F43F5E]/40 text-xs text-[#F43F5E]">
          {error}
        </div>
      )}

      {/* Primary Row: 3D System View (7 cols) + Composite Habitability & ESI Card (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-7">
          <System3DView
            planetName={result?.planet_name ?? selectedName}
            starTeffK={result?.star_parameters.teff_k ?? simStarTeff}
            planetRadiusRe={result?.planet_parameters.radius_re ?? simRadiusRe}
            semiMajorAxisAu={result?.planet_parameters.semi_major_axis_au ?? simAu}
            eqTempK={result?.planet_parameters.eq_temp_k ?? 269}
            hzBounds={bounds}
            impactParameter={0.22}
          />
        </div>

        {/* Right: Habitability Score & ESI Components */}
        <div className="xl:col-span-5 rounded-xl bg-[#111827] border border-[#1E293B] p-5 flex flex-col justify-between">
          {loading && !result ? (
            <div className="py-20 text-center text-xs font-mono text-[#94A3B8]">
              Computing Kopparapu HZ polynomials &amp; ESI vectors...
            </div>
          ) : result ? (
            <>
              <div>
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#1E293B]">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#94A3B8]">
                      Habitability Potential Index
                    </div>
                    <div className="mt-1 flex items-baseline gap-2.5">
                      <span className="text-4xl font-mono font-bold tabular-nums text-[#F8FAFC]">
                        {result.score}
                      </span>
                      <span className="text-sm font-mono text-[#64748B]">/ 100</span>
                      <span className="text-xs font-mono tabular-nums text-[#94A3B8]">
                        (CI: {result.score_range[0]}–{result.score_range[1]})
                      </span>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#94A3B8]">
                      Global ESI
                    </div>
                    <div className="mt-1 text-2xl font-mono font-bold tabular-nums text-[#10B981]">
                      {result.components.esi_global.toFixed(3)}
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#F8FAFC]">{result.band}</span>
                  <span className={`font-mono ${hzAccent}`}>{result.hz_position.label}</span>
                </div>
                <p className="mt-1.5 text-xs text-[#94A3B8] leading-relaxed">
                  {result.band_description}
                </p>

                {/* Component Decomposition Bars */}
                <div className="mt-5 space-y-3">
                  {[
                    {
                      label: 'ESI Interior (Radius & Density)',
                      val: result.components.esi_interior,
                      color: '#38BDF8',
                    },
                    {
                      label: 'ESI Surface (Escape Vel. & Teq)',
                      val: result.components.esi_surface,
                      color: '#10B981',
                    },
                    {
                      label: 'Kopparapu HZ Flux Factor',
                      val: result.components.hz_factor,
                      color: '#10B981',
                    },
                    {
                      label: 'Rocky Composition Plausibility',
                      val: result.components.rocky_factor,
                      color: '#F59E0B',
                    },
                    {
                      label: 'Host Star Stability Factor',
                      val: result.components.star_factor,
                      color: '#38BDF8',
                    },
                  ].map((item) => (
                    <div key={item.label}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-[#CBD5E1]">{item.label}</span>
                        <span className="font-mono tabular-nums text-[#F8FAFC]">
                          {(item.val * 100).toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#090D16] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.max(2, Math.min(100, item.val * 100))}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Key Physical Telemetry Strip */}
              <div className="mt-5 pt-4 border-t border-[#1E293B] grid grid-cols-3 gap-3 text-xs font-mono">
                <div>
                  <div className="text-[10px] text-[#64748B] uppercase">Insolation</div>
                  <div className="mt-0.5 text-[#F8FAFC] font-semibold tabular-nums">
                    {result.planet_parameters.insolation_flux.toFixed(2)} S⊕
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#64748B] uppercase">Eq. Temp</div>
                  <div className="mt-0.5 text-[#F8FAFC] font-semibold tabular-nums">
                    {Math.round(result.planet_parameters.eq_temp_k)} K
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#64748B] uppercase">Density</div>
                  <div className="mt-0.5 text-[#F8FAFC] font-semibold tabular-nums">
                    {result.planet_parameters.density_gcm3.toFixed(2)} g/cm³
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>

      {/* Secondary Row: Kopparapu Boundaries + What-If Simulator (6 cols) & Earth Comparison Table (6 cols) */}
      {result && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 6 cols: What-If Simulator + Exact Kopparapu Polynomial Boundaries */}
          <div className="lg:col-span-6 space-y-5">
            {/* Interactive What-If Sandbox */}
            <div className="rounded-xl bg-[#111827] border border-[#1E293B] p-5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1E293B]">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#38BDF8]" />
                  <h2 className="text-sm font-semibold text-[#F8FAFC]">
                    Interactive Orbital &amp; Stellar What-If Sandbox
                  </h2>
                </div>
                {sandboxActive && (
                  <button
                    type="button"
                    onClick={() => loadPlanet(selectedName)}
                    className="inline-flex items-center gap-1 text-xs font-mono text-[#94A3B8] hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                )}
              </div>

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <label htmlFor="sim-au" className="text-[#CBD5E1] inline-flex items-center gap-1">
                      <Orbit className="w-3.5 h-3.5 text-[#F59E0B]" />
                      Semi-Major Axis (a)
                    </label>
                    <span className="font-mono tabular-nums text-[#F8FAFC]">{simAu.toFixed(3)} AU</span>
                  </div>
                  <input
                    id="sim-au"
                    type="range"
                    min={sliderMinAu}
                    max={sliderMaxAu}
                    step={Math.max(0.002, (sliderMaxAu - sliderMinAu) / 200)}
                    value={Math.min(sliderMaxAu, Math.max(sliderMinAu, simAu))}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      setSimAu(v);
                      triggerManualSim(v, simRadiusRe, simStarTeff, simStarRad);
                    }}
                    className="w-full accent-[#38BDF8] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <label htmlFor="sim-re" className="text-[#CBD5E1] inline-flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-[#10B981]" />
                      Planet Radius (Rp)
                    </label>
                    <span className="font-mono tabular-nums text-[#F8FAFC]">{simRadiusRe.toFixed(2)} R⊕</span>
                  </div>
                  <input
                    id="sim-re"
                    type="range"
                    min={0.4}
                    max={6.0}
                    step={0.05}
                    value={Math.min(6.0, Math.max(0.4, simRadiusRe))}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      setSimRadiusRe(v);
                      triggerManualSim(simAu, v, simStarTeff, simStarRad);
                    }}
                    className="w-full accent-[#10B981] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <label htmlFor="sim-teff" className="text-[#CBD5E1] inline-flex items-center gap-1">
                      <Thermometer className="w-3.5 h-3.5 text-[#F59E0B]" />
                      Host Star Teff
                    </label>
                    <span className="font-mono tabular-nums text-[#F8FAFC]">{Math.round(simStarTeff)} K</span>
                  </div>
                  <input
                    id="sim-teff"
                    type="range"
                    min={2600}
                    max={7200}
                    step={25}
                    value={Math.min(7200, Math.max(2600, simStarTeff))}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      setSimStarTeff(v);
                      triggerManualSim(simAu, simRadiusRe, v, simStarRad);
                    }}
                    className="w-full accent-[#F59E0B] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <label htmlFor="sim-srad" className="text-[#CBD5E1] inline-flex items-center gap-1">
                      <Sun className="w-3.5 h-3.5 text-[#38BDF8]" />
                      Host Star Radius (R*)
                    </label>
                    <span className="font-mono tabular-nums text-[#F8FAFC]">{simStarRad.toFixed(2)} R☉</span>
                  </div>
                  <input
                    id="sim-srad"
                    type="range"
                    min={0.11}
                    max={2.2}
                    step={0.02}
                    value={Math.min(2.2, Math.max(0.11, simStarRad))}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      setSimStarRad(v);
                      triggerManualSim(simAu, simRadiusRe, simStarTeff, v);
                    }}
                    className="w-full accent-[#38BDF8] cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Exact Kopparapu (2013/2014) Boundaries Table */}
            {bounds && (
              <div className="rounded-xl bg-[#111827] border border-[#1E293B] p-5">
                <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
                  <h2 className="text-sm font-semibold text-[#F8FAFC]">
                    Kopparapu (2013/2014) Polynomial Boundaries
                  </h2>
                  <span className="font-mono text-[11px] text-[#94A3B8]">
                    L* = {result.star_parameters.luminosity_lsun.toFixed(4)} L☉
                  </span>
                </div>

                {/* Linear HZ Indicator Strip */}
                <div className="mt-4">
                  <div className="relative h-3 rounded-full bg-[#090D16] border border-[#1E293B] overflow-hidden">
                    <div
                      className="absolute inset-y-0 bg-[#38BDF8]/30"
                      style={{ left: '15%', right: '15%' }}
                      title="Optimistic HZ (Recent Venus to Early Mars)"
                    />
                    <div
                      className="absolute inset-y-0 bg-[#10B981]/65"
                      style={{ left: '28%', right: '26%' }}
                      title="Conservative HZ (Runaway to Maximum Greenhouse)"
                    />
                    <div
                      className="absolute top-0 bottom-0 w-1.5 bg-[#F59E0B] shadow"
                      style={{
                        left: `${Math.max(2, Math.min(97, (1 - result.hz_position.relative_position) * 100))}%`,
                      }}
                      title={`${result.planet_name} current insolation`}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono text-[#64748B]">
                    <span>Inner Hot (RV)</span>
                    <span className="text-[#10B981]">Conservative HZ</span>
                    <span>Outer Cold (EM)</span>
                  </div>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[#1E293B] text-[11px] font-mono text-[#64748B] text-left">
                        <th className="py-1.5 font-medium">Boundary Limit</th>
                        <th className="py-1.5 font-medium">Regime</th>
                        <th className="py-1.5 font-medium text-right">Flux (S/S⊕)</th>
                        <th className="py-1.5 font-medium text-right">Distance (AU)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E293B]/70 font-mono tabular-nums">
                      {[
                        {
                          name: 'Recent Venus',
                          regime: 'Optimistic Inner',
                          s: bounds.recent_venus_s,
                          au: bounds.recent_venus_au,
                          tone: 'text-[#38BDF8]',
                        },
                        {
                          name: 'Runaway Greenhouse',
                          regime: 'Conservative Inner',
                          s: bounds.runaway_greenhouse_s,
                          au: bounds.runaway_greenhouse_au,
                          tone: 'text-[#10B981]',
                        },
                        {
                          name: 'Maximum Greenhouse',
                          regime: 'Conservative Outer',
                          s: bounds.maximum_greenhouse_s,
                          au: bounds.maximum_greenhouse_au,
                          tone: 'text-[#10B981]',
                        },
                        {
                          name: 'Early Mars',
                          regime: 'Optimistic Outer',
                          s: bounds.early_mars_s,
                          au: bounds.early_mars_au,
                          tone: 'text-[#38BDF8]',
                        },
                      ].map((row) => (
                        <tr key={row.name}>
                          <td className="py-2 font-sans text-[#E6EAF5]">{row.name}</td>
                          <td className={`py-2 ${row.tone}`}>{row.regime}</td>
                          <td className="py-2 text-right text-[#CBD5E1]">{row.s.toFixed(3)}</td>
                          <td className="py-2 text-right text-[#F8FAFC]">{row.au.toFixed(3)} AU</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Right 6 cols: Earth Comparison + Factor Commentary */}
          <div className="lg:col-span-6 space-y-5">
            <div className="rounded-xl bg-[#111827] border border-[#1E293B] p-5">
              <div className="flex items-center justify-between pb-3 border-b border-[#1E293B]">
                <h2 className="text-sm font-semibold text-[#F8FAFC]">
                  Earth Reference Comparison
                </h2>
                <span className="font-mono text-[11px] text-[#64748B]">
                  {result.model_version}
                </span>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#1E293B] text-[11px] font-mono text-[#64748B] text-left">
                      <th className="py-2 font-medium">Observable</th>
                      <th className="py-2 font-medium text-right">{result.planet_name}</th>
                      <th className="py-2 font-medium text-right">Earth (⊕)</th>
                      <th className="py-2 font-medium text-right">Ratio</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E293B]/70 font-mono tabular-nums">
                    {result.earth_comparison.map((row) => {
                      const tone =
                        row.status === 'similar'
                          ? 'text-[#10B981]'
                          : row.status === 'extreme'
                          ? 'text-[#F43F5E]'
                          : 'text-[#F59E0B]';
                      return (
                        <tr key={row.property}>
                          <td className="py-2.5 font-sans text-[#CBD5E1]">{row.property}</td>
                          <td className="py-2.5 text-right text-[#F8FAFC] font-medium">
                            {row.planet_value}
                          </td>
                          <td className="py-2.5 text-right text-[#64748B]">{row.earth_value}</td>
                          <td className={`py-2.5 text-right ${tone}`}>{row.ratio}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Physical Factor Explanation */}
            <div className="rounded-xl bg-[#111827] border border-[#1E293B] p-5">
              <h2 className="text-sm font-semibold text-[#F8FAFC] pb-3 border-b border-[#1E293B]">
                Astrophysical Scoring Decomposition
              </h2>
              <div className="mt-3 space-y-3">
                {result.why_breakdown.map((w) => (
                  <div key={w.factor} className="text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-[#E6EAF5]">{w.factor}</span>
                      <span className="font-mono tabular-nums text-[#38BDF8]">
                        +{w.contribution.toFixed(1)} pts ({Math.round(w.weight * 100)}% wt)
                      </span>
                    </div>
                    <p className="mt-0.5 text-[#94A3B8] leading-relaxed">{w.commentary}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
