/**
 * View B: Full-Screen Obsidian Observatory Vetting Workbench (`WorkbenchView`)
 *
 * Architecture:
 * - Target Identity Strip (Star Name, TIC ID, Mission/Sectors, RA/Dec in JetBrains Mono,
 *   Gaia DR3 RUWE Status Pill, Simulated Telemetry indicator, Showcase Quick-Switchers)
 * - Compact Horizontal Live SSE Pipeline Stepper (MAST Fetch -> Wotan Detrend -> TLS Search -> 4-Branch ONNX Vetting -> Mandel-Agol Fit)
 * - Resizable Split-Pane Diagnostic Canvas:
 *    - Top Wide Panel: Multi-Sector Photometry (PDCSAP / SAP / Wotan Detrended) + transit ticks + interactive range slider
 *    - Middle Panel: TLS / BLS Periodogram with Linked Brushing (click ANY peak -> live refold in <10 ms via Zustand)
 *    - Bottom-Left Panel: Local Transit Zoom (±2x duration) + Mandel-Agol fit + 1D Integrated Gradients + O - C Residuals
 *    - Bottom-Right Panel: 3-Tab False-Positive Diagnostic Card (Odd vs. Even, Secondary Eclipse Phase 0.5, TPF Centroid Heatmap)
 * - Collapsible Right-Hand Explainable Vetting & 3D Orrery Inspector Rail:
 *    - Circular precision confidence gauge (calibrated_probability ± uncertainty) + verdict + SHAP Physical Attribution Bars
 *    - 2x3 Physical & Habitability Telemetry Grid (Rp, Teq, Insolation, Transit Depth, Impact b, SNR)
 *    - Compact Interactive 3D System & Kopparapu HZ Viewer (Transit Edge-On, Top-Down HZ, Scale vs. Earth) + Expand Fullscreen
 *    - Reproducible Research Export Bar (.csv, .json, .ipynb)
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  Globe,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  Search,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import {
  LightCurveCanvas,
  LocalTransitCanvas,
  OddEvenGlobalCanvas,
  PeriodogramCanvas,
  TpfCentroidCanvas,
} from '../charts/ObservatoryPlots.tsx';
import { Orrery3DViewer } from '../three/Orrery3DViewer.tsx';
import { SpotlightCard } from './SpotlightCard.tsx';
import { WaveformSkeleton } from './WaveformSkeleton.tsx';
import { useWorkbenchStore } from '../../store/useWorkbenchStore.ts';
import {
  refoldTargetV2,
  SsePipelineStage,
  streamTargetAnalysisV2,
  triggerCsvDownload,
  triggerNotebookDownload,
  triggerVettingJsonDownload,
} from '../../services/exoscopeApi.ts';
import { SHOWCASE_SYSTEMS } from '../../data/showcaseSystems.ts';
import { computeKopparapuBounds } from '../../ml/habitability.ts';

interface WorkbenchViewProps {
  onOpenResolver: () => void;
  onInspectHabitability: (planetName: string) => void;
}

const PIPELINE_STEPS = [
  { id: 'fetch', label: 'MAST Fetch' },
  { id: 'detrend', label: 'Wotan Detrend' },
  { id: 'tls', label: 'TLS Search' },
  { id: 'vet', label: '4-Branch ONNX' },
  { id: 'fit', label: 'Mandel-Agol Fit' },
];

function stepIndexFromStage(step?: string): number {
  if (!step) return -1;
  if (step === 'fetch') return 0;
  if (step === 'detrend') return 1;
  if (step === 'tls' || step === 'bls') return 2;
  if (step === 'vet') return 3;
  if (step === 'fit' || step === 'complete') return 4;
  return 0;
}

/** Precision Circular Confidence Gauge */
const ConfidenceGauge: React.FC<{
  probability: number;
  uncertainty: number;
  verdict: string;
}> = ({ probability, uncertainty, verdict }) => {
  const pct = Math.round(probability * 1000) / 10;
  const uncPct = Math.round(uncertainty * 1000) / 10;
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.max(0.02, Math.min(1, probability)));

  const isFp = verdict.includes('FALSE POSITIVE');
  const isConfirmed = verdict.includes('CONFIRMED') || verdict.includes('CANDIDATE');
  const strokeColor = isFp ? '#F43F5E' : probability >= 0.72 ? '#10B981' : '#F59E0B';

  return (
    <div className="flex items-center gap-4">
      <div className="relative w-24 h-24 shrink-0">
        <svg viewBox="0 0 96 96" className="w-full h-full -rotate-90">
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke="rgba(148, 163, 184, 0.14)"
            strokeWidth="6"
          />
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: 'stroke-dashoffset 450ms ease' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-lg font-bold text-[#F8FAFC] tabular-nums leading-none">
            {pct.toFixed(1)}%
          </span>
          <span className="font-mono text-[10px] text-[#94A3B8] tabular-nums mt-0.5">
            ±{uncPct.toFixed(1)}%
          </span>
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#64748B]">
          Calibrated Disposition
        </div>
        <div
          className={`mt-1 text-base font-bold leading-snug tracking-tight ${
            isFp ? 'text-[#F43F5E]' : isConfirmed ? 'text-[#10B981]' : 'text-[#F59E0B]'
          }`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {verdict}
        </div>
        <div className="mt-1.5 text-[11px] font-mono text-[#94A3B8] tabular-nums">
          4-Branch Fusion · ECE &lt; 0.035
        </div>
      </div>
    </div>
  );
};

export const WorkbenchView: React.FC<WorkbenchViewProps> = ({
  onOpenResolver,
  onInspectHabitability,
}) => {
  const {
    activeTargetId,
    setActiveTargetId,
    fluxMode,
    setFluxMode,
    periodogramMode,
    setPeriodogramMode,
    detrendWindowMult,
    setDetrendWindowMult,
    diagnosticTab,
    setDiagnosticTab,
    payload,
    setPayload,
    activeFold,
    setActiveFold,
    refoldMs,
    refolding,
    setRefolding,
    inspectorCollapsed,
    setInspectorCollapsed,
    setOrreryFullscreen,
    orreryPreset,
    setOrreryPreset,
    telemetryMode,
    setTelemetryMode,
  } = useWorkbenchStore();

  const [streaming, setStreaming] = useState(false);
  const [stage, setStage] = useState<SsePipelineStage | null>(null);
  const [stageTimes, setStageTimes] = useState<Record<string, number>>({});
  const [showGradients, setShowGradients] = useState(true);
  const [inspectorWidth, setInspectorWidth] = useState(395);

  const draggingSplitRef = useRef(false);

  // Desktop split-pane horizontal drag resizer
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!draggingSplitRef.current) return;
      const nextWidth = Math.max(330, Math.min(500, window.innerWidth - e.clientX - 24));
      setInspectorWidth(nextWidth);
    };
    const onMouseUp = () => {
      draggingSplitRef.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  // Stream async pipeline on target or parameter change
  useEffect(() => {
    setStreaming(true);
    setStageTimes({});
    setStage({
      step: 'fetch',
      label: 'MAST Fetch',
      progress: 12,
      detail: `Dispatching async pipeline for ${activeTargetId}...`,
      elapsed_ms: 0,
    });

    const cancel = streamTargetAnalysisV2(
      activeTargetId,
      {
        detrend_window_mult: detrendWindowMult,
        periodogram_mode: periodogramMode,
        lttb_budget: 2200,
      },
      {
        onStage: (st) => {
          setStage(st);
          if (st.elapsed_ms != null) {
            setStageTimes((prev) => ({ ...prev, [st.step]: st.elapsed_ms! }));
          }
        },
        onResult: (res, mode) => {
          setPayload(res);
          setTelemetryMode(mode);
          setStreaming(false);
        },
        onError: () => {
          setStreaming(false);
        },
      }
    );

    return () => cancel();
  }, [activeTargetId, detrendWindowMult, periodogramMode, setPayload, setTelemetryMode]);

  // Linked Brushing: Clicking ANY peak in the TLS/BLS periodogram re-folds bottom charts live!
  const handleSelectPeriodPeak = async (period: number, t0: number, durationHr: number) => {
    if (!payload) return;
    setRefolding(true);
    try {
      const res = await refoldTargetV2(
        payload.target.target_name,
        { period, t0, duration_hr: durationHr },
        telemetryMode
      );
      setActiveFold(res.fold, res.compute_ms);
    } finally {
      setRefolding(false);
    }
  };

  // Kopparapu HZ bounds for compact 3D Orrery
  const hzBounds = useMemo(() => {
    if (!payload) return undefined;
    const t = payload.target;
    const lum = Math.pow(t.star_radius_rsun, 2) * Math.pow(t.star_teff_k / 5778, 4);
    return computeKopparapuBounds(t.star_teff_k, lum);
  }, [payload]);

  const semiMajorAxisAu = useMemo(() => {
    if (!payload || !activeFold) return 0.16;
    const pYr = activeFold.period / 365.25;
    return Math.cbrt(Math.max(0.05, payload.target.star_mass_msun) * pYr * pYr);
  }, [payload, activeFold]);

  const currentStepIdx = streaming ? stepIndexFromStage(stage?.step) : payload ? 4 : -1;
  const maxShapAbs = useMemo(() => {
    if (!payload) return 1;
    return Math.max(0.15, ...payload.vetting.shap_drivers.map((s) => Math.abs(s.impact)));
  }, [payload]);

  // Choose photometry channel to display
  const activePhotometry = useMemo(() => {
    if (!payload) return { points: [], trend: undefined, showTrend: false, label: '' };
    if (fluxMode === 'sap') {
      return {
        points: payload.sap_raw_lttb,
        trend: undefined,
        showTrend: false,
        label: 'Raw SAP_FLUX (Uncorrected drift & Earthlight)',
      };
    }
    if (fluxMode === 'detrended') {
      return {
        points: payload.detrended_lttb,
        trend: undefined,
        showTrend: false,
        label: `Wotan Biweight Detrended (${detrendWindowMult.toFixed(1)}× duration · +3σ/−10σ clip)`,
      };
    }
    return {
      points: payload.pdcsap_raw_lttb,
      trend: payload.wotan_trend_lttb,
      showTrend: true,
      label: 'PDCSAP_FLUX + Wotan Tukey Biweight Trend',
    };
  }, [payload, fluxMode, detrendWindowMult]);

  // Compute transit epochs dynamically for currently folded period/t0
  const activeTransitEpochs = useMemo(() => {
    if (!payload) return [];
    if (!activeFold) return payload.transit_epochs;
    const pts = payload.detrended_lttb;
    if (pts.length < 2) return payload.transit_epochs;
    const tMin = pts[0].t;
    const tMax = pts[pts.length - 1].t;
    const p = Math.max(0.15, activeFold.period);
    const epochs: number[] = [];
    const nStart = Math.ceil((tMin - activeFold.t0) / p);
    for (let n = nStart; n < nStart + 120; n++) {
      const ep = activeFold.t0 + n * p;
      if (ep > tMax) break;
      if (ep >= tMin) epochs.push(ep);
    }
    return epochs;
  }, [payload, activeFold]);

  const target = payload?.target;
  const isRuweAlert = Boolean(target?.gaia_ruwe_alert || (target && target.gaia_ruwe >= 1.4));

  return (
    <div className="space-y-4">
      {/* =====================================================================
          1. TARGET IDENTITY STRIP + QUICK SHOWCASE LAUNCHERS
         ===================================================================== */}
      <SpotlightCard className="p-4" interactive={false}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1
                className="text-xl sm:text-2xl font-bold text-[#F8FAFC] tracking-[-0.03em] truncate"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {target ? target.target_name : activeTargetId}
              </h1>

              {target && (
                <>
                  <span className="font-mono text-xs text-[#38BDF8] bg-[#38BDF8]/10 border border-[#38BDF8]/25 px-2 py-0.5 rounded tabular-nums">
                    {target.tic_id}
                  </span>
                  <span className="font-mono text-[11px] text-[#94A3B8] bg-[#060911] border border-[rgba(148,163,184,0.14)] px-2 py-0.5 rounded uppercase">
                    {target.mission === 'kepler'
                      ? `Kepler Q${target.sectors[0]}–Q${target.sectors[target.sectors.length - 1]}`
                      : `TESS Sector ${target.sectors[0]}–${target.sectors[target.sectors.length - 1]}`}
                  </span>
                  {/* Gaia DR3 RUWE Status Indicator */}
                  <span
                    className={`inline-flex items-center gap-1.5 font-mono text-[11px] px-2 py-0.5 rounded border tabular-nums ${
                      isRuweAlert
                        ? 'bg-[#F43F5E]/15 text-[#F43F5E] border-[#F43F5E]/40 animate-pulse'
                        : 'bg-[#10B981]/10 text-[#10B981] border-[#10B981]/30'
                    }`}
                  >
                    {isRuweAlert ? (
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                    )}
                    Gaia RUWE {target.gaia_ruwe.toFixed(2)}
                    {isRuweAlert ? ' · Binary Dilution Risk' : ' · Single Star'}
                  </span>
                </>
              )}

              {telemetryMode === 'simulated' && (
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#F59E0B] bg-[#F59E0B]/10 border border-[#F59E0B]/30 px-2 py-0.5 rounded">
                  <WifiOff className="w-3 h-3" />
                  Simulated Telemetry Mode
                </span>
              )}
            </div>

            {target && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-[#94A3B8] tabular-nums">
                <span>Host: <strong className="text-[#F8FAFC] font-medium">{target.hostname}</strong></span>
                {target.ra != null && target.dec != null && (
                  <span>RA {target.ra.toFixed(4)}° · Dec {target.dec.toFixed(4)}°</span>
                )}
                <span>Teff {target.star_teff_k} K · R* {target.star_radius_rsun.toFixed(2)} R☉</span>
                <span>Crowding {(target.crowding_metric * 100).toFixed(0)}%</span>
              </div>
            )}
          </div>

          {/* Showcase Switchers + Command Palette + Inspector Collapse */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {SHOWCASE_SYSTEMS.map((sys) => {
                const isActive = activeTargetId.toLowerCase() === sys.target_name.toLowerCase() || activeTargetId === sys.tic_id;
                const isEb = sys.disposition === 'FP';
                const shortLabel = isEb ? 'Grazing EB' : sys.target_name;
                return (
                  <button
                    key={sys.tic_id}
                    type="button"
                    onClick={() => setActiveTargetId(sys.target_name)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-mono transition-colors cursor-pointer border ${
                      isActive
                        ? isEb
                          ? 'bg-[#F43F5E]/15 text-[#F43F5E] border-[#F43F5E]/45 font-semibold'
                          : 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/45 font-semibold'
                        : 'bg-[#060911] text-[#94A3B8] border-[rgba(148,163,184,0.14)] hover:text-[#F8FAFC] hover:border-[rgba(56,189,248,0.4)]'
                    }`}
                  >
                    {shortLabel}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onOpenResolver}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-mono text-[#F8FAFC] bg-[#060911] border border-[rgba(148,163,184,0.2)] hover:border-[#38BDF8]/50 transition-colors cursor-pointer"
              aria-label="Open Command Palette Target Search"
            >
              <Search className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span className="hidden sm:inline">⌘K</span>
            </button>

            <button
              type="button"
              onClick={() => setInspectorCollapsed(!inspectorCollapsed)}
              aria-label={inspectorCollapsed ? 'Expand Vetting Inspector Rail' : 'Collapse Vetting Inspector Rail'}
              className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-mono text-[#94A3B8] hover:text-[#F8FAFC] bg-[#060911] border border-[rgba(148,163,184,0.14)] hover:border-[#38BDF8]/40 transition-colors cursor-pointer"
            >
              {inspectorCollapsed ? (
                <>
                  <PanelRightOpen className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>Inspector</span>
                </>
              ) : (
                <PanelRightClose className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* ===================================================================
            2. COMPACT HORIZONTAL LIVE SSE PIPELINE STEPPER
           =================================================================== */}
        <div className="mt-3.5 pt-3 border-t border-[rgba(148,163,184,0.12)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <ol className="flex flex-wrap items-center gap-1.5 sm:gap-2" aria-label="Live SSE pipeline telemetry stages">
            {PIPELINE_STEPS.map((st, idx) => {
              const isDone = !streaming && payload != null ? true : idx < currentStepIdx;
              const isRunning = streaming && idx === currentStepIdx;
              const ms = stageTimes[st.id];
              return (
                <li key={st.id} className="flex items-center gap-1.5">
                  <div
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono tabular-nums border ${
                      isRunning
                        ? 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/40'
                        : isDone
                          ? 'bg-[#10B981]/10 text-[#10B981] border-[#10B981]/25'
                          : 'bg-[#060911] text-[#64748B] border-[rgba(148,163,184,0.12)]'
                    }`}
                  >
                    {isRunning ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : isDone ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : (
                      <span className="w-1.5 h-1.5 rounded-full bg-[#64748B]" />
                    )}
                    <span>{st.label}</span>
                    {ms != null && <span className="text-[10px] opacity-75">{ms}ms</span>}
                  </div>
                  {idx < PIPELINE_STEPS.length - 1 && (
                    <span aria-hidden="true" className="text-[#64748B] text-[10px] font-mono">
                      →
                    </span>
                  )}
                </li>
              );
            })}
          </ol>

          {/* Compact Pipeline Compute Controls */}
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#94A3B8] tabular-nums">
            <label className="inline-flex items-center gap-1.5">
              <span className="text-[#64748B]">Wotan:</span>
              <select
                value={detrendWindowMult}
                onChange={(e) => setDetrendWindowMult(Number(e.target.value))}
                aria-label="Wotan biweight window multiplier"
                className="bg-[#060911] border border-[rgba(148,163,184,0.18)] rounded px-1.5 py-0.5 text-[#F8FAFC] focus:outline-none focus:border-[#38BDF8]"
              >
                <option value={2.5}>2.5× dur</option>
                <option value={3.0}>3.0× dur</option>
                <option value={4.0}>4.0× dur</option>
              </select>
            </label>

            <div className="inline-flex rounded border border-[rgba(148,163,184,0.16)] bg-[#060911] p-0.5">
              <button
                type="button"
                onClick={() => setPeriodogramMode('tls')}
                className={`px-2 py-0.5 rounded-sm transition-colors cursor-pointer ${
                  periodogramMode === 'tls' ? 'bg-[#38BDF8]/20 text-[#38BDF8]' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Deep TLS
              </button>
              <button
                type="button"
                onClick={() => setPeriodogramMode('bls')}
                className={`px-2 py-0.5 rounded-sm transition-colors cursor-pointer ${
                  periodogramMode === 'bls' ? 'bg-[#F59E0B]/20 text-[#F59E0B]' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                Fast BLS
              </button>
            </div>

            {payload && (
              <span className="hidden sm:inline text-[#64748B]">
                {payload.pipeline_stats.lttb_points.toLocaleString()} / {payload.pipeline_stats.raw_cadence_count.toLocaleString()} pts ({payload.pipeline_stats.compute_ms} ms)
              </span>
            )}
          </div>
        </div>
      </SpotlightCard>

      {/* =====================================================================
          3. RESIZABLE SPLIT-PANE DIAGNOSTIC CANVAS + COLLAPSIBLE INSPECTOR RAIL
         ===================================================================== */}
      <div className="flex flex-col xl:flex-row gap-4 items-start">
        {/* LEFT: MAIN DIAGNOSTIC CANVAS */}
        <div className="flex-1 min-w-0 w-full space-y-4">
          {/* PANEL 1: Multi-Sector Photometry */}
          <SpotlightCard reticles className="p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <h2
                  className="text-sm font-semibold text-[#F8FAFC] tracking-[-0.02em]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Multi-Sector Photometric Flux
                </h2>
                <p className="text-[11px] font-mono text-[#64748B]">
                  Amber ticks mark folded mid-transit epochs · LTTB 60 FPS canvas
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Photometry flux channel"
                className="inline-flex rounded-lg bg-[#060911] border border-[rgba(148,163,184,0.14)] p-0.5 text-[11px] font-mono"
              >
                {(
                  [
                    { id: 'pdcsap', label: 'PDCSAP_FLUX' },
                    { id: 'sap', label: 'Raw SAP_FLUX' },
                    { id: 'detrended', label: 'Wotan Detrended' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={fluxMode === tab.id}
                    onClick={() => setFluxMode(tab.id)}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      fluxMode === tab.id
                        ? 'bg-[#162033] text-[#38BDF8] font-medium'
                        : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {streaming || !payload ? (
              <WaveformSkeleton label={stage?.detail || 'Streaming multi-sector light curve...'} />
            ) : (
              <LightCurveCanvas
                points={activePhotometry.points}
                trendPoints={activePhotometry.trend}
                transitEpochs={activeTransitEpochs}
                showTrend={activePhotometry.showTrend}
                fluxLabel={activePhotometry.label}
              />
            )}
          </SpotlightCard>

          {/* PANEL 2: TLS / BLS Periodogram (Linked Brushing Control Center) */}
          <SpotlightCard reticles className="p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2
                    className="text-sm font-semibold text-[#F8FAFC] tracking-[-0.02em]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {periodogramMode === 'tls' ? 'Transit Least Squares (TLS)' : 'Box Least Squares (BLS)'} Periodogram
                  </h2>
                  {refolding && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[#F59E0B]">
                      <Loader2 className="w-3 h-3 animate-spin" /> Refolding...
                    </span>
                  )}
                  {!refolding && refoldMs != null && (
                    <span className="text-[10px] font-mono text-[#10B981] tabular-nums">
                      Refolded in {refoldMs} ms
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-mono text-[#64748B]">
                  Linked Brushing: Click any primary or secondary peak to re-fold transit diagnostics live
                </p>
              </div>

              {/* Quick Peak Buttons for keyboard & precision clicking */}
              {payload && payload.periodogram_peaks.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {payload.periodogram_peaks.slice(0, 4).map((pk) => {
                    const isSelected =
                      activeFold &&
                      Math.abs(pk.period - activeFold.period) / Math.max(0.05, activeFold.period) < 0.03;
                    return (
                      <button
                        key={pk.rank}
                        type="button"
                        onClick={() => handleSelectPeriodPeak(pk.period, pk.t0, pk.duration_hr)}
                        className={`px-2 py-1 rounded text-[11px] font-mono tabular-nums border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/50 font-semibold'
                            : 'bg-[#060911] text-[#94A3B8] border-[rgba(148,163,184,0.14)] hover:text-[#F8FAFC] hover:border-[#38BDF8]/40'
                        }`}
                      >
                        P{pk.rank}: {pk.period.toFixed(2)}d (SDE {pk.sde.toFixed(1)})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {streaming || !payload || !activeFold ? (
              <WaveformSkeleton label="Computing limb-darkened SDE spectrum..." heightClass="h-44" />
            ) : (
              <PeriodogramCanvas
                spectrum={payload.periodogram}
                peaks={payload.periodogram_peaks}
                activePeriod={activeFold.period}
                mode={periodogramMode}
                onSelectPeriod={handleSelectPeriodPeak}
              />
            )}
          </SpotlightCard>

          {/* BOTTOM ROW: Local Transit Zoom (Left) + 3-Tab False-Positive Diagnostics (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* PANEL 3: Local Transit Zoom + Mandel-Agol Fit + O-C Residuals */}
            <SpotlightCard reticles className="p-4">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <h2
                    className="text-sm font-semibold text-[#F8FAFC] tracking-[-0.02em]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Local Transit &amp; Mandel-Agol Fit
                  </h2>
                  {activeFold && (
                    <p className="text-[11px] font-mono text-[#94A3B8] tabular-nums">
                      P = {activeFold.period.toFixed(4)} d · T0 = {activeFold.t0.toFixed(3)} · Dur {activeFold.duration_hr.toFixed(2)}h
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowGradients((g) => !g)}
                  className={`px-2 py-1 rounded text-[10px] font-mono border transition-colors cursor-pointer ${
                    showGradients
                      ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/35'
                      : 'bg-[#060911] text-[#64748B] border-[rgba(148,163,184,0.14)] hover:text-[#F8FAFC]'
                  }`}
                >
                  1D Gradients
                </button>
              </div>

              {streaming || !activeFold ? (
                <WaveformSkeleton label="Fitting quadratic limb-darkened transit..." />
              ) : (
                <>
                  <LocalTransitCanvas
                    localBins={activeFold.local_view}
                    periodDays={activeFold.period}
                    showGradients={showGradients}
                  />
                  <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-[#94A3B8] tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#38BDF8]" /> Observed
                      <span className="w-3 h-0.5 bg-[#F59E0B] ml-2" /> Mandel-Agol
                    </span>
                    <span className={activeFold.impact_b > 0.85 ? 'text-[#F43F5E]' : 'text-[#10B981]'}>
                      {activeFold.impact_b > 0.85 ? 'V-Shaped Grazing' : 'U-Shaped Planetary'} (b={activeFold.impact_b.toFixed(2)})
                    </span>
                  </div>
                </>
              )}
            </SpotlightCard>

            {/* PANEL 4: 3-Tab False-Positive Diagnostic Card */}
            <SpotlightCard reticles className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2
                  className="text-sm font-semibold text-[#F8FAFC] tracking-[-0.02em]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  False-Positive Diagnostics
                </h2>

                <div
                  role="tablist"
                  aria-label="False-positive diagnostic checks"
                  className="inline-flex rounded-lg bg-[#060911] border border-[rgba(148,163,184,0.14)] p-0.5 text-[11px] font-mono"
                >
                  {(
                    [
                      { id: 'odd_even', label: 'Odd vs. Even' },
                      { id: 'secondary', label: 'Secondary 0.5' },
                      { id: 'tpf', label: 'TPF Centroid' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={diagnosticTab === tab.id}
                      onClick={() => setDiagnosticTab(tab.id)}
                      className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                        diagnosticTab === tab.id
                          ? 'bg-[#162033] text-[#38BDF8] font-medium'
                          : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {streaming || !payload || !activeFold ? (
                <WaveformSkeleton label="Evaluating multi-branch false-positive diagnostics..." />
              ) : diagnosticTab === 'tpf' ? (
                <div className="h-56 rounded-lg bg-[#060911] border border-[rgba(148,163,184,0.14)] p-3.5 flex items-center gap-4">
                  <TpfCentroidCanvas tpf={payload.tpf_centroid} large />
                  <div className="min-w-0 flex-1 space-y-2.5 text-xs">
                    <div>
                      <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#64748B]">
                        7×7 TPF Difference Image
                      </div>
                      <div
                        className={`mt-1 text-sm font-semibold ${
                          payload.tpf_centroid.on_target ? 'text-[#10B981]' : 'text-[#F43F5E]'
                        }`}
                      >
                        {payload.tpf_centroid.on_target
                          ? 'On-Target Transit Source'
                          : 'Off-Target Centroid Shift'}
                      </div>
                    </div>
                    <div className="space-y-1 font-mono text-[11px] text-[#94A3B8] tabular-nums">
                      <div className="flex justify-between">
                        <span>Angular Offset</span>
                        <span className={payload.tpf_centroid.on_target ? 'text-[#F8FAFC]' : 'text-[#F43F5E]'}>
                          {payload.tpf_centroid.offset_arcsec.toFixed(2)}″
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Significance</span>
                        <span className={payload.tpf_centroid.offset_sigma > 3 ? 'text-[#F43F5E]' : 'text-[#10B981]'}>
                          {payload.tpf_centroid.offset_sigma.toFixed(2)}σ
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Pixel Scale</span>
                        <span>21″ / TESS px</span>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#64748B] leading-relaxed">
                      White <span className="text-[#F8FAFC] font-mono">+</span> marks target catalog position; circle marks in-transit dip centroid.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <OddEvenGlobalCanvas
                    mode={diagnosticTab === 'odd_even' ? 'odd_even' : 'global_05'}
                    oddBins={activeFold.odd_view}
                    evenBins={activeFold.even_view}
                    globalBins={activeFold.global_view}
                  />
                  <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-[#94A3B8] tabular-nums">
                    {diagnosticTab === 'odd_even' ? (
                      <>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-[#38BDF8]" /> Odd
                          <span className="w-2 h-2 rounded-sm bg-[#F59E0B] ml-2" /> Even
                        </span>
                        <span className={activeFold.odd_even_sigma > 2.5 ? 'text-[#F43F5E]' : 'text-[#10B981]'}>
                          ΔDepth = {activeFold.odd_even_sigma.toFixed(2)}σ {activeFold.odd_even_sigma > 2.5 ? '· Binary Parity Mismatch' : '· Consistent'}
                        </span>
                      </>
                    ) : (
                      <>
                        <span>Global Phase 0.0 → 1.0</span>
                        <span className={activeFold.secondary_sigma > 3.0 ? 'text-[#F43F5E]' : 'text-[#10B981]'}>
                          Phase 0.5 Eclipse = {activeFold.secondary_sigma.toFixed(2)}σ {activeFold.secondary_sigma > 3.0 ? '· Secondary Detected' : '· Clear'}
                        </span>
                      </>
                    )}
                  </div>
                </>
              )}
            </SpotlightCard>
          </div>
        </div>

        {/* DESKTOP SPLIT-PANE DRAG HANDLE */}
        {!inspectorCollapsed && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize Inspector Rail"
            onMouseDown={() => {
              draggingSplitRef.current = true;
              document.body.style.cursor = 'col-resize';
              document.body.style.userSelect = 'none';
            }}
            className="hidden xl:flex w-1.5 self-stretch items-center justify-center cursor-col-resize group shrink-0"
          >
            <div className="w-px h-28 bg-[rgba(148,163,184,0.2)] group-hover:bg-[#38BDF8] group-hover:w-0.5 transition-all rounded-full" />
          </div>
        )}

        {/* ===================================================================
            4. COLLAPSIBLE RIGHT-HAND EXPLAINABLE VETTING & 3D ORRERY INSPECTOR RAIL
           =================================================================== */}
        {!inspectorCollapsed && (
          <aside
            aria-label="Explainable Vetting and 3D Orrery Inspector"
            className="w-full xl:shrink-0 space-y-4"
            style={{ width: typeof window !== 'undefined' && window.innerWidth >= 1280 ? `${inspectorWidth}px` : undefined }}
          >
            {/* A. Disposition Scorecard + SHAP Physical Attribution */}
            <SpotlightCard className="p-4">
              {streaming || !payload ? (
                <WaveformSkeleton label="Running 4-branch ONNX vetting & SHAP..." heightClass="h-48" />
              ) : (
                <div className="space-y-4">
                  <ConfidenceGauge
                    probability={payload.vetting.calibrated_probability}
                    uncertainty={payload.vetting.uncertainty_1sigma}
                    verdict={payload.vetting.disposition}
                  />

                  {/* High-RUWE / Crowding Dilution Alert Banner */}
                  {isRuweAlert && (
                    <div className="p-2.5 rounded-lg bg-[#F43F5E]/10 border border-[#F43F5E]/35 text-[11px] text-[#FCA5A5] leading-relaxed">
                      <div className="font-mono font-semibold text-[#F43F5E] flex items-center gap-1.5 mb-0.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Unresolved Binary Dilution Warning
                      </div>
                      Gaia DR3 RUWE ({payload.target.gaia_ruwe.toFixed(2)}) exceeds 1.4. Blended flux dilutes observed transit depth; dilution-corrected radius is{' '}
                      <span className="font-mono text-[#F8FAFC] tabular-nums">
                        {activeFold?.inverted_radius_corrected_re.toFixed(2)} R⊕
                      </span>.
                    </div>
                  )}

                  {/* SHAP Physical Attribution Horizontal Bars */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#64748B]">
                        SHAP Physical Drivers
                      </span>
                      <span className="text-[10px] font-mono text-[#64748B]">
                        +Planet / −False Positive
                      </span>
                    </div>

                    <div className="space-y-2">
                      {payload.vetting.shap_drivers.slice(0, 5).map((item) => {
                        const positive = item.impact >= 0;
                        const widthPct = Math.min(100, (Math.abs(item.impact) / maxShapAbs) * 100);
                        return (
                          <div key={item.feature} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="text-[#CBD5E1] truncate" title={item.description}>
                                {item.name}
                              </span>
                              <span
                                className={`font-mono tabular-nums shrink-0 ${
                                  positive ? 'text-[#10B981]' : 'text-[#F43F5E]'
                                }`}
                              >
                                {positive ? '+' : ''}
                                {item.impact.toFixed(2)}
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-[#060911] overflow-hidden border border-[rgba(148,163,184,0.1)]">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${Math.max(6, widthPct)}%`,
                                  backgroundColor: positive ? '#10B981' : '#F43F5E',
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </SpotlightCard>

            {/* B. 2x3 Physical & Habitability Telemetry Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-2 gap-2.5">
              {[
                {
                  label: 'Planet Radius',
                  value: activeFold ? `${activeFold.inverted_radius_re.toFixed(2)} R⊕` : '—',
                  sub:
                    activeFold && isRuweAlert
                      ? `Corr: ${activeFold.inverted_radius_corrected_re.toFixed(2)} R⊕`
                      : 'Mandel-Agol',
                  accent: '#38BDF8',
                },
                {
                  label: 'Equilibrium Temp',
                  value: activeFold ? `${Math.round(activeFold.inverted_teq_k)} K` : '—',
                  sub: 'AB = 0.30',
                  accent: '#F59E0B',
                },
                {
                  label: 'Insolation Flux',
                  value: activeFold ? `${activeFold.inverted_insol.toFixed(2)} S⊕` : '—',
                  sub:
                    activeFold && activeFold.inverted_insol >= 0.32 && activeFold.inverted_insol <= 1.78
                      ? 'Inside HZ'
                      : 'Outside HZ',
                  accent:
                    activeFold && activeFold.inverted_insol >= 0.32 && activeFold.inverted_insol <= 1.78
                      ? '#10B981'
                      : '#94A3B8',
                },
                {
                  label: 'Transit Depth',
                  value: activeFold ? `${Math.round(activeFold.depth_ppm).toLocaleString()} ppm` : '—',
                  sub: 'Folded δ',
                  accent: '#38BDF8',
                },
                {
                  label: 'Impact Parameter',
                  value: activeFold ? `b = ${activeFold.impact_b.toFixed(2)}` : '—',
                  sub: activeFold && activeFold.impact_b > 0.85 ? 'Grazing V-shape' : 'Central U-shape',
                  accent: activeFold && activeFold.impact_b > 0.85 ? '#F43F5E' : '#10B981',
                },
                {
                  label: 'Transit SNR',
                  value: activeFold ? `${activeFold.snr.toFixed(1)} σ` : '—',
                  sub: `SDE ${payload?.periodogram_peaks[0]?.sde.toFixed(1) ?? '—'}`,
                  accent: '#F8FAFC',
                },
              ].map((tile) => (
                <SpotlightCard key={tile.label} className="p-3">
                  <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#64748B]">
                    {tile.label}
                  </div>
                  <div
                    className="mt-1 font-mono text-base font-semibold tabular-nums"
                    style={{ color: tile.accent }}
                  >
                    {tile.value}
                  </div>
                  <div className="mt-0.5 text-[10px] font-mono text-[#94A3B8] truncate">{tile.sub}</div>
                </SpotlightCard>
              ))}
            </div>

            {/* C. Compact Interactive 3D System & Kopparapu HZ Viewer */}
            <SpotlightCard className="p-3.5" interactive={false}>
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div>
                  <h2
                    className="text-xs font-semibold text-[#F8FAFC] uppercase tracking-[0.08em]"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    3D System &amp; Kopparapu HZ
                  </h2>
                  <p className="text-[10px] font-mono text-[#64748B] tabular-nums">
                    a = {semiMajorAxisAu.toFixed(3)} AU · Teff {target?.star_teff_k ?? 3480} K
                  </p>
                </div>
                {target && (
                  <button
                    type="button"
                    onClick={() => onInspectHabitability(target.target_name)}
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-[#10B981] hover:text-[#34D399] transition-colors cursor-pointer"
                  >
                    <Globe className="w-3 h-3" />
                    <span>Full HZ</span>
                  </button>
                )}
              </div>

              <Orrery3DViewer
                planetName={target?.target_name ?? activeTargetId}
                starTeffK={target?.star_teff_k ?? 3480}
                planetRadiusRe={activeFold?.inverted_radius_re ?? target?.planet_radius_re ?? 1.14}
                semiMajorAxisAu={semiMajorAxisAu}
                eqTempK={activeFold?.inverted_teq_k ?? target?.equilibrium_temp_k ?? 269}
                hzBounds={hzBounds}
                impactParameter={activeFold?.impact_b ?? 0.3}
                preset={orreryPreset}
                onPresetChange={setOrreryPreset}
                compact
                onToggleFullscreen={() => setOrreryFullscreen(true)}
              />
            </SpotlightCard>

            {/* D. Reproducible Research Export Bar */}
            <SpotlightCard className="p-3.5">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#64748B] flex items-center gap-1.5">
                  <Download className="w-3 h-3 text-[#38BDF8]" />
                  Reproducible Research Exports
                </span>
                <Sparkles className="w-3 h-3 text-[#F59E0B]" />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!payload}
                  onClick={() => payload && triggerCsvDownload(payload, telemetryMode)}
                  className="flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-lg bg-[#060911] hover:bg-[#162033] border border-[rgba(148,163,184,0.14)] hover:border-[#38BDF8]/45 text-[#CBD5E1] hover:text-[#F8FAFC] transition-colors cursor-pointer disabled:opacity-40"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#38BDF8]" />
                  <span className="font-mono text-[10px]">Light Curve</span>
                  <span className="font-mono text-[9px] text-[#64748B]">.csv</span>
                </button>

                <button
                  type="button"
                  disabled={!payload}
                  onClick={() => payload && triggerVettingJsonDownload(payload, activeFold)}
                  className="flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-lg bg-[#060911] hover:bg-[#162033] border border-[rgba(148,163,184,0.14)] hover:border-[#F59E0B]/45 text-[#CBD5E1] hover:text-[#F8FAFC] transition-colors cursor-pointer disabled:opacity-40"
                >
                  <FileJson className="w-4 h-4 text-[#F59E0B]" />
                  <span className="font-mono text-[10px]">Vetting</span>
                  <span className="font-mono text-[9px] text-[#64748B]">.json</span>
                </button>

                <button
                  type="button"
                  disabled={!payload || !activeFold}
                  onClick={() =>
                    payload && activeFold && triggerNotebookDownload(payload, activeFold.period, telemetryMode)
                  }
                  className="flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-lg bg-[#060911] hover:bg-[#162033] border border-[rgba(148,163,184,0.14)] hover:border-[#10B981]/45 text-[#CBD5E1] hover:text-[#F8FAFC] transition-colors cursor-pointer disabled:opacity-40"
                >
                  <FileCode2 className="w-4 h-4 text-[#10B981]" />
                  <span className="font-mono text-[10px]">Jupyter</span>
                  <span className="font-mono text-[9px] text-[#64748B]">.ipynb</span>
                </button>
              </div>
            </SpotlightCard>
          </aside>
        )}
      </div>
    </div>
  );
};
