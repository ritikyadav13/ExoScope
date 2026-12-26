/**
 * Core type definitions for ExoScope v2
 * Research-Grade Exoplanet Vetting & Discovery Workbench
 */

export interface ClassifierInput {
  mission: 'kepler' | 'tess';
  orbital_period: number;       // days
  transit_duration_hr: number;  // hours
  transit_depth_ppm: number;    // parts per million
  impact_parameter: number;     // dimensionless (0 - 1.5)
  planet_radius_re: number;     // Earth radii
  equilibrium_temp_k: number;   // Kelvin
  snr: number;                  // model signal-to-noise
  star_teff_k: number;          // Kelvin
  star_radius_rsun: number;     // Solar radii
  star_logg: number;            // log10(cm/s^2)
  insolation_flux?: number;     // Earth flux units
  gaia_ruwe?: number;           // Gaia DR3 Renormalised Unit Weight Error (~1.0 single star, >1.4 binary)
  crowding_metric?: number;     // Aperture crowding / CROWDSAP [0, 1]
  centroid_offset_arcsec?: number; // TPF difference-image centroid shift
}

export interface FeatureImpact {
  feature: string;
  name: string;
  impact: number;               // SHAP value (positive increases confirmed prob, negative decreases)
  value: number;
  unit: string;
  description: string;
}

export interface VettingTestResult {
  id: string;
  name: string;
  category: 'photometric' | 'astrometric' | 'geometric' | 'morphology' | 'statistical';
  status: 'PASSED' | 'WARNING' | 'FAILED';
  score: number; // 0 to 100
  metricValue: string;
  threshold: string;
  summary: string;
  physicalExplanation: string;
  iconType: string;
}

export interface VerificationSuite {
  overall_vetting_score: number; // 0 to 100
  vetting_disposition: 'ROBUST PLANET CANDIDATE' | 'SUSPECT / UNRESOLVED' | 'CONFIRMED FALSE ALARM';
  tests: VettingTestResult[];
  consensus: {
    xgboost_prob: number;
    random_forest_prob: number;
    bayesian_physics_prob: number;
    agreement: string;
  };
}

export interface ClassifierResult {
  label: 'CONFIRMED' | 'FALSE POSITIVE';
  probability: number;          // Calibrated probability [0, 1]
  threshold: number;            // 0.50
  top_features: FeatureImpact[];
  model_version: string;
  confidence_level: 'High' | 'Moderate' | 'Low';
  astrophysical_summary: string;
  verification_suite: VerificationSuite;
}

export interface PlanetRecord {
  pl_name: string;
  hostname: string;
  tic_id?: string;
  ra?: number;
  dec?: number;
  pl_rade: number;              // Earth radii
  pl_bmasse?: number;           // Earth mass
  pl_dens?: number;             // g/cm^3
  pl_orbper: number;            // days
  pl_orbsmax: number;           // AU
  pl_eqt: number;               // K
  pl_insol: number;             // Earth flux units
  pl_trandep_ppm?: number;      // Transit depth in ppm
  pl_trandur_hr?: number;       // Transit duration in hours
  pl_imppar?: number;           // Impact parameter b
  pl_orbincl?: number;          // Inclination in degrees
  st_teff: number;              // K
  st_rad: number;               // Solar radii
  st_mass: number;              // Solar masses
  st_logg?: number;             // log10(cm/s^2)
  st_lum?: number;              // log10(L / L_sun)
  st_spectype?: string;         // e.g. "G2V", "M4V"
  sy_dist?: number;             // light years
  disc_year: number;
  disc_facility: string;
  disposition?: 'CONFIRMED' | 'PC' | 'KP' | 'CP' | 'FP' | 'FA';
  gaia_ruwe?: number;
  gaia_verified?: boolean;
  crowding_metric?: number;
  habitability_label?: string;
  description?: string;
}

export interface ToiCandidate {
  toi: string;
  tic_id: string;
  tfopwg_disp: string;
  ra: number;
  dec: number;
  pl_orbper: number;
  pl_trandur_hr: number;
  pl_trandep_ppm: number;
  pl_rade: number;
  pl_insol: number;
  pl_eqt: number;
  st_teff: number;
  st_rad: number;
  st_logg: number;
  sy_dist_ly?: number;
  gaia_ruwe: number;
  gaia_verified?: boolean;
  crowding_metric: number;
}

export interface HabitabilityComponents {
  esi_global: number;           // Earth Similarity Index [0, 1]
  esi_interior: number;         // Radius & density component
  esi_surface: number;          // Escape velocity & temperature component
  hz_factor: number;            // Habitable zone factor [0, 1]
  rocky_factor: number;         // Rocky composition factor [0, 1]
  star_factor: number;          // Host star suitability factor [0, 1]
}

export interface KopparapuBounds {
  recent_venus_s: number;
  runaway_greenhouse_s: number;
  maximum_greenhouse_s: number;
  early_mars_s: number;
  recent_venus_au: number;
  runaway_greenhouse_au: number;
  maximum_greenhouse_au: number;
  early_mars_au: number;
}

export interface HabitabilityResult {
  planet_name: string;
  hostname: string;
  score: number;                // 0 to 100
  score_range: [number, number];// [min, max] confidence interval
  band: 'Earth-like potential' | 'Promising' | 'Marginal' | 'Unlikely' | 'Hostile';
  band_color: string;
  band_description: string;
  components: HabitabilityComponents;
  hz_position: {
    zone: 'too_hot' | 'conservative_hz' | 'optimistic_hz' | 'too_cold';
    label: string;
    insolation: number;         // S in Earth units
    conservative_inner: number; // Runaway Greenhouse S_eff
    conservative_outer: number; // Maximum Greenhouse S_eff
    optimistic_inner: number;   // Recent Venus S_eff
    optimistic_outer: number;   // Early Mars S_eff
    relative_position: number;  // 0 (outer cold) to 1 (inner hot)
    kopparapu_au?: KopparapuBounds;
  };
  estimated_fields: string[];
  planet_parameters: {
    radius_re: number;
    mass_me: number;
    density_gcm3: number;
    escape_vel_kms: number;
    orbit_period_days: number;
    semi_major_axis_au: number;
    eq_temp_k: number;
    insolation_flux: number;
  };
  star_parameters: {
    hostname: string;
    teff_k: number;
    radius_rsun: number;
    mass_msun: number;
    luminosity_lsun: number;
    spectral_type: string;
    distance_ly?: number;
  };
  earth_comparison: {
    property: string;
    planet_value: string;
    earth_value: string;
    ratio: string;
    status: 'similar' | 'higher' | 'lower' | 'extreme';
  }[];
  why_breakdown: {
    factor: string;
    score: number;
    weight: number;
    contribution: number;
    commentary: string;
  }[];
  model_version: string;
}

export interface HeldOutSample {
  id: string;
  name: string;
  description: string;
  true_disposition: 'CONFIRMED' | 'FALSE POSITIVE' | 'CANDIDATE';
  data: ClassifierInput;
  verified_notes: string;
}

export interface ModelMetrics {
  roc_auc: number;
  pr_auc: number;
  small_planet_recall: number;
  precision_at_50: number;
  ece: number;
  accuracy: number;
  f1_score: number;
  precision: number;
  recall: number;
  threshold: number;
  confusion_matrix: {
    true_positive: number;
    false_positive: number;
    true_negative: number;
    false_negative: number;
  };
  calibration_curve: {
    mean_predicted_prob: number;
    fraction_positives_uncalibrated: number;
    fraction_positives_calibrated: number;
  }[];
  feature_importance: {
    feature: string;
    name: string;
    importance: number;
    description: string;
  }[];
  training_summary: {
    model_name: string;
    version: string;
    training_set: string;
    samples_total: number;
    confirmed_count: number;
    false_positive_count: number;
    leakage_prevention: string;
    cv_strategy: string;
    last_trained: string;
  };
  candidate_leaderboard: {
    candidate_id: string;
    star_name: string;
    orbital_period: number;
    planet_radius: number;
    snr: number;
    ml_probability: number;
    status: string;
    notes: string;
  }[];
  dataset_stats: {
    total_confirmed_exoplanets: number;
    total_kepler_kois: number;
    total_tess_tois: number;
    discovery_methods: { method: string; count: number; percentage: number }[];
    yearly_discoveries: { year: number; count: number }[];
  };
}

// ============================================================
// ExoScope v2 Signal Processing, Multi-Modal Vetting & SSE API
// ============================================================

export interface PhotometryPoint {
  t: number; // BTJD / BJD - 2457000 (days)
  flux: number; // normalized relative flux
}

export interface PeriodogramPoint {
  period: number;
  sde: number; // Signal Detection Efficiency
  depth_ppm: number;
  t0: number;
  duration_hr: number;
}

export interface PeriodogramPeak {
  rank: number;
  label: string;
  period: number;
  t0: number;
  sde: number;
  depth_ppm: number;
  duration_hr: number;
  snr: number;
}

export interface FoldedBin {
  phase: number;
  flux: number;
  model?: number;
  residual?: number;
  gradient?: number; // 1D Integrated Gradients attribution
  count: number;
}

export interface RefoldResult {
  period: number;
  t0: number;
  duration_hr: number;
  depth_ppm: number;
  snr: number;
  u1: number;
  u2: number;
  impact_b: number;
  inverted_radius_re: number;
  inverted_radius_corrected_re: number;
  inverted_teq_k: number;
  inverted_insol: number;
  global_view: FoldedBin[];       // 201 bins [-0.25, 0.75]
  local_view: FoldedBin[];        // 61 bins [±2x duration] with Mandel-Agol fit + residuals + 1D IG
  odd_view: FoldedBin[];          // 61 bins odd transits
  even_view: FoldedBin[];         // 61 bins even transits
  odd_depth_ppm: number;
  even_depth_ppm: number;
  odd_even_sigma: number;
  secondary_depth_ppm: number;
  secondary_sigma: number;
  shape_u_vs_v: number;           // 0 = pure V-shape, 1 = crisp U-shape
}

export interface MultiModalBranchScores {
  global_phase_score: number;     // Secondary eclipse rejection [0, 1]
  local_transit_score: number;    // U-shape vs V-shape ingress/egress [0, 1]
  odd_even_score: number;         // Alternating depth consistency [0, 1]
  stellar_centroid_score: number; // R*, log g, RUWE, crowding, centroid [0, 1]
}

export interface TpfCentroidMap {
  grid_size: number;              // 7x7 TESS pixels (21 arcsec/px)
  out_of_transit: number[][];
  diff_image: number[][];         // in-transit minus out-of-transit
  target_pixel: [number, number];
  centroid_pixel: [number, number];
  offset_arcsec: number;
  offset_sigma: number;
  on_target: boolean;
}

export interface TargetSummary {
  tic_id: string;
  target_name: string;
  hostname: string;
  mission: 'tess' | 'kepler';
  disposition: string;
  ra?: number;
  dec?: number;
  sectors: number[];
  orbital_period: number;
  transit_duration_hr: number;
  transit_depth_ppm: number;
  planet_radius_re: number;
  impact_parameter: number;
  equilibrium_temp_k: number;
  insolation_flux: number;
  star_teff_k: number;
  star_radius_rsun: number;
  star_mass_msun: number;
  star_logg: number;
  distance_ly?: number;
  gaia_ruwe: number;
  gaia_ruwe_alert: boolean;
  gaia_verified?: boolean;
  crowding_metric: number;
  crowding_alert: boolean;
  dilution_radius_factor: number;
  cached: boolean;
  last_analyzed_at?: string;
}

export interface VettingAnalysisPayload {
  job_id: string;
  target: TargetSummary;
  pipeline_stats: {
    raw_cadence_count: number;
    clipped_outliers_up: number;
    clipped_outliers_down: number;
    lttb_points: number;
    payload_reduction_pct: number;
    detrend_method: string;
    detrend_window_days: number;
    periodogram_mode: 'tls' | 'bls';
    compute_ms: number;
    cache_hit: boolean;
  };
  transit_epochs: number[];
  sap_raw_lttb: PhotometryPoint[];
  pdcsap_raw_lttb: PhotometryPoint[];
  wotan_trend_lttb: PhotometryPoint[];
  detrended_lttb: PhotometryPoint[];
  periodogram: PeriodogramPoint[];
  periodogram_peaks: PeriodogramPeak[];
  active_fold: RefoldResult;
  tpf_centroid: TpfCentroidMap;
  vetting: {
    calibrated_probability: number;
    uncertainty_1sigma: number;
    disposition: 'CONFIRMED PLANET' | 'PLANET CANDIDATE' | 'AMBIGUOUS / FOLLOW-UP' | 'ASTROPHYSICAL FALSE POSITIVE';
    branches: MultiModalBranchScores;
    shap_drivers: FeatureImpact[];
    ruwe_warning: string | null;
    crowding_warning: string | null;
    astrophysical_summary: string;
    ece_calibrated: number;
    verification_suite: VerificationSuite;
  };
}

export interface CatalogSearchResponse {
  total: number;
  page: number;
  page_size: number;
  query_ms: number;
  source: string;
  synced_at: string;
  items: (PlanetRecord & {
    habitability_score: number;
    esi_global: number;
    hz_zone: 'too_hot' | 'conservative_hz' | 'optimistic_hz' | 'too_cold';
    hz_label: string;
    band: HabitabilityResult['band'];
  })[];
}
