import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COSMOS_WORLDS,
  getPossibleLifeWorlds,
  getSolarSystemPlanets,
  getWorldById,
  STAR_SYSTEMS,
} from '../data/cosmosData';
import {
  buildSimpleTransitSignal,
  compareTwoWorlds,
  computeWeightAndAge,
  evaluateHzPlayground,
  filterWorldsBySearch,
} from './cosmosPhysics';

test('cosmosData contains Sun + 8 Solar System planets + 2 ocean moons + 16 real exoplanets', () => {
  const solarPlanets = getSolarSystemPlanets();
  assert.equal(solarPlanets.length, 8, 'Must include all 8 Solar System planets');
  assert.ok(getWorldById('sun'), 'Must include the Sun');
  assert.ok(getWorldById('europa') && getWorldById('enceladus'), 'Must include Europa and Enceladus');

  const exoplanets = COSMOS_WORLDS.filter((w) => w.systemId !== 'solar-system');
  assert.ok(exoplanets.length >= 16, `Expected at least 16 real exoplanets, got ${exoplanets.length}`);

  const lifeWorlds = getPossibleLifeWorlds();
  assert.ok(lifeWorlds.length >= 9, `Expected at least 9 possible-life worlds, got ${lifeWorlds.length}`);
  assert.ok(STAR_SYSTEMS.length >= 6, 'Expected at least 6 star systems in the 3D Star Map');
});

test('evaluateHzPlayground smoothly morphs from scorched lava -> habitable green ring -> frozen ice', () => {
  const close = evaluateHzPlayground(0.05);
  assert.equal(close.zone, 'lava');
  assert.ok(close.tempC > 150, `Expected boiling temp close to star, got ${close.tempC}°C`);

  const sweetSpot = evaluateHzPlayground(0.32);
  assert.equal(sweetSpot.zone, 'habitable');
  assert.ok(sweetSpot.tempC >= -10 && sweetSpot.tempC <= 45, `Expected temperate climate, got ${sweetSpot.tempC}°C`);

  const far = evaluateHzPlayground(0.92);
  assert.equal(far.zone, 'frozen');
  assert.ok(far.tempC < -70, `Expected deep freeze far out, got ${far.tempC}°C`);
});

test('computeWeightAndAge accurately calculates alien weight, birthday age, and jump height', () => {
  const trappistE = getWorldById('trappist-1-e')!;
  const res = computeWeightAndAge(70, 22, trappistE);
  assert.equal(res.weightKg, 57.4);
  assert.ok(res.alienAgeYears !== null && res.alienAgeYears > 1300, '6.1-day year yields 1,300+ alien years');
  assert.ok(res.jumpHeightCm > 55, 'Lower 0.82g gravity lets you jump higher than Earth');
});

test('filterWorldsBySearch supports live text matching and one-click filter chips', () => {
  const glassHits = filterWorldsBySearch(COSMOS_WORLDS, 'glass', null);
  assert.ok(glassHits.some((w) => w.id === 'hd-189733-b'), 'Typing "glass" must surface HD 189733 b');

  const multiSun = filterWorldsBySearch(COSMOS_WORLDS, '', 'Multi-Sun');
  assert.ok(multiSun.some((w) => w.id === 'kepler-16-b'), 'Multi-Sun chip must surface Kepler-16 b');

  const oceanWorlds = filterWorldsBySearch(COSMOS_WORLDS, '', 'Ocean Worlds');
  assert.ok(oceanWorlds.length >= 6, 'Ocean Worlds chip should return multiple ocean worlds & moons');
});

test('compareTwoWorlds and buildSimpleTransitSignal produce valid comparison metrics and transit dip', () => {
  const earth = getWorldById('earth')!;
  const jupiter = getWorldById('jupiter')!;
  const cmp = compareTwoWorlds(earth, jupiter);
  assert.equal(cmp.radiusRatio, 11.2);
  assert.ok(cmp.jumpA_cm > cmp.jumpB_cm);
  assert.ok(cmp.verdict.length > 20);

  const signal = buildSimpleTransitSignal(getWorldById('trappist-1-e')!);
  assert.equal(signal.length, 90);
  const midDip = Math.min(...signal.map((p) => p.model));
  assert.ok(midDip < 0.996, 'Transit signal must show a clear flux dip at mid-transit');
});
