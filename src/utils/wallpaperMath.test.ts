import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceChapterIndex,
  calculateChapterProgress,
  clampSettings,
  computeMandalaLayout,
  computeSoulOffsets,
  getExportDimensions,
  moveChapter,
  sampleMoodColor,
  sortChapters,
  validateChapterInput,
} from './wallpaperMath';
import {DEFAULT_CHAPTERS, DEFAULT_SETTINGS, MOOD_PRESETS} from './wallpaperPresets';

test('sampleMoodColor cycles smoothly and returns valid rgba strings', () => {
  const steel = MOOD_PRESETS['steel-rgb'];
  const c0 = sampleMoodColor(steel, 0, 0.8);
  const c1 = sampleMoodColor(steel, 1, 0.8);
  const cHalf = sampleMoodColor(steel, 0.5, 0.5);
  assert.match(c0, /^rgba\(\d{1,3},\d{1,3},\d{1,3},0\.800\)$/);
  assert.equal(c0, c1, 'unit palette must wrap seamlessly at 0 and 1');
  assert.match(cHalf, /^rgba\(\d{1,3},\d{1,3},\d{1,3},0\.500\)$/);
});

test('clampSettings bounds numeric fields and falls back on invalid IDs', () => {
  const sanitized = clampSettings({
    moodId: 'non-existent' as typeof DEFAULT_SETTINGS.moodId,
    scapeId: 'invalid-scape' as typeof DEFAULT_SETTINGS.scapeId,
    animationSpeed: 99,
    snowSpeed: -5,
    glowIntensity: 0.01,
    particleDensity: 5,
    horizonHaze: -1,
    ribbonIntensity: 3.5,
    vignetteDepth: 2.2,
    soulsCount: 10,
    storySeconds: 2,
  });
  assert.equal(sanitized.moodId, 'steel-rgb');
  assert.equal(sanitized.scapeId, 'midnight-london');
  assert.equal(sanitized.animationSpeed, 3.0);
  assert.equal(sanitized.snowSpeed, 0.2);
  assert.equal(sanitized.glowIntensity, 0.3);
  assert.equal(sanitized.particleDensity, 2.0);
  assert.equal(sanitized.horizonHaze, 0);
  assert.equal(sanitized.ribbonIntensity, 1.5);
  assert.equal(sanitized.vignetteDepth, 1);
  assert.equal(sanitized.soulsCount, 4);
  assert.equal(sanitized.storySeconds, 4);
});

test('story chapter sorting, reordering, and index wrap-around', () => {
  const shuffled = [
    DEFAULT_CHAPTERS[2],
    DEFAULT_CHAPTERS[0],
    DEFAULT_CHAPTERS[1],
  ];
  const sorted = sortChapters(shuffled);
  assert.deepEqual(
    sorted.map((c) => c.id),
    ['ch-1', 'ch-2', 'ch-3']
  );

  const moved = moveChapter(sorted, 'ch-3', 'up');
  assert.deepEqual(
    moved.map((c) => c.id),
    ['ch-1', 'ch-3', 'ch-2']
  );
  assert.deepEqual(
    moved.map((c) => c.order),
    [1, 2, 3]
  );

  assert.equal(advanceChapterIndex(0, 4, -1), 3);
  assert.equal(advanceChapterIndex(3, 4, 1), 0);
  assert.equal(advanceChapterIndex(0, 0, 1), 0);
  assert.equal(calculateChapterProgress(4.5, 9), 50);
  assert.equal(calculateChapterProgress(15, 9), 100);
});

test('validateChapterInput rejects empty fields and unsafe links', () => {
  assert.equal(validateChapterInput('', 'Hello', '').valid, false);
  assert.equal(validateChapterInput('Title', '   ', '').valid, false);
  assert.equal(
    validateChapterInput('Title', 'Safe text', 'javascript:alert(1)').valid,
    false
  );
  assert.equal(
    validateChapterInput('Title', 'Safe text', 'not-a-url').valid,
    false
  );
  assert.equal(
    validateChapterInput('Lisbon Dawn', 'Warm light across the river.', 'https://example.com').valid,
    true
  );
  assert.equal(
    validateChapterInput('Lisbon Dawn', 'Warm light across the river.', '').valid,
    true
  );
});

test('getExportDimensions and mandala layout scale properly for 4K portrait & landscape', () => {
  const portrait = getExportDimensions('4k-portrait');
  assert.equal(portrait.width, 2160);
  assert.equal(portrait.height, 3840);
  assert.equal(portrait.aspect, 'portrait');

  const landscape = getExportDimensions('4k-landscape');
  assert.equal(landscape.width, 3840);
  assert.equal(landscape.height, 2160);

  const pLayout = computeMandalaLayout(2160, 3840);
  const lLayout = computeMandalaLayout(3840, 2160);
  assert.ok(pLayout.mandalaRadius > 0 && pLayout.mandalaRadius < pLayout.cx);
  assert.ok(lLayout.mandalaRadius > 0 && lLayout.mandalaRadius < lLayout.cy);
});

test('computeSoulOffsets centers 1 to 4 silhouettes symmetrically', () => {
  const one = computeSoulOffsets(1, 1, 0);
  assert.equal(one.length, 1);
  assert.equal(one[0], 0);

  const two = computeSoulOffsets(2, 1, 0);
  assert.equal(two.length, 2);
  assert.ok(two[0] < two[1]);

  const four = computeSoulOffsets(4, 1, 0);
  assert.equal(four.length, 4);
  assert.ok(four[0] < four[1] && four[1] < four[2] && four[2] < four[3]);
});
