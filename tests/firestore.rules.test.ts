import {after, before, beforeEach, describe, test} from 'node:test';
import {readFileSync} from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';

const UID = 'alice';
const SYNC_PATH = `users/${UID}/wallpaperSync/device-1`;
const SHARE_PATH = 'sharedPresets/share-abc123';
const CREATED = Timestamp.fromDate(new Date('2026-12-01T00:00:00Z'));

let env: RulesTestEnvironment;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'solstice-rules-test',
    firestore: {rules: readFileSync('firestore.rules', 'utf8')},
  });
});

after(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

const verifiedDb = () =>
  env.authenticatedContext(UID, {email_verified: true}).firestore();

const chapter = (i: number, over: Record<string, unknown> = {}) => ({
  id: `ch-${i}`,
  order: i,
  title: `Chapter ${i}`,
  text: 'A short reflection.',
  link: '',
  ...over,
});

const chapters = (n: number) =>
  Array.from({length: n}, (_, i) => chapter(i + 1));

const soul = (over: Record<string, unknown> = {}) => ({
  label: 'Soul I',
  color: '#00f5ff',
  ...over,
});

const bond = (over: Record<string, unknown> = {}) => ({
  title: 'Solstice Bond',
  date: '2026-12-21',
  vow: 'Steady light.',
  emblemMode: 'geometry',
  interests: ['music', 'stars'],
  souls: [soul(), soul({label: 'Soul II', color: '#ff23c3'})],
  ...over,
});

const wallpaper = (over: Record<string, unknown> = {}) => ({
  ownerId: UID,
  moodId: 'steel-rgb',
  scapeId: 'midnight-london',
  animationSpeed: 1,
  snowSpeed: 1,
  glowIntensity: 1,
  mandalaDrift: 0.5,
  particleDensity: 1,
  horizonHaze: 0.4,
  ribbonIntensity: 0.8,
  vignetteDepth: 0.5,
  soulsCount: 2,
  showSpectrum: true,
  showMandala: true,
  storyEnabled: true,
  storySeconds: 10,
  clockOverlay: false,
  chapters: [chapter(1)],
  ...over,
});

const syncDoc = (over: Record<string, unknown> = {}) => ({
  ...wallpaper(over),
  deviceLabel: 'Galaxy A14',
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
});

const presetDoc = (over: Record<string, unknown> = {}) => ({
  ...wallpaper(over),
  label: 'My preset',
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
});

const createSync = (over: Record<string, unknown> = {}) =>
  setDoc(doc(verifiedDb(), SYNC_PATH), syncDoc(over));

const createPreset = (over: Record<string, unknown> = {}) =>
  setDoc(doc(verifiedDb(), SHARE_PATH), presetDoc(over));

async function seedSync(over: Record<string, unknown> = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), SYNC_PATH), {
      ...wallpaper(over),
      deviceLabel: 'Galaxy A14',
      createdAt: CREATED,
      updatedAt: CREATED,
    });
  });
}

async function seedPreset() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), SHARE_PATH), {
      ...wallpaper(),
      label: 'My preset',
      createdAt: CREATED,
      updatedAt: CREATED,
    });
  });
}

const updateSync = (over: Record<string, unknown>) =>
  setDoc(doc(verifiedDb(), SYNC_PATH), {
    ...wallpaper(over),
    deviceLabel: 'Galaxy A14',
    createdAt: CREATED,
    updatedAt: serverTimestamp(),
  });

describe('control cases', () => {
  test('valid sync document is accepted', async () => {
    await assertSucceeds(createSync());
  });

  test('valid sync document with bond is accepted', async () => {
    await assertSucceeds(createSync({bond: bond()}));
  });

  test('unverified email is rejected', async () => {
    const db = env
      .authenticatedContext(UID, {email_verified: false})
      .firestore();
    await assertFails(setDoc(doc(db, SYNC_PATH), syncDoc()));
  });

  test('another user cannot write into this path', async () => {
    const db = env
      .authenticatedContext('mallory', {email_verified: true})
      .firestore();
    await assertFails(setDoc(doc(db, SYNC_PATH), syncDoc()));
  });

  test('signed-out user is rejected', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(setDoc(doc(db, SYNC_PATH), syncDoc()));
  });
});

describe('chapter rules', () => {
  const accepted: [string, unknown[]][] = [
    ['empty list', []],
    ['12 chapters', chapters(12)],
    [
      'title 64 and text 260 characters',
      [chapter(1, {title: 'a'.repeat(64), text: 'b'.repeat(260)})],
    ],
    ['https link', [chapter(1, {link: 'https://example.com/a?b=1'})]],
    ['http link', [chapter(1, {link: 'http://example.com'})]],
    ['empty link', [chapter(1, {link: ''})]],
  ];
  for (const [name, list] of accepted) {
    test(`accepts ${name}`, async () => {
      await assertSucceeds(createSync({chapters: list}));
    });
  }

  const withoutLink = (() => {
    const {link: _link, ...rest} = chapter(1);
    return rest;
  })();

  const rejected: [string, unknown[]][] = [
    ['13 chapters', chapters(13)],
    ['bad 2nd item', [chapter(1), chapter(2, {title: ''})]],
    [
      'bad 12th item',
      [...chapters(11), chapter(12, {text: 'x'.repeat(261)})],
    ],
    ['title 65 characters', [chapter(1, {title: 'a'.repeat(65)})]],
    ['text 261 characters', [chapter(1, {text: 'b'.repeat(261)})]],
    ['empty text', [chapter(1, {text: ''})]],
    ['javascript link', [chapter(1, {link: 'javascript:alert(1)'})]],
    ['link with a space', [chapter(1, {link: 'https://a.b/c d'})]],
    [
      'link over 2048 characters',
      [chapter(1, {link: 'https://a.b/' + 'x'.repeat(2040)})],
    ],
    ['extra key', [chapter(1, {color: 'red'})]],
    ['missing link key', [withoutLink]],
    ['order 0', [chapter(1, {order: 0})]],
    ['order 13', [chapter(1, {order: 13})]],
    ['order as string', [chapter(1, {order: '1'})]],
    ['invalid id', [chapter(1, {id: 'bad id!'})]],
    ['non-map item', ['oops']],
  ];
  for (const [name, list] of rejected) {
    test(`rejects ${name}`, async () => {
      await assertFails(createSync({chapters: list}));
    });
  }
});

describe('bond rules', () => {
  const accepted: [string, Record<string, unknown>][] = [
    ['empty date', bond({date: ''})],
    ['mandala emblem', bond({emblemMode: 'mandala'})],
    ['140-character vow', bond({vow: 'v'.repeat(140)})],
    [
      '6 distinct interests',
      bond({
        interests: ['music', 'travel', 'art', 'nature', 'books', 'stars'],
      }),
    ],
    ['no interests', bond({interests: []})],
    [
      '4 souls',
      bond({
        souls: [
          soul(),
          soul({label: 'B', color: '#ff23c3'}),
          soul({label: 'C', color: '#9b6bff'}),
          soul({label: 'D', color: '#ffbe55'}),
        ],
      }),
    ],
    ['1 soul', bond({souls: [soul()]})],
    ['18-character label', bond({souls: [soul({label: 'l'.repeat(18)})]})],
  ];
  for (const [name, b] of accepted) {
    test(`accepts ${name}`, async () => {
      await assertSucceeds(createSync({bond: b}));
    });
  }

  const withoutVow = (() => {
    const {vow: _vow, ...rest} = bond();
    return rest;
  })();

  const rejected: [string, Record<string, unknown>][] = [
    ['photo emblem', bond({emblemMode: 'photo'})],
    ['unknown emblem', bond({emblemMode: 'hologram'})],
    ['empty title', bond({title: ''})],
    ['title over 36 characters', bond({title: 't'.repeat(37)})],
    ['vow over 140 characters', bond({vow: 'v'.repeat(141)})],
    ['US style date', bond({date: '12/21/2026'})],
    ['unpadded date', bond({date: '2026-1-1'})],
    ['unknown interest', bond({interests: ['sports']})],
    ['duplicate interests', bond({interests: ['music', 'music']})],
    [
      '7 interests',
      bond({
        interests: [
          'music',
          'travel',
          'art',
          'nature',
          'books',
          'stars',
          'coffee',
        ],
      }),
    ],
    ['no souls', bond({souls: []})],
    [
      '5 souls',
      bond({
        souls: [
          soul(),
          soul(),
          soul(),
          soul(),
          soul(),
        ],
      }),
    ],
    ['3-digit colour', bond({souls: [soul({color: '#fff'})]})],
    ['uppercase colour', bond({souls: [soul({color: '#00F5FF'})]})],
    ['colour without hash', bond({souls: [soul({color: '00f5ff'})]})],
    ['empty soul label', bond({souls: [soul({label: ''})]})],
    ['soul label 19 characters', bond({souls: [soul({label: 'l'.repeat(19)})]})],
    ['soul with id key', bond({souls: [soul({id: 'soul-1'})]})],
    [
      'bad 2nd soul',
      bond({souls: [soul(), soul({color: 'not-a-colour'})]}),
    ],
    [
      'bad 4th soul',
      bond({
        souls: [soul(), soul(), soul(), soul({label: ''})],
      }),
    ],
    ['extra bond key', bond({id: 'bond-1'})],
    ['missing vow', withoutVow],
  ];
  for (const [name, b] of rejected) {
    test(`rejects ${name}`, async () => {
      await assertFails(createSync({bond: b}));
    });
  }
});

describe('updates', () => {
  test('valid update is accepted', async () => {
    await seedSync();
    await assertSucceeds(updateSync({chapters: chapters(3), bond: bond()}));
  });

  test('update with a bad later chapter is rejected', async () => {
    await seedSync();
    await assertFails(
      updateSync({chapters: [chapter(1), chapter(2, {link: 'ftp://x.y'})]})
    );
  });

  test('update with a bad bond is rejected', async () => {
    await seedSync();
    await assertFails(
      updateSync({bond: bond({interests: ['music', 'music']})})
    );
  });
});

describe('sharedPresets', () => {
  test('valid preset is accepted', async () => {
    await assertSucceeds(createPreset({bond: bond()}));
  });

  test('bad chapter in a preset is rejected', async () => {
    await assertFails(
      createPreset({chapters: [chapter(1), chapter(2, {title: ''})]})
    );
  });

  test('bad bond in a preset is rejected', async () => {
    await assertFails(createPreset({bond: bond({emblemMode: 'photo'})}));
  });

  test('anyone can read a preset by its exact code', async () => {
    await seedPreset();
    const db = env.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(db, SHARE_PATH)));
  });

  test('listing presets is denied', async () => {
    await seedPreset();
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDocs(collection(db, 'sharedPresets')));
  });
});
