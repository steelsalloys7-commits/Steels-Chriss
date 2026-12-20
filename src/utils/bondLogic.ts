import type {
  BondProfile,
  EmblemMode,
  EnergyStateId,
  EnergyStatePreset,
  FieldModeId,
  FieldModePreset,
  InterestSymbolDef,
  InterestSymbolId,
  RgbTuple,
  SoulNode,
  TouchRipple,
} from '../types/wallpaper';

export const MAX_BOND_PROFILES = 8;
export const MAX_SOULS = 4;
export const MAX_INTERESTS = 6;
export const RIPPLE_POOL_SIZE = 14;

export const FIELD_MODES: FieldModePreset[] = [
  {
    id: 'harmonic-rings',
    name: 'Harmonic Rings',
    detail: 'Concentric orbital waves & resonance arcs',
  },
  {
    id: 'prism-constellation',
    name: 'Constellation',
    detail: 'Luminous star polygons & soul filaments',
  },
  {
    id: 'silk-wavefield',
    name: 'Silk Waves',
    detail: 'Flowing interference ribbons in light',
  },
  {
    id: 'sacred-lattice',
    name: 'Sacred Lattice',
    detail: 'Symmetric geometric grid & halo core',
  },
];

export const FIELD_MODE_MAP: Record<FieldModeId, FieldModePreset> = {
  'harmonic-rings': FIELD_MODES[0],
  'prism-constellation': FIELD_MODES[1],
  'silk-wavefield': FIELD_MODES[2],
  'sacred-lattice': FIELD_MODES[3],
};

export const ENERGY_STATES: EnergyStatePreset[] = [
  {
    id: 'harmony',
    name: 'Harmony',
    subtitle: 'Balanced orbital calm',
    orbitSpeed: 1.0,
    waveHarmonic: 3,
    rippleSpeed: 1.0,
    glowMultiplier: 1.0,
    skyTop: '#030510',
    skyMid: '#0a1026',
    skyBottom: '#04060e',
    linkedMoodId: 'steel-rgb',
  },
  {
    id: 'spark',
    name: 'Spark',
    subtitle: 'Vibrant rising pulse',
    orbitSpeed: 1.55,
    waveHarmonic: 5,
    rippleSpeed: 1.35,
    glowMultiplier: 1.25,
    skyTop: '#0b0512',
    skyMid: '#211129',
    skyBottom: '#07040b',
    linkedMoodId: 'ember-embrace',
  },
  {
    id: 'sanctuary',
    name: 'Sanctuary',
    subtitle: 'Warm healing shelter',
    orbitSpeed: 0.72,
    waveHarmonic: 2,
    rippleSpeed: 0.8,
    glowMultiplier: 1.08,
    skyTop: '#0c0814',
    skyMid: '#1f162b',
    skyBottom: '#07050c',
    linkedMoodId: 'golden-healing',
  },
  {
    id: 'rising',
    name: 'Rising',
    subtitle: 'Fresh renewal currents',
    orbitSpeed: 1.18,
    waveHarmonic: 4,
    rippleSpeed: 1.15,
    glowMultiplier: 1.12,
    skyTop: '#020b12',
    skyMid: '#081f2b',
    skyBottom: '#02070c',
    linkedMoodId: 'aurora-renewal',
  },
  {
    id: 'stillness',
    name: 'Stillness',
    subtitle: 'Deep meditative hush',
    orbitSpeed: 0.42,
    waveHarmonic: 2,
    rippleSpeed: 0.65,
    glowMultiplier: 0.88,
    skyTop: '#040712',
    skyMid: '#101a32',
    skyBottom: '#03050c',
    linkedMoodId: 'moonlight-calm',
  },
];

export const ENERGY_STATE_MAP: Record<EnergyStateId, EnergyStatePreset> = {
  harmony: ENERGY_STATES[0],
  spark: ENERGY_STATES[1],
  sanctuary: ENERGY_STATES[2],
  rising: ENERGY_STATES[3],
  stillness: ENERGY_STATES[4],
};

export const INTEREST_SYMBOLS: InterestSymbolDef[] = [
  {id: 'music', label: 'Music'},
  {id: 'travel', label: 'Travel'},
  {id: 'art', label: 'Art'},
  {id: 'nature', label: 'Nature'},
  {id: 'books', label: 'Books'},
  {id: 'stars', label: 'Stars'},
  {id: 'coffee', label: 'Coffee'},
  {id: 'camera', label: 'Photo'},
  {id: 'fitness', label: 'Motion'},
  {id: 'gaming', label: 'Play'},
];

const VALID_INTEREST_IDS: Set<string> = new Set(
  INTEREST_SYMBOLS.map((s) => s.id)
);

export const AURA_SWATCHES: string[] = [
  '#00f5ff',
  '#ff23c3',
  '#9b6bff',
  '#ffbe55',
  '#ff7a8a',
  '#2ef2b8',
  '#38d6f5',
  '#ff6b6b',
  '#b8dcff',
  '#d8b4ff',
];

export function normalizeHexColor(
  raw: string | undefined,
  fallback = '#00f5ff'
): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    return (
      '#' +
      trimmed[1] +
      trimmed[1] +
      trimmed[2] +
      trimmed[2] +
      trimmed[3] +
      trimmed[3]
    );
  }
  return fallback;
}

export function hexToRgb(hex: string): RgbTuple {
  const safe = normalizeHexColor(hex, '#00f5ff');
  return {
    r: parseInt(safe.slice(1, 3), 16),
    g: parseInt(safe.slice(3, 5), 16),
    b: parseInt(safe.slice(5, 7), 16),
  };
}

export function hexToRgbString(hex: string): string {
  const rgb = hexToRgb(hex);
  return `${rgb.r},${rgb.g},${rgb.b}`;
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (v: number) =>
    Math.min(255, Math.max(0, Math.round(Number.isFinite(v) ? v : 0)));
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(clampByte(r))}${toHex(clampByte(g))}${toHex(clampByte(b))}`;
}

/**
 * Smoothly blends any number of soul aura colors into a unified glowing hex
 * hue or RGB tuple for ripples, rings, and interface accents.
 */
export function blendAuraRgb(souls: SoulNode[], position = 0): RgbTuple {
  if (!souls || souls.length === 0) {
    return {r: 0, g: 245, b: 255};
  }
  if (souls.length === 1) {
    return hexToRgb(souls[0].color);
  }
  const u = ((position % 1) + 1) % 1;
  const scaled = u * souls.length;
  const idxA = Math.floor(scaled) % souls.length;
  const idxB = (idxA + 1) % souls.length;
  const t = scaled - Math.floor(scaled);
  const ease = 0.5 - 0.5 * Math.cos(t * Math.PI);
  const a = hexToRgb(souls[idxA].color);
  const b = hexToRgb(souls[idxB].color);
  return {
    r: Math.round(a.r + (b.r - a.r) * ease),
    g: Math.round(a.g + (b.g - a.g) * ease),
    b: Math.round(a.b + (b.b - a.b) * ease),
  };
}

export function sampleSoulAuraRgba(
  souls: SoulNode[],
  position: number,
  alpha = 1
): string {
  const rgb = blendAuraRgb(souls, position);
  const safeAlpha = Math.min(1, Math.max(0, Number.isFinite(alpha) ? alpha : 1));
  return `rgba(${rgb.r},${rgb.g},${rgb.b},${safeAlpha.toFixed(3)})`;
}

export function averageAuraHex(souls: SoulNode[]): string {
  if (!souls || souls.length === 0) return '#00f5ff';
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < souls.length; i++) {
    const c = hexToRgb(souls[i].color);
    r += c.r;
    g += c.g;
    b += c.b;
  }
  return rgbToHex(r / souls.length, g / souls.length, b / souls.length);
}

/**
 * Returns elapsed whole days since a YYYY-MM-DD bond date, or null if empty/invalid.
 * Future dates return 0 so countdown-style milestones still read cleanly.
 */
export function computeBondDaysCount(
  dateStr: string,
  nowMs = Date.now()
): number | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const thenMs = Date.UTC(y, m - 1, d);
  if (!Number.isFinite(thenMs)) return null;
  const checkDate = new Date(thenMs);
  if (
    checkDate.getUTCFullYear() !== y ||
    checkDate.getUTCMonth() !== m - 1 ||
    checkDate.getUTCDate() !== d
  ) {
    return null;
  }
  const nowDate = new Date(nowMs);
  const todayUtcMs = Date.UTC(
    nowDate.getUTCFullYear(),
    nowDate.getUTCMonth(),
    nowDate.getUTCDate()
  );
  const diffDays = Math.floor((todayUtcMs - thenMs) / 86_400_000);
  return diffDays;
}

export function formatBondDateLabel(dateStr: string): string {
  const days = computeBondDaysCount(dateStr);
  if (days === null) return '';
  if (days === 0) return 'Today';
  if (days > 0) return `${days} ${days === 1 ? 'day' : 'days'}`;
  const ahead = Math.abs(days);
  return `In ${ahead} ${ahead === 1 ? 'day' : 'days'}`;
}

export function clampSouls(
  souls: Partial<SoulNode>[] | null | undefined
): SoulNode[] {
  const defaults: SoulNode[] = [
    {id: 'soul-1', label: 'Soul I', color: '#00f5ff'},
    {id: 'soul-2', label: 'Soul II', color: '#ff23c3'},
  ];
  if (!Array.isArray(souls) || souls.length === 0) return defaults;

  const cleaned: SoulNode[] = [];
  for (let i = 0; i < Math.min(MAX_SOULS, souls.length); i++) {
    const s = souls[i];
    if (!s || typeof s !== 'object') continue;
    const rawId = typeof s.id === 'string' ? s.id : `soul-${i + 1}`;
    const id =
      rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || `soul-${i + 1}`;
    const rawLabel = typeof s.label === 'string' ? s.label.trim() : '';
    const label = rawLabel.slice(0, 18) || `Soul ${i + 1}`;
    const color = normalizeHexColor(
      s.color,
      AURA_SWATCHES[i % AURA_SWATCHES.length]
    );
    cleaned.push({id, label, color});
  }

  return cleaned.length > 0 ? cleaned : defaults;
}

export function clampInterests(
  interests: unknown
): InterestSymbolId[] {
  if (!Array.isArray(interests)) return [];
  const seen = new Set<InterestSymbolId>();
  const result: InterestSymbolId[] = [];
  for (let i = 0; i < interests.length; i++) {
    const raw = interests[i];
    if (typeof raw !== 'string') continue;
    if (!VALID_INTEREST_IDS.has(raw)) continue;
    const id = raw as InterestSymbolId;
    if (seen.has(id)) continue;
    seen.add(id);
    result.push(id);
    if (result.length >= MAX_INTERESTS) break;
  }
  return result;
}

export function clampBondProfile(
  input: Partial<BondProfile> | null | undefined,
  fallbackId = 'bond-primary'
): BondProfile {
  const safe = input && typeof input === 'object' ? input : {};
  const idRaw = typeof safe.id === 'string' ? safe.id : fallbackId;
  const id = idRaw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || fallbackId;
  const title =
    (typeof safe.title === 'string' ? safe.title.trim() : '').slice(0, 36) ||
    'Solstice Bond';
  const dateRaw = typeof safe.date === 'string' ? safe.date.trim() : '';
  const date = computeBondDaysCount(dateRaw) !== null ? dateRaw : '';
  const vow = (typeof safe.vow === 'string' ? safe.vow.trim() : '').slice(
    0,
    140
  );
  const emblemMode: EmblemMode =
    safe.emblemMode === 'photo' ||
    safe.emblemMode === 'geometry' ||
    safe.emblemMode === 'mandala'
      ? safe.emblemMode
      : 'geometry';
  const energyState: EnergyStateId =
    safe.energyState && safe.energyState in ENERGY_STATE_MAP
      ? safe.energyState
      : 'harmony';
  const fieldMode: FieldModeId =
    safe.fieldMode && safe.fieldMode in FIELD_MODE_MAP
      ? safe.fieldMode
      : 'harmonic-rings';
  const interests = clampInterests(safe.interests);
  const souls = clampSouls(safe.souls);
  const updatedAtMs =
    typeof safe.updatedAtMs === 'number' && Number.isFinite(safe.updatedAtMs)
      ? safe.updatedAtMs
      : Date.now();

  return {
    id,
    title,
    date,
    vow,
    emblemMode,
    energyState,
    fieldMode,
    interests,
    souls,
    updatedAtMs,
  };
}

export const DEFAULT_BOND_PROFILE: BondProfile = {
  id: 'bond-solstice',
  title: 'Solstice Bond',
  date: '',
  vow: 'Every quiet wound turns into steady light when hearts move as one.',
  emblemMode: 'geometry',
  energyState: 'harmony',
  fieldMode: 'harmonic-rings',
  interests: ['music', 'travel', 'stars', 'art'],
  souls: [
    {id: 'soul-1', label: 'Soul I', color: '#00f5ff'},
    {id: 'soul-2', label: 'Soul II', color: '#ff23c3'},
  ],
  updatedAtMs: 0,
};

export const DEFAULT_BOND_PROFILES: BondProfile[] = [
  DEFAULT_BOND_PROFILE,
  {
    id: 'bond-sanctuary',
    title: 'Golden Sanctuary',
    date: '',
    vow: 'Warm stillness carried across every road we travel.',
    emblemMode: 'geometry',
    energyState: 'sanctuary',
    fieldMode: 'silk-wavefield',
    interests: ['coffee', 'books', 'nature'],
    souls: [
      {id: 'soul-1', label: 'Dawn', color: '#ffbe55'},
      {id: 'soul-2', label: 'Dusk', color: '#ff7a8a'},
    ],
    updatedAtMs: 0,
  },
];

export function clampBondProfiles(input: unknown): BondProfile[] {
  if (!Array.isArray(input) || input.length === 0) {
    return DEFAULT_BOND_PROFILES.map((p) => ({
      ...p,
      interests: [...p.interests],
      souls: p.souls.map((s) => ({...s})),
    }));
  }
  const seen = new Set<string>();
  const list: BondProfile[] = [];
  for (let i = 0; i < Math.min(MAX_BOND_PROFILES, input.length); i++) {
    const profile = clampBondProfile(
      input[i] as Partial<BondProfile>,
      `bond-${i + 1}`
    );
    if (seen.has(profile.id)) continue;
    seen.add(profile.id);
    list.push(profile);
  }
  return list.length > 0 ? list : [{...DEFAULT_BOND_PROFILE}];
}

export function createNewBondProfile(base?: BondProfile): BondProfile {
  const id = `bond-${Date.now().toString(36)}-${Math.floor(
    Math.random() * 1000
  )}`;
  if (base) {
    return clampBondProfile({
      ...base,
      id,
      title: `${base.title} Copy`.slice(0, 36),
      updatedAtMs: Date.now(),
      souls: base.souls.map((s, idx) => ({
        ...s,
        id: `soul-${idx + 1}`,
      })),
    });
  }
  return clampBondProfile({
    id,
    title: 'New Bond',
    date: '',
    vow: 'Two frequencies finding the same quiet chord.',
    emblemMode: 'geometry',
    energyState: 'harmony',
    fieldMode: 'prism-constellation',
    interests: ['stars', 'music'],
    souls: [
      {id: 'soul-1', label: 'Soul I', color: '#2ef2b8'},
      {id: 'soul-2', label: 'Soul II', color: '#38d6f5'},
    ],
    updatedAtMs: Date.now(),
  });
}

// ---- Pooled Interactive Touch Ripples (Zero Per-Frame Allocations) ----

export function createRipplePool(size = RIPPLE_POOL_SIZE): TouchRipple[] {
  return Array.from({length: size}, () => ({
    active: false,
    x: 0.5,
    y: 0.5,
    age: 0,
    maxAge: 1.6,
    maxRadiusFactor: 0.38,
    colorRgb: '0,245,255',
    strength: 1,
  }));
}

export function spawnRipple(
  pool: TouchRipple[],
  normX: number,
  normY: number,
  hexColor: string,
  strength = 1,
  rippleSpeed = 1
): void {
  if (!pool || pool.length === 0) return;
  let slot = pool[0];
  let oldestAge = -1;
  for (let i = 0; i < pool.length; i++) {
    if (!pool[i].active) {
      slot = pool[i];
      break;
    }
    if (pool[i].age > oldestAge) {
      oldestAge = pool[i].age;
      slot = pool[i];
    }
  }
  const safeSpeed = Math.max(0.4, Math.min(2.2, rippleSpeed));
  slot.active = true;
  slot.x = Math.min(1, Math.max(0, normX));
  slot.y = Math.min(1, Math.max(0, normY));
  slot.age = 0;
  slot.maxAge = 1.65 / safeSpeed;
  slot.maxRadiusFactor = 0.28 + 0.16 * Math.min(1.4, Math.max(0.4, strength));
  slot.colorRgb = hexToRgbString(hexColor);
  slot.strength = Math.min(1.4, Math.max(0.3, strength));
}

export function stepRipples(pool: TouchRipple[], dt: number): void {
  const safeDt = Math.min(0.05, Math.max(0, dt));
  for (let i = 0; i < pool.length; i++) {
    const r = pool[i];
    if (!r.active) continue;
    r.age += safeDt;
    if (r.age >= r.maxAge) {
      r.active = false;
    }
  }
}

/**
 * Computes normalized orbital positions (0..1) for 1 to 4 soul nodes around
 * the central core, keeping balanced symmetry in both portrait and landscape.
 */
export function computeSoulNodePositions(
  count: number,
  cx: number,
  cy: number,
  orbitRx: number,
  orbitRy: number,
  elapsed: number,
  energyState: EnergyStatePreset
): {x: number; y: number; angle: number}[] {
  const safeCount = Math.min(MAX_SOULS, Math.max(1, Math.round(count)));
  const positions: {x: number; y: number; angle: number}[] = [];
  const baseAngle = elapsed * 0.22 * energyState.orbitSpeed;
  for (let i = 0; i < safeCount; i++) {
    const angle =
      baseAngle +
      (i / safeCount) * Math.PI * 2 +
      Math.sin(elapsed * 0.65 * energyState.orbitSpeed + i * 1.4) * 0.18;
    const pulse =
      1 +
      0.065 *
        Math.sin(elapsed * 1.1 * energyState.orbitSpeed + i * 2.1);
    positions.push({
      x: cx + Math.cos(angle) * orbitRx * pulse,
      y: cy + Math.sin(angle) * orbitRy * pulse,
      angle,
    });
  }
  return positions;
}
