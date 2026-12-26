/**
 * Habitability Potential Engine (ExoScope v2)
 * Implements physics-based Earth Similarity Index (Schulze-Makuch et al. 2011),
 * Exact 4th-order Kopparapu et al. (2013/2014) polynomial Habitable Zone boundaries
 * (Recent Venus, Runaway Greenhouse, Maximum Greenhouse, Early Mars),
 * Fulton gap rocky composition thresholds, and stellar suitability.
 */

import { HabitabilityResult, KopparapuBounds, PlanetRecord } from '../types.ts';

/**
 * Exact Kopparapu et al. (2013/2014) 4th-order polynomial effective stellar flux boundaries:
 * S_eff(T_eff) = S_eff_sun + a*T* + b*T*^2 + c*T*^3 + d*T*^4, where T* = T_eff - 5780 K
 */
export function computeKopparapuBounds(starTeffK: number, starLuminosityLsun: number): KopparapuBounds {
  const teffClamped = Math.max(2600, Math.min(7200, starTeffK));
  const tStar = teffClamped - 5780.0;
  const t2 = tStar * tStar;
  const t3 = t2 * tStar;
  const t4 = t2 * t2;

  const evalPoly = (sSun: number, a: number, b: number, c: number, d: number) =>
    Math.max(0.15, sSun + a * tStar + b * t2 + c * t3 + d * t4);

  // Kopparapu et al. (2014) Table 1 (1 M_earth model)
  const recentVenusS = evalPoly(1.776, 2.136e-4, 2.533e-8, -1.332e-11, -3.097e-15);
  const runawayGreenhouseS = evalPoly(1.107, 1.332e-4, 1.580e-8, -8.308e-12, -1.931e-15);
  const maxGreenhouseS = evalPoly(0.356, 6.171e-5, 1.698e-9, -3.198e-12, -5.575e-16);
  const earlyMarsS = evalPoly(0.320, 5.547e-5, 1.526e-9, -2.874e-12, -5.011e-16);

  const lum = Math.max(1e-5, starLuminosityLsun);
  const toAu = (sEff: number) => Math.round(Math.sqrt(lum / sEff) * 10000) / 10000;

  return {
    recent_venus_s: Math.round(recentVenusS * 1000) / 1000,
    runaway_greenhouse_s: Math.round(runawayGreenhouseS * 1000) / 1000,
    maximum_greenhouse_s: Math.round(maxGreenhouseS * 1000) / 1000,
    early_mars_s: Math.round(earlyMarsS * 1000) / 1000,
    recent_venus_au: toAu(recentVenusS),
    runaway_greenhouse_au: toAu(runawayGreenhouseS),
    maximum_greenhouse_au: toAu(maxGreenhouseS),
    early_mars_au: toAu(earlyMarsS),
  };
}

/**
 * Single-property ESI component:
 * ESI_x = (1 - |x - x0| / (x + x0))^(w/n)
 */
function computePropertyESI(x: number, x0: number, w: number, n: number): number {
  if (x <= 0 || x0 <= 0) return 0;
  const ratio = Math.abs(x - x0) / (x + x0);
  if (ratio >= 1.0) return 0;
  return Math.pow(1 - ratio, w / n);
}

/**
 * Kopparapu et al. (2013/2014) Habitable Zone Factor using stellar-Teff-dependent polynomials
 */
function computeHZFactor(
  insol: number,
  starTeff: number,
  starLum: number
): { factor: number; zone: HabitabilityResult['hz_position'] } {
  const bounds = computeKopparapuBounds(starTeff, starLum);
  const consInner = bounds.runaway_greenhouse_s;
  const consOuter = bounds.maximum_greenhouse_s;
  const optInner = bounds.recent_venus_s;
  const optOuter = bounds.early_mars_s;

  let factor = 0;
  let zoneType: 'too_hot' | 'conservative_hz' | 'optimistic_hz' | 'too_cold' = 'too_cold';
  let zoneLabel = '';

  if (insol > optInner) {
    factor = Math.max(0, 0.05 * Math.exp(-(insol - optInner) / 2.0));
    zoneType = 'too_hot';
    zoneLabel = 'Too Hot (Interior to Recent Venus)';
  } else if (insol > consInner) {
    const t = (optInner - insol) / Math.max(0.01, optInner - consInner);
    factor = 0.1 + 0.9 * Math.sin((t * Math.PI) / 2);
    zoneType = 'optimistic_hz';
    zoneLabel = 'Optimistic HZ (Recent Venus Edge)';
  } else if (insol >= consOuter) {
    factor = 1.0;
    zoneType = 'conservative_hz';
    zoneLabel = 'Conservative HZ (Runaway → Max Greenhouse)';
  } else if (insol >= optOuter) {
    const t = (insol - optOuter) / Math.max(0.01, consOuter - optOuter);
    factor = 0.2 + 0.8 * Math.sin((t * Math.PI) / 2);
    zoneType = 'optimistic_hz';
    zoneLabel = 'Optimistic HZ (Early Mars Edge)';
  } else {
    factor = Math.max(0, 0.1 * Math.exp(-(optOuter - insol) / 0.5));
    zoneType = 'too_cold';
    zoneLabel = 'Too Cold (Beyond Early Mars)';
  }

  const logInsol = Math.log10(Math.max(0.01, insol));
  const minLog = Math.log10(0.1);
  const maxLog = Math.log10(10.0);
  const relativePos = Math.min(1, Math.max(0, (logInsol - minLog) / (maxLog - minLog)));

  return {
    factor: Math.min(1.0, Math.max(0, factor)),
    zone: {
      zone: zoneType,
      label: zoneLabel,
      insolation: insol,
      conservative_inner: consInner,
      conservative_outer: consOuter,
      optimistic_inner: optInner,
      optimistic_outer: optOuter,
      relative_position: relativePos,
      kopparapu_au: bounds,
    },
  };
}

function computeRockyFactor(radiusRe: number): number {
  if (radiusRe <= 1.6) {
    return 1.0;
  } else if (radiusRe <= 2.0) {
    const t = (radiusRe - 1.6) / (2.0 - 1.6);
    return 1.0 - 0.8 * (0.5 - 0.5 * Math.cos(t * Math.PI));
  } else if (radiusRe <= 3.0) {
    return Math.max(0.02, 0.2 * Math.exp(-(radiusRe - 2.0) * 2.0));
  } else {
    return 0.01;
  }
}

function computeStarFactor(teffK: number): number {
  if (teffK >= 4800 && teffK <= 6000) return 1.0;
  if (teffK >= 3800 && teffK < 4800) return 0.95;
  if (teffK >= 3000 && teffK < 3800) return 0.82;
  if (teffK >= 2400 && teffK < 3000) return 0.7;
  if (teffK > 6000 && teffK <= 6800) return 0.75;
  if (teffK > 6800) return Math.max(0.1, 0.75 * Math.exp(-(teffK - 6800) / 1500));
  return 0.5;
}

export function estimateMassFromRadius(radiusRe: number): number {
  if (radiusRe <= 1.23) {
    return Math.pow(radiusRe, 3.28);
  } else if (radiusRe <= 2.0) {
    return 1.3 * Math.pow(radiusRe, 1.7);
  } else if (radiusRe <= 4.0) {
    return 1.43 * Math.pow(radiusRe, 1.7);
  } else {
    return Math.min(3000, 317.8 * Math.pow(radiusRe / 11.2, 0.5));
  }
}

export function computeHabitability(params: {
  pl_name?: string;
  hostname?: string;
  pl_rade: number;
  pl_bmasse?: number;
  pl_dens?: number;
  pl_orbper?: number;
  pl_orbsmax?: number;
  pl_eqt?: number;
  pl_insol?: number;
  st_teff?: number;
  st_rad?: number;
  st_mass?: number;
  st_lum?: number;
  st_spectype?: string;
  sy_dist?: number;
}): HabitabilityResult {
  const estimatedFields: string[] = [];

  const name = params.pl_name || 'Custom Exoplanet';
  const hostname = params.hostname || 'Host Star';
  const radius = Math.max(0.05, params.pl_rade);

  let mass = params.pl_bmasse;
  if (mass == null || mass <= 0) {
    mass = estimateMassFromRadius(radius);
    estimatedFields.push('Mass (estimated via Chen-Kipping mass-radius relation)');
  }

  let density = params.pl_dens;
  if (density == null || density <= 0) {
    const rhoRel = mass / Math.pow(radius, 3);
    density = rhoRel * 5.51;
    estimatedFields.push('Density (derived from mass and radius volume)');
  }
  const densityEarthUnits = density / 5.51;

  const vescEarthUnits = Math.sqrt(mass / radius);
  const vescKms = vescEarthUnits * 11.19;

  const starTeff = params.st_teff || 5500;
  const starRad = params.st_rad || 1.0;
  const starMass = params.st_mass || 1.0;

  let starLum = 1.0;
  if (params.st_lum != null) {
    starLum = Math.pow(10, params.st_lum);
  } else {
    starLum = Math.pow(starRad, 2) * Math.pow(starTeff / 5778, 4);
  }

  let sma = params.pl_orbsmax;
  if (sma == null || sma <= 0) {
    if (params.pl_orbper != null && params.pl_orbper > 0) {
      const periodYr = params.pl_orbper / 365.25;
      sma = Math.cbrt(starMass * periodYr * periodYr);
      estimatedFields.push("Semi-major axis (calculated via Kepler's 3rd Law)");
    } else {
      sma = 1.0;
    }
  }

  let insol = params.pl_insol;
  if (insol == null || insol <= 0) {
    insol = starLum / Math.pow(sma, 2);
    estimatedFields.push('Insolation flux (calculated from stellar luminosity and orbit)');
  }

  let eqTemp = params.pl_eqt;
  if (eqTemp == null || eqTemp <= 0) {
    eqTemp = Math.round(255 * Math.pow(Math.max(0.001, insol), 0.25));
    estimatedFields.push('Equilibrium temperature (derived from stellar insolation, AB = 0.30)');
  }

  const esiRadius = computePropertyESI(radius, 1.0, 0.57, 2);
  const esiDensity = computePropertyESI(densityEarthUnits, 1.0, 1.07, 2);
  const esiInterior = Math.sqrt(esiRadius * esiDensity);

  const esiVesc = computePropertyESI(vescEarthUnits, 1.0, 0.7, 2);
  const esiTemp = computePropertyESI(eqTemp, 255.0, 5.58, 2);
  const esiSurface = Math.sqrt(esiVesc * esiTemp);

  const esiGlobal = Math.sqrt(esiInterior * esiSurface);

  const hzData = computeHZFactor(insol, starTeff, starLum);
  const hzFactor = hzData.factor;
  const rockyFactor = computeRockyFactor(radius);
  const starFactor = computeStarFactor(starTeff);

  const rawScore = 100 * (0.4 * esiGlobal + 0.35 * hzFactor + 0.15 * rockyFactor + 0.1 * starFactor);
  const finalScore = Math.min(100, Math.max(0, Math.round(rawScore)));

  const uncertaintySpread = estimatedFields.length > 0 ? Math.min(12, estimatedFields.length * 4) : 2;
  const scoreRange: [number, number] = [
    Math.max(0, Math.round(finalScore - uncertaintySpread)),
    Math.min(100, Math.round(finalScore + uncertaintySpread)),
  ];

  let band: HabitabilityResult['band'] = 'Hostile';
  let bandColor = '#F43F5E';
  let bandDescription = 'Extreme conditions far from Earth-like standards.';

  if (finalScore >= 80) {
    band = 'Earth-like potential';
    bandColor = '#10B981';
    bandDescription =
      'Rocky terrestrial size situated within the Kopparapu habitable zone with Earth-like insolation and equilibrium temperature.';
  } else if (finalScore >= 60) {
    band = 'Promising';
    bandColor = '#38BDF8';
    bandDescription =
      'Mostly favorable habitability conditions with one or two milder variances or composition uncertainties.';
  } else if (finalScore >= 40) {
    band = 'Marginal';
    bandColor = '#F59E0B';
    bandDescription =
      'Isolated Earth-like traits offset by elevated insolation, radius above the Fulton gap, or active stellar environment.';
  } else if (finalScore >= 20) {
    band = 'Unlikely';
    bandColor = '#FB923C';
    bandDescription = 'Environmental conditions diverge considerably from terrestrial surface liquid-water limits.';
  } else {
    band = 'Hostile';
    bandColor = '#F43F5E';
    bandDescription = 'Hostile regime (ultra-hot gas giant, tidally heated lava world, or deep cryo-orbit).';
  }

  const whyBreakdown = [
    {
      factor: 'Earth Similarity Index (ESI)',
      score: Math.round(esiGlobal * 100),
      weight: 40,
      contribution: Math.round(0.4 * esiGlobal * 100),
      commentary: `Interior ESI: ${(esiInterior * 100).toFixed(0)}%, Surface ESI: ${(esiSurface * 100).toFixed(0)}% (R = ${radius.toFixed(2)} R⊕, ρ = ${density.toFixed(2)} g/cm³, Teq = ${eqTemp} K).`,
    },
    {
      factor: 'Kopparapu (2014) Habitable Zone',
      score: Math.round(hzFactor * 100),
      weight: 35,
      contribution: Math.round(0.35 * hzFactor * 100),
      commentary: `Incident flux S = ${insol.toFixed(2)} S⊕ vs Teff-calibrated conservative limits [${hzData.zone.conservative_outer.toFixed(2)}, ${hzData.zone.conservative_inner.toFixed(2)}] S⊕. ${hzData.zone.label}.`,
    },
    {
      factor: 'Rocky Composition (Fulton Gap)',
      score: Math.round(rockyFactor * 100),
      weight: 15,
      contribution: Math.round(0.15 * rockyFactor * 100),
      commentary:
        radius <= 1.6
          ? `Terrestrial radius (${radius.toFixed(2)} R⊕ ≤ 1.6 R⊕) favors a solid silicate-iron crust.`
          : `Radius (${radius.toFixed(2)} R⊕) exceeds the 1.6 R⊕ Fulton gap into volatile/H-He envelope regimes.`,
    },
    {
      factor: 'Stellar Suitability & UV Flux',
      score: Math.round(starFactor * 100),
      weight: 10,
      contribution: Math.round(0.1 * starFactor * 100),
      commentary: `Host star Teff = ${starTeff} K (${params.st_spectype || 'Main Sequence'}). Accounts for main-sequence lifespan and XUV flaring.`,
    },
  ];

  const earthComparison = [
    {
      property: 'Radius',
      planet_value: `${radius.toFixed(2)} R⊕`,
      earth_value: '1.00 R⊕',
      ratio: `${(radius / 1.0).toFixed(2)}x`,
      status: Math.abs(radius - 1.0) < 0.25 ? 'similar' : radius > 2.0 ? 'extreme' : radius > 1.0 ? 'higher' : 'lower',
    },
    {
      property: 'Mass',
      planet_value: `${mass.toFixed(2)} M⊕`,
      earth_value: '1.00 M⊕',
      ratio: `${(mass / 1.0).toFixed(2)}x`,
      status: Math.abs(mass - 1.0) < 0.5 ? 'similar' : mass > 10.0 ? 'extreme' : mass > 1.0 ? 'higher' : 'lower',
    },
    {
      property: 'Density',
      planet_value: `${density.toFixed(2)} g/cm³`,
      earth_value: '5.51 g/cm³',
      ratio: `${(density / 5.51).toFixed(2)}x`,
      status: Math.abs(densityEarthUnits - 1.0) < 0.25 ? 'similar' : 'higher',
    },
    {
      property: 'Orbital Period',
      planet_value: params.pl_orbper ? `${params.pl_orbper.toFixed(2)} d` : `${(sma * 365).toFixed(0)} d`,
      earth_value: '365.26 d',
      ratio: params.pl_orbper ? `${(params.pl_orbper / 365.25).toFixed(2)}x` : `${sma.toFixed(2)}x`,
      status: 'similar',
    },
    {
      property: 'Equilibrium Temp',
      planet_value: `${eqTemp} K`,
      earth_value: '255 K',
      ratio: `${(eqTemp / 255).toFixed(2)}x`,
      status: Math.abs(eqTemp - 255) < 30 ? 'similar' : eqTemp > 350 ? 'extreme' : eqTemp > 255 ? 'higher' : 'lower',
    },
    {
      property: 'Stellar Insolation',
      planet_value: `${insol.toFixed(2)} S⊕`,
      earth_value: '1.00 S⊕',
      ratio: `${insol.toFixed(2)}x`,
      status: Math.abs(insol - 1.0) < 0.3 ? 'similar' : insol > 3.0 ? 'extreme' : insol > 1.0 ? 'higher' : 'lower',
    },
    {
      property: 'Host Star Teff',
      planet_value: `${starTeff} K (${params.st_spectype || 'Dwarf'})`,
      earth_value: '5,778 K (G2V)',
      ratio: `${(starTeff / 5778).toFixed(2)}x`,
      status: Math.abs(starTeff - 5778) < 800 ? 'similar' : starTeff < 3500 ? 'lower' : 'higher',
    },
  ] as HabitabilityResult['earth_comparison'];

  return {
    planet_name: name,
    hostname,
    score: finalScore,
    score_range: scoreRange,
    band,
    band_color: bandColor,
    band_description: bandDescription,
    components: {
      esi_global: Math.round(esiGlobal * 1000) / 1000,
      esi_interior: Math.round(esiInterior * 1000) / 1000,
      esi_surface: Math.round(esiSurface * 1000) / 1000,
      hz_factor: Math.round(hzFactor * 1000) / 1000,
      rocky_factor: Math.round(rockyFactor * 1000) / 1000,
      star_factor: Math.round(starFactor * 1000) / 1000,
    },
    hz_position: hzData.zone,
    estimated_fields: estimatedFields,
    planet_parameters: {
      radius_re: Math.round(radius * 100) / 100,
      mass_me: Math.round(mass * 100) / 100,
      density_gcm3: Math.round(density * 100) / 100,
      escape_vel_kms: Math.round(vescKms * 10) / 10,
      orbit_period_days: Math.round((params.pl_orbper || 365) * 100) / 100,
      semi_major_axis_au: Math.round(sma * 10000) / 10000,
      eq_temp_k: eqTemp,
      insolation_flux: Math.round(insol * 100) / 100,
    },
    star_parameters: {
      hostname,
      teff_k: starTeff,
      radius_rsun: Math.round(starRad * 100) / 100,
      mass_msun: Math.round(starMass * 100) / 100,
      luminosity_lsun: Math.round(starLum * 10000) / 10000,
      spectral_type:
        params.st_spectype ||
        (starTeff > 6000 ? 'F-type' : starTeff > 5200 ? 'G-type' : starTeff > 3700 ? 'K-type' : 'M-dwarf'),
      distance_ly: params.sy_dist,
    },
    earth_comparison: earthComparison,
    why_breakdown: whyBreakdown,
    model_version: 'esi-kopparapu-2014-v2',
  };
}

export function scorePlanetByName(planet: PlanetRecord): HabitabilityResult {
  return computeHabitability({
    pl_name: planet.pl_name,
    hostname: planet.hostname,
    pl_rade: planet.pl_rade,
    pl_bmasse: planet.pl_bmasse,
    pl_dens: planet.pl_dens,
    pl_orbper: planet.pl_orbper,
    pl_orbsmax: planet.pl_orbsmax,
    pl_eqt: planet.pl_eqt,
    pl_insol: planet.pl_insol,
    st_teff: planet.st_teff,
    st_rad: planet.st_rad,
    st_mass: planet.st_mass,
    st_lum: planet.st_lum,
    st_spectype: planet.st_spectype,
    sy_dist: planet.sy_dist,
  });
}
