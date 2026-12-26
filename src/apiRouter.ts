import { Router, Request, Response } from 'express';
import { classifyCandidate, validateClassifierInput } from './ml/classifier.ts';
import { computeHabitability, scorePlanetByName } from './ml/habitability.ts';
import { searchPlanets } from './data/planets.ts';
import { HELD_OUT_SAMPLES } from './data/samples.ts';
import { MODEL_METRICS } from './data/modelInfo.ts';
import { catalogStore } from './data/catalogStore.ts';
import { pipelineCache } from './server/pipelineCache.ts';
import { ClassifierInput } from './types.ts';

export const apiRouter = Router();

function sanitizeFilename(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'exoscope_target';
}

function parseOptionalNumber(val: unknown, min: number, max: number): number | undefined {
  if (val == null || val === '') return undefined;
  const num = Number(val);
  if (!Number.isFinite(num)) return undefined;
  return Math.max(min, Math.min(max, num));
}

// ============================================================
// ExoScope v2 Research & Production API (/api/v1/*)
// ============================================================

// 1. Sub-50ms Analytical Catalog Search over live NASA TAP + TOI snapshot
apiRouter.get('/v1/catalog/search', (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : undefined;
  const mission = (['all', 'tess', 'kepler', 'other'].includes(String(req.query.mission))
    ? String(req.query.mission)
    : 'all') as 'all' | 'tess' | 'kepler' | 'other';
  const hz = (['all', 'conservative', 'optimistic', 'any_hz'].includes(String(req.query.hz))
    ? String(req.query.hz)
    : 'all') as 'all' | 'conservative' | 'optimistic' | 'any_hz';
  const disposition = (['all', 'CONFIRMED', 'PC', 'FP'].includes(String(req.query.disposition))
    ? String(req.query.disposition)
    : 'all') as 'all' | 'CONFIRMED' | 'PC' | 'FP';
  const sort = (['score', 'year', 'radius', 'dist', 'ruwe', 'period'].includes(String(req.query.sort))
    ? String(req.query.sort)
    : 'score') as 'score' | 'year' | 'radius' | 'dist' | 'ruwe' | 'period';

  const result = catalogStore.searchCatalog({
    q,
    mission,
    hz,
    disposition,
    minRadius: parseOptionalNumber(req.query.min_radius, 0, 50),
    maxRadius: parseOptionalNumber(req.query.max_radius, 0, 50),
    minTeq: parseOptionalNumber(req.query.min_teq, 0, 5000),
    maxTeq: parseOptionalNumber(req.query.max_teq, 0, 5000),
    maxRuwe: parseOptionalNumber(req.query.max_ruwe, 0.5, 10),
    sort,
    page: parseOptionalNumber(req.query.page, 1, 500) ?? 1,
    pageSize: parseOptionalNumber(req.query.page_size, 5, 100) ?? 24,
  });

  res.json(result);
});

// 2. Live on-demand NASA Exoplanet Archive TAP Sync
apiRouter.post('/v1/catalog/sync', async (_req: Request, res: Response) => {
  try {
    const stats = await catalogStore.syncLiveNasaTap();
    res.json({ status: 'synced', ...stats });
  } catch (err: any) {
    res.status(502).json({
      error: 'NASA TAP Sync Unavailable',
      message: err?.message || 'Could not reach NASA Exoplanet Archive TAP; using cached snapshot.',
      fallback: catalogStore.getStats(),
    });
  }
});

// 3. Command-Bar Target Resolver (Planet Name, TIC/KIC ID, RA/Dec + "Needs Vetting" TESS queue)
apiRouter.get('/v1/targets/resolve', (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
  const limit = Math.min(25, Math.max(1, parseInt(String(req.query.limit || '12'), 10) || 12));
  const matches = catalogStore.resolveTargets(q, limit).map((t) => ({
    ...t,
    cached: pipelineCache.hasCached(t.target_name).cached || pipelineCache.hasCached(t.tic_id).cached,
  }));
  const needsVetting = catalogStore.getNeedsVettingQueue(10);
  res.json({ query: q, matches, needs_vetting_queue: needsVetting });
});

// 4. Target Summary (NASA TAP metadata + Gaia DR3 RUWE warning + cached vetting status)
apiRouter.get('/v1/targets/:tic_id/summary', (req: Request, res: Response) => {
  const ticId = String(req.params.tic_id || '').slice(0, 80);
  const target = catalogStore.findTarget(ticId);
  if (!target) {
    return res.status(404).json({ error: 'Target Not Found', message: `Could not resolve "${ticId}" in NASA TAP or TIC registry.` });
  }
  const cacheStatus = pipelineCache.hasCached(target.target_name) || pipelineCache.hasCached(target.tic_id);
  res.json({
    ...target,
    cached: cacheStatus.cached,
    last_analyzed_at: cacheStatus.cachedAt,
  });
});

// 5. Enqueue Async Vetting Analysis Job (returns job_id immediately)
apiRouter.post('/v1/targets/:tic_id/analyze', (req: Request, res: Response) => {
  const ticId = String(req.params.tic_id || '').slice(0, 80);
  const target = catalogStore.findTarget(ticId);
  if (!target) {
    return res.status(404).json({ error: 'Target Not Found', message: `Could not resolve "${ticId}"` });
  }

  const body = req.body || {};
  const detrendMult = parseOptionalNumber(body.detrend_window_mult, 1.5, 6.0) ?? 3.0;
  const periodogramMode: 'tls' | 'bls' = body.periodogram_mode === 'bls' ? 'bls' : 'tls';
  const lttbBudget = parseOptionalNumber(body.lttb_budget, 600, 3000) ?? 2200;

  // Optional custom physical overrides when user tweaks sliders in the workbench
  const configuredTarget = {
    ...target,
    orbital_period: parseOptionalNumber(body.orbital_period, 0.3, 1000) ?? target.orbital_period,
    transit_duration_hr: parseOptionalNumber(body.transit_duration_hr, 0.3, 36) ?? target.transit_duration_hr,
    transit_depth_ppm: parseOptionalNumber(body.transit_depth_ppm, 20, 80000) ?? target.transit_depth_ppm,
    impact_parameter: parseOptionalNumber(body.impact_parameter, 0, 1.5) ?? target.impact_parameter,
    gaia_ruwe: parseOptionalNumber(body.gaia_ruwe, 0.7, 5.0) ?? target.gaia_ruwe,
  };
  configuredTarget.gaia_ruwe_alert = configuredTarget.gaia_ruwe > 1.4;

  const job = pipelineCache.enqueueJob(configuredTarget, {
    detrend_window_mult: detrendMult,
    periodogram_mode: periodogramMode,
    lttb_budget: lttbBudget,
  });

  res.status(202).json({
    job_id: job.job_id,
    tic_id: configuredTarget.tic_id,
    target_name: configuredTarget.target_name,
    stream_url: `/api/v1/jobs/${job.job_id}/stream`,
  });
});

// 6. Server-Sent Events (SSE) Live Pipeline Telemetry + Final Vetting Payload
apiRouter.get('/v1/jobs/:job_id/stream', async (req: Request, res: Response) => {
  const jobId = String(req.params.job_id || '').slice(0, 64);
  const job = pipelineCache.getJob(jobId);
  if (!job) {
    return res.status(404).json({ error: 'Job Not Found', message: `Analysis job "${jobId}" expired or does not exist.` });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendEvent = (eventName: string, data: unknown) => {
    if (!res.writableEnded) {
      res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
    }
  };

  try {
    const payload = await pipelineCache.executeJobWithProgress(job, (stage) => {
      sendEvent('stage', stage);
    });
    sendEvent('result', payload);
    sendEvent('done', { job_id: jobId });
  } catch (err: any) {
    sendEvent('error', { message: err?.message || 'Vetting pipeline execution failed' });
  } finally {
    res.end();
  }
});

// 7. Ultra-Fast Linked Brushing Refold at custom user-clicked (period P, epoch T0)
apiRouter.post('/v1/targets/:tic_id/refold', (req: Request, res: Response) => {
  const ticId = String(req.params.tic_id || '').slice(0, 80);
  const target = catalogStore.findTarget(ticId);
  if (!target) {
    return res.status(404).json({ error: 'Target Not Found', message: `Target "${ticId}" not found.` });
  }

  const period = parseOptionalNumber(req.body?.period, 0.2, 1000);
  const t0 = parseOptionalNumber(req.body?.t0, -100000, 100000);
  const durationHr = parseOptionalNumber(req.body?.duration_hr, 0.3, 36);

  if (period == null || t0 == null) {
    return res.status(422).json({
      error: 'Invalid Refold Parameters',
      message: 'Valid numeric period (days) and t0 (epoch BTJD) are required.',
    });
  }

  const result = pipelineCache.refoldTarget(ticId, target, period, t0, durationHr);
  res.json(result);
});

// 8. Reproducible Jupyter Notebook (.ipynb) Export
apiRouter.get('/v1/targets/:tic_id/export/notebook', (req: Request, res: Response) => {
  const ticId = String(req.params.tic_id || '').slice(0, 80);
  const target = catalogStore.findTarget(ticId);
  if (!target) {
    return res.status(404).json({ error: 'Target Not Found' });
  }
  const period = parseOptionalNumber(req.query.period, 0.2, 1000);
  const win = parseOptionalNumber(req.query.window_days, 0.1, 10);
  const nb = pipelineCache.generateNotebook(target, period, win);
  const filename = `${sanitizeFilename(target.target_name)}_exoscope_v2.ipynb`;

  res.setHeader('Content-Type', 'application/x-ipynb+json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(JSON.stringify(nb, null, 2));
});

// 9. Detrended Light-Curve CSV Export
apiRouter.get('/v1/targets/:tic_id/export/csv', async (req: Request, res: Response) => {
  const ticId = String(req.params.tic_id || '').slice(0, 80);
  const target = catalogStore.findTarget(ticId);
  if (!target) {
    return res.status(404).json({ error: 'Target Not Found' });
  }
  let bundle = pipelineCache.getCachedBundle(target.target_name) || pipelineCache.getCachedBundle(target.tic_id);
  if (!bundle) {
    const job = pipelineCache.enqueueJob(target);
    await pipelineCache.executeJobWithProgress(job, () => {});
    bundle = pipelineCache.getCachedBundle(target.target_name) || pipelineCache.getCachedBundle(target.tic_id);
  }
  if (!bundle) {
    return res.status(500).json({ error: 'Export failed' });
  }
  const csv = pipelineCache.generateDetrendedCsv(bundle);
  const filename = `${sanitizeFilename(target.target_name)}_detrended_lc.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
});

// ============================================================
// Legacy v1 Compatible Endpoints (preserved for full continuity)
// ============================================================

apiRouter.get('/health', (_req: Request, res: Response) => {
  const stats = catalogStore.getStats();
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    models: {
      classifier: 'exoscope-multimodal-v2.1',
      habitability_engine: 'esi-kopparapu-2014-v2',
      catalog_size: stats.total_indexed,
      toi_queue_size: stats.toi_queue_count,
      synced_at: stats.synced_at,
    },
  });
});

apiRouter.post('/classify', (req: Request, res: Response) => {
  const body = req.body as Partial<ClassifierInput>;
  const validation = validateClassifierInput(body);
  if (!validation.valid) {
    return res.status(422).json({ error: 'Unprocessable Entity', message: validation.error });
  }
  try {
    res.json(classifyCandidate(body as ClassifierInput));
  } catch (err: any) {
    res.status(500).json({ error: 'Classification error', message: err.message });
  }
});

apiRouter.get('/samples', (_req: Request, res: Response) => {
  res.json(HELD_OUT_SAMPLES);
});

apiRouter.get('/search', (req: Request, res: Response) => {
  const q = String(req.query.q || '').slice(0, 100);
  const limit = Math.min(25, Math.max(1, parseInt(String(req.query.limit || '10'), 10) || 10));
  const resolved = catalogStore.resolveTargets(q, limit);
  if (resolved.length > 0) {
    return res.json(
      resolved.map((t) => ({
        pl_name: t.target_name,
        hostname: t.hostname,
        tic_id: t.tic_id,
        label: `${t.disposition} · ${t.planet_radius_re.toFixed(2)} R⊕`,
      }))
    );
  }
  res.json(searchPlanets(q, limit));
});

apiRouter.get('/habitability', (req: Request, res: Response) => {
  const name = String(req.query.name || '').trim().slice(0, 100);
  if (!name) {
    return res.status(400).json({ error: 'Missing parameter', message: "Query parameter 'name' is required" });
  }
  const planet = catalogStore.findPlanetByName(name);
  if (!planet) {
    const suggestions = catalogStore.resolveTargets(name, 5);
    return res.status(404).json({
      error: 'Planet Not Found',
      message: `Exoplanet "${name}" not found in current NASA TAP catalog.`,
      suggestions: suggestions.map((s) => s.target_name),
    });
  }
  res.json(scorePlanetByName(planet));
});

apiRouter.post('/habitability', (req: Request, res: Response) => {
  const body = req.body;
  if (body?.pl_rade == null || Number(body.pl_rade) <= 0) {
    return res.status(422).json({
      error: 'Unprocessable Entity',
      message: 'pl_rade (planet radius in Earth radii) must be greater than 0',
    });
  }
  try {
    res.json(computeHabitability(body));
  } catch (err: any) {
    res.status(500).json({ error: 'Scoring error', message: err.message });
  }
});

apiRouter.get('/model-info', (_req: Request, res: Response) => {
  res.json(MODEL_METRICS);
});
