import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractSyncFromUrlLike,
  parseSyncInput,
  sanitizeExternalUrl,
} from './platformLinks';
import {
  computeRetryDelayMs,
  decodeAnySchemaToken,
  decodeAnySyncPayload,
  encodeCompactSchemaToken,
  resolveSyncConflict,
  safeParseOfflineQueue,
  sanitizeBondForSync,
  toLegacyV1Settings,
  upgradeAnySchemaToV2,
} from './syncSchema';
import {DEFAULT_CHAPTERS, DEFAULT_SETTINGS} from './wallpaperPresets';

test('sanitizeExternalUrl allows only http and https links', () => {
  assert.equal(sanitizeExternalUrl('https://example.com/love'), 'https://example.com/love');
  assert.equal(sanitizeExternalUrl('http://example.com/note'), 'http://example.com/note');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,<h1>x</h1>'), null);
  assert.equal(sanitizeExternalUrl('file:///etc/passwd'), null);
  assert.equal(sanitizeExternalUrl('not a url'), null);
});

test('parseSyncInput extracts ?s=, #s=, ?sync=, #sync=, sb:2:, and bare codes', () => {
  const token = encodeCompactSchemaToken(
    {...DEFAULT_SETTINGS, moodId: 'golden-healing', animationSpeed: 0.7},
    2
  );

  assert.deepEqual(
    parseSyncInput(`https://solstice.example/?s=${token}`),
    {kind: 'instant', value: token}
  );
  assert.deepEqual(
    parseSyncInput(`https://solstice.example/#s=${token}`),
    {kind: 'instant', value: token}
  );
  assert.deepEqual(
    parseSyncInput(`sb:2:${token}`),
    {kind: 'instant', value: `sb:2:${token}`}
  );
  assert.deepEqual(
    parseSyncInput('https://solstice.example/?sync=sb48k2p9'),
    {kind: 'code', value: 'SB48K2P9'}
  );
  assert.deepEqual(
    parseSyncInput('https://solstice.example/#sync=ab12cd34'),
    {kind: 'code', value: 'AB12CD34'}
  );
  assert.deepEqual(parseSyncInput('sb48k2p9'), {kind: 'code', value: 'SB48K2P9'});
  assert.equal(parseSyncInput('').kind, 'invalid');
  assert.equal(parseSyncInput('hi').kind, 'invalid');
  assert.equal(extractSyncFromUrlLike('https://solstice.example/'), null);
});

test('reversed engine converts v2 <-> legacy v1 schemas cleanly', () => {
  const v2 = {
    ...DEFAULT_SETTINGS,
    moodId: 'ember-embrace' as const,
    scapeId: 'alpine-pass' as const,
    particleDensity: 1.8,
    horizonHaze: 0.72,
    ribbonIntensity: 0.3,
    vignetteDepth: 0.9,
    soulsCount: 4,
  };

  // Reverse down to legacy v1
  const v1Obj = toLegacyV1Settings(v2);
  assert.equal('particleDensity' in v1Obj, false);
  assert.equal(v1Obj.moodId, 'ember-embrace');
  assert.equal(v1Obj.soulsCount, 4);

  // Upgrade legacy v1 object back up to v2 with safe defaults
  const upgraded = upgradeAnySchemaToV2(v1Obj as unknown as Record<string, unknown>);
  assert.equal(upgraded.moodId, 'ember-embrace');
  assert.equal(upgraded.scapeId, 'alpine-pass');
  assert.equal(upgraded.particleDensity, DEFAULT_SETTINGS.particleDensity);
  assert.equal(upgraded.horizonHaze, DEFAULT_SETTINGS.horizonHaze);

  // Upgrade stringified numbers & wrapped envelope { v, d }
  const wrapped = upgradeAnySchemaToV2({
    v: 2,
    d: {moodId: 'moonlight-calm', animationSpeed: '1.8', soulsCount: '3'},
  });
  assert.equal(wrapped.moodId, 'moonlight-calm');
  assert.equal(wrapped.animationSpeed, 1.8);
  assert.equal(wrapped.soulsCount, 3);

  // Legacy 12-item compact array token decodes cleanly
  const v1Token = encodeCompactSchemaToken(v2, 1);
  const decodedV1 = decodeAnySchemaToken(v1Token);
  assert.ok(decodedV1 !== null);
  assert.equal(decodedV1.moodId, 'ember-embrace');
  assert.equal(decodedV1.scapeId, 'alpine-pass');
  assert.equal(decodedV1.soulsCount, 4);
  assert.equal(decodedV1.particleDensity, DEFAULT_SETTINGS.particleDensity);

  // Versioned sb:2: prefixed token decodes cleanly
  const v2Token = encodeCompactSchemaToken(v2, 2);
  const decodedV2 = decodeAnySchemaToken(`sb:2:${v2Token}`);
  assert.ok(decodedV2 !== null);
  assert.equal(decodedV2.particleDensity, 1.8);
  assert.equal(decodedV2.horizonHaze, 0.72);
  assert.equal(decodedV2.vignetteDepth, 0.9);
});

test('resolveSyncConflict keeps newest state and never wipes chapters', () => {
  const local = {
    settings: {...DEFAULT_SETTINGS, moodId: 'steel-rgb' as const},
    chapters: DEFAULT_CHAPTERS,
    updatedAtMs: 2000,
    revision: 3,
  };
  const remoteOlder = {
    settings: {...DEFAULT_SETTINGS, moodId: 'golden-healing' as const},
    chapters: DEFAULT_CHAPTERS.slice(0, 1),
    updatedAtMs: 1000,
    revision: 9,
  };
  const res1 = resolveSyncConflict(local, remoteOlder);
  assert.equal(res1.winner, 'local');
  assert.equal(res1.merged.settings.moodId, 'steel-rgb');

  const remoteNewerEmptyChapters = {
    settings: {...DEFAULT_SETTINGS, moodId: 'aurora-renewal' as const},
    chapters: [],
    updatedAtMs: 3000,
    revision: 1,
  };
  const res2 = resolveSyncConflict(local, remoteNewerEmptyChapters);
  assert.equal(res2.winner, 'remote');
  assert.equal(res2.merged.settings.moodId, 'aurora-renewal');
  assert.equal(res2.merged.chapters.length, DEFAULT_CHAPTERS.length);
});

test('computeRetryDelayMs and safeParseOfflineQueue behave safely', () => {
  assert.equal(computeRetryDelayMs(0), 1500);
  assert.equal(computeRetryDelayMs(1), 3000);
  assert.equal(computeRetryDelayMs(10), 15000);

  const valid = safeParseOfflineQueue(
    JSON.stringify({
      version: 2,
      settings: {moodId: 'golden-healing', animationSpeed: 1.5},
      chapters: DEFAULT_CHAPTERS,
      updatedAtMs: 12345,
      revision: 4,
      pendingPush: true,
    })
  );
  assert.ok(valid !== null);
  assert.equal(valid.pendingPush, true);
  assert.equal(valid.settings.moodId, 'golden-healing');
  assert.equal(valid.revision, 4);

  assert.equal(safeParseOfflineQueue('{corrupted json'), null);
  assert.equal(safeParseOfflineQueue(null), null);
});

test('v3 instant token round-trips field mode, energy state, and bond metadata without photo blobs', () => {
  const settings = {
    ...DEFAULT_SETTINGS,
    fieldMode: 'sacred-lattice' as const,
    energyState: 'sanctuary' as const,
    animationSpeed: 0.7,
  };
  const bond = {
    title: 'Golden Sanctuary',
    date: '2024-06-21',
    vow: 'Warm stillness carried across every road.',
    emblemMode: 'photo' as const,
    interests: ['music' as const, 'stars' as const, 'coffee' as const],
    souls: [
      {id: 's1', label: 'Dawn', color: '#ffbe55'},
      {id: 's2', label: 'Dusk', color: '#ff7a8a'},
    ],
  };

  const token = encodeCompactSchemaToken(settings, 3, bond);
  assert.ok(token.startsWith('sb:3:'));
  assert.deepEqual(parseSyncInput(token), {kind: 'instant', value: token});

  const decoded = decodeAnySyncPayload(token);
  assert.ok(decoded !== null);
  assert.equal(decoded.settings.fieldMode, 'sacred-lattice');
  assert.equal(decoded.settings.energyState, 'sanctuary');
  assert.equal(decoded.settings.animationSpeed, 0.7);
  assert.ok(decoded.bond !== undefined);
  assert.equal(decoded.bond.title, 'Golden Sanctuary');
  assert.equal(decoded.bond.date, '2024-06-21');
  // Photo mode MUST NEVER leak across devices without local photos
  assert.equal(decoded.bond.emblemMode, 'geometry');
  assert.deepEqual(decoded.bond.interests, ['music', 'stars', 'coffee']);
  assert.equal(decoded.bond.souls.length, 2);
  assert.equal(decoded.bond.souls[0].color, '#ffbe55');

  assert.equal(sanitizeBondForSync(null), null);
});
