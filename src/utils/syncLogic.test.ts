import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildInstantSyncUrl,
  buildShareUrl,
  buildSyncablePayload,
  decodeInstantSyncToken,
  detectDeviceLabel,
  encodeInstantSyncToken,
  generateShareCode,
  isValidShareCodeFormat,
  normalizeShareCode,
  sanitizeChaptersForCloud,
} from './syncLogic';
import {DEFAULT_CHAPTERS, DEFAULT_SETTINGS} from './wallpaperPresets';

test('generateShareCode produces valid shareable codes', () => {
  const code = generateShareCode(8);
  assert.equal(code.length, 8);
  assert.equal(isValidShareCodeFormat(code), true);
  assert.match(code, /^[A-Z0-9]+$/);
});

test('normalizeShareCode and validation strip junk and enforce length', () => {
  assert.equal(normalizeShareCode('  ab-12 cd  '), 'AB-12CD');
  assert.equal(isValidShareCodeFormat('abc'), false);
  assert.equal(isValidShareCodeFormat('SB48K2P9'), true);
  assert.equal(isValidShareCodeFormat('A'.repeat(40)), false);
});

test('detectDeviceLabel identifies Android, iOS, and desktop cleanly', () => {
  assert.equal(detectDeviceLabel('Mozilla/5.0 (Linux; Android 14)'), 'Android');
  assert.equal(detectDeviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)'), 'iPhone');
  assert.equal(detectDeviceLabel('Mozilla/5.0 (iPad; CPU OS 17_0)'), 'iPad');
  assert.equal(detectDeviceLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X 14)'), 'Mac');
});

test('sanitizeChaptersForCloud caps list at 12 and strips unsafe URLs', () => {
  const many = Array.from({length: 16}, (_, i) => ({
    id: `ch ${i}`,
    order: i + 1,
    title: `Title ${i}`.padEnd(80, 'x'),
    text: `Reflection ${i}`,
    link: i === 0 ? 'javascript:alert(1)' : 'https://example.com/story',
  }));
  const cleaned = sanitizeChaptersForCloud(many);
  assert.equal(cleaned.length, 12);
  assert.equal(cleaned[0].link, '');
  assert.equal(cleaned[0].title.length, 64);
  assert.equal(cleaned[1].link, 'https://example.com/story');
});

test('buildSyncablePayload extracts bounded settings and omits local audio state', () => {
  const payload = buildSyncablePayload(
    {
      ...DEFAULT_SETTINGS,
      animationSpeed: 9,
      particleDensity: 4,
      horizonHaze: 0.75,
      ribbonIntensity: 0.2,
      vignetteDepth: -1,
      audioReactive: true,
    },
    DEFAULT_CHAPTERS
  );
  assert.equal(payload.animationSpeed, 3.0);
  assert.equal(payload.particleDensity, 2.0);
  assert.equal(payload.horizonHaze, 0.75);
  assert.equal(payload.ribbonIntensity, 0.2);
  assert.equal(payload.vignetteDepth, 0);
  assert.equal('audioReactive' in payload, false);
  assert.equal(payload.chapters.length, DEFAULT_CHAPTERS.length);
});

test('buildShareUrl produces clean Android/iOS share link', () => {
  assert.equal(
    buildShareUrl('https://solstice.example/', 'ab12cd34'),
    'https://solstice.example/?sync=AB12CD34'
  );
});

test('instant sync URL token round-trips settings and rejects malformed input', () => {
  const custom = {
    ...DEFAULT_SETTINGS,
    moodId: 'aurora-renewal' as const,
    scapeId: 'kyoto-bridge' as const,
    animationSpeed: 0.7,
    particleDensity: 1.6,
    horizonHaze: 0.65,
    ribbonIntensity: 0.4,
    vignetteDepth: 0.85,
    soulsCount: 3,
    clockOverlay: true,
  };
  const token = encodeInstantSyncToken(custom);
  const decoded = decodeInstantSyncToken(token);
  assert.ok(decoded !== null);
  assert.equal(decoded.moodId, 'aurora-renewal');
  assert.equal(decoded.scapeId, 'kyoto-bridge');
  assert.equal(decoded.animationSpeed, 0.7);
  assert.equal(decoded.particleDensity, 1.6);
  assert.equal(decoded.horizonHaze, 0.65);
  assert.equal(decoded.ribbonIntensity, 0.4);
  assert.equal(decoded.vignetteDepth, 0.85);
  assert.equal(decoded.soulsCount, 3);
  assert.equal(decoded.clockOverlay, true);

  const url = buildInstantSyncUrl('https://solstice.example/', custom);
  assert.match(url, /^https:\/\/solstice\.example\/\?s=[A-Za-z0-9\-_%]+$/);

  assert.equal(decodeInstantSyncToken(''), null);
  assert.equal(decodeInstantSyncToken('not-valid-base64!!!'), null);
  assert.equal(decodeInstantSyncToken('W10'), null);
});
