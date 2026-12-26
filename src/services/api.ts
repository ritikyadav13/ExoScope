/**
 * API Client for ExoScope v2
 * Connects React Observatory UI to Express/SSE backend endpoints with clean error handling.
 */

import {
  CatalogSearchResponse,
  ClassifierInput,
  ClassifierResult,
  HabitabilityResult,
  HeldOutSample,
  ModelMetrics,
  RefoldResult,
  TargetSummary,
  VettingAnalysisPayload,
} from '../types.ts';
import { classifyCandidate } from '../ml/classifier.ts';
import { computeHabitability, scorePlanetByName } from '../ml/habitability.ts';
import { findPlanetByName, searchPlanets } from '../data/planets.ts';
import { HELD_OUT_SAMPLES } from '../data/samples.ts';
import { MODEL_METRICS } from '../data/modelInfo.ts';

const BASE_URL = '';

export interface PipelineStageEvent {
  step: string;
  label: string;
  progress: number;
  detail: string;
}

export async function resolveTargets(query: string, limit = 12): Promise<{
  query: string;
  matches: TargetSummary[];
  needs_vetting_queue: TargetSummary[];
}> {
  const res = await fetch(`${BASE_URL}/api/v1/targets/resolve?q=${encodeURIComponent(query)}&limit=${limit}`);
  if (!res.ok) throw new Error(`Target resolution failed (${res.status})`);
  return await res.json();
}

export async function fetchTargetSummary(ticId: string): Promise<TargetSummary> {
  const res = await fetch(`${BASE_URL}/api/v1/targets/${encodeURIComponent(ticId)}/summary`);
  if (!res.ok) throw new Error(`Target "${ticId}" not found`);
  return await res.json();
}

/**
 * Enqueues an async vetting job and streams real-time SSE pipeline telemetry
 * (Fetch -> Wotan Detrend -> TLS -> Multi-Modal Vet) until the final LTTB payload arrives.
 */
export function runTargetVettingStream(
  ticId: string,
  options: {
    detrend_window_mult?: number;
    periodogram_mode?: 'tls' | 'bls';
    lttb_budget?: number;
    orbital_period?: number;
    transit_duration_hr?: number;
    transit_depth_ppm?: number;
    impact_parameter?: number;
    gaia_ruwe?: number;
  },
  callbacks: {
    onStage: (stage: PipelineStageEvent) => void;
    onResult: (payload: VettingAnalysisPayload) => void;
    onError: (message: string) => void;
  }
): () => void {
  let closed = false;
  let eventSource: EventSource | null = null;
  const controller = new AbortController();

  (async () => {
    try {
      const enqueueRes = await fetch(`${BASE_URL}/api/v1/targets/${encodeURIComponent(ticId)}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(options),
        signal: controller.signal,
      });

      if (!enqueueRes.ok) {
        const err = await enqueueRes.json().catch(() => ({}));
        throw new Error(err.message || `Failed to enqueue analysis (${enqueueRes.status})`);
      }

      const { stream_url } = (await enqueueRes.json()) as { job_id: string; stream_url: string };
      if (closed) return;

      eventSource = new EventSource(`${BASE_URL}${stream_url}`);

      eventSource.addEventListener('stage', (ev: MessageEvent) => {
        if (closed) return;
        try {
          callbacks.onStage(JSON.parse(ev.data));
        } catch {
          // ignore malformed stage
        }
      });

      eventSource.addEventListener('result', (ev: MessageEvent) => {
        if (closed) return;
        try {
          callbacks.onResult(JSON.parse(ev.data));
        } catch (err: any) {
          callbacks.onError(err?.message || 'Failed to parse vetting result');
        }
      });

      eventSource.addEventListener('done', () => {
        eventSource?.close();
        eventSource = null;
      });

      eventSource.addEventListener('error', (ev: Event) => {
        if (closed) return;
        const msgEvent = ev as MessageEvent;
        if (msgEvent.data) {
          try {
            const parsed = JSON.parse(msgEvent.data);
            callbacks.onError(parsed.message || 'Pipeline stream error');
          } catch {
            callbacks.onError('Pipeline stream error');
          }
        }
        eventSource?.close();
        eventSource = null;
      });
    } catch (err: any) {
      if (!closed && err?.name !== 'AbortError') {
        callbacks.onError(err?.message || 'Failed to start vetting pipeline');
      }
    }
  })();

  return () => {
    closed = true;
    controller.abort();
    eventSource?.close();
  };
}

/**
 * Ultra-fast Linked Brushing refold at a user-clicked (Period P, Epoch T0)
 */
export async function refoldTargetPeriod(
  ticId: string,
  params: { period: number; t0: number; duration_hr?: number }
): Promise<{ fold: RefoldResult; compute_ms: number }> {
  const res = await fetch(`${BASE_URL}/api/v1/targets/${encodeURIComponent(ticId)}/refold`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Refold failed (${res.status})`);
  }
  return await res.json();
}

export async function searchCatalogV1(params: {
  q?: string;
  mission?: string;
  hz?: string;
  disposition?: string;
  min_radius?: number;
  max_radius?: number;
  max_ruwe?: number;
  sort?: string;
  page?: number;
  page_size?: number;
}): Promise<CatalogSearchResponse> {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '' && v !== null) sp.set(k, String(v));
  });
  const res = await fetch(`${BASE_URL}/api/v1/catalog/search?${sp.toString()}`);
  if (!res.ok) throw new Error(`Catalog search failed (${res.status})`);
  return await res.json();
}

export async function syncLiveNasaCatalog(): Promise<{
  status: string;
  added: number;
  total: number;
  synced_at: string;
  latency_ms: number;
}> {
  const res = await fetch(`${BASE_URL}/api/v1/catalog/sync`, { method: 'POST' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'NASA TAP sync unavailable');
  return data;
}

export function getNotebookExportUrl(ticId: string, period?: number, windowDays?: number): string {
  const sp = new URLSearchParams();
  if (period != null) sp.set('period', String(period));
  if (windowDays != null) sp.set('window_days', String(windowDays));
  const qs = sp.toString();
  return `${BASE_URL}/api/v1/targets/${encodeURIComponent(ticId)}/export/notebook${qs ? `?${qs}` : ''}`;
}

export function getCsvExportUrl(ticId: string): string {
  return `${BASE_URL}/api/v1/targets/${encodeURIComponent(ticId)}/export/csv`;
}

// ============================================================
// Legacy v1 Compatible Client Functions
// ============================================================

export async function fetchHealth(): Promise<{ status: string; models: any }> {
  try {
    const res = await fetch(`${BASE_URL}/api/health`);
    if (res.ok) return await res.json();
  } catch {
    // fallback
  }
  return { status: 'healthy', models: { classifier: 'exoscope-multimodal-v2.1', habitability: 'esi-kopparapu-2014-v2' } };
}

export async function classifyTransit(params: ClassifierInput): Promise<ClassifierResult> {
  try {
    const res = await fetch(`${BASE_URL}/api/classify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (res.ok) return await res.json();
  } catch {
    // fallback
  }
  return classifyCandidate(params);
}

export async function fetchSamples(): Promise<HeldOutSample[]> {
  try {
    const res = await fetch(`${BASE_URL}/api/samples`);
    if (res.ok) return await res.json();
  } catch {
    // fallback
  }
  return HELD_OUT_SAMPLES;
}

export async function searchPlanetNames(query: string): Promise<{ pl_name: string; hostname: string; label?: string }[]> {
  try {
    const res = await fetch(`${BASE_URL}/api/search?q=${encodeURIComponent(query)}`);
    if (res.ok) return await res.json();
  } catch {
    // fallback
  }
  return searchPlanets(query, 8);
}

export async function fetchHabitabilityByName(name: string): Promise<HabitabilityResult> {
  try {
    const res = await fetch(`${BASE_URL}/api/habitability?name=${encodeURIComponent(name)}`);
    if (res.ok) return await res.json();
    if (res.status === 404) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || `Exoplanet "${name}" not found.`);
    }
  } catch (e: any) {
    if (e.message && e.message.includes('not found')) throw e;
  }
  const planet = findPlanetByName(name);
  if (!planet) throw new Error(`Exoplanet "${name}" not found in catalog.`);
  return scorePlanetByName(planet);
}

export async function scoreManualHabitability(params: any): Promise<HabitabilityResult> {
  try {
    const res = await fetch(`${BASE_URL}/api/habitability`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    if (res.ok) return await res.json();
  } catch {
    // fallback
  }
  return computeHabitability(params);
}

export async function fetchModelInfo(): Promise<ModelMetrics> {
  try {
    const res = await fetch(`${BASE_URL}/api/model-info`);
    if (res.ok) return await res.json();
  } catch {
    // fallback
  }
  return MODEL_METRICS;
}
