import assert from 'node:assert/strict';
import test from 'node:test';
import {
  averageAuraHex,
  blendAuraRgb,
  clampBondProfile,
  clampInterests,
  clampSouls,
  computeBondDaysCount,
  computeSoulNodePositions,
  createRipplePool,
  DEFAULT_BOND_PROFILE,
  ENERGY_STATE_MAP,
  formatBondDateLabel,
  MAX_INTERESTS,
  MAX_SOULS,
  normalizeHexColor,
  RIPPLE_POOL_SIZE,
  spawnRipple,
  stepRipples,
} from './bondLogic';

test('normalizeHexColor validates 3/6 digit hex and falls back cleanly', () => {
  assert.equal(normalizeHexColor('#abc'), '#aabbcc');
  assert.equal(normalizeHexColor('#FF23C3'), '#ff23c3');
  assert.equal(normalizeHexColor('invalid', '#123456'), '#123456');
  assert.equal(normalizeHexColor(undefined, '#00f5ff'), '#00f5ff');
});

test('aura blending and averaging return bounded RGB and hex values', () => {
  const souls = [
    {id: '1', label: 'A', color: '#0000ff'},
    {id: '2', label: 'B', color: '#ff0000'},
  ];
  const mid = blendAuraRgb(souls, 0.25);
  assert.ok(mid.r >= 100 && mid.r <= 160);
  assert.ok(mid.b >= 100 && mid.b <= 160);
  assert.equal(averageAuraHex(souls), '#800080');
});

test('computeBondDaysCount handles valid past, today, future, and invalid dates', () => {
  const now = Date.UTC(2026, 11, 20);
  assert.equal(computeBondDaysCount('2026-12-20', now), 0);
  assert.equal(computeBondDaysCount('2026-12-10', now), 10);
  assert.equal(computeBondDaysCount('2026-12-25', now), -5);
  assert.equal(computeBondDaysCount('2026-02-30', now), null);
  assert.equal(computeBondDaysCount('not-a-date', now), null);
  assert.equal(formatBondDateLabel(''), '');
});

test('clampSouls and clampInterests enforce strict bounds and deduplication', () => {
  const tooManySouls = Array.from({length: 8}, (_, i) => ({
    id: `s-${i}`,
    label: `Soul ${i} with very long name`,
    color: '#00f5ff',
  }));
  const souls = clampSouls(tooManySouls);
  assert.equal(souls.length, MAX_SOULS);
  assert.ok(souls.every((s) => s.label.length <= 18));

  const dupInterests = [
    'music',
    'music',
    'travel',
    'art',
    'nature',
    'books',
    'stars',
    'coffee',
    'invalid',
  ];
  const interests = clampInterests(dupInterests);
  assert.equal(interests.length, MAX_INTERESTS);
  assert.equal(new Set(interests).size, MAX_INTERESTS);
  assert.ok(!interests.includes('invalid' as never));
});

test('clampBondProfile sanitizes untrusted input safely', () => {
  const clean = clampBondProfile({
    title: '  Our Field  ',
    date: 'bad-date',
    emblemMode: 'photo',
    energyState: 'unknown' as never,
    fieldMode: 'unknown' as never,
    souls: [],
    interests: ['stars'],
  });
  assert.equal(clean.title, 'Our Field');
  assert.equal(clean.date, '');
  assert.equal(clean.emblemMode, 'photo');
  assert.equal(clean.energyState, 'harmony');
  assert.equal(clean.fieldMode, 'harmonic-rings');
  assert.equal(clean.souls.length, 2);
});

test('ripple pool stays bounded and deactivates aged ripples', () => {
  const pool = createRipplePool();
  assert.equal(pool.length, RIPPLE_POOL_SIZE);

  for (let i = 0; i < RIPPLE_POOL_SIZE + 6; i++) {
    spawnRipple(pool, 0.5, 0.5, '#00f5ff', 1, 1);
  }
  assert.equal(pool.length, RIPPLE_POOL_SIZE);
  assert.ok(pool.every((r) => r.active));

  for (let i = 0; i < 60; i++) {
    stepRipples(pool, 0.05);
  }
  assert.ok(pool.every((r) => !r.active));
});

test('computeSoulNodePositions returns symmetric balanced coordinates for 1..4 souls', () => {
  for (let count = 1; count <= 4; count++) {
    const pts = computeSoulNodePositions(
      count,
      500,
      400,
      150,
      120,
      0,
      ENERGY_STATE_MAP.harmony
    );
    assert.equal(pts.length, count);
    if (count === 2) {
      assert.ok(pts[0].x > 500 && pts[1].x < 500, 'two souls sit on opposite sides of the core');
      assert.ok(Math.abs((pts[0].x + pts[1].x) / 2 - 500) < 20, 'midpoint stays balanced near core');
      assert.ok(Math.abs((pts[0].y + pts[1].y) / 2 - 400) < 20, 'vertical midpoint stays balanced near core');
    }
  }
  assert.ok(DEFAULT_BOND_PROFILE.souls.length >= 2);
});
