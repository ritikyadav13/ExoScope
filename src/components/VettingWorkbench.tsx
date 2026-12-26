import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  FileCode2,
  FileJson,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Sliders,
  Globe,
  Search,
  Layers,
  Crosshair,
} from 'lucide-react';
import { RefoldResult, TargetSummary, VettingAnalysisPayload } from '../types.ts';
import {
  getCsvExportUrl,
  getNotebookExportUrl,
  PipelineStageEvent,
  refoldTargetPeriod,
  runTargetVettingStream,
} from '../services/api.ts';
import {
  LightCurveCanvas,
  LocalTransitCanvas,
  OddEvenGlobalCanvas,
  PeriodogramCanvas,
  TpfCentroidCanvas,
} from './charts/ObservatoryPlots.tsx';

interface VettingWorkbenchProps {
  activeTargetId: string;
  onSelectTargetId: (id: string) => void;
  onOpenResolver: () => void;
  onInspectHabitability: (planetName: string) => void;
}

const SHOWCASE_TARGETS = [
  { id: 'TOI-700 d', label: 'TOI-700 d', sub: 'TESS HZ · 1.14 R⊕' },
  { id: 'TRAPPIST-1 e', label: 'TRAPPIST-1 e', sub: 'M8V Multi-Planet' },
  { id: 'Kepler-186 f', label: 'Kepler-186 f', sub: 'Kepler Outer HZ' },
  { id: 'Kepler-452 b', label: 'Kepler-452 b', sub: 'G2V Super-Earth' },
  { id: 'WASP-12 b', label: 'WASP-12 b', sub: 'RUWE 1.56 Alert' },
  { id: 'TOI-1051.01', label: 'TOI-1051.01', sub: 'TESS False Alarm' },
];

const PIPELINE_STEPS = [
  { id: 'fetch', label: '1. Fetch MAST' },
  { id: 'detrend', label: '2. Wotan Detrend' },
  { id: 'tls', label: '3. TLS Search' },
  { id: 'vet', label: '4. 4-Branch Vet' },
];

export const VettingWorkbench: React.FC<VettingWorkbenchProps> = ({
  activeTargetId,
  onSelectTargetId,
  onOpenResolver,
  onInspectHabitability,
}) => {
  const [payload, setPayload] = useState<VettingAnalysisPayload | null>(null);
  const [activeFold, setActiveFold] = useState<RefoldResult | null>(null);
  const [stage, setStage] = useState<PipelineStageEvent | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Diagnostic plot toggles
  const [fluxChannel, setFluxChannel] = useState<'pdcsap' | 'sap'>('pdcsap');
  const [curveView, setCurveView] = useState<'detrended' | 'raw_trend'>('raw_trend');
  const [rightSubView, setRightSubView] = useState<'odd_even' | 'global_05'>('odd_even');
  const [showGradients, setShowGradients] = useState(true);

  // Pipeline controls
  const [periodogramMode, setPeriodogramMode] = useState<'tls' | 'bls'>('tls');
  const [detrendMult, setDetrendMult] = useState<number>(3.0);
  const [refoldMs, setRefoldMs] = useState<number | null>(null);
  const [refolding, setRefolding] = useState(false);

  const cancelStreamRef = useRef<(() => void) | null>(null);

  const launchAnalysis = useCallback(
    (targetId: string, opts?: { mode?: 'tls' | 'bls'; mult?: number }) => {
      cancelStreamRef.current?.();
      setRunning(true);
      setError(null);
      setRefoldMs(null);
      setStage({ step: 'fetch', label: 'Enqueuing async pipeline...', progress: 8, detail: `Resolving ${targetId}` });

      const cancel = runTargetVettingStream(
        targetId,
        {
          periodogram_mode: opts?.mode ?? periodogramMode,
          detrend_window_mult: opts?.mult ?? detrendMult,
          lttb_budget: 2200,
        },
        {
          onStage: (ev) => setStage(ev),
          onResult: (res) => {
            setPayload(res);
            setActiveFold(res.active_fold);
            setRunning(false);
          },
          onError: (msg) => {
            setError(msg);
            setRunning(false);
          },
        }
      );
      cancelStreamRef.current = cancel;
    },
    [periodogramMode, detrendMult]
  );

  useEffect(() => {
    launchAnalysis(activeTargetId);
    return () => cancelStreamRef.current?.();
  }, [activeTargetId]);

  const handleLinkedBrushRefold = async (period: number, t0: number, durationHr: number) => {
    if (!payload) return;
    setRefolding(true);
    try {
      const res = await refoldTargetPeriod(payload.target.target_name, {
        period,
        t0,
        duration_hr: durationHr,
      });
      setActiveFold(res.fold);
      setRefoldMs(res.compute_ms);
    } catch (err: any) {
      setError(err?.message || 'Refold failed');
    } finally {
      setRefolding(false);
    }
  };

  const handleExportJson = () => {
    if (!payload) return;
    const exportData = {
      target: payload.target,
      pipeline_stats: payload.pipeline_stats,
      active_fold_summary: activeFold
        ? {
            period_days: activeFold.period,
            t0_btjd: activeFold.t0,
            depth_ppm: activeFold.depth_ppm,
            snr: activeFold.snr,
            inverted_radius_re: activeFold.inverted_radius_re,
            inverted_radius_corrected_re: activeFold.inverted_radius_corrected_re,
            inverted_teq_k: activeFold.inverted_teq_k,
            odd_even_sigma: activeFold.odd_even_sigma,
            secondary_sigma: activeFold.secondary_sigma,
          }
        : null,
      tpf_centroid: {
        offset_arcsec: payload.tpf_centroid.offset_arcsec,
        offset_sigma: payload.tpf_centroid.offset_sigma,
        on_target: payload.tpf_centroid.on_target,
      },
      vetting: payload.vetting,
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${payload.target.target_name.replace(/[^a-zA-Z0-9_-]/g, '_')}_vetting_report.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const currentPoints =
    payload == null
      ? []
      : curveView === 'detrended'
      ? payload.detrended_lttb
      : fluxChannel === 'sap'
      ? payload.sap_raw_lttb
      : payload.pdcsap_raw_lttb;

  const currentStepIdx = stage
    ? stage.step === 'complete' || stage.step === 'cache'
      ? 4
      : PIPELINE_STEPS.findIndex((s) => s.id === stage.step)
    : -1;

  const target = payload?.target;
  const vetting = payload?.vetting;
  const fold = activeFold;

  const dispositionColor =
    vetting?.disposition === 'CONFIRMED PLANET' || vetting?.disposition === 'PLANET CANDIDATE'
      ? 'text-[#10B981]'
      : vetting?.disposition === 'AMBIGUOUS / FOLLOW-UP'
      ? 'text-[#F59E0B]'
      : 'text-[#F43F5E]';

  return (
    <div className="space-y-6">
      {/* Top Target Strip & Showcase Presets */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#1E293B]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-[#94A3B8]">
            <span>{target ? target.tic_id : activeTargetId}</span>
            <span aria-hidden="true">·</span>
            <span>{target ? `${target.mission.toUpperCase()} Sectors [${target.sectors.slice(0, 4).join(', ')}]` : 'NASA MAST / TAP'}</span>
            {target && target.ra != null && target.dec != null && (
              <>
                <span aria-hidden="true">·</span>
                <span>RA {target.ra.toFixed(3)}° Dec {target.dec.toFixed(3)}°</span>
              </>
            )}
            {payload && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#38BDF8]">
                  {payload.pipeline_stats.cache_hit ? 'Cache Hit' : `${payload.pipeline_stats.compute_ms} ms`} · LTTB {payload.pipeline_stats.lttb_points.toLocaleString()}/{payload.pipeline_stats.raw_cadence_count.toLocaleString()} pts (−{payload.pipeline_stats.payload_reduction_pct}%)
                </span>
              </>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F8FAFC]">
              {target ? target.target_name : activeTargetId}
            </h1>
            {target && (
              <span className="text-sm text-[#94A3B8]">
                Host {target.hostname} · Teff <span className="font-mono text-[#E6EAF5]">{target.star_teff_k} K</span> · R* <span className="font-mono text-[#E6EAF5]">{target.star_radius_rsun} R☉</span>
              </span>
            )}
          </div>
        </div>

        {/* Pipeline Mode & Re-Run Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center bg-[#111827] border border-[#1E293B] rounded-lg p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setPeriodogramMode('tls');
                launchAnalysis(activeTargetId, { mode: 'tls' });
              }}
              className={`px-2.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
                periodogramMode === 'tls' ? 'bg-[#162033] text-[#38BDF8]' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Deep TLS
            </button>
            <button
              type="button"
              onClick={() => {
                setPeriodogramMode('bls');
                launchAnalysis(activeTargetId, { mode: 'bls' });
              }}
              className={`px-2.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
                periodogramMode === 'bls' ? 'bg-[#162033] text-[#F59E0B]' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              Fast BLS Preview
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenResolver}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#E6EAF5] bg-[#111827] hover:bg-[#162033] border border-[#1E293B] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>Switch Target</span>
          </button>

          {target && (
            <button
              type="button"
              onClick={() => onInspectHabitability(target.target_name)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#090D16] bg-[#10B981] hover:bg-[#34D399] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>3D System &amp; HZ</span>
            </button>
          )}
        </div>
      </section>

      {/* Pre-Cached Showcase & Vetting Queue Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <span className="text-xs font-mono text-[#64748B] shrink-0 mr-1">Benchmarks:</span>
        {SHOWCASE_TARGETS.map((sc) => {
          const isActive = activeTargetId.toLowerCase() === sc.id.toLowerCase();
          return (
            <button
              type="button"
              key={sc.id}
              onClick={() => onSelectTargetId(sc.id)}
              className={`px-3 py-1.5 rounded-lg border text-left transition-colors shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#162033] border-[#38BDF8]/60 text-[#F8FAFC]'
                  : 'bg-[#111827] border-[#1E293B] text-[#94A3B8] hover:text-[#F8FAFC] hover:border-[#334155]'
              }`}
            >
              <span className="text-xs font-semibold">{sc.label}</span>
              <span className="ml-2 text-[11px] font-mono text-[#64748B]">{sc.sub}</span>
            </button>
          );
        })}
      </div>

      {/* Live SSE Pipeline Progress Ribbon */}
      <div className="px-4 py-2.5 rounded-xl bg-[#111827] border border-[#1E293B] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-mono">
          {PIPELINE_STEPS.map((step, idx) => {
            const done = currentStepIdx > idx || (!running && payload != null);
            const active = running && currentStepIdx === idx;
            return (
              <div key={step.id} className="flex items-center gap-1.5">
                <span
                  className={
                    done
                      ? 'text-[#10B981]'
                      : active
                      ? 'text-[#38BDF8]'
                      : 'text-[#475569]'
                  }
                >
                  {done ? '✓' : active ? '▸' : '○'}
                </span>
                <span className={done || active ? 'text-[#E6EAF5]' : 'text-[#64748B]'}>
                  {step.label}
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-[#94A3B8]">
          <label className="flex items-center gap-2">
            <span>Wotan Window:</span>
            <select
              aria-label="Wotan detrending window multiplier"
              value={detrendMult}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setDetrendMult(v);
                launchAnalysis(activeTargetId, { mult: v });
              }}
              className="bg-[#090D16] border border-[#1E293B] rounded px-2 py-0.5 text-[#E6EAF5] text-xs cursor-pointer"
            >
              <option value={2.0}>2.0× dur</option>
              <option value={3.0}>3.0× dur (Optimal)</option>
              <option value={4.5}>4.5× dur</option>
            </select>
          </label>
          <span className="text-[11px] text-[#64748B] truncate max-w-xs">
            {running ? stage?.detail : payload ? `Clipped +3σ: ${payload.pipeline_stats.clipped_outliers_up} flares · −10σ: ${payload.pipeline_stats.clipped_outliers_down}` : ''}
          </span>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-[#111827] border border-[#F43F5E]/60 text-xs text-[#FDA4AF] flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => launchAnalysis(activeTargetId)}
            className="px-3 py-1 rounded bg-[#F43F5E]/20 text-[#FDA4AF] hover:bg-[#F43F5E]/30 font-medium cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Split-Pane Vetting Workbench Grid */}
      {payload && fold && vetting && target && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT 8 COLS: Synchronized Photometric & Periodogram Viewports */}
          <div className="xl:col-span-8 space-y-5">
            {/* PANE 1: Multi-Sector Light Curve (Raw vs Detrended, PDCSAP vs SAP) */}
            <section className="p-4 sm:p-5 rounded-xl bg-[#111827] border border-[#1E293B] space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#F8FAFC]">
                    Multi-Sector Photometry &amp; Wotan Biweight Detrending
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Observed flux (cyan), Tukey&apos;s biweight trend (amber), and predicted transit epochs (amber ticks)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {/* SAP vs PDCSAP Diagnostic Toggle */}
                  <div className="flex items-center bg-[#090D16] border border-[#1E293B] rounded-lg p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setFluxChannel('pdcsap');
                        setCurveView('raw_trend');
                      }}
                      className={`px-2.5 py-1 rounded-md font-mono text-[11px] cursor-pointer ${
                        fluxChannel === 'pdcsap' && curveView === 'raw_trend'
                          ? 'bg-[#162033] text-[#38BDF8]'
                          : 'text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      PDCSAP + Trend
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFluxChannel('sap');
                        setCurveView('raw_trend');
                      }}
                      className={`px-2.5 py-1 rounded-md font-mono text-[11px] cursor-pointer ${
                        fluxChannel === 'sap' && curveView === 'raw_trend'
                          ? 'bg-[#162033] text-[#F59E0B]'
                          : 'text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      SAP_FLUX (Raw)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurveView('detrended')}
                      className={`px-2.5 py-1 rounded-md font-mono text-[11px] cursor-pointer ${
                        curveView === 'detrended'
                          ? 'bg-[#162033] text-[#10B981]'
                          : 'text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      Detrended
                    </button>
                  </div>
                </div>
              </div>

              <LightCurveCanvas
                points={currentPoints}
                trendPoints={curveView === 'raw_trend' && fluxChannel === 'pdcsap' ? payload.wotan_trend_lttb : undefined}
                transitEpochs={payload.transit_epochs}
                showTrend={curveView === 'raw_trend' && fluxChannel === 'pdcsap'}
                fluxLabel={curveView === 'detrended' ? 'Wotan Detrended PDCSAP' : fluxChannel === 'sap' ? 'SAP_FLUX (Systematics Retained)' : 'PDCSAP_FLUX + Wotan Trend'}
              />
            </section>

            {/* PANE 2: TLS / BLS Periodogram with Linked Brushing Discovery Loop */}
            <section className="p-4 sm:p-5 rounded-xl bg-[#111827] border border-[#1E293B] space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#F8FAFC]">
                    {payload.pipeline_stats.periodogram_mode === 'tls'
                      ? 'Transit Least Squares (TLS) Periodogram — Linked Brushing'
                      : 'Box Least Squares (BLS) Fast Preview — Linked Brushing'}
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Click any primary or secondary peak to immediately refold the local transit &amp; odd/even views
                  </p>
                </div>

                <div className="text-xs font-mono text-[#F59E0B]">
                  {refolding
                    ? 'Refolding...'
                    : `Active Fold: P = ${fold.period.toFixed(4)} d${refoldMs != null ? ` (${refoldMs} ms)` : ''}`}
                </div>
              </div>

              <PeriodogramCanvas
                spectrum={payload.periodogram}
                peaks={payload.periodogram_peaks}
                activePeriod={fold.period}
                mode={payload.pipeline_stats.periodogram_mode}
                onSelectPeriod={handleLinkedBrushRefold}
              />

              {/* Direct Peak Buttons for Accessible & Precision Multi-Planet Brushing */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {payload.periodogram_peaks.map((pk) => {
                  const isActive = Math.abs(pk.period - fold.period) / Math.max(0.1, fold.period) < 0.03;
                  return (
                    <button
                      type="button"
                      key={pk.rank}
                      onClick={() => handleLinkedBrushRefold(pk.period, pk.t0, pk.duration_hr)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-mono transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#162033] border-[#F59E0B] text-[#F59E0B]'
                          : 'bg-[#090D16] border-[#1E293B] text-[#CBD5E1] hover:border-[#38BDF8]'
                      }`}
                    >
                      <span>P{pk.rank}: {pk.period.toFixed(3)} d</span>
                      <span className="ml-2 text-[#94A3B8]">SDE {pk.sde.toFixed(1)}</span>
                      <span className="ml-2 text-[11px] font-sans text-[#64748B]">{pk.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* PANE 3 & 4: Bottom Split — Local Mandel-Agol Fit + Residuals | Odd/Even & Phase 0.5 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Bottom-Left: Local Transit + Mandel-Agol Fit + Residuals */}
              <section className="p-4 sm:p-5 rounded-xl bg-[#111827] border border-[#1E293B] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-[#F8FAFC]">
                      Local Transit &amp; Mandel-Agol Fit
                    </h2>
                    <p className="text-xs font-mono text-[#94A3B8]">
                      u₁={fold.u1} · u₂={fold.u2} · b={fold.impact_b} · U-shape {(fold.shape_u_vs_v * 100).toFixed(0)}%
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowGradients(!showGradients)}
                    className={`px-2 py-1 rounded text-[11px] font-mono border cursor-pointer ${
                      showGradients
                        ? 'bg-[#162033] border-[#10B981]/50 text-[#10B981]'
                        : 'bg-[#090D16] border-[#1E293B] text-[#94A3B8]'
                    }`}
                  >
                    1D IG {showGradients ? 'On' : 'Off'}
                  </button>
                </div>

                <LocalTransitCanvas
                  localBins={fold.local_view}
                  periodDays={fold.period}
                  showGradients={showGradients}
                />

                {/* Stage C Physical Parameter Inversion Summary */}
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-2 border-t border-[#1E293B] text-xs font-mono">
                  <div className="flex justify-between">
                    <span className="text-[#94A3B8] font-sans">Depth / SNR</span>
                    <span className="text-[#38BDF8]">{fold.depth_ppm.toLocaleString()} ppm · {fold.snr.toFixed(1)}σ</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#94A3B8] font-sans">Rp (Dilution-Corr)</span>
                    <span className="text-[#F8FAFC]">{fold.inverted_radius_corrected_re.toFixed(2)} R⊕</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#94A3B8] font-sans">Teq (AB=0.30)</span>
                    <span className="text-[#F59E0B]">{fold.inverted_teq_k} K</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#94A3B8] font-sans">Insolation</span>
                    <span className="text-[#E6EAF5]">{fold.inverted_insol.toFixed(2)} S⊕</span>
                  </div>
                </div>
              </section>

              {/* Bottom-Right: Odd/Even Split & Phase 0.5 Secondary Check */}
              <section className="p-4 sm:p-5 rounded-xl bg-[#111827] border border-[#1E293B] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-[#F8FAFC]">
                      {rightSubView === 'odd_even' ? 'Odd vs. Even Split Parity' : 'Global Phase 0.5 Secondary'}
                    </h2>
                    <p className="text-xs font-mono text-[#94A3B8]">
                      {rightSubView === 'odd_even'
                        ? `Δδ = ${fold.odd_even_sigma.toFixed(2)}σ · Odd ${fold.odd_depth_ppm} / Even ${fold.even_depth_ppm} ppm`
                        : `Phase 0.5 dip = ${fold.secondary_depth_ppm} ppm (${fold.secondary_sigma.toFixed(2)}σ)`}
                    </p>
                  </div>

                  <div className="flex items-center bg-[#090D16] border border-[#1E293B] rounded-lg p-0.5 text-[11px] font-mono">
                    <button
                      type="button"
                      onClick={() => setRightSubView('odd_even')}
                      className={`px-2 py-1 rounded cursor-pointer ${
                        rightSubView === 'odd_even' ? 'bg-[#162033] text-[#38BDF8]' : 'text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      Odd/Even
                    </button>
                    <button
                      type="button"
                      onClick={() => setRightSubView('global_05')}
                      className={`px-2 py-1 rounded cursor-pointer ${
                        rightSubView === 'global_05' ? 'bg-[#162033] text-[#F43F5E]' : 'text-[#94A3B8] hover:text-white'
                      }`}
                    >
                      Phase 0.5
                    </button>
                  </div>
                </div>

                <OddEvenGlobalCanvas
                  mode={rightSubView}
                  oddBins={fold.odd_view}
                  evenBins={fold.even_view}
                  globalBins={fold.global_view}
                />

                <div className="flex items-center justify-between pt-2 border-t border-[#1E293B] text-xs font-mono">
                  <span className={fold.odd_even_sigma < 2.5 ? 'text-[#10B981]' : 'text-[#F43F5E]'}>
                    {fold.odd_even_sigma < 2.5 ? '● Odd/Even Consistent' : '▲ Binary Depth Mismatch'}
                  </span>
                  <span className={fold.secondary_sigma < 3.0 ? 'text-[#10B981]' : 'text-[#F43F5E]'}>
                    {fold.secondary_sigma < 3.0 ? '● No Phase 0.5 Eclipse' : '▲ Luminous Companion'}
                  </span>
                </div>
              </section>
            </div>
          </div>

          {/* RIGHT 4 COLS: Explainable Disposition Card, TPF Centroid, SHAP Drivers & Exports */}
          <aside className="xl:col-span-4 space-y-5">
            {/* Explainable Disposition Card */}
            <section className="p-5 rounded-xl bg-[#111827] border border-[#1E293B] space-y-4">
              <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
                <span className="text-xs font-mono text-[#94A3B8]">Explainable Disposition</span>
                <span className="text-xs font-mono text-[#64748B]">ECE {vetting.ece_calibrated.toFixed(3)}</span>
              </div>

              <div>
                <div className={`text-sm font-bold tracking-wide ${dispositionColor}`}>
                  {vetting.disposition}
                </div>
                <div className="mt-1 flex items-baseline gap-2 font-mono">
                  <span className="text-3xl font-bold text-[#F8FAFC] tabular-nums">
                    {(vetting.calibrated_probability * 100).toFixed(1)}%
                  </span>
                  <span className="text-sm text-[#94A3B8]">
                    ± {(vetting.uncertainty_1sigma * 100).toFixed(1)}%
                  </span>
                  <span className="text-xs text-[#64748B]">P(planet)</span>
                </div>
                <p className="mt-2.5 text-xs text-[#CBD5E1] leading-relaxed">
                  {vetting.astrophysical_summary}
                </p>
              </div>

              {/* Gaia DR3 RUWE & Crowding Diagnostic Alerts */}
              <div className="space-y-2 pt-3 border-t border-[#1E293B] text-xs">
                <div className="flex items-center justify-between font-mono">
                  <span className="text-[#94A3B8]">Gaia DR3 RUWE</span>
                  <span className={target.gaia_ruwe_alert ? 'text-[#F43F5E] font-semibold' : 'text-[#10B981]'}>
                    {target.gaia_ruwe.toFixed(2)} {target.gaia_ruwe_alert ? '(> 1.40 Binary Risk)' : '(Single Star)'}
                  </span>
                </div>
                <div className="flex items-center justify-between font-mono">
                  <span className="text-[#94A3B8]">Aperture Crowding</span>
                  <span className={target.crowding_alert ? 'text-[#F59E0B] font-semibold' : 'text-[#10B981]'}>
                    {(target.crowding_metric * 100).toFixed(0)}% CROWDSAP
                  </span>
                </div>
                {vetting.ruwe_warning && (
                  <div className="p-2.5 rounded-lg bg-[#090D16] border border-[#F43F5E]/40 text-[11px] text-[#FDA4AF] leading-relaxed flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-[#F43F5E] shrink-0 mt-0.5" />
                    <span>{vetting.ruwe_warning}</span>
                  </div>
                )}
                {vetting.crowding_warning && (
                  <div className="p-2.5 rounded-lg bg-[#090D16] border border-[#F59E0B]/40 text-[11px] text-[#FDE68A] leading-relaxed flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                    <span>{vetting.crowding_warning}</span>
                  </div>
                )}
              </div>

              {/* 4 Multi-Modal Diagnostic Branch Scores */}
              <div className="space-y-2.5 pt-3 border-t border-[#1E293B]">
                <div className="text-xs font-mono text-[#94A3B8]">4-Branch Multi-Modal Consensus</div>
                {[
                  { label: 'Global Phase (201-bin)', score: vetting.branches.global_phase_score },
                  { label: 'Local Ingress (61-bin)', score: vetting.branches.local_transit_score },
                  { label: 'Odd-Even Parity Split', score: vetting.branches.odd_even_score },
                  { label: 'Stellar & TPF Centroid', score: vetting.branches.stellar_centroid_score },
                ].map((b) => (
                  <div key={b.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[#CBD5E1]">{b.label}</span>
                      <span className="font-mono text-[#F8FAFC]">{(b.score * 100).toFixed(0)}%</span>
                    </div>
                    <div className="h-1.5 bg-[#090D16] rounded-full overflow-hidden">
                      <div
                        style={{ width: `${Math.round(b.score * 100)}%` }}
                        className={`h-full rounded-full ${
                          b.score >= 0.75 ? 'bg-[#10B981]' : b.score >= 0.45 ? 'bg-[#F59E0B]' : 'bg-[#F43F5E]'
                        }`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* TPF 7x7 Difference-Image Centroid Card */}
            <section className="p-5 rounded-xl bg-[#111827] border border-[#1E293B] space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-mono text-[#94A3B8]">TPF Difference Image (21″/px)</h2>
                <span className={`text-xs font-mono font-semibold ${payload.tpf_centroid.on_target ? 'text-[#10B981]' : 'text-[#F43F5E]'}`}>
                  {payload.tpf_centroid.on_target ? '● On-Target' : '▲ Off-Target Blend'}
                </span>
              </div>
              <div className="flex items-center gap-4">
                <TpfCentroidCanvas tpf={payload.tpf_centroid} />
                <div className="space-y-1.5 text-xs">
                  <div className="font-mono text-[#F8FAFC]">
                    Offset: {payload.tpf_centroid.offset_arcsec.toFixed(2)}″ ({payload.tpf_centroid.offset_sigma.toFixed(1)}σ)
                  </div>
                  <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                    In-transit minus out-of-transit flux map. White crosshair marks catalog star; ring marks measured dimming centroid.
                  </p>
                </div>
              </div>
            </section>

            {/* SHAP Explainability Drivers */}
            <section className="p-5 rounded-xl bg-[#111827] border border-[#1E293B] space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-mono text-[#94A3B8]">SHAP Physical Drivers</h2>
                <span className="text-[11px] font-mono text-[#64748B]">− False Positive / + Planet</span>
              </div>
              <div className="space-y-2.5">
                {vetting.shap_drivers.slice(0, 5).map((f) => {
                  const pos = f.impact >= 0;
                  const pct = Math.min(100, Math.abs(f.impact) * 200);
                  return (
                    <div key={f.feature} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#E6EAF5] truncate pr-2">{f.name}</span>
                        <span className={`font-mono shrink-0 ${pos ? 'text-[#10B981]' : 'text-[#F43F5E]'}`}>
                          {pos ? '+' : ''}{f.impact.toFixed(2)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-0.5 h-1.5 bg-[#090D16] rounded overflow-hidden">
                        <div className="flex justify-end">
                          {!pos && <div style={{ width: `${pct}%` }} className="h-full bg-[#F43F5E]" />}
                        </div>
                        <div className="flex justify-start">
                          {pos && <div style={{ width: `${pct}%` }} className="h-full bg-[#10B981]" />}
                        </div>
                      </div>
                      <div className="text-[11px] text-[#94A3B8] leading-snug">{f.description}</div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Module 5: Reproducible Research Export */}
            <section className="p-5 rounded-xl bg-[#111827] border border-[#1E293B] space-y-3">
              <div className="text-xs font-mono text-[#94A3B8]">Reproducible Research Export</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <a
                  href={getCsvExportUrl(target.target_name)}
                  download
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#090D16] hover:bg-[#162033] border border-[#1E293B] text-xs font-medium text-[#E6EAF5] transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>LC CSV</span>
                </a>
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#090D16] hover:bg-[#162033] border border-[#1E293B] text-xs font-medium text-[#E6EAF5] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5 text-[#F59E0B]" />
                  <span>Vet JSON</span>
                </button>
                <a
                  href={getNotebookExportUrl(
                    target.target_name,
                    fold.period,
                    payload.pipeline_stats.detrend_window_days
                  )}
                  download
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#090D16] hover:bg-[#162033] border border-[#1E293B] text-xs font-medium text-[#E6EAF5] transition-colors whitespace-nowrap"
                >
                  <FileCode2 className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>.ipynb</span>
                </a>
              </div>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
};
