import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Search,
  RefreshCw,
  AlertTriangle,
  ArrowUpRight,
  Globe,
  Table2,
  ScatterChart,
  BarChart3,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { CatalogSearchResponse, ModelMetrics } from '../types.ts';
import { fetchModelInfo, searchCatalogV1, syncLiveNasaCatalog } from '../services/api.ts';
import { MODEL_METRICS } from '../data/modelInfo.ts';

interface LiveCatalogExplorerProps {
  onVetTarget: (targetName: string) => void;
  onInspectHabitability: (planetName: string) => void;
}

type CatalogSubView = 'table' | 'demographics' | 'model_card';

/** High-DPI Canvas 2D Period vs Radius Demographics Scatter */
const DemographicsCanvas: React.FC<{
  items: CatalogSearchResponse['items'];
  onSelectPlanet: (name: string) => void;
}> = ({ items, onSelectPlanet }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hovered, setHovered] = useState<CatalogSearchResponse['items'][0] | null>(null);
  const screenPtsRef = useRef<Array<{ x: number; y: number; item: CatalogSearchResponse['items'][0] }>>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 720;
    const h = canvas.clientHeight || 360;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const padL = 56;
    const padR = 24;
    const padT = 20;
    const padB = 40;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    ctx.fillStyle = '#090D16';
    ctx.fillRect(0, 0, w, h);

    // Log axes: Period [0.3 .. 1000 days], Radius [0.4 .. 25 R_earth]
    const minLogP = Math.log10(0.3);
    const maxLogP = Math.log10(1000);
    const minLogR = Math.log10(0.4);
    const maxLogR = Math.log10(25);

    const xOf = (p: number) =>
      padL + ((Math.log10(Math.max(0.3, Math.min(1000, p))) - minLogP) / (maxLogP - minLogP)) * plotW;
    const yOf = (r: number) =>
      padT + (1 - (Math.log10(Math.max(0.4, Math.min(25, r))) - minLogR) / (maxLogR - minLogR)) * plotH;

    // Gridlines
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1;
    [1, 10, 100, 1000].forEach((pTick) => {
      const x = xOf(pTick);
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + plotH);
      ctx.stroke();
      ctx.fillStyle = '#64748B';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${pTick}d`, x, padT + plotH + 16);
    });

    [0.5, 1, 2, 4, 10, 20].forEach((rTick) => {
      const y = yOf(rTick);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.fillStyle = '#64748B';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${rTick} R⊕`, padL - 8, y + 3);
    });

    // Fulton Radius Valley reference band (1.7 - 2.0 R_earth)
    const yValleyTop = yOf(2.0);
    const yValleyBot = yOf(1.65);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.08)';
    ctx.fillRect(padL, yValleyTop, plotW, yValleyBot - yValleyTop);
    ctx.fillStyle = '#F59E0B';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText('Fulton Radius Valley (~1.8 R⊕)', padL + plotW - 6, yValleyTop - 4);

    // Axis labels
    ctx.fillStyle = '#94A3B8';
    ctx.font = '11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Orbital Period (days, log scale)', padL + plotW / 2, h - 8);

    // Scatter points
    const pts: Array<{ x: number; y: number; item: CatalogSearchResponse['items'][0] }> = [];
    for (const item of items) {
      if (!item.pl_orbper || !item.pl_rade) continue;
      const x = xOf(item.pl_orbper);
      const y = yOf(item.pl_rade);
      pts.push({ x, y, item });

      const isRuwe = (item.gaia_ruwe ?? 1.0) > 1.4;
      const isHz = item.hz_zone === 'conservative_hz' || item.hz_zone === 'optimistic_hz';
      const isPc = item.disposition === 'PC';

      ctx.beginPath();
      ctx.arc(x, y, isHz ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = isRuwe
        ? 'rgba(244, 63, 94, 0.85)'
        : isHz
        ? 'rgba(16, 185, 129, 0.9)'
        : isPc
        ? 'rgba(245, 158, 11, 0.8)'
        : 'rgba(56, 189, 248, 0.65)';
      ctx.fill();

      if (hovered && hovered.pl_name === item.pl_name) {
        ctx.strokeStyle = '#F8FAFC';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    screenPtsRef.current = pts;
  }, [items, hovered]);

  const findNearest = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    let best: CatalogSearchResponse['items'][0] | null = null;
    let bestDist = 144; // 12px radius squared
    for (const pt of screenPtsRef.current) {
      const d = (pt.x - mx) ** 2 + (pt.y - my) ** 2;
      if (d < bestDist) {
        bestDist = d;
        best = pt.item;
      }
    }
    return best;
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
        <div className="flex flex-wrap items-center gap-4 text-[#94A3B8]">
          <span>
            <span className="text-[#10B981]">●</span> Kopparapu HZ
          </span>
          <span>
            <span className="text-[#38BDF8]">●</span> Confirmed Planet
          </span>
          <span>
            <span className="text-[#F59E0B]">●</span> TESS PC Candidate
          </span>
          <span>
            <span className="text-[#F43F5E]">●</span> Gaia RUWE &gt; 1.4 Alert
          </span>
        </div>
        {hovered ? (
          <span className="text-[#F8FAFC]">
            {hovered.pl_name} · P = {hovered.pl_orbper.toFixed(2)} d · Rp = {hovered.pl_rade.toFixed(2)} R⊕ · Click to vet
          </span>
        ) : (
          <span className="text-[#64748B]">Hover any point to inspect · Click to open in Vetting Workbench</span>
        )}
      </div>

      <canvas
        ref={canvasRef}
        onMouseMove={(e) => setHovered(findNearest(e))}
        onMouseLeave={() => setHovered(null)}
        onClick={(e) => {
          const hit = findNearest(e);
          if (hit) onSelectPlanet(hit.pl_name);
        }}
        className="w-full h-[360px] rounded-lg border border-[#1E293B] cursor-crosshair"
      />
    </div>
  );
};

/** High-DPI Canvas 2D Calibration Reliability Curve (ECE < 0.05) */
const CalibrationCurveCanvas: React.FC<{ curve: ModelMetrics['calibration_curve'] }> = ({ curve }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth || 420;
    const h = canvas.clientHeight || 220;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const padL = 42;
    const padR = 18;
    const padT = 16;
    const padB = 34;
    const pw = w - padL - padR;
    const ph = h - padT - padB;

    ctx.fillStyle = '#090D16';
    ctx.fillRect(0, 0, w, h);

    const xOf = (v: number) => padL + v * pw;
    const yOf = (v: number) => padT + (1 - v) * ph;

    // Grid
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1;
    [0, 0.25, 0.5, 0.75, 1].forEach((t) => {
      ctx.beginPath();
      ctx.moveTo(padL, yOf(t));
      ctx.lineTo(padL + pw, yOf(t));
      ctx.stroke();
      ctx.fillStyle = '#64748B';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(t.toFixed(2), padL - 6, yOf(t) + 3);
      ctx.textAlign = 'center';
      ctx.fillText(t.toFixed(2), xOf(t), padT + ph + 14);
    });

    // Perfect calibration diagonal
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(xOf(0), yOf(0));
    ctx.lineTo(xOf(1), yOf(1));
    ctx.stroke();
    ctx.setLineDash([]);

    // Uncalibrated curve (Coral)
    ctx.strokeStyle = '#F43F5E';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    curve.forEach((pt, idx) => {
      const x = xOf(pt.mean_predicted_prob);
      const y = yOf(pt.fraction_positives_uncalibrated);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Temperature-scaled calibrated curve (Emerald)
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    curve.forEach((pt, idx) => {
      const x = xOf(pt.mean_predicted_prob);
      const y = yOf(pt.fraction_positives_calibrated);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    curve.forEach((pt) => {
      ctx.fillStyle = '#10B981';
      ctx.beginPath();
      ctx.arc(xOf(pt.mean_predicted_prob), yOf(pt.fraction_positives_calibrated), 3, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = '#94A3B8';
    ctx.font = '10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Predicted Probability vs Empirical True-Planet Rate', padL + pw / 2, h - 4);
  }, [curve]);

  return <canvas ref={canvasRef} className="w-full h-[220px] rounded-lg border border-[#1E293B]" />;
};

export const LiveCatalogExplorer: React.FC<LiveCatalogExplorerProps> = ({
  onVetTarget,
  onInspectHabitability,
}) => {
  const [subView, setSubView] = useState<CatalogSubView>('table');
  const [query, setQuery] = useState('');
  const [mission, setMission] = useState('all');
  const [hz, setHz] = useState('all');
  const [disposition, setDisposition] = useState('all');
  const [maxRadius, setMaxRadius] = useState<number | undefined>(undefined);
  const [singleStarOnly, setSingleStarOnly] = useState(false);
  const [sort, setSort] = useState('score');
  const [page, setPage] = useState(1);

  const [catalog, setCatalog] = useState<CatalogSearchResponse | null>(null);
  const [scatterItems, setScatterItems] = useState<CatalogSearchResponse['items']>([]);
  const [modelMetrics, setModelMetrics] = useState<ModelMetrics>(MODEL_METRICS);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const res = await searchCatalogV1({
        q: query.trim() || undefined,
        mission: mission !== 'all' ? mission : undefined,
        hz: hz !== 'all' ? hz : undefined,
        disposition: disposition !== 'all' ? disposition : undefined,
        max_radius: maxRadius,
        max_ruwe: singleStarOnly ? 1.4 : undefined,
        sort,
        page,
        page_size: 20,
      });
      setCatalog(res);
    } catch {
      // keep previous state on transient failure
    } finally {
      setLoading(false);
    }
  }, [query, mission, hz, disposition, maxRadius, singleStarOnly, sort, page]);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  // Load wider slice when Demographics Scatter is opened
  useEffect(() => {
    if (subView !== 'demographics') return;
    searchCatalogV1({
      q: query.trim() || undefined,
      mission: mission !== 'all' ? mission : undefined,
      hz: hz !== 'all' ? hz : undefined,
      disposition: disposition !== 'all' ? disposition : undefined,
      max_radius: maxRadius,
      max_ruwe: singleStarOnly ? 1.4 : undefined,
      sort,
      page: 1,
      page_size: 250,
    })
      .then((res) => setScatterItems(res.items))
      .catch(() => {});
  }, [subView, query, mission, hz, disposition, maxRadius, singleStarOnly, sort]);

  useEffect(() => {
    fetchModelInfo().then(setModelMetrics).catch(() => {});
  }, []);

  const handleLiveSync = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await syncLiveNasaCatalog();
      setSyncMessage(`Synced live NASA TAP (${res.total} targets, +${res.added} new in ${res.latency_ms} ms)`);
      fetchCatalog();
    } catch (err: any) {
      setSyncMessage(err?.message || 'NASA TAP sync temporarily unavailable');
    } finally {
      setSyncing(false);
    }
  };

  const totalPages = catalog ? Math.max(1, Math.ceil(catalog.total / catalog.page_size)) : 1;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#1E293B]">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F8FAFC]">
            Live NASA TAP &amp; TESS Analytical Catalog
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs font-mono text-[#94A3B8]">
            <span>{catalog ? `${catalog.total} matching worlds` : 'Querying index...'}</span>
            <span aria-hidden="true">·</span>
            <span>pscomppars + TOI + Gaia DR3 RUWE</span>
            {catalog && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#10B981]">Query {catalog.query_ms} ms</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Sub-view Switcher */}
          <div className="inline-flex rounded-lg bg-[#111827] border border-[#1E293B] p-0.5 text-xs">
            {(
              [
                { id: 'table', label: 'Catalog Table', icon: Table2 },
                { id: 'demographics', label: 'Demographics', icon: ScatterChart },
                { id: 'model_card', label: 'Stage D Model Card', icon: BarChart3 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = subView === tab.id;
              return (
                <button
                  type="button"
                  key={tab.id}
                  onClick={() => setSubView(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                    active ? 'bg-[#162033] text-[#38BDF8]' : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={syncing}
            onClick={handleLiveSync}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111827] hover:bg-[#162033] border border-[#1E293B] hover:border-[#10B981]/60 text-xs font-mono text-[#10B981] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing TAP...' : 'Sync Live NASA TAP'}</span>
          </button>
        </div>
      </div>

      {syncMessage && (
        <div className="px-4 py-2.5 rounded-lg bg-[#111827] border border-[#1E293B] text-xs font-mono text-[#38BDF8]">
          {syncMessage}
        </div>
      )}

      {/* Filter Bar (shown for Table & Demographics) */}
      {subView !== 'model_card' && (
        <div className="rounded-xl bg-[#111827] border border-[#1E293B] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by planet, TIC ID, or facility..."
              aria-label="Filter catalog targets"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#090D16] border border-[#1E293B] focus:border-[#38BDF8] text-xs text-[#F8FAFC] placeholder-[#64748B] focus:outline-none"
            />
          </div>

          <select
            value={mission}
            aria-label="Filter by mission"
            onChange={(e) => {
              setMission(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-1.5 rounded-lg bg-[#090D16] border border-[#1E293B] text-xs text-[#E6EAF5] focus:outline-none focus:border-[#38BDF8]"
          >
            <option value="all">Mission: All</option>
            <option value="tess">Mission: TESS</option>
            <option value="kepler">Mission: Kepler</option>
          </select>

          <select
            value={hz}
            aria-label="Filter by Habitable Zone"
            onChange={(e) => {
              setHz(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-1.5 rounded-lg bg-[#090D16] border border-[#1E293B] text-xs text-[#E6EAF5] focus:outline-none focus:border-[#38BDF8]"
          >
            <option value="all">HZ: All Orbits</option>
            <option value="any_hz">HZ: Any Habitable Zone</option>
            <option value="conservative">HZ: Conservative Only</option>
            <option value="optimistic">HZ: Optimistic Only</option>
          </select>

          <select
            value={disposition}
            aria-label="Filter by disposition"
            onChange={(e) => {
              setDisposition(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-1.5 rounded-lg bg-[#090D16] border border-[#1E293B] text-xs text-[#E6EAF5] focus:outline-none focus:border-[#38BDF8]"
          >
            <option value="all">Disposition: All</option>
            <option value="CONFIRMED">Confirmed Planets</option>
            <option value="PC">TESS PC Candidates</option>
            <option value="FP">False Positives (FP/FA)</option>
          </select>

          <select
            value={sort}
            aria-label="Sort catalog"
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-1.5 rounded-lg bg-[#090D16] border border-[#1E293B] text-xs text-[#E6EAF5] focus:outline-none focus:border-[#38BDF8]"
          >
            <option value="score">Sort: Habitability Score</option>
            <option value="year">Sort: Newest Discoveries</option>
            <option value="radius">Sort: Smallest Radius</option>
            <option value="dist">Sort: Nearest Systems</option>
            <option value="ruwe">Sort: Highest Gaia RUWE</option>
          </select>

          {/* Secondary Quick Toggles */}
          <div className="sm:col-span-2 lg:col-span-6 flex flex-wrap items-center gap-4 pt-1 text-xs">
            <label className="inline-flex items-center gap-2 text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={maxRadius === 2.0}
                onChange={(e) => {
                  setMaxRadius(e.target.checked ? 2.0 : undefined);
                  setPage(1);
                }}
                className="rounded accent-[#10B981]"
              />
              <span>Small-Planet Regime (Rp ≤ 2.0 R⊕)</span>
            </label>

            <label className="inline-flex items-center gap-2 text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={singleStarOnly}
                onChange={(e) => {
                  setSingleStarOnly(e.target.checked);
                  setPage(1);
                }}
                className="rounded accent-[#38BDF8]"
              />
              <span>Clean Single-Star Astrometry (Gaia RUWE ≤ 1.4)</span>
            </label>
          </div>
        </div>
      )}

      {/* VIEW 1: Analytical Table */}
      {subView === 'table' && (
        <div className="rounded-xl bg-[#111827] border border-[#1E293B] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#1E293B] bg-[#090D16]/70 text-[11px] font-mono text-[#64748B] text-left">
                  <th className="px-4 py-3 font-medium">Planet / Target</th>
                  <th className="px-3 py-3 font-medium">Disp.</th>
                  <th className="px-3 py-3 font-medium text-right">Period (d)</th>
                  <th className="px-3 py-3 font-medium text-right">Rp (R⊕)</th>
                  <th className="px-3 py-3 font-medium text-right">Teq (K)</th>
                  <th className="px-3 py-3 font-medium">Kopparapu HZ</th>
                  <th className="px-3 py-3 font-medium text-right">Gaia RUWE</th>
                  <th className="px-3 py-3 font-medium text-right">Hab.</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]">
                {loading && !catalog ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center font-mono text-[#94A3B8]">
                      Querying NASA Exoplanet Archive analytical catalog...
                    </td>
                  </tr>
                ) : catalog && catalog.items.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center text-[#94A3B8]">
                      No catalog planets match your active filter criteria.
                    </td>
                  </tr>
                ) : (
                  catalog?.items.map((item) => {
                    const ruwe = item.gaia_ruwe ?? 1.02;
                    const ruweHigh = ruwe > 1.4;
                    const disp = item.disposition || 'CONFIRMED';
                    const dispColor =
                      disp === 'FP' || disp === 'FA'
                        ? 'text-[#F43F5E]'
                        : disp === 'PC'
                        ? 'text-[#F59E0B]'
                        : 'text-[#10B981]';
                    const hzColor =
                      item.hz_zone === 'conservative_hz'
                        ? 'text-[#10B981]'
                        : item.hz_zone === 'optimistic_hz'
                        ? 'text-[#38BDF8]'
                        : 'text-[#64748B]';

                    return (
                      <tr key={`${item.pl_name}-${item.tic_id ?? ''}`} className="hover:bg-[#162033]/60 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#F8FAFC]">{item.pl_name}</div>
                          <div className="font-mono text-[10px] text-[#64748B]">
                            {item.tic_id || item.hostname} · {item.disc_year} · {item.disc_facility.slice(0, 22)}
                          </div>
                        </td>
                        <td className={`px-3 py-3 font-mono font-medium ${dispColor}`}>{disp}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-[#E6EAF5]">
                          {item.pl_orbper.toFixed(2)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-[#E6EAF5]">
                          {item.pl_rade.toFixed(2)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-[#CBD5E1]">
                          {Math.round(item.pl_eqt)}
                        </td>
                        <td className={`px-3 py-3 font-mono ${hzColor}`}>{item.hz_label}</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">
                          <span className={ruweHigh ? 'text-[#F43F5E] font-semibold inline-flex items-center gap-1' : 'text-[#94A3B8]'}>
                            {ruweHigh && <AlertTriangle className="w-3 h-3" />}
                            {ruwe.toFixed(2)}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums font-semibold text-[#F8FAFC]">
                          {item.habitability_score}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onVetTarget(item.pl_name)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#090D16] hover:bg-[#1E293B] border border-[#1E293B] text-[11px] font-mono text-[#38BDF8] cursor-pointer"
                            >
                              Vet <ArrowUpRight className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onInspectHabitability(item.pl_name)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#090D16] hover:bg-[#1E293B] border border-[#1E293B] text-[11px] font-mono text-[#10B981] cursor-pointer"
                            >
                              <Globe className="w-3 h-3" /> 3D
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {catalog && catalog.total > 0 && (
            <div className="px-4 py-3 border-t border-[#1E293B] bg-[#090D16]/60 flex items-center justify-between text-xs font-mono text-[#94A3B8]">
              <span>
                Page {catalog.page} of {totalPages} · Showing {catalog.items.length} of {catalog.total} targets
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded bg-[#111827] border border-[#1E293B] hover:text-white disabled:opacity-40 cursor-pointer"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded bg-[#111827] border border-[#1E293B] hover:text-white disabled:opacity-40 cursor-pointer"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: High-DPI Demographics Scatter */}
      {subView === 'demographics' && (
        <div className="rounded-xl bg-[#111827] border border-[#1E293B] p-5">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#1E293B]">
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">
                Period–Radius Demographics &amp; Fulton Radius Valley
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                Canvas-accelerated scatter over {scatterItems.length} live NASA TAP &amp; TESS targets
              </p>
            </div>
          </div>
          <DemographicsCanvas items={scatterItems} onSelectPlanet={onVetTarget} />
        </div>
      )}

      {/* VIEW 3: Stage D Multi-Modal Model Card */}
      {subView === 'model_card' && (
        <div className="space-y-5">
          {/* Top Stage D Quantitative Benchmarks */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'Precision-Recall AUC',
                value: modelMetrics.pr_auc.toFixed(3),
                target: 'Benchmark > 0.92',
                accent: 'text-[#10B981]',
              },
              {
                label: 'Small-Planet Recall (< 2 R⊕)',
                value: `${(modelMetrics.small_planet_recall * 100).toFixed(1)}%`,
                target: 'Benchmark > 85%',
                accent: 'text-[#38BDF8]',
              },
              {
                label: 'Precision@50 (Triage Utility)',
                value: `${(modelMetrics.precision_at_50 * 100).toFixed(1)}%`,
                target: 'Top-50 TESS Queue',
                accent: 'text-[#F59E0B]',
              },
              {
                label: 'Expected Calibration Error',
                value: modelMetrics.ece.toFixed(3),
                target: 'Temperature-Scaled < 0.05',
                accent: 'text-[#10B981]',
              },
            ].map((m) => (
              <div key={m.label} className="rounded-xl bg-[#111827] border border-[#1E293B] p-4">
                <div className="text-[11px] font-mono uppercase tracking-wider text-[#94A3B8]">
                  {m.label}
                </div>
                <div className={`mt-2 text-2xl font-mono font-bold tabular-nums ${m.accent}`}>
                  {m.value}
                </div>
                <div className="mt-1 text-[11px] font-mono text-[#64748B]">{m.target}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Calibration Reliability Curve */}
            <div className="lg:col-span-6 rounded-xl bg-[#111827] border border-[#1E293B] p-5">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#1E293B]">
                <h2 className="text-sm font-semibold text-[#F8FAFC]">
                  Probability Calibration Reliability Curve
                </h2>
                <div className="flex items-center gap-3 text-[11px] font-mono">
                  <span className="text-[#10B981]">— Calibrated</span>
                  <span className="text-[#F43F5E]">— Raw Logits</span>
                </div>
              </div>
              <CalibrationCurveCanvas curve={modelMetrics.calibration_curve} />
              <p className="mt-3 text-xs text-[#94A3B8] leading-relaxed">
                {modelMetrics.training_summary.leakage_prevention}
              </p>
            </div>

            {/* Multi-Modal Branch & Feature Attribution */}
            <div className="lg:col-span-6 rounded-xl bg-[#111827] border border-[#1E293B] p-5">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#1E293B]">
                <h2 className="text-sm font-semibold text-[#F8FAFC]">
                  4-Branch Multi-Modal Attribution Weights
                </h2>
                <span className="font-mono text-[11px] text-[#64748B]">
                  {modelMetrics.training_summary.cv_strategy}
                </span>
              </div>

              <div className="space-y-3">
                {modelMetrics.feature_importance.map((f) => (
                  <div key={f.feature}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-[#E6EAF5] font-medium">{f.name}</span>
                      <span className="font-mono tabular-nums text-[#38BDF8]">
                        {(f.importance * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#090D16] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#38BDF8]"
                        style={{ width: `${Math.min(100, f.importance * 300)}%` }}
                      />
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">{f.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Provenance & Confusion Matrix Summary */}
          <div className="rounded-xl bg-[#111827] border border-[#1E293B] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
            <div className="space-y-1">
              <div className="font-semibold text-[#F8FAFC]">
                {modelMetrics.training_summary.model_name}
              </div>
              <div className="font-mono text-[#94A3B8]">
                {modelMetrics.training_summary.training_set} · {modelMetrics.training_summary.samples_total.toLocaleString()} TCEs · ROC-AUC {modelMetrics.roc_auc.toFixed(3)}
              </div>
            </div>
            <div className="flex items-center gap-4 font-mono tabular-nums">
              <span className="text-[#10B981]">TP {modelMetrics.confusion_matrix.true_positive}</span>
              <span className="text-[#F43F5E]">FP {modelMetrics.confusion_matrix.false_positive}</span>
              <span className="text-[#38BDF8]">TN {modelMetrics.confusion_matrix.true_negative}</span>
              <span className="text-[#F59E0B]">FN {modelMetrics.confusion_matrix.false_negative}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
