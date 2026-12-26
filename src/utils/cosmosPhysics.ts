/**
 * Pure interactive astrophysics & playful explorer utilities (`cosmosPhysics.ts`)
 * Decoupled from UI so every calculation is fast, deterministic, and unit-tested.
 */

import { CosmicWorld, SearchFilterChip } from '../data/cosmosData.ts';

export interface HzPlaygroundState {
  orbitFraction: number; // 0 (blazing close) -> 1 (deep frozen)
  distanceAu: number;
  tempC: number;
  zone: 'lava' | 'habitable' | 'frozen';
  badge: string;
  headline: string;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  atmosphereColor: string;
  accentColor: string;
}

/**
 * Interactive "Drag a Planet Around a Star" Habitable Zone Playground physics
 * Smoothly maps slider position [0, 1] -> AU distance, equilibrium temperature, climate state, and planet visuals.
 */
export function evaluateHzPlayground(orbitFraction: number): HzPlaygroundState {
  const f = Math.max(0, Math.min(1, orbitFraction));
  // Distance from 0.25 AU (blazing) to 2.60 AU (frozen)
  const distanceAu = Number((0.25 + f * 2.35).toFixed(2));
  // Effective temperature scales roughly with 1 / sqrt(a): at 1.0 AU -> ~18°C (291 K)
  const tempK = 291 / Math.sqrt(distanceAu);
  const tempC = Math.round(tempK - 273.15);

  if (distanceAu < 0.78) {
    return {
      orbitFraction: f,
      distanceAu,
      tempC,
      zone: 'lava',
      badge: 'Too Close · Scorching Zone',
      headline: `${tempC}°C — Oceans instantly boil!`,
      description: 'Blistering starlight evaporates water into steam and cracks the crust into glowing magma veins.',
      primaryColor: '#EA580C',
      secondaryColor: '#7C2D12',
      atmosphereColor: '#F97316',
      accentColor: '#F97316',
    };
  }

  if (distanceAu <= 1.48) {
    return {
      orbitFraction: f,
      distanceAu,
      tempC,
      zone: 'habitable',
      badge: 'Habitable Zone · Sweet Spot!',
      headline: `${tempC}°C — Liquid oceans & rainstorms!`,
      description: 'Right inside the glowing green ring: gentle rain, blue-green seas, and clouds where life can thrive.',
      primaryColor: '#0EA5E9',
      secondaryColor: '#10B981',
      atmosphereColor: '#10B981',
      accentColor: '#10B981',
    };
  }

  return {
    orbitFraction: f,
    distanceAu,
    tempC,
    zone: 'frozen',
    badge: 'Too Far · Deep Freeze',
    headline: `${tempC}°C — Frozen solid ice sheet!`,
    description: 'Weak distant starlight locks every sea beneath sparkling kilometer-thick glaciers.',
    primaryColor: '#BAE6FD',
    secondaryColor: '#0284C7',
    atmosphereColor: '#38BDF8',
    accentColor: '#38BDF8',
  };
}

export interface WeightAndAgeResult {
  weightKg: number;
  weightDeltaPct: number;
  alienAgeYears: number | null;
  birthdayIntervalLabel: string;
  jumpHeightCm: number;
  summary: string;
}

/**
 * Fun "Your Weight & Age Calculator" inside every Planet Space
 */
export function computeWeightAndAge(
  earthWeightKg: number,
  earthAgeYears: number,
  world: CosmicWorld
): WeightAndAgeResult {
  const safeWeight = Math.max(10, Math.min(300, earthWeightKg));
  const safeAge = Math.max(1, Math.min(120, earthAgeYears));
  const weightKg = Number((safeWeight * world.gravityG).toFixed(1));
  const weightDeltaPct = Math.round((world.gravityG - 1) * 100);
  // Earth average standing vertical jump ~ 50 cm; height scales inversely with gravity (clamped for fun)
  const jumpHeightCm = Math.min(1200, Math.max(2, Math.round(50 / Math.max(0.04, world.gravityG))));

  if (world.orbitalPeriodDays <= 0) {
    return {
      weightKg,
      weightDeltaPct,
      alienAgeYears: null,
      birthdayIntervalLabel: 'Central host star',
      jumpHeightCm,
      summary: `Standing near ${world.name}, gravity pulls at ${world.gravityG}g — you'd weigh ${weightKg.toLocaleString()} kg!`,
    };
  }

  const alienAgeYears = Number(((safeAge * 365.25) / world.orbitalPeriodDays).toFixed(1));
  const birthdayIntervalLabel =
    world.orbitalPeriodDays < 1
      ? `every ${(world.orbitalPeriodDays * 24).toFixed(1)} hours`
      : world.orbitalPeriodDays < 400
        ? `every ${Math.round(world.orbitalPeriodDays)} Earth days`
        : `every ${(world.orbitalPeriodDays / 365.25).toFixed(1)} Earth years`;

  const summary = `On ${world.name}, you'd weigh ${weightKg} kg and celebrate your birthday ${birthdayIntervalLabel} (you'd be ${alienAgeYears.toLocaleString()} years old!).`;

  return {
    weightKg,
    weightDeltaPct,
    alienAgeYears,
    birthdayIntervalLabel,
    jumpHeightCm,
    summary,
  };
}

/**
 * Smart Search & Filter Chip Matcher for the floating Top Command Bar
 */
export function filterWorldsBySearch(
  worlds: CosmicWorld[],
  query: string,
  activeChip: SearchFilterChip | null
): CosmicWorld[] {
  const q = query.trim().toLowerCase();
  return worlds.filter((w) => {
    if (activeChip && !w.searchTags.includes(activeChip)) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      w.name,
      w.tagline,
      w.worldType,
      w.weatherVibe,
      w.systemName,
      w.discoveryMission,
      ...w.searchTags,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export interface WorldComparisonMetrics {
  radiusRatio: number; // worldB / worldA
  tempDiffC: number; // worldB - worldA
  jumpA_cm: number;
  jumpB_cm: number;
  verdict: string;
}

/**
 * Compare Any Two Worlds Arena math + fun verdict
 */
export function compareTwoWorlds(worldA: CosmicWorld, worldB: CosmicWorld): WorldComparisonMetrics {
  const radiusRatio = Number((worldB.radiusEarth / Math.max(0.01, worldA.radiusEarth)).toFixed(2));
  const tempDiffC = Math.round(worldB.surfaceTempC - worldA.surfaceTempC);
  const jumpA_cm = Math.min(800, Math.max(3, Math.round(50 / Math.max(0.06, worldA.gravityG))));
  const jumpB_cm = Math.min(800, Math.max(3, Math.round(50 / Math.max(0.06, worldB.gravityG))));

  let verdict: string;
  if (worldA.id === worldB.id) {
    verdict = `Identical cosmic twin! Pick a second world to see how ${worldA.name} stacks up.`;
  } else if (Math.abs(worldA.lifeScore - worldB.lifeScore) >= 25) {
    const winner = worldA.lifeScore > worldB.lifeScore ? worldA : worldB;
    const loser = worldA.lifeScore > worldB.lifeScore ? worldB : worldA;
    verdict = `Pack your bags for ${winner.name} (${winner.lifeScore}/100 Life Score) — ${loser.name}’s ${loser.weatherVibe.toLowerCase()} makes for a much wilder vacation!`;
  } else if (radiusRatio > 2.5) {
    verdict = `${worldB.name} towers ${radiusRatio}× wider than ${worldA.name}, while you could jump ${jumpA_cm} cm on ${worldA.name} vs ${jumpB_cm} cm on ${worldB.name}.`;
  } else if (radiusRatio < 0.4) {
    const inv = Number((1 / Math.max(0.01, radiusRatio)).toFixed(1));
    verdict = `${worldA.name} is ${inv}× wider than ${worldB.name}, and ${Math.abs(tempDiffC)}°C ${tempDiffC > 0 ? 'cooler' : 'warmer'} at the surface.`;
  } else {
    verdict = `Close cosmic cousins! ${worldA.name} (${worldA.surfaceTempC}°C) vs ${worldB.name} (${worldB.surfaceTempC}°C) — jump ${jumpA_cm} cm vs ${jumpB_cm} cm.`;
  }

  return { radiusRatio, tempDiffC, jumpA_cm, jumpB_cm, verdict };
}

/**
 * Generates a simplified, smooth transit dip curve for the optional "Peek at Real Telescope Signal" drawer
 */
export function buildSimpleTransitSignal(world: CosmicWorld): { x: number; y: number; model: number }[] {
  const depth = Math.min(0.035, Math.max(0.0012, (world.transitDepthPpm || 800) / 1e6));
  const points: { x: number; y: number; model: number }[] = [];
  // Deterministic seed per world id
  let seed = 0;
  for (let i = 0; i < world.id.length; i++) seed = (seed * 31 + world.id.charCodeAt(i)) % 9973;

  const n = 90;
  for (let i = 0; i < n; i++) {
    const phase = -0.5 + i / (n - 1); // -0.5 to 0.5
    const absP = Math.abs(phase);
    let model = 1.0;
    if (absP < 0.14) {
      // Smooth limb-darkened U-curve
      const u = absP / 0.14;
      const limb = Math.sqrt(Math.max(0, 1 - u * u * 0.92));
      model = 1.0 - depth * limb;
    } else if (absP < 0.18) {
      const t = (absP - 0.14) / 0.04;
      const smooth = 1 - t * t * (3 - 2 * t);
      model = 1.0 - depth * 0.28 * smooth;
    }
    seed = (seed * 16807) % 2147483647;
    const noise = ((seed / 2147483647) - 0.5) * depth * 0.32;
    points.push({ x: phase, y: model + noise, model });
  }
  return points;
}
