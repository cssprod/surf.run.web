// Colour-script check on the placeholder palette (art direction 6 and 8).
// This is the rule of the Unity repo's Packages/com.surfrun.sim/Look/ColourScript.cs,
// copied exactly: a gameplay colour clashes with a biome swatch (sky or water) when
// their Oklab distance is under MIN_DELTA, or when both are clearly coloured
// (chroma >= MIN_CHROMA) and their hues are within MIN_HUE_DEG, whatever their
// lightness ("if a biome is orange, its hazards are not").
// The Unity check runs on coin, hazard and power colours; the web test also runs it
// on event markers. These are placeholder looks: final art picks the real colours
// and must pass the same rule there.
import { describe, expect, it } from 'vitest';
import { ALL_LEVELS } from '../../levels/index';
import { ITEM_STYLE, POWER_TOKEN, hex } from '../src/items';

const MIN_DELTA = 0.12, MIN_HUE_DEG = 20, MIN_CHROMA = 0.05;

type Lab = [number, number, number];
const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** Oklab (Ottosson 2020) of a #rrggbb colour, as Photometry.Oklab(HexToLinear(...)). */
function oklab(h: string): Lab {
  const n = parseInt(h.replace('#', ''), 16);
  const r = toLinear(((n >> 16) & 255) / 255), g = toLinear(((n >> 8) & 255) / 255), b = toLinear((n & 255) / 255);
  const l = Math.pow(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 1 / 3);
  const m = Math.pow(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 1 / 3);
  const s = Math.pow(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b, 1 / 3);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
const chroma = (p: Lab): number => Math.sqrt(p[1] * p[1] + p[2] * p[2]);
const deltaOk = (p: Lab, q: Lab): number => Math.sqrt((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2);
/** Hue difference in degrees (0..180); NaN when either colour is near grey (chroma < 0.03). */
function hueDeltaDeg(p: Lab, q: Lab): number {
  if (chroma(p) < 0.03 || chroma(q) < 0.03) return NaN;
  const d = Math.abs(Math.atan2(p[2], p[1]) - Math.atan2(q[2], q[1])) * 180 / Math.PI;
  return d > 180 ? 360 - d : d;
}
const sameHue = (p: Lab, q: Lab): boolean =>
  chroma(p) >= MIN_CHROMA && chroma(q) >= MIN_CHROMA && hueDeltaDeg(p, q) < MIN_HUE_DEG;

interface Conflict { item: string; swatch: string; delta: number; hueDeg: number }

/** ColourScript.Conflicts: every gameplay colour that clashes with an environment swatch. */
function conflicts(gameplay: Record<string, string>, environment: string[]): Conflict[] {
  const r: Conflict[] = [];
  for (const [item, colour] of Object.entries(gameplay))
    for (const swatch of environment) {
      const p = oklab(colour), q = oklab(swatch);
      const delta = deltaOk(p, q);
      if (delta < MIN_DELTA || sameHue(p, q)) r.push({ item, swatch, delta, hueDeg: hueDeltaDeg(p, q) });
    }
  // C# OrderBy on strings: ordinal is enough for these lowercase ids and hex swatches.
  const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  return r.sort((a, b) => cmp(a.item, b.item) || cmp(a.swatch, b.swatch));
}

/** "level: item" per clash, in level order, as LookTests.PaletteCheckFindsPlaceholderConflicts lists them. */
function clashList(items: Record<string, string>): string[] {
  const found: string[] = [];
  for (const l of ALL_LEVELS)
    for (const c of conflicts(items, [l.sky, l.water])) {
      const k = `${l.id}: ${c.item}`;
      if (!found.includes(k)) found.push(k);
    }
  return found;
}

const coloursOf = (kinds: string[]): Record<string, string> =>
  Object.fromEntries(Object.entries(ITEM_STYLE).filter(([, s]) => kinds.includes(s.kind)).map(([k, s]) => [k, hex(s.color)]));

// --- Colour vision (the Unity repo's Packages/com.surfrun.sim/Game/Palettes.cs) ---
type Vision = 'deuteranopia' | 'protanopia' | 'tritanopia';
/** Machado, Oliveira and Fernandes (2009), severity 1, on linear RGB (Palettes.Cvd). */
const CVD: Record<Vision, number[]> = {
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};
/** C# Math.Round (midpoint to even). */
const roundEven = (x: number): number => {
  const f = Math.floor(x), r = x - f;
  return r > 0.5 ? f + 1 : r < 0.5 ? f : f % 2 === 0 ? f : f + 1;
};
const toSrgb8 = (v: number): number => {
  v = Math.max(0, Math.min(1, v));
  return roundEven((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255);
};
/** Palettes.Simulate: how #rrggbb looks with this kind of colour vision. */
function simulate(h: string, v: Vision | 'normal'): string {
  if (v === 'normal') return h;
  const n = parseInt(h.replace('#', ''), 16), m = CVD[v];
  const r = toLinear(((n >> 16) & 255) / 255), g = toLinear(((n >> 8) & 255) / 255), b = toLinear((n & 255) / 255);
  const R = toSrgb8(m[0]! * r + m[1]! * g + m[2]! * b), G = toSrgb8(m[3]! * r + m[4]! * g + m[5]! * b), B = toSrgb8(m[6]! * r + m[7]! * g + m[8]! * b);
  return hex((R << 16) | (G << 8) | B);
}
const dist = (a: string, b: string, v: Vision | 'normal' = 'normal'): number => deltaOk(oklab(simulate(a, v)), oklab(simulate(b, v)));

/** Item types placed in each level (the tutorial prompt is HUD text, not an item). */
const placed = (): Map<string, Set<string>> =>
  new Map(ALL_LEVELS.map((l) => [l.id, new Set(l.chunks.flatMap((c) => (c.items ?? []).map((i) => i.t)).filter((t) => t !== 'prompt'))]));

/** Pairs of item types that share a level, each once, with their kinds. */
function sharedPairs(): { level: string; a: string; b: string; ka: string; kb: string }[] {
  const out: { level: string; a: string; b: string; ka: string; kb: string }[] = [];
  for (const [level, types] of placed()) {
    const ts = [...types].sort();
    for (let i = 0; i < ts.length; i++)
      for (let j = i + 1; j < ts.length; j++) {
        const a = ts[i]!, b = ts[j]!;
        out.push({ level, a, b, ka: ITEM_STYLE[a]!.kind, kb: ITEM_STYLE[b]!.kind });
      }
  }
  return out;
}

/** Minimum Oklab distance between two items that share a level (about five just-noticeable differences). */
const MIN_ITEM_DELTA = 0.1;
const col = (t: string): string => hex(ITEM_STYLE[t]!.color);
const danger = (k: string): boolean => k === 'hazard' || k === 'event';

/** The placeholder colours before the fix: the palette the Unity repo's LookTests pins. */
const OLD_PLACEHOLDERS: Record<string, string> = {
  dollar: '#ffd23f', pearl: '#fff0fb', wax: '#39d5ff', rock: '#6b2a2a', coral: '#ff5a36', kelp: '#1f8a3b',
  jelly: '#d94bff', ice: '#dff6ff', jetski: '#e63946', surfer: '#9b5de5', foil: '#2f6bff', magnet: '#ff2f6b',
  nitro: '#ff9a1f',
};

describe('colour script (placeholder palette)', () => {
  it('matches ColourScript on the Unity test cases', () => {
    expect(conflicts({ coral: '#ff5a36' }, ['#1b4f72'])).toEqual([]);
    expect(conflicts({ coral: '#ff5a36' }, ['#f65a38'])).toHaveLength(1);
    // Same hue, different lightness: an orange hazard in an orange biome still clashes.
    const orange = conflicts({ hazard: '#ff8800' }, ['#c06800']);
    expect(orange).toHaveLength(1);
    expect(orange[0]!.delta).toBeGreaterThanOrEqual(MIN_DELTA);
    expect(orange[0]!.hueDeg).toBeLessThan(MIN_HUE_DEG);
    expect(conflicts({ hazard: '#ff8800' }, ['#8a3c00'])).toHaveLength(1);
    // Greys have no hue: judged on distance alone.
    expect(conflicts({ foam: '#ffffff' }, ['#808080'])).toEqual([]);
  });

  it('finds the eleven clashes the Unity repo found in the old placeholders', () => {
    expect(clashList(OLD_PLACEHOLDERS)).toEqual([
      'sunset-cove: coral', 'sunset-cove: nitro', 'sunset-cove: wax', 'coral-shallows: wax', 'bioluminescent-night: foil',
      'hurricane-alley: wax', 'arctic-fjord: ice', 'arctic-fjord: pearl', 'lava-tubes: coral', 'lava-tubes: jetski', 'lava-tubes: rock',
    ]);
  });

  it('keeps every coin, hazard and power clear of every biome sky and water', () => {
    const items = coloursOf(['coin', 'hazard', 'power']);
    expect(Object.keys(items)).toHaveLength(13); // the set the Unity check reads from handoff/asset-list.md
    expect(clashList(items)).toEqual([]);
  });

  it('keeps every event marker clear of every biome sky and water', () => {
    expect(clashList(coloursOf(['event']))).toEqual([]);
  });

  it('keeps a hazard or event apart from every other kind of item it shares a level with', () => {
    const close: string[] = [];
    for (const p of sharedPairs())
      if (p.ka !== p.kb && (danger(p.ka) || danger(p.kb))) {
        const d = dist(col(p.a), col(p.b));
        if (d < MIN_ITEM_DELTA) close.push(`${p.level}: ${p.a} ~ ${p.b} (${d.toFixed(3)})`);
      }
    expect(close).toEqual([]);
  });

  it('keeps every coin apart from every hazard and event in its level, also for red-green colour vision', () => {
    const close: string[] = [];
    for (const p of sharedPairs())
      if ((p.ka === 'coin' && danger(p.kb)) || (p.kb === 'coin' && danger(p.ka)))
        for (const v of ['normal', 'deuteranopia', 'protanopia'] as const) {
          const d = dist(col(p.a), col(p.b), v);
          if (d < MIN_ITEM_DELTA) close.push(`${p.level} ${v}: ${p.a} ~ ${p.b} (${d.toFixed(3)})`);
        }
    expect(close).toEqual([]);
  });

  it('catches the ice/berg and vent/dollar look-alikes of the first palette pass', () => {
    expect(dist('#ceb6fc', '#d8b6fe')).toBeLessThan(MIN_ITEM_DELTA);
    expect(dist('#d8d11d', '#ffd23f', 'protanopia')).toBeLessThan(MIN_ITEM_DELTA);
    expect(dist('#ff2f6b', '#c48a00', 'deuteranopia')).toBeLessThanOrEqual(0.1);
  });

  // The Unity repo's FlowTests.EachPaletteKeepsTheMeaningfulPairsApartForItsVision, on
  // these colours: each colour-blind palette swaps a few colours (Palettes.Overrides),
  // and every meaningful pair must stay more than 0.1 apart for that vision.
  const OVERRIDES: Record<Vision, Record<string, string>> = {
    deuteranopia: { go: '#56b4e9', stop: '#e69f00', kelp: '#009e73', coral: '#d55e00', rock: '#3d2b1f' },
    protanopia: { go: '#56b4e9', stop: '#e69f00', kelp: '#009e73', coral: '#d55e00', rock: '#3d2b1f' },
    tritanopia: { go: '#009e73', stop: '#d55e00', wax: '#cc79a7', foil: '#0072b2' },
  };
  const HUD: Record<string, string> = { go: '#4be0a0', stop: '#ff4d4d' };
  const PAIRS: [string, string][] = [['go', 'stop'], ['kelp', 'coral'], ['kelp', 'rock'], ['dollar', 'coral'], ['foil', 'wax'], ['magnet', 'nitro']];
  for (const v of ['deuteranopia', 'protanopia', 'tritanopia'] as const)
    it(`keeps the Unity colour-blind pairs apart for ${v}`, () => {
      const c = (n: string): string => OVERRIDES[v][n] ?? HUD[n] ?? col(n);
      const close = PAIRS.map(([a, b]) => ({ a, b, d: dist(c(a), c(b), v) })).filter((x) => !(x.d > 0.1))
        .map((x) => `${x.a} ~ ${x.b} (${x.d.toFixed(3)})`);
      expect(close).toEqual([]);
    });

  it('draws the power-up chips and the board tint in the same 10.1 tokens', () => {
    expect(POWER_TOKEN).toEqual({ foil: 0x2f6bff, magnet: 0xff2f6b, nitro: 0xff9a1f });
  });
});
