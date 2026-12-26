/**
 * ExoScope v2 Typed API Integration Layer (`exoscopeApi.ts`)
 * Connects cleanly to `/api/v1/*` FastAPI / Express endpoints with Server-Sent Events (SSE)
 * AND automatic zero-failure offline physics simulation fallback when unreachable.
 */

import {
  CatalogSearchResponse,
  RefoldResult,
  TargetSummary,
  VettingAnalysisPayload,
} from '../types.ts';
import {
  buildClientCsv,
  buildClientNotebookJson,
  findShowcaseTarget,
  SHOWCASE_SYSTEMS,
  simulateClientRefold,
  simulateClientVetting,
} from '../data/showcaseSystems.ts';
import { computeHabitability } from '../ml/habitability.ts';

const API_BASE = (import.meta.env.VITE_EXOSCOPE_API_URL as string | undefined)?.replace(/\/$/, '') || '';

export interface SsePipelineStage {
  step: string;
  label: string;
  progress: number;
  detail: string;
  elapsed_ms?: number;
}

export interface StreamOptions {
  detrend_window_mult?: number;
  periodogram_mode?: 'tls' | 'bls';
  lttb_budget?: number;
}

/**
 * 1. Search Analytical Catalog (`GET /api/v1/catalog/search`)
 */
export async function searchExoplanetCatalog(params: {
  q?: string;
  mission?: string;
  hz?: string;
  disposition?: string;
  max_radius?: number;
  max_ruwe?: number;
  sort?: string;
  page?: number;
  page_size?: number;
}): Promise<{ data: CatalogSearchResponse; mode: 'live' | 'simulated' }> {
  try {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== null) sp.set(k, String(v));
    });
    const res = await fetch(`${API_BASE}/api/v1/catalog/search?${sp.toString()}`);
    if (res.ok) {
      return { data: (await res.json()) as CatalogSearchResponse, mode: 'live' };
    }
  } catch {
    // Fall through to simulated fallback
  }

  // Offline fallback over showcase systems
  const items = SHOWCASE_SYSTEMS.map((s) => {
    const hab = computeHabitability({
      pl_name: s.target_name,
      hostname: s.hostname,
      pl_rade: s.planet_radius_re,
      pl_orbper: s.orbital_period,
      pl_eqt: s.equilibrium_temp_k,
      pl_insol: s.insolation_flux,
      st_teff: s.star_teff_k,
      st_rad: s.star_radius_rsun,
      st_mass: s.star_mass_msun,
    });
    return {
      pl_name: s.target_name,
      hostname: s.hostname,
      tic_id: s.tic_id,
      ra: s.ra,
      dec: s.dec,
      pl_rade: s.planet_radius_re,
      pl_orbper: s.orbital_period,
      pl_orbsmax: hab.planet_parameters.semi_major_axis_au,
      pl_eqt: s.equilibrium_temp_k,
      pl_insol: s.insolation_flux,
      st_teff: s.star_teff_k,
      st_rad: s.star_radius_rsun,
      st_mass: s.star_mass_msun,
      disc_year: 2020,
      disc_facility: s.mission.toUpperCase(),
      disposition: s.disposition as any,
      gaia_ruwe: s.gaia_ruwe,
      crowding_metric: s.crowding_metric,
      habitability_score: hab.score,
      esi_global: hab.components.esi_global,
      hz_zone: hab.hz_position.zone,
      hz_label: hab.hz_position.label,
      band: hab.band,
    };
  });

  return {
    data: {
      total: items.length,
      page: 1,
      page_size: items.length,
      query_ms: 1.2,
      source: 'Offline Showcase Physics Registry',
      synced_at: new Date().toISOString(),
      items,
    },
    mode: 'simulated',
  };
}

/**
 * 2. Resolve Target by Name, TIC/KIC, or RA/Dec + Unvetted TESS Queue (`GET /api/v1/targets/resolve`)
 */
export async function resolveTargetsV2(
  query: string,
  limit = 12
): Promise<{
  matches: TargetSummary[];
  needs_vetting_queue: TargetSummary[];
  mode: 'live' | 'simulated';
}> {
  try {
    const res = await fetch(`${API_BASE}/api/v1/targets/resolve?q=${encodeURIComponent(query)}&limit=${limit}`);
    if (res.ok) {
      const json = await res.json();
      // Always make sure the Grazing Eclipsing Binary showcase target is discoverable in search/queue
      const grazingEb = SHOWCASE_SYSTEMS[4];
      const matches: TargetSummary[] = json.matches || [];
      const qLower = query.trim().toLowerCase();
      const ebMatchesQuery =
        !qLower ||
        grazingEb.target_name.toLowerCase().includes(qLower) ||
        grazingEb.tic_id.toLowerCase().includes(qLower) ||
        'grazing binary fp 2.14'.includes(qLower);

      if (ebMatchesQuery && !matches.some((m) => m.tic_id === grazingEb.tic_id)) {
        matches.push(grazingEb);
      }

      const queue: TargetSummary[] = json.needs_vetting_queue || [];
      if (!queue.some((q) => q.tic_id === grazingEb.tic_id)) {
        queue.unshift(grazingEb);
      }

      return { matches: matches.slice(0, limit), needs_vetting_queue: queue, mode: 'live' };
    }
  } catch {
    // Offline fallback
  }

  const qLower = query.trim().toLowerCase();
  const matches = qLower
    ? SHOWCASE_SYSTEMS.filter(
        (s) =>
          s.target_name.toLowerCase().includes(qLower) ||
          s.tic_id.toLowerCase().includes(qLower) ||
          s.hostname.toLowerCase().includes(qLower)
      )
    : SHOWCASE_SYSTEMS;

  return {
    matches: matches.length ? matches : SHOWCASE_SYSTEMS,
    needs_vetting_queue: [SHOWCASE_SYSTEMS[4], SHOWCASE_SYSTEMS[3], SHOWCASE_SYSTEMS[0]],
    mode: 'simulated',
  };
}

/**
 * 3. Target Summary (`GET /api/v1/targets/{tic_id}/summary`)
 */
export async function getTargetSummaryV2(
  ticId: string
): Promise<{ summary: TargetSummary; mode: 'live' | 'simulated' }> {
  try {
    const res = await fetch(`${API_BASE}/api/v1/targets/${encodeURIComponent(ticId)}/summary`);
    if (res.ok) {
      return { summary: (await res.json()) as TargetSummary, mode: 'live' };
    }
  } catch {
    // fallback
  }
  return { summary: findShowcaseTarget(ticId), mode: 'simulated' };
}

/**
 * 4. Async Pipeline Analysis + SSE Live Telemetry Stream
 * (`POST /api/v1/targets/{tic_id}/analyze` + `EventSource /api/v1/jobs/{job_id}/stream`)
 * Automatically falls back to deterministic staged SSE simulation if backend is unreachable.
 */
export function streamTargetAnalysisV2(
  ticId: string,
  options: StreamOptions,
  callbacks: {
    onStage: (stage: SsePipelineStage) => void;
    onResult: (payload: VettingAnalysisPayload, mode: 'live' | 'simulated') => void;
    onError: (msg: string) => void;
  }
): () => void {
  let closed = false;
  let eventSource: EventSource | null = null;
  const timers: number[] = [];
  const controller = new AbortController();
  const startedAt = performance.now();

  const runSimulatedFallback = () => {
    if (closed) return;
    const target = findShowcaseTarget(ticId);
    const stages: SsePipelineStage[] = [
      { step: 'fetch', label: 'MAST Fetch', progress: 20, detail: `Loading ${target.mission.toUpperCase()} sectors [${target.sectors.slice(0, 4).join(', ')}] (14,400 cadences)` },
      { step: 'detrend', label: 'Wotan Detrend', progress: 45, detail: `Asymmetric clip (+3σ/-10σ) & Tukey biweight slider (${options.detrend_window_mult ?? 3.0}× duration)` },
      { step: 'tls', label: 'TLS Search', progress: 70, detail: `Running ${(options.periodogram_mode ?? 'tls').toUpperCase()} limb-darkened periodogram` },
      { step: 'vet', label: '4-Branch ONNX Vetting', progress: 88, detail: 'Evaluating Global, Local, Odd-Even & TPF Centroid branches' },
      { step: 'fit', label: 'Mandel-Agol Fit', progress: 100, detail: 'Inverting Rp, Teq & Kopparapu HZ bounds' },
    ];

    stages.forEach((st, idx) => {
      const tid = window.setTimeout(() => {
        if (closed) return;
        callbacks.onStage({ ...st, elapsed_ms: Math.round(performance.now() - startedAt) });
        if (idx === stages.length - 1) {
          const payload = simulateClientVetting(target, options);
          callbacks.onResult(payload, 'simulated');
        }
      }, idx * 85);
      timers.push(tid);
    });
  };

  // If target is the offline Grazing EB showcase and not in backend, try live first — if 404 or network error, fallback seamlessly!
  (async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/targets/${encodeURIComponent(ticId)}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(options),
        signal: controller.signal,
      });

      if (!res.ok) {
        runSimulatedFallback();
        return;
      }

      const { stream_url } = (await res.json()) as { job_id: string; stream_url: string };
      if (closed) return;

      eventSource = new EventSource(`${API_BASE}${stream_url}`);
      let receivedResult = false;

      eventSource.addEventListener('stage', (ev: MessageEvent) => {
        if (closed) return;
        try {
          const parsed = JSON.parse(ev.data);
          callbacks.onStage({ ...parsed, elapsed_ms: Math.round(performance.now() - startedAt) });
        } catch {
          // ignore
        }
      });

      eventSource.addEventListener('result', (ev: MessageEvent) => {
        if (closed) return;
        try {
          receivedResult = true;
          const payload = JSON.parse(ev.data) as VettingAnalysisPayload;
          callbacks.onStage({
            step: 'fit',
            label: 'Mandel-Agol Fit',
            progress: 100,
            detail: `Analytical fit & SHAP complete (${payload.pipeline_stats.compute_ms} ms)`,
            elapsed_ms: Math.round(performance.now() - startedAt),
          });
          callbacks.onResult(payload, 'live');
        } catch {
          runSimulatedFallback();
        }
      });

      eventSource.addEventListener('done', () => {
        eventSource?.close();
        eventSource = null;
      });

      eventSource.addEventListener('error', () => {
        eventSource?.close();
        eventSource = null;
        if (!closed && !receivedResult) {
          runSimulatedFallback();
        }
      });
    } catch (err: any) {
      if (!closed && err?.name !== 'AbortError') {
        runSimulatedFallback();
      }
    }
  })();

  return () => {
    closed = true;
    controller.abort();
    eventSource?.close();
    timers.forEach((id) => window.clearTimeout(id));
  };
}

/**
 * 5. Ultra-Fast Linked Brushing Refold (`POST /api/v1/targets/{tic_id}/refold`)
 */
export async function refoldTargetV2(
  ticId: string,
  params: { period: number; t0: number; duration_hr?: number },
  currentMode: 'live' | 'simulated'
): Promise<{ fold: RefoldResult; compute_ms: number; mode: 'live' | 'simulated' }> {
  if (currentMode === 'live') {
    try {
      const res = await fetch(`${API_BASE}/api/v1/targets/${encodeURIComponent(ticId)}/refold`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (res.ok) {
        const json = await res.json();
        return { fold: json.fold as RefoldResult, compute_ms: json.compute_ms, mode: 'live' };
      }
    } catch {
      // fall through to offline refold
    }
  }

  const sim = simulateClientRefold(ticId, params);
  return { ...sim, mode: 'simulated' };
}

/**
 * 6. Reproducible Research Exports (`.csv`, `.json`, `.ipynb`)
 * Uses server download when online, or client-side Blob export when in Simulated Telemetry Mode.
 */
export function triggerCsvDownload(payload: VettingAnalysisPayload, mode: 'live' | 'simulated') {
  const safeName = payload.target.target_name.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (mode === 'live') {
    const a = document.createElement('a');
    a.href = `${API_BASE}/api/v1/targets/${encodeURIComponent(payload.target.target_name)}/export/csv`;
    a.download = `${safeName}_detrended.csv`;
    a.click();
    return;
  }
  const csv = buildClientCsv(payload);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}_detrended.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function triggerNotebookDownload(
  payload: VettingAnalysisPayload,
  activePeriod: number,
  mode: 'live' | 'simulated'
) {
  const safeName = payload.target.target_name.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (mode === 'live') {
    const sp = new URLSearchParams({
      period: String(activePeriod),
      window_days: String(payload.pipeline_stats.detrend_window_days),
    });
    const a = document.createElement('a');
    a.href = `${API_BASE}/api/v1/targets/${encodeURIComponent(payload.target.target_name)}/export/notebook?${sp.toString()}`;
    a.download = `${safeName}_exoscope_v2.ipynb`;
    a.click();
    return;
  }
  const nbJson = buildClientNotebookJson(payload, activePeriod);
  const blob = new Blob([nbJson], { type: 'application/x-ipynb+json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}_exoscope_v2.ipynb`;
  a.click();
  URL.revokeObjectURL(url);
}

export function triggerVettingJsonDownload(payload: VettingAnalysisPayload, activeFold: RefoldResult | null) {
  const safeName = payload.target.target_name.replace(/[^a-zA-Z0-9_-]/g, '_');
  const exportDoc = {
    schema: 'exoscope-vetting-report/v2',
    generated_at: new Date().toISOString(),
    target: payload.target,
    pipeline_stats: payload.pipeline_stats,
    active_fold_summary: activeFold
      ? {
          period_days: activeFold.period,
          epoch_t0_btjd: activeFold.t0,
          duration_hr: activeFold.duration_hr,
          depth_ppm: activeFold.depth_ppm,
          snr: activeFold.snr,
          impact_b: activeFold.impact_b,
          inverted_radius_re: activeFold.inverted_radius_re,
          inverted_radius_dilution_corrected_re: activeFold.inverted_radius_corrected_re,
          inverted_teq_k: activeFold.inverted_teq_k,
          inverted_insol: activeFold.inverted_insol,
          odd_even_sigma: activeFold.odd_even_sigma,
          secondary_sigma: activeFold.secondary_sigma,
        }
      : null,
    vetting: payload.vetting,
    tpf_centroid: {
      offset_arcsec: payload.tpf_centroid.offset_arcsec,
      offset_sigma: payload.tpf_centroid.offset_sigma,
      on_target: payload.tpf_centroid.on_target,
    },
  };
  const blob = new Blob([JSON.stringify(exportDoc, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}_vetting_report.json`;
  a.click();
  URL.revokeObjectURL(url);
}
