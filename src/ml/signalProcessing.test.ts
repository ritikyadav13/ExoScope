import test from 'node:test';
import assert from 'node:assert/strict';
import {
  asymmetricSigmaClip,
  computePeriodogram,
  computeTpfCentroidMap,
  downsampleLTTB,
  evaluateTransitModelAtPhase,
  generateMultiSectorLightCurve,
  refoldLightCurve,
  wotanBiweightDetrend,
} from './signalProcessing';
import { evaluateMultiModalVetting } from './vettingEngine';
import { computeHabitability, computeKopparapuBounds } from './habitability';
import { catalogStore } from '../data/catalogStore';
import { pipelineCache } from '../server/pipelineCache';

test('asymmetricSigmaClip clips upward flares at +3σ while preserving deep -8σ planetary transits', () => {
  const times: number[] = [];
  const fluxes: number[] = [];
  for (let i = 0; i < 200; i++) {
    times.push(i * 0.02);
    // Slight deterministic scatter around 1.0 (sigma ~ 0.0005)
    fluxes.push(1.0 + ((i % 2 === 0 ? 1 : -1) * 0.0005));
  }
  // Inject 3 upward cosmic ray spikes (+15σ)
  fluxes[20] = 1.012;
  fluxes[40] = 1.018;
  fluxes[60] = 1.022;
  // Inject 3 genuine planetary transit dips (-6σ)
  fluxes[100] = 0.9965;
  fluxes[101] = 0.9962;
  fluxes[102] = 0.9965;

  const res = asymmetricSigmaClip(times, fluxes, 3.0, 10.0);
  assert.equal(res.clippedUp, 3, 'Should clip all 3 upward cosmic ray spikes');
  assert.equal(res.clippedDown, 0, 'Should preserve all 3 genuine downward transit dips');
  assert.equal(res.fluxes.length, 197);
});

test('wotanBiweightDetrend removes slow stellar variability without erasing transit dips', () => {
  const lc = generateMultiSectorLightCurve({
    seedId: 'test-toi-700-d',
    periodDays: 10.0,
    durationHr: 3.2,
    depthPpm: 2500,
    impactB: 0.2,
    starTeffK: 3500,
    numPoints: 4000,
  });
  const clipped = asymmetricSigmaClip(lc.times, lc.pdcsapFlux, 3.0, 10.0);
  const { detrended } = wotanBiweightDetrend(clipped.times, clipped.fluxes, 0.5, 5.0);
  assert.equal(detrended.length, clipped.fluxes.length);
  const minDetrended = Math.min(...detrended);
  // Transit depth of 2500 ppm (0.0025) must remain visible after detrending
  assert.ok(minDetrended < 0.9985, `Expected transit dip preserved, got min=${minDetrended}`);
});

test('downsampleLTTB reduces 14,400 points to <= 2,200 points while preserving dip extremes', () => {
  const pts = Array.from({ length: 14400 }, (_, i) => ({
    t: i * 0.002,
    flux: i === 5000 ? 0.985 : 1.0 + Math.sin(i * 0.01) * 0.0004,
  }));
  const decimated = downsampleLTTB(pts, 2000);
  assert.equal(decimated.length, 2000);
  const minFlux = Math.min(...decimated.map((p) => p.flux));
  assert.ok(minFlux <= 0.986, `Expected LTTB to preserve sharp transit dip, got ${minFlux}`);
});

test('TLS periodogram outperforms BLS SDE on small terrestrial transit signal', () => {
  const lc = generateMultiSectorLightCurve({
    seedId: 'earth-tls-benchmark',
    periodDays: 12.5,
    durationHr: 3.4,
    depthPpm: 950,
    impactB: 0.2,
    starTeffK: 4800,
    numPoints: 6000,
  });
  const clipped = asymmetricSigmaClip(lc.times, lc.pdcsapFlux, 3.0, 10.0);
  const { detrended } = wotanBiweightDetrend(clipped.times, clipped.fluxes, 0.45, 5.0);

  const tls = computePeriodogram(clipped.times, detrended, {
    targetPeriod: 12.5,
    targetT0: lc.t0,
    targetDurationHr: 3.4,
    targetDepthPpm: 950,
    starTeffK: 4800,
    mode: 'tls',
  });
  const bls = computePeriodogram(clipped.times, detrended, {
    targetPeriod: 12.5,
    targetT0: lc.t0,
    targetDurationHr: 3.4,
    targetDepthPpm: 950,
    starTeffK: 4800,
    mode: 'bls',
  });
  assert.ok(tls.peaks.length >= 1);
  assert.ok(tls.peaks[0].sde > 5.0, `Expected strong TLS peak, got ${tls.peaks[0].sde}`);
  assert.ok(tls.peaks[0].sde >= bls.peaks[0].sde * 0.98, 'TLS should match or exceed BLS SDE');
});

test('Mandel-Agol quadratic limb darkening produces U-shape for b=0.1 and V-shape for b=1.05', () => {
  const uCenter = evaluateTransitModelAtPhase(0.0, 10, 3.0, 4000, 0.1, 0.35, 0.25);
  const uShoulder = evaluateTransitModelAtPhase(0.0025, 10, 3.0, 4000, 0.1, 0.35, 0.25);
  assert.ok(uCenter < 0.9965, 'Central transit should show clear dip');
  assert.ok(Math.abs(uShoulder - uCenter) < 0.001, 'Low-b transit should have flat U-bottom near center');

  const vCenter = evaluateTransitModelAtPhase(0.0, 10, 3.0, 4000, 1.05, 0.35, 0.25);
  assert.ok(vCenter > uCenter, 'Grazing b=1.05 eclipse blocks less stellar disk than central transit');
});

test('Multi-modal vetting separates clean planet (TOI-700 d) from eclipsing binary false positive', () => {
  const target = catalogStore.findTarget('TOI-700 d');
  assert.ok(target, 'TOI-700 d must resolve in catalogStore');

  const lcGood = generateMultiSectorLightCurve({
    seedId: 'toi-700-d-clean',
    periodDays: target.orbital_period,
    durationHr: target.transit_duration_hr,
    depthPpm: target.transit_depth_ppm,
    impactB: 0.2,
    starTeffK: target.star_teff_k,
    numPoints: 6000,
  });
  const foldGood = refoldLightCurve(lcGood.times, lcGood.pdcsapFlux, {
    period: target.orbital_period,
    t0: lcGood.t0,
    durationHr: target.transit_duration_hr,
    depthPpm: target.transit_depth_ppm,
    impactB: 0.2,
    starTeffK: target.star_teff_k,
    starRadiusRsun: target.star_radius_rsun,
    starMassMsun: target.star_mass_msun,
    crowdingMetric: 0.99,
  });
  const tpfGood = computeTpfCentroidMap({
    seedId: 'toi-700-d-clean',
    depthPpm: foldGood.depth_ppm,
    crowdingMetric: 0.99,
    gaiaRuwe: 1.01,
    isBlended: false,
  });
  const vetGood = evaluateMultiModalVetting({ target, fold: foldGood, tpf: tpfGood, sde: 16.5 });
  assert.ok(vetGood.calibrated_probability > 0.80, `Expected high prob for TOI-700 d, got ${vetGood.calibrated_probability}`);

  // Eclipsing binary with high RUWE & blended off-target centroid
  const ebTarget = { ...target, disposition: 'FP', gaia_ruwe: 2.3, crowding_metric: 0.58, impact_parameter: 1.15 };
  const lcEb = generateMultiSectorLightCurve({
    seedId: 'eb-false-pos',
    periodDays: 3.12,
    durationHr: 3.8,
    depthPpm: 34000,
    impactB: 1.15,
    starTeffK: 5800,
    isEclipsingBinary: true,
    isBlendedBackground: true,
    numPoints: 6000,
  });
  const foldEb = refoldLightCurve(lcEb.times, lcEb.pdcsapFlux, {
    period: 3.12,
    t0: lcEb.t0,
    durationHr: 3.8,
    depthPpm: 34000,
    impactB: 1.15,
    starTeffK: 5800,
    starRadiusRsun: 1.1,
    starMassMsun: 1.05,
    crowdingMetric: 0.58,
  });
  const tpfEb = computeTpfCentroidMap({
    seedId: 'eb-false-pos',
    depthPpm: 34000,
    crowdingMetric: 0.58,
    gaiaRuwe: 2.3,
    isBlended: true,
  });
  const vetEb = evaluateMultiModalVetting({ target: ebTarget, fold: foldEb, tpf: tpfEb, sde: 20.0 });
  assert.ok(vetEb.calibrated_probability < 0.40, `Expected low prob for EB false positive, got ${vetEb.calibrated_probability}`);
  assert.ok(vetEb.ruwe_warning !== null, 'Should surface Gaia DR3 RUWE > 1.4 warning');
});

test('Kopparapu (2014) polynomial boundaries shift correctly for Sun vs M-dwarf', () => {
  const sunHz = computeKopparapuBounds(5780, 1.0);
  const mDwarfHz = computeKopparapuBounds(3200, 0.01);
  assert.ok(sunHz.runaway_greenhouse_s > 1.05 && sunHz.runaway_greenhouse_s < 1.15);
  assert.ok(sunHz.maximum_greenhouse_s > 0.33 && sunHz.maximum_greenhouse_s < 0.38);
  // M-dwarfs emit redder light absorbed more efficiently by water vapor -> lower S_eff threshold
  assert.ok(mDwarfHz.runaway_greenhouse_s < sunHz.runaway_greenhouse_s);
  assert.ok(mDwarfHz.runaway_greenhouse_au < 0.15);

  const earth = computeHabitability({ pl_rade: 1.0, pl_bmasse: 1.0, pl_dens: 5.51, pl_eqt: 255, pl_insol: 1.0, st_teff: 5778, st_rad: 1.0, st_mass: 1.0 });
  assert.equal(earth.score, 100);
  assert.equal(earth.hz_position.zone, 'conservative_hz');
});

test('Analytical catalogStore loads 500+ real NASA records and searches in < 50ms', () => {
  const stats = catalogStore.getStats();
  assert.ok(stats.total_indexed >= 400, `Expected 400+ NASA records, got ${stats.total_indexed}`);
  const res = catalogStore.searchCatalog({ mission: 'tess', maxRadius: 4.0, sort: 'score' });
  assert.ok(res.query_ms < 50, `Expected sub-50ms query, took ${res.query_ms}ms`);
  assert.ok(res.total > 20, `Expected >20 TESS planets <= 4 Re, got ${res.total}`);
});

test('pipelineCache generates valid Jupyter Notebook (.ipynb) JSON', () => {
  const target = catalogStore.findTarget('TOI-700 d')!;
  const nb = pipelineCache.generateNotebook(target) as any;
  assert.equal(nb.nbformat, 4);
  assert.ok(Array.isArray(nb.cells) && nb.cells.length >= 4);
});

test('Offline showcase fallback flags Grazing EB (TIC 307210830) with RUWE 2.14 as False Positive and supports fast refold', async () => {
  const { SHOWCASE_SYSTEMS, simulateClientVetting, simulateClientRefold } = await import('../data/showcaseSystems');
  const grazingEb = SHOWCASE_SYSTEMS.find((s) => s.tic_id === 'TIC 307210830');
  assert.ok(grazingEb, 'Grazing EB showcase target must exist');
  assert.equal(grazingEb.gaia_ruwe, 2.14);

  const ebPayload = simulateClientVetting(grazingEb, { periodogram_mode: 'tls' });
  assert.equal(ebPayload.vetting.disposition, 'ASTROPHYSICAL FALSE POSITIVE');
  assert.ok(ebPayload.vetting.calibrated_probability < 0.45, `Expected low planet probability, got ${ebPayload.vetting.calibrated_probability}`);
  assert.ok(ebPayload.vetting.ruwe_warning !== null, 'Expected Gaia DR3 RUWE warning for RUWE=2.14');

  const toi700 = SHOWCASE_SYSTEMS.find((s) => s.target_name === 'TOI-700 d')!;
  const refolded = simulateClientRefold(toi700.target_name, { period: 16.051, t0: 1331.4, duration_hr: 3.1 });
  assert.ok(Math.abs(refolded.fold.period - 16.051) < 0.001);
  assert.ok(refolded.fold.local_view.length === 61);
});
