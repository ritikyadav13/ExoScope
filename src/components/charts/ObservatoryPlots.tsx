/**
 * ExoScope v2 60 FPS High-DPI Canvas Scientific Plotting Suite
 * Semantic Signal Palette:
 *  - Observed Flux: Cyan #38BDF8
 *  - Model Fit / Trend: Amber #F59E0B
 *  - Anomaly / Binary / Warning: Coral #F43F5E
 *  - Habitable Zone / Pass: Emerald #10B981
 *
 * Includes:
 * 1. LightCurveCanvas (Pan/Zoom + SAP/PDCSAP + Raw/Wotan Trend/Detrended + Transit Ticks + Crosshair)
 * 2. PeriodogramCanvas (TLS/BLS SDE Spectrum + Linked Brushing Click-to-Refold Peaks)
 * 3. LocalTransitCanvas (61-bin Local Fold + Mandel-Agol Fit + 1D Integrated Gradients + O-C Residuals)
 * 4. OddEvenGlobalCanvas (Odd vs Even 61-bin Overlay OR Global 201-bin Phase 0.5 Secondary Check)
 * 5. TpfCentroidCanvas (7x7 TESS Target Pixel File Difference Image + Target/Centroid Vectors)
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  FoldedBin,
  PeriodogramPeak,
  PeriodogramPoint,
  PhotometryPoint,
  TpfCentroidMap,
} from '../../types.ts';

function setupCanvas(canvas: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; w: number; h: number } | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: rect.width, h: rect.height };
}

function useCanvasResizeTick(canvasRef: React.RefObject<HTMLCanvasElement | null>): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setTick((t) => t + 1));
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [canvasRef]);
  return tick;
}

// =========================================================================
// 1. Multi-Sector Light Curve Plot (Interactive Zoom / Pan / Crosshair)
// =========================================================================
interface LightCurveCanvasProps {
  points: PhotometryPoint[];
  trendPoints?: PhotometryPoint[];
  transitEpochs: number[];
  showTrend: boolean;
  fluxLabel: string;
}

export const LightCurveCanvas: React.FC<LightCurveCanvasProps> = ({
  points,
  trendPoints,
  transitEpochs,
  showTrend,
  fluxLabel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const resizeTick = useCanvasResizeTick(canvasRef);
  const [zoomRange, setZoomRange] = useState<[number, number] | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ t: number; flux: number; x: number; y: number } | null>(null);
  const dragRef = useRef<{ active: boolean; startX: number; origRange: [number, number] } | null>(null);

  // Reset zoom when target/points length changes drastically
  const tMinAll = points.length > 0 ? points[0].t : 0;
  const tMaxAll = points.length > 0 ? points[points.length - 1].t : 1;

  useEffect(() => {
    setZoomRange(null);
  }, [tMinAll, tMaxAll]);

  const activeMin = zoomRange ? zoomRange[0] : tMinAll;
  const activeMax = zoomRange ? zoomRange[1] : tMaxAll;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || points.length === 0) return;
    const setup = setupCanvas(canvas);
    if (!setup) return;
    const { ctx, w, h } = setup;

    const padL = 56;
    const padR = 16;
    const padT = 16;
    const padB = 28;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    // Background (Deep Space Canvas #060911)
    ctx.fillStyle = '#060911';
    ctx.fillRect(0, 0, w, h);

    // Compute visible Y bounds
    let yMin = Infinity;
    let yMax = -Infinity;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (p.t < activeMin || p.t > activeMax) continue;
      if (p.flux < yMin) yMin = p.flux;
      if (p.flux > yMax) yMax = p.flux;
    }
    if (!Number.isFinite(yMin) || yMin === yMax) {
      yMin = 0.995;
      yMax = 1.005;
    }
    const yPad = Math.max(0.0004, (yMax - yMin) * 0.14);
    yMin -= yPad;
    yMax += yPad;

    const xToPx = (t: number) => padL + ((t - activeMin) / Math.max(1e-6, activeMax - activeMin)) * plotW;
    const yToPx = (f: number) => padT + ((yMax - f) / Math.max(1e-6, yMax - yMin)) * plotH;

    // Gridlines
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 4; i++) {
      const y = padT + (plotH * i) / 4;
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
    }
    for (let i = 0; i <= 6; i++) {
      const x = padL + (plotW * i) / 6;
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + plotH);
    }
    ctx.stroke();

    // Baseline flux = 1.0 dashed line
    if (1.0 >= yMin && 1.0 <= yMax) {
      const y1 = yToPx(1.0);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.beginPath();
      ctx.moveTo(padL, y1);
      ctx.lineTo(padL + plotW, y1);
      ctx.stroke();
      ctx.restore();
    }

    // Transit Epoch Tick Markers along bottom axis (Amber)
    ctx.strokeStyle = '#F59E0B';
    ctx.fillStyle = '#F59E0B';
    ctx.lineWidth = 1.5;
    for (const ep of transitEpochs) {
      if (ep < activeMin || ep > activeMax) continue;
      const x = xToPx(ep);
      ctx.beginPath();
      ctx.moveTo(x, padT + plotH - 8);
      ctx.lineTo(x, padT + plotH);
      ctx.stroke();
      // Small upward triangle
      ctx.beginPath();
      ctx.moveTo(x, padT + plotH - 9);
      ctx.lineTo(x - 3, padT + plotH - 3);
      ctx.lineTo(x + 3, padT + plotH - 3);
      ctx.closePath();
      ctx.fill();
    }

    // Observed Flux Scatter Points (Cyan #38BDF8) — fast fillRect for 60 FPS on thousands of points
    ctx.fillStyle = 'rgba(56, 189, 248, 0.72)';
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (p.t < activeMin || p.t > activeMax) continue;
      const x = xToPx(p.t);
      const y = yToPx(p.flux);
      ctx.fillRect(x - 1, y - 1, 2.2, 2.2);
    }

    // Wotan Biweight Trend Overlay (Amber #F59E0B)
    if (showTrend && trendPoints && trendPoints.length > 1) {
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < trendPoints.length; i++) {
        const p = trendPoints[i];
        if (p.t < activeMin || p.t > activeMax) continue;
        const x = xToPx(p.t);
        const y = yToPx(p.flux);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    }

    // Crosshair on hover
    if (hoverInfo) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hoverInfo.x, padT);
      ctx.lineTo(hoverInfo.x, padT + plotH);
      ctx.moveTo(padL, hoverInfo.y);
      ctx.lineTo(padL + plotW, hoverInfo.y);
      ctx.stroke();
      ctx.restore();
    }

    // Axes labels (JetBrains Mono)
    ctx.fillStyle = '#94A3B8';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= 4; i++) {
      const val = yMax - ((yMax - yMin) * i) / 4;
      const y = padT + (plotH * i) / 4;
      ctx.fillText(val.toFixed(4), padL - 6, y);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = 0; i <= 4; i++) {
      const tVal = activeMin + ((activeMax - activeMin) * i) / 4;
      const x = padL + (plotW * i) / 4;
      ctx.fillText(`${tVal.toFixed(1)} d`, x, padT + plotH + 6);
    }
  }, [points, trendPoints, transitEpochs, showTrend, activeMin, activeMax, hoverInfo, resizeTick]);

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const padL = 56;
    const plotW = rect.width - padL - 16;
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left - padL) / plotW));
    const span = activeMax - activeMin;
    const factor = e.deltaY > 0 ? 1.25 : 0.78;
    const newSpan = Math.max(0.4, Math.min(tMaxAll - tMinAll, span * factor));
    const focusT = activeMin + relX * span;
    let nextMin = focusT - relX * newSpan;
    let nextMax = nextMin + newSpan;
    if (nextMin < tMinAll) {
      nextMin = tMinAll;
      nextMax = Math.min(tMaxAll, nextMin + newSpan);
    }
    if (nextMax > tMaxAll) {
      nextMax = tMaxAll;
      nextMin = Math.max(tMinAll, nextMax - newSpan);
    }
    setZoomRange(newSpan >= (tMaxAll - tMinAll) * 0.99 ? null : [nextMin, nextMax]);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const padL = 56;
    const plotW = rect.width - padL - 16;

    if (dragRef.current?.active) {
      const dx = mx - dragRef.current.startX;
      const [oMin, oMax] = dragRef.current.origRange;
      const dt = (-dx / Math.max(1, plotW)) * (oMax - oMin);
      let nMin = oMin + dt;
      let nMax = oMax + dt;
      if (nMin < tMinAll) {
        nMax += tMinAll - nMin;
        nMin = tMinAll;
      }
      if (nMax > tMaxAll) {
        nMin -= nMax - tMaxAll;
        nMax = tMaxAll;
      }
      setZoomRange([Math.max(tMinAll, nMin), Math.min(tMaxAll, nMax)]);
      return;
    }

    if (mx < padL || mx > rect.width - 16 || points.length === 0) {
      setHoverInfo(null);
      return;
    }
    const tCursor = activeMin + ((mx - padL) / plotW) * (activeMax - activeMin);
    // Binary search nearest point for O(log N) hover scrubbing
    let lo = 0;
    let hi = points.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (points[mid].t < tCursor) lo = mid + 1;
      else hi = mid;
    }
    const pt = points[lo];
    if (pt) setHoverInfo({ t: pt.t, flux: pt.flux, x: mx, y: my });
  };

  const totalSpan = Math.max(0.01, tMaxAll - tMinAll);
  const currentSpan = Math.max(0.01, activeMax - activeMin);
  const zoomFraction = Math.min(1, Math.max(0.08, currentSpan / totalSpan));
  const panFraction = totalSpan > currentSpan ? (activeMin - tMinAll) / (totalSpan - currentSpan) : 0;

  const handleZoomSlider = (pct: number) => {
    const frac = Math.max(0.08, Math.min(1, pct / 100));
    if (frac >= 0.99) {
      setZoomRange(null);
      return;
    }
    const center = (activeMin + activeMax) / 2;
    const newSpan = totalSpan * frac;
    let nextMin = center - newSpan / 2;
    let nextMax = center + newSpan / 2;
    if (nextMin < tMinAll) {
      nextMin = tMinAll;
      nextMax = Math.min(tMaxAll, nextMin + newSpan);
    }
    if (nextMax > tMaxAll) {
      nextMax = tMaxAll;
      nextMin = Math.max(tMinAll, nextMax - newSpan);
    }
    setZoomRange([nextMin, nextMax]);
  };

  const handlePanSlider = (pct: number) => {
    const frac = Math.max(0, Math.min(1, pct / 100));
    const span = Math.min(totalSpan * 0.99, currentSpan);
    const nextMin = tMinAll + frac * (totalSpan - span);
    setZoomRange([nextMin, Math.min(tMaxAll, nextMin + span)]);
  };

  return (
    <div className="space-y-2 select-none">
      <div className="relative w-full h-56">
        <canvas
          ref={canvasRef}
          data-testid="light-curve-canvas"
          onWheel={handleWheel}
          onMouseDown={(e) => {
            dragRef.current = {
              active: true,
              startX: e.clientX - e.currentTarget.getBoundingClientRect().left,
              origRange: [activeMin, activeMax],
            };
          }}
          onMouseUp={() => {
            dragRef.current = null;
          }}
          onMouseLeave={() => {
            dragRef.current = null;
            setHoverInfo(null);
          }}
          onMouseMove={handleMouseMove}
          className="w-full h-full block cursor-crosshair rounded-lg border border-[rgba(148,163,184,0.14)]"
        />
        {/* Top-right HUD readout — constrained right of Y-axis to prevent overlap on mobile */}
        <div className="absolute top-2 left-16 right-3 flex items-center justify-end gap-3 text-[11px] font-mono tabular-nums pointer-events-none">
          {hoverInfo ? (
            <span className="bg-[#060911]/95 border border-[rgba(148,163,184,0.2)] px-2 py-0.5 rounded text-[#38BDF8] truncate">
              BTJD {hoverInfo.t.toFixed(3)} · Flux {hoverInfo.flux.toFixed(5)}
            </span>
          ) : (
            <span className="text-[#64748B] truncate bg-[#060911]/80 px-1.5 rounded">
              {fluxLabel}
              <span className="hidden sm:inline"> · Scroll to zoom, drag to pan</span>
            </span>
          )}
        </div>
        {zoomRange && (
          <button
            type="button"
            onClick={() => setZoomRange(null)}
            className="absolute bottom-8 right-3 px-2 py-0.5 text-[10px] font-mono bg-[#0D1320] hover:bg-[#162033] text-[#F8FAFC] border border-[rgba(148,163,184,0.25)] rounded cursor-pointer"
          >
            Reset Zoom
          </button>
        )}
      </div>

      {/* Interactive Range / Window Scrubber Slider */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-2.5 py-1.5 rounded-lg bg-[#060911] border border-[rgba(148,163,184,0.12)] text-[11px] font-mono tabular-nums text-[#94A3B8]">
        <div className="flex items-center gap-2 flex-1 min-w-[160px]">
          <span className="text-[#64748B] shrink-0">Span</span>
          <input
            type="range"
            min={8}
            max={100}
            value={Math.round(zoomFraction * 100)}
            onChange={(e) => handleZoomSlider(Number(e.target.value))}
            aria-label="Light curve time window zoom span"
            className="w-24 sm:w-28 accent-[#38BDF8] cursor-pointer h-1"
          />
          <span className="text-[#38BDF8] w-11">{(activeMax - activeMin).toFixed(1)}d</span>
        </div>

        <div className="flex items-center gap-2 flex-1 min-w-[180px]">
          <span className="text-[#64748B] shrink-0">Scrub</span>
          <input
            type="range"
            min={0}
            max={100}
            disabled={zoomFraction >= 0.99}
            value={Math.round(panFraction * 100)}
            onChange={(e) => handlePanSlider(Number(e.target.value))}
            aria-label="Scrub multi-sector light curve window"
            className="flex-1 accent-[#F59E0B] cursor-pointer h-1 disabled:opacity-35"
          />
          <span className="text-[#64748B] hidden sm:inline">
            {activeMin.toFixed(1)}–{activeMax.toFixed(1)} BTJD
          </span>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// 2. TLS / BLS Periodogram with Linked Brushing Click-to-Refold
// =========================================================================
interface PeriodogramCanvasProps {
  spectrum: PeriodogramPoint[];
  peaks: PeriodogramPeak[];
  activePeriod: number;
  mode: 'tls' | 'bls';
  onSelectPeriod: (period: number, t0: number, durationHr: number) => void;
}

export const PeriodogramCanvas: React.FC<PeriodogramCanvasProps> = ({
  spectrum,
  peaks,
  activePeriod,
  mode,
  onSelectPeriod,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const resizeTick = useCanvasResizeTick(canvasRef);
  const [hoverPt, setHoverPt] = useState<PeriodogramPoint | null>(null);

  const pMin = spectrum.length > 0 ? spectrum[0].period : 0.5;
  const pMax = spectrum.length > 0 ? spectrum[spectrum.length - 1].period : 50;
  const maxSde = Math.max(10, ...spectrum.map((s) => s.sde)) * 1.12;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || spectrum.length === 0) return;
    const setup = setupCanvas(canvas);
    if (!setup) return;
    const { ctx, w, h } = setup;

    const padL = 44;
    const padR = 14;
    const padT = 16;
    const padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const logMin = Math.log10(Math.max(0.2, pMin));
    const logMax = Math.log10(Math.max(pMin + 0.1, pMax));
    const xToPx = (p: number) => padL + ((Math.log10(Math.max(0.2, p)) - logMin) / Math.max(1e-6, logMax - logMin)) * plotW;
    const yToPx = (sde: number) => padT + ((maxSde - sde) / maxSde) * plotH;

    ctx.fillStyle = '#060911';
    ctx.fillRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const y = padT + (plotH * i) / 3;
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
    }
    ctx.stroke();

    // Detection threshold line (SDE = 7.0)
    const yThresh = yToPx(7.0);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.6)';
    ctx.beginPath();
    ctx.moveTo(padL, yThresh);
    ctx.lineTo(padL + plotW, yThresh);
    ctx.stroke();
    ctx.restore();

    // Highlight currently folded period vertical line
    const xActive = xToPx(activePeriod);
    if (xActive >= padL && xActive <= padL + plotW) {
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(xActive, padT);
      ctx.lineTo(xActive, padT + plotH);
      ctx.stroke();
    }

    // Power spectrum polyline (Cyan #38BDF8)
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < spectrum.length; i++) {
      const x = xToPx(spectrum[i].period);
      const y = yToPx(spectrum[i].sde);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Peak markers (clickable targets)
    peaks.forEach((pk, idx) => {
      const x = xToPx(pk.period);
      const y = yToPx(pk.sde);
      const isSelected = Math.abs(pk.period - activePeriod) / Math.max(0.1, activePeriod) < 0.03;
      ctx.fillStyle = isSelected ? '#F59E0B' : idx === 0 ? '#10B981' : '#38BDF8';
      ctx.beginPath();
      ctx.arc(x, y, isSelected ? 4.5 : 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isSelected ? '#F59E0B' : '#CBD5E1';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`P${pk.rank}`, x, Math.max(padT + 10, y - 5));
    });

    // Axis ticks
    ctx.fillStyle = '#94A3B8';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(maxSde.toFixed(0), padL - 6, padT + 4);
    ctx.fillText('7.0', padL - 6, yThresh);
    ctx.fillText('0', padL - 6, padT + plotH);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = 0; i <= 4; i++) {
      const pTick = Math.pow(10, logMin + ((logMax - logMin) * i) / 4);
      const x = padL + (plotW * i) / 4;
      ctx.fillText(`${pTick.toFixed(1)}d`, x, padT + plotH + 6);
    }
  }, [spectrum, peaks, activePeriod, pMin, pMax, maxSde, resizeTick]);

  const findNearestPoint = (clientX: number, rect: DOMRect): PeriodogramPoint | null => {
    const padL = 44;
    const plotW = rect.width - padL - 14;
    const rel = Math.max(0, Math.min(1, (clientX - rect.left - padL) / plotW));
    const logMin = Math.log10(Math.max(0.2, pMin));
    const logMax = Math.log10(Math.max(pMin + 0.1, pMax));
    const pCursor = Math.pow(10, logMin + rel * (logMax - logMin));

    // Snap to nearby peak if within 5% log-distance for effortless linked brushing
    for (const pk of peaks) {
      if (Math.abs(Math.log10(pk.period) - Math.log10(pCursor)) < (logMax - logMin) * 0.045) {
        return { period: pk.period, sde: pk.sde, depth_ppm: pk.depth_ppm, t0: pk.t0, duration_hr: pk.duration_hr };
      }
    }

    let best = spectrum[0];
    let bestDist = Infinity;
    for (const pt of spectrum) {
      const d = Math.abs(pt.period - pCursor);
      if (d < bestDist) {
        bestDist = d;
        best = pt;
      }
    }
    return best || null;
  };

  return (
    <div className="relative w-full h-44 select-none">
      <canvas
        ref={canvasRef}
        data-testid="periodogram-canvas"
        onMouseMove={(e) => setHoverPt(findNearestPoint(e.clientX, e.currentTarget.getBoundingClientRect()))}
        onMouseLeave={() => setHoverPt(null)}
        onClick={(e) => {
          const pt = findNearestPoint(e.clientX, e.currentTarget.getBoundingClientRect());
          if (pt) onSelectPeriod(pt.period, pt.t0, pt.duration_hr);
        }}
        className="w-full h-full block cursor-pointer rounded-lg border border-[rgba(148,163,184,0.14)]"
      />
      <div className="absolute top-2 right-3 text-[11px] font-mono tabular-nums pointer-events-none">
        {hoverPt ? (
          <span className="bg-[#060911]/95 border border-[rgba(148,163,184,0.2)] px-2 py-0.5 rounded text-[#F59E0B]">
            Click to fold: P = {hoverPt.period.toFixed(3)} d · SDE {hoverPt.sde.toFixed(1)}
          </span>
        ) : (
          <span className="text-[#64748B]">{mode.toUpperCase()} SDE · Click any peak to refold</span>
        )}
      </div>
    </div>
  );
};

// =========================================================================
// 3. Local Transit Zoom + Mandel-Agol Fit + 1D Integrated Gradients + Residuals
// =========================================================================
interface LocalTransitCanvasProps {
  localBins: FoldedBin[];
  periodDays: number;
  showGradients: boolean;
}

export const LocalTransitCanvas: React.FC<LocalTransitCanvasProps> = ({
  localBins,
  periodDays,
  showGradients,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const resizeTick = useCanvasResizeTick(canvasRef);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || localBins.length === 0) return;
    const setup = setupCanvas(canvas);
    if (!setup) return;
    const { ctx, w, h } = setup;

    const padL = 54;
    const padR = 14;
    const padT = 14;
    const padB = 24;
    const gap = 12;
    const plotW = w - padL - padR;
    const mainH = Math.round((h - padT - padB - gap) * 0.72);
    const resTop = padT + mainH + gap;
    const resH = h - resTop - padB;

    ctx.fillStyle = '#060911';
    ctx.fillRect(0, 0, w, h);

    const pMin = localBins[0].phase;
    const pMax = localBins[localBins.length - 1].phase;
    let yMin = Infinity;
    let yMax = -Infinity;
    let rMax = 0.0002;
    for (const b of localBins) {
      yMin = Math.min(yMin, b.flux, b.model ?? b.flux);
      yMax = Math.max(yMax, b.flux, b.model ?? b.flux);
      if (b.residual != null) rMax = Math.max(rMax, Math.abs(b.residual));
    }
    const yPad = Math.max(0.0003, (yMax - yMin) * 0.16);
    yMin -= yPad;
    yMax += yPad;
    rMax *= 1.35;

    const xToPx = (ph: number) => padL + ((ph - pMin) / Math.max(1e-6, pMax - pMin)) * plotW;
    const yToPx = (f: number) => padT + ((yMax - f) / Math.max(1e-6, yMax - yMin)) * mainH;
    const rToPx = (r: number) => resTop + resH / 2 - (r / Math.max(1e-6, rMax)) * (resH * 0.44);

    // 1D Integrated Gradients attribution shading (highlights ingress/egress shoulders)
    if (showGradients) {
      const binW = plotW / Math.max(1, localBins.length);
      for (const b of localBins) {
        const g = b.gradient ?? 0;
        if (g > 0.15) {
          ctx.fillStyle = `rgba(16, 185, 129, ${(g * 0.16).toFixed(3)})`;
          ctx.fillRect(xToPx(b.phase) - binW / 2, padT, binW + 0.5, mainH);
        }
      }
    }

    // Gridlines (Main + Residuals)
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(padL, padT, plotW, mainH);
    ctx.rect(padL, resTop, plotW, resH);
    ctx.moveTo(padL, resTop + resH / 2);
    ctx.lineTo(padL + plotW, resTop + resH / 2);
    ctx.stroke();

    // Observed binned flux points (Cyan #38BDF8)
    ctx.fillStyle = '#38BDF8';
    for (const b of localBins) {
      const x = xToPx(b.phase);
      const y = yToPx(b.flux);
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mandel-Agol Quadratic Limb-Darkened Fit (Amber #F59E0B)
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    localBins.forEach((b, i) => {
      const x = xToPx(b.phase);
      const y = yToPx(b.model ?? b.flux);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // O - C Residuals strip
    ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
    for (const b of localBins) {
      const x = xToPx(b.phase);
      const y = rToPx(b.residual ?? 0);
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Labels
    ctx.fillStyle = '#94A3B8';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(yMax.toFixed(4), padL - 6, padT + 6);
    ctx.fillText(yMin.toFixed(4), padL - 6, padT + mainH - 4);
    ctx.fillText('O−C', padL - 6, resTop + resH / 2);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const hrSpan = pMax * periodDays * 24;
    ctx.fillText(`-${hrSpan.toFixed(1)}h`, padL + 16, resTop + resH + 6);
    ctx.fillText('0.0h (Mid-Transit)', padL + plotW / 2, resTop + resH + 6);
    ctx.fillText(`+${hrSpan.toFixed(1)}h`, padL + plotW - 16, resTop + resH + 6);
  }, [localBins, periodDays, showGradients, resizeTick]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="local-transit-canvas"
      className="w-full h-56 block rounded-lg border border-[rgba(148,163,184,0.14)]"
    />
  );
};

// =========================================================================
// 4. Odd-Even Split & Global Phase 0.5 Secondary Eclipse Canvas
// =========================================================================
interface OddEvenGlobalCanvasProps {
  mode: 'odd_even' | 'global_05';
  oddBins: FoldedBin[];
  evenBins: FoldedBin[];
  globalBins: FoldedBin[];
}

export const OddEvenGlobalCanvas: React.FC<OddEvenGlobalCanvasProps> = ({
  mode,
  oddBins,
  evenBins,
  globalBins,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const resizeTick = useCanvasResizeTick(canvasRef);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const setup = setupCanvas(canvas);
    if (!setup) return;
    const { ctx, w, h } = setup;

    const padL = 54;
    const padR = 14;
    const padT = 14;
    const padB = 24;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    ctx.fillStyle = '#060911';
    ctx.fillRect(0, 0, w, h);

    const bins = mode === 'odd_even' ? [...oddBins, ...evenBins] : globalBins;
    if (bins.length === 0) return;

    const pMin = mode === 'odd_even' ? oddBins[0].phase : -0.25;
    const pMax = mode === 'odd_even' ? oddBins[oddBins.length - 1].phase : 0.75;
    let yMin = Infinity;
    let yMax = -Infinity;
    for (const b of bins) {
      if (b.flux < yMin) yMin = b.flux;
      if (b.flux > yMax) yMax = b.flux;
    }
    const yPad = Math.max(0.0003, (yMax - yMin) * 0.16);
    yMin -= yPad;
    yMax += yPad;

    const xToPx = (ph: number) => padL + ((ph - pMin) / Math.max(1e-6, pMax - pMin)) * plotW;
    const yToPx = (f: number) => padT + ((yMax - f) / Math.max(1e-6, yMax - yMin)) * plotH;

    ctx.strokeStyle = 'rgba(30, 41, 59, 0.85)';
    ctx.lineWidth = 1;
    ctx.strokeRect(padL, padT, plotW, plotH);

    if (mode === 'odd_even') {
      // Odd transits (Cyan #38BDF8 circles)
      ctx.fillStyle = '#38BDF8';
      for (const b of oddBins) {
        ctx.beginPath();
        ctx.arc(xToPx(b.phase), yToPx(b.flux), 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      // Even transits (Amber #F59E0B open/filled triangles)
      ctx.fillStyle = '#F59E0B';
      for (const b of evenBins) {
        const x = xToPx(b.phase);
        const y = yToPx(b.flux);
        ctx.beginPath();
        ctx.moveTo(x, y - 3);
        ctx.lineTo(x - 2.8, y + 2.5);
        ctx.lineTo(x + 2.8, y + 2.5);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      // Phase 0.5 Secondary Eclipse inspection highlight band
      const xSecL = xToPx(0.45);
      const xSecR = xToPx(0.55);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.12)';
      ctx.fillRect(xSecL, padT, xSecR - xSecL, plotH);

      ctx.fillStyle = '#38BDF8';
      for (const b of globalBins) {
        ctx.beginPath();
        ctx.arc(xToPx(b.phase), yToPx(b.flux), 1.9, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#F43F5E';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Phase 0.5 Window', (xSecL + xSecR) / 2, padT + 12);
    }

    // Labels
    ctx.fillStyle = '#94A3B8';
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(yMax.toFixed(4), padL - 6, padT + 6);
    ctx.fillText(yMin.toFixed(4), padL - 6, padT + plotH - 4);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    if (mode === 'odd_even') {
      ctx.fillText('Phase −', padL + 26, padT + plotH + 6);
      ctx.fillText('0.00 (Odd vs Even)', padL + plotW / 2, padT + plotH + 6);
      ctx.fillText('Phase +', padL + plotW - 26, padT + plotH + 6);
    } else {
      ctx.fillText('0.0 (Primary)', xToPx(0.0), padT + plotH + 6);
      ctx.fillText('0.5 (Secondary)', xToPx(0.5), padT + plotH + 6);
    }
  }, [mode, oddBins, evenBins, globalBins, resizeTick]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="odd-even-canvas"
      className="w-full h-56 block rounded-lg border border-[rgba(148,163,184,0.14)]"
    />
  );
};

// =========================================================================
// 5. TPF 7x7 Difference-Image Centroid Localization Map
// =========================================================================
interface TpfCentroidCanvasProps {
  tpf: TpfCentroidMap;
  large?: boolean;
}

export const TpfCentroidCanvas: React.FC<TpfCentroidCanvasProps> = ({ tpf, large = false }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const resizeTick = useCanvasResizeTick(canvasRef);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const setup = setupCanvas(canvas);
    if (!setup) return;
    const { ctx, w, h } = setup;

    ctx.fillStyle = '#060911';
    ctx.fillRect(0, 0, w, h);

    const n = tpf.grid_size;
    const cell = Math.min(w, h) / n;
    const offsetX = (w - cell * n) / 2;
    const offsetY = (h - cell * n) / 2;

    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const val = Math.max(0, Math.min(1, tpf.diff_image[y]?.[x] ?? 0));
        // Obsidian -> cyan (on-target) OR crimson-coral (off-target centroid shift)
        const r = Math.round(6 + val * (tpf.on_target ? 50 : 238));
        const g = Math.round(9 + val * (tpf.on_target ? 186 : 62));
        const b = Math.round(17 + val * (tpf.on_target ? 231 : 88));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(offsetX + x * cell + 0.5, offsetY + y * cell + 0.5, cell - 1, cell - 1);
      }
    }

    // Target star position crosshair (+)
    const tx = offsetX + (tpf.target_pixel[0] + 0.5) * cell;
    const ty = offsetY + (tpf.target_pixel[1] + 0.5) * cell;
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tx - 7, ty);
    ctx.lineTo(tx + 7, ty);
    ctx.moveTo(tx, ty - 7);
    ctx.lineTo(tx, ty + 7);
    ctx.stroke();

    // Measured in-transit dip centroid circle
    const cx = offsetX + (tpf.centroid_pixel[0] + 0.5) * cell;
    const cy = offsetY + (tpf.centroid_pixel[1] + 0.5) * cell;
    ctx.strokeStyle = tpf.on_target ? '#10B981' : '#F43F5E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, large ? 7 : 5.5, 0, Math.PI * 2);
    ctx.stroke();

    // Offset vector line if shifted
    if (!tpf.on_target) {
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(cx, cy);
      ctx.stroke();
    }
  }, [tpf, large, resizeTick]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="tpf-centroid-canvas"
      className={`${
        large ? 'w-44 h-44 sm:w-48 sm:h-48' : 'w-32 h-32'
      } block rounded-lg border border-[rgba(148,163,184,0.14)] shrink-0`}
    />
  );
};
