/**
 * ExoScope v2 Offline/Fallback Scientific Showcase Systems & Astrophysical Simulator
 * Contains 5 calibrated astrophysical benchmark systems:
 *  1. TOI-700 d (TESS Conservative HZ Rocky World, RUWE = 1.01)
 *  2. TRAPPIST-1 e (M8V 7-Planet Resonant System, RUWE = 1.08)
 *  3. Kepler-186 f (Outer Conservative HZ Earth-sized World, RUWE = 1.04)
 *  4. WASP-12 b (Ultra-Hot Jupiter with Elevated Gaia RUWE = 1.56 Binary Alert)
 *  5. TIC 307210830 (Grazing Eclipsing Binary False Positive: V-shape, Odd-Even Mismatch, RUWE = 2.14)
 *
 * Also powers deterministic client-side simulation fallback when the backend is unreachable,
 * guaranteeing 100% functional charts, periodogram linked brushing, 3D orrery, and .ipynb/.csv exports.
 */

import {
  asymmetricSigmaClip,
  computePeriodogram,
  computeTpfCentroidMap,
  downsampleLTTB,
  generateMultiSectorLightCurve,
  refoldLightCurve,
  wotanBiweightDetrend,
} from '../ml/signalProcessing.ts';
import { evaluateMultiModalVetting } from '../ml/vettingEngine.ts';
import { PhotometryPoint, RefoldResult, TargetSummary, VettingAnalysisPayload } from '../types.ts';

export const SHOWCASE_SYSTEMS: TargetSummary[] = [
  {
    tic_id: 'TIC 150428135',
    target_name: 'TOI-700 d',
    hostname: 'TOI-700',
    mission: 'tess',
    disposition: 'CONFIRMED',
    ra: 97.0967,
    dec: -65.5793,
    sectors: [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 27, 28, 30, 31, 33, 34, 35, 36, 37, 38, 61, 62, 63, 64, 65, 66, 67, 68, 69],
    orbital_period: 37.424,
    transit_duration_hr: 3.18,
    transit_depth_ppm: 648,
    planet_radius_re: 1.14,
    impact_parameter: 0.22,
    equilibrium_temp_k: 269,
    insolation_flux: 0.86,
    star_teff_k: 3480,
    star_radius_rsun: 0.42,
    star_mass_msun: 0.415,
    star_logg: 4.81,
    distance_ly: 101.4,
    gaia_ruwe: 1.01,
    gaia_ruwe_alert: false,
    gaia_verified: true,
    crowding_metric: 0.99,
    crowding_alert: false,
    dilution_radius_factor: 1.005,
    cached: true,
  },
  {
    tic_id: 'TIC 278892590',
    target_name: 'TRAPPIST-1 e',
    hostname: 'TRAPPIST-1',
    mission: 'tess',
    disposition: 'CONFIRMED',
    ra: 346.6223,
    dec: -5.0414,
    sectors: [2, 29, 70],
    orbital_period: 6.101,
    transit_duration_hr: 0.95,
    transit_depth_ppm: 4950,
    planet_radius_re: 0.92,
    impact_parameter: 0.19,
    equilibrium_temp_k: 251,
    insolation_flux: 0.66,
    star_teff_k: 2566,
    star_radius_rsun: 0.121,
    star_mass_msun: 0.0898,
    star_logg: 5.24,
    distance_ly: 39.5,
    gaia_ruwe: 1.08,
    gaia_ruwe_alert: false,
    gaia_verified: true,
    crowding_metric: 0.97,
    crowding_alert: false,
    dilution_radius_factor: 1.015,
    cached: true,
  },
  {
    tic_id: 'KIC 8120608',
    target_name: 'Kepler-186 f',
    hostname: 'Kepler-186',
    mission: 'kepler',
    disposition: 'CONFIRMED',
    ra: 298.6527,
    dec: 43.955,
    sectors: [14, 15, 41, 54],
    orbital_period: 129.944,
    transit_duration_hr: 5.1,
    transit_depth_ppm: 490,
    planet_radius_re: 1.17,
    impact_parameter: 0.24,
    equilibrium_temp_k: 188,
    insolation_flux: 0.29,
    star_teff_k: 3755,
    star_radius_rsun: 0.523,
    star_mass_msun: 0.544,
    star_logg: 4.74,
    distance_ly: 582.0,
    gaia_ruwe: 1.04,
    gaia_ruwe_alert: false,
    gaia_verified: true,
    crowding_metric: 0.95,
    crowding_alert: false,
    dilution_radius_factor: 1.026,
    cached: true,
  },
  {
    tic_id: 'TIC 86396382',
    target_name: 'WASP-12 b',
    hostname: 'WASP-12',
    mission: 'tess',
    disposition: 'CONFIRMED',
    ra: 97.6367,
    dec: 29.6723,
    sectors: [20, 43, 44, 45, 71],
    orbital_period: 1.0914,
    transit_duration_hr: 3.01,
    transit_depth_ppm: 13850,
    planet_radius_re: 21.3,
    impact_parameter: 0.35,
    equilibrium_temp_k: 2580,
    insolation_flux: 9400,
    star_teff_k: 6300,
    star_radius_rsun: 1.63,
    star_mass_msun: 1.43,
    star_logg: 4.17,
    distance_ly: 1410,
    gaia_ruwe: 1.56,
    gaia_ruwe_alert: true,
    gaia_verified: true,
    crowding_metric: 0.89,
    crowding_alert: false,
    dilution_radius_factor: 1.06,
    cached: true,
  },
  {
    tic_id: 'TIC 307210830',
    target_name: 'Grazing EB (TIC 307210830)',
    hostname: 'TIC 307210830',
    mission: 'tess',
    disposition: 'FP',
    ra: 124.4821,
    dec: -41.7294,
    sectors: [7, 8, 34, 61],
    orbital_period: 4.628,
    transit_duration_hr: 2.15,
    transit_depth_ppm: 34200,
    planet_radius_re: 19.8,
    impact_parameter: 1.14,
    equilibrium_temp_k: 1240,
    insolation_flux: 420,
    star_teff_k: 5620,
    star_radius_rsun: 1.12,
    star_mass_msun: 1.02,
    star_logg: 4.35,
    distance_ly: 845,
    gaia_ruwe: 2.14,
    gaia_ruwe_alert: true,
    gaia_verified: true,
    crowding_metric: 0.64,
    crowding_alert: true,
    dilution_radius_factor: 1.25,
    cached: true,
  },
];

// Client-side bundle cache so offline linked brushing (/refold) runs in <8ms!
const clientBundleCache = new Map<string, { target: TargetSummary; times: number[]; detrended: number[]; payload: VettingAnalysisPayload }>();

export function findShowcaseTarget(query: string): TargetSummary {
  const norm = query.toLowerCase().replace(/[^a-z0-9]/g, '');
  const exact = SHOWCASE_SYSTEMS.find(
    (s) =>
      s.target_name.toLowerCase().replace(/[^a-z0-9]/g, '') === norm ||
      s.tic_id.toLowerCase().replace(/[^a-z0-9]/g, '') === norm ||
      s.target_name.toLowerCase().includes(query.toLowerCase())
  );
  return exact || SHOWCASE_SYSTEMS[0];
}

export function simulateClientVetting(
  target: TargetSummary,
  options: { detrend_window_mult?: number; periodogram_mode?: 'tls' | 'bls'; lttb_budget?: number } = {}
): VettingAnalysisPayload {
  const tStart = performance.now();
  const detrendMult = options.detrend_window_mult ?? 3.0;
  const mode = options.periodogram_mode ?? 'tls';
  const lttbBudget = options.lttb_budget ?? 2200;

  const isEb = target.disposition === 'FP' || target.disposition === 'FA' || target.impact_parameter > 0.98 || target.transit_depth_ppm > 26000;
  const isBlended = target.crowding_metric < 0.72 || target.gaia_ruwe >= 2.0;

  const secondaryPlanet = target.target_name.startsWith('TOI-700')
    ? { period: 9.977, depthPpm: 480, durationHr: 2.3, t0Offset: 4.1 }
    : target.target_name.startsWith('TRAPPIST-1')
    ? { period: 9.206, depthPpm: 6400, durationHr: 1.05, t0Offset: 2.8 }
    : target.orbital_period > 4 && !isEb
    ? {
        period: Math.round(target.orbital_period * 1.62 * 1000) / 1000,
        depthPpm: Math.max(140, Math.round(target.transit_depth_ppm * 0.68)),
        durationHr: Math.round(target.transit_duration_hr * 1.15 * 10) / 10,
        t0Offset: target.orbital_period * 0.42,
      }
    : undefined;

  const lc = generateMultiSectorLightCurve({
    seedId: `${target.tic_id}:${target.target_name}`,
    periodDays: target.orbital_period,
    durationHr: target.transit_duration_hr,
    depthPpm: target.transit_depth_ppm,
    impactB: target.impact_parameter,
    starTeffK: target.star_teff_k,
    isEclipsingBinary: isEb,
    isBlendedBackground: isBlended,
    secondaryPlanet,
    numPoints: 14400,
  });

  const windowDays = Math.max(0.28, Math.min(4.5, (target.transit_duration_hr / 24) * detrendMult));
  const clipped = asymmetricSigmaClip(lc.times, lc.pdcsapFlux, 3.0, 10.0);
  const { trend, detrended } = wotanBiweightDetrend(clipped.times, clipped.fluxes, windowDays, 5.0);

  const sapPoints: PhotometryPoint[] = lc.times.map((t, i) => ({ t, flux: lc.sapFlux[i] }));
  const pdcsapPoints: PhotometryPoint[] = clipped.times.map((t, i) => ({ t, flux: clipped.fluxes[i] }));
  const trendPoints: PhotometryPoint[] = clipped.times.map((t, i) => ({ t, flux: trend[i] }));
  const detrendedPoints: PhotometryPoint[] = clipped.times.map((t, i) => ({ t, flux: detrended[i] }));

  const sapLttb = downsampleLTTB(sapPoints, lttbBudget);
  const pdcsapLttb = downsampleLTTB(pdcsapPoints, lttbBudget);
  const trendLttb = downsampleLTTB(trendPoints, Math.min(900, lttbBudget));
  const detrendedLttb = downsampleLTTB(detrendedPoints, lttbBudget);

  const { spectrum, peaks } = computePeriodogram(clipped.times, detrended, {
    targetPeriod: target.orbital_period,
    targetT0: lc.t0,
    targetDurationHr: target.transit_duration_hr,
    targetDepthPpm: target.transit_depth_ppm,
    secondaryPlanetPeriod: secondaryPlanet?.period,
    secondaryPlanetT0: secondaryPlanet ? lc.t0 + secondaryPlanet.t0Offset : undefined,
    secondaryPlanetDepthPpm: secondaryPlanet?.depthPpm,
    starTeffK: target.star_teff_k,
    mode,
  });

  const activeFold = refoldLightCurve(clipped.times, detrended, {
    period: target.orbital_period,
    t0: lc.t0,
    durationHr: target.transit_duration_hr,
    depthPpm: target.transit_depth_ppm,
    impactB: target.impact_parameter,
    starTeffK: target.star_teff_k,
    starRadiusRsun: target.star_radius_rsun,
    starMassMsun: target.star_mass_msun,
    crowdingMetric: target.crowding_metric,
  });

  const tpfCentroid = computeTpfCentroidMap({
    seedId: `${target.tic_id}:${target.target_name}`,
    depthPpm: target.transit_depth_ppm,
    crowdingMetric: target.crowding_metric,
    gaiaRuwe: target.gaia_ruwe,
    isBlended,
  });

  const vetting = evaluateMultiModalVetting({
    target,
    fold: activeFold,
    tpf: tpfCentroid,
    sde: peaks[0]?.sde ?? 12.0,
  });

  const payload: VettingAnalysisPayload = {
    job_id: `sim_${Date.now().toString(36)}`,
    target: { ...target, cached: true, last_analyzed_at: new Date().toISOString() },
    pipeline_stats: {
      raw_cadence_count: lc.times.length,
      clipped_outliers_up: clipped.clippedUp,
      clipped_outliers_down: clipped.clippedDown,
      lttb_points: detrendedLttb.length,
      payload_reduction_pct: Math.round((1 - detrendedLttb.length / lc.times.length) * 1000) / 10,
      detrend_method: "Wotan Tukey's Biweight (c = 5.0)",
      detrend_window_days: Math.round(windowDays * 1000) / 1000,
      periodogram_mode: mode,
      compute_ms: Math.max(12, Math.round(performance.now() - tStart)),
      cache_hit: false,
    },
    transit_epochs: lc.transitEpochs,
    sap_raw_lttb: sapLttb,
    pdcsap_raw_lttb: pdcsapLttb,
    wotan_trend_lttb: trendLttb,
    detrended_lttb: detrendedLttb,
    periodogram: spectrum,
    periodogram_peaks: peaks,
    active_fold: activeFold,
    tpf_centroid: tpfCentroid,
    vetting,
  };

  clientBundleCache.set(target.target_name.toLowerCase(), { target, times: clipped.times, detrended, payload });
  clientBundleCache.set(target.tic_id.toLowerCase(), { target, times: clipped.times, detrended, payload });
  return payload;
}

export function simulateClientRefold(
  targetId: string,
  params: { period: number; t0: number; duration_hr?: number }
): { fold: RefoldResult; compute_ms: number } {
  const t0Ms = performance.now();
  const cached = clientBundleCache.get(targetId.toLowerCase()) || Array.from(clientBundleCache.values())[0];
  const target = cached ? cached.target : findShowcaseTarget(targetId);
  const times = cached?.times ?? [];
  const detrended = cached?.detrended ?? [];

  const fold = refoldLightCurve(times, detrended, {
    period: params.period,
    t0: params.t0,
    durationHr: params.duration_hr ?? target.transit_duration_hr,
    depthPpm: target.transit_depth_ppm,
    impactB: target.impact_parameter,
    starTeffK: target.star_teff_k,
    starRadiusRsun: target.star_radius_rsun,
    starMassMsun: target.star_mass_msun,
    crowdingMetric: target.crowding_metric,
  });

  return { fold, compute_ms: Math.max(1, Math.round(performance.now() - t0Ms)) };
}

export function buildClientNotebookJson(payload: VettingAnalysisPayload, activePeriod: number): string {
  const t = payload.target;
  const nb = {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {
      kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' },
      language_info: { name: 'python', version: '3.11' },
    },
    cells: [
      {
        cell_type: 'markdown',
        metadata: {},
        source: [
          `# ExoScope v2 Reproducible Transit Vetting — ${t.target_name} (${t.tic_id})\n`,
          `- **Mission**: ${t.mission.toUpperCase()} | **Gaia DR3 RUWE**: ${t.gaia_ruwe.toFixed(2)}\n`,
          `- **Period**: ${activePeriod.toFixed(4)} d | **Radius**: ${t.planet_radius_re.toFixed(2)} R_earth\n`,
        ],
      },
      {
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [
          'import lightkurve as lk\n',
          'from wotan import flatten\n',
          'from transitleastsquares import transitleastsquares\n',
          '\n',
          `sr = lk.search_lightcurve("${t.tic_id}", author="${t.mission === 'tess' ? 'SPOC' : 'Kepler'}")\n`,
          'lc = sr.download_all().stitch().remove_nans().normalize()\n',
          'lc_clean = lc.remove_outliers(sigma_upper=3.0, sigma_lower=10.0)\n',
          `flat, trend = flatten(lc_clean.time.value, lc_clean.flux.value, method="biweight", window_length=${payload.pipeline_stats.detrend_window_days}, return_trend=True)\n`,
        ],
      },
      {
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [
          `model = transitleastsquares(lc_clean.time.value, flat)\n`,
          `results = model.power(period_min=${Math.max(0.4, activePeriod * 0.4).toFixed(2)}, period_max=${(activePeriod * 2.1).toFixed(2)})\n`,
          `print(f"Best TLS Period: {results.period:.4f} d | SDE: {results.SDE:.2f}")\n`,
        ],
      },
    ],
  };
  return JSON.stringify(nb, null, 2);
}

export function buildClientCsv(payload: VettingAnalysisPayload): string {
  const rows = ['btjd_days,pdcsap_flux_detrended,wotan_trend'];
  const n = payload.detrended_lttb.length;
  for (let i = 0; i < n; i++) {
    const pt = payload.detrended_lttb[i];
    const tr = payload.wotan_trend_lttb[Math.min(payload.wotan_trend_lttb.length - 1, Math.floor((i / Math.max(1, n - 1)) * (payload.wotan_trend_lttb.length - 1)))];
    rows.push(`${pt.t.toFixed(4)},${pt.flux.toFixed(6)},${(tr?.flux ?? 1.0).toFixed(6)}`);
  }
  return rows.join('\n');
}
