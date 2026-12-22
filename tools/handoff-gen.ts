// Generates the machine-made parts of the handoff package. See handoff.mjs.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_LEVELS, BONUS, CAMPAIGN, ENDLESS_POOL } from '../levels/index';
import {
  BOARDS, DEFAULT_TUNING, Recorder, TRICKS, applyBoard, buildEndless, compileLevel, createState, quantize, rng, step,
  type Course, type Item, type LevelData, type Replay, type SimState, type Tuning,
} from '../sim/src/index';
import { ITEM_STYLE, hex } from '../web/src/items';
import { hold, idle, jumper, linerBot, tricksterBot, type Bot } from './bots';
// @ts-expect-error plain .mjs helper shared with tools/beta-findings.mjs (no type declarations)
import { findingsProblems } from './beta-lib.mjs';

const MAX_TICKS = 60 * 200;
// fixed lines chosen so the set includes an ice hit and a crash with a crossing rider
const HOLD_ARCTIC = 60;
const HOLD_STORM = [60, 100];
// every rule-bearing item type must be touched by at least one replay
const MUST_TOUCH = ['dollar', 'pearl', 'wax', 'rock', 'coral', 'kelp', 'jelly', 'ice', 'jetski', 'surfer', 'foil', 'magnet', 'nitro', 'gust', 'berg', 'bolt', 'vent'];
const touched: Record<string, number> = {};

function record(name: string, about: string, c: Course, t: Tuning, bot: Bot, seed?: number): Replay {
  let st = createState(c, t);
  const rec = new Recorder();
  const checkpoints: NonNullable<Replay['checkpoints']> = [];
  while (st.tick < MAX_TICKS && st.mode !== 'wiped' && st.mode !== 'done') {
    const inp = quantize(bot(st));
    rec.push(inp);
    st = step(st, inp, t, c);
    for (const i of st.hits) touched[c.items[i]!.t] = (touched[c.items[i]!.t] ?? 0) + 1;
    if (st.tick % 300 === 0) {
      checkpoints.push({ tick: st.tick, s: st.s, v: st.v, theta: st.theta, gap: st.gap, points: st.points, coins: st.coins, mode: st.mode });
    }
  }
  return { ...rec.finish(c, t, st, seed), name, about, checkpoints };
}

function goldenReplays(): Replay[] {
  const T = DEFAULT_TUNING;
  const out: Replay[] = [];
  const spin360 = jumper((s) => ({ spin: Math.abs(s.spin) < 355 ? 1 : 0, grab: 2 }));
  ALL_LEVELS.forEach((l, i) => {
    const c = compileLevel(l, T);
    out.push(record(`${l.id}-clear`, 'Coin-following bot, no tricks; finishes the level.', c, T, linerBot(c)));
    if (i < 2 || i === 3) out.push(record(`${l.id}-idle`, 'No input at all; ends in a wipeout.', c, T, idle));
    out.push(record(`${l.id}-tricks`, 'Coin-following bot with seeded random jumps, tricks, analog carve and stalls.', c, T, tricksterBot(c, 100 + i), undefined));
  });
  const cove = compileLevel(CAMPAIGN[0]!, T);
  for (const b of BOARDS) {
    out.push(record(`board-${b.id}`, `Pump, launch, 360 spin with Tail Grab, repeated, on the ${b.name}.`, cove, applyBoard(T, b), spin360));
  }
  out.push(record('tricks-locked', 'Backflip and Stalefish attempted at player level 1: both must be ignored.',
    cove, { ...T, trickLevel: 1 }, jumper(() => ({ carve: -1, grab: 3 }))));
  out.push(record('stall-to-foam', 'Hold a mid line and stall until the foam ball catches up.',
    cove, T, (st) => ({ ...hold(50)(st), stall: st.tick > 120 })));
  out.push(record('bad-landing', 'Launch and stop a spin at 180 degrees: landing wipeout.',
    cove, T, jumper((s) => ({ spin: Math.abs(s.spin) < 170 ? 1 : 0 }))));
  out.push(record('tricks-level2', 'Tail Grab and backflip attempted at player level 2: the grab counts, the flip is ignored.',
    cove, { ...T, trickLevel: 2 }, jumper(() => ({ carve: -1, grab: 2 }))));
  out.push(record('kelp-then-magnet', 'Hold 60 degrees into the kelp, then drop to 30 for the magnet and let it collect.',
    cove, T, (st) => hold(st.s < 800 ? 60 : 30)(st)));
  for (const [id, th] of [['arctic-fjord', HOLD_ARCTIC], ...HOLD_STORM.map((h) => ['hurricane-alley', h] as const)] as const) {
    const c = compileLevel(ALL_LEVELS.find((l) => l.id === id)!, T);
    out.push(record(`${id}-hold${th}`, `Hold a fixed line at ${th} degrees and ignore every hazard.`, c, T, hold(th)));
  }
  // Seed 11's liner wipes on another rider in its second biome, under the speed
  // ramp: keeps an Endless wipeout (tick and cause) in the parity set.
  for (const seed of [1, 11]) {
    const c = buildEndless(ENDLESS_POOL, seed, T);
    out.push(record(`endless-seed${seed}-clear`, 'Endless course from this seed; coin-following bot for 200 s or until a wipeout.', c, T, linerBot(c), seed));
  }
  for (const seed of [4, 5]) {
    const c = buildEndless(ENDLESS_POOL, seed, T);
    out.push(record(`endless-seed${seed}-tricks`, 'Endless course from this seed; trick bot.', c, T, tricksterBot(c, seed), seed));
  }
  if (!out.some((r) => r.seed !== undefined && r.expect.mode === 'wiped')) {
    throw new Error('no Endless golden replay ends in a wipeout: pick a seed whose bot wipes on the Endless pool');
  }
  const missing = MUST_TOUCH.filter((t) => !touched[t]);
  if (missing.length) throw new Error(`golden replays never touch: ${missing.join(', ')}`);
  return out;
}

function assetList(): string {
  const rows = Object.entries(ITEM_STYLE).filter(([, s]) => s.kind !== 'prompt')
    .map(([id, s]) => `| \`${id}\` | ${s.label} | ${s.kind} | ${s.shape}, ${hex(s.color)}, size ${s.size} |  |`).join('\n');
  const biomes = ALL_LEVELS.map((l) =>
    `| ${l.name} | sky ${l.sky}, water ${l.water}${l.dark ? ', short sight distance' : ''} | ${BONUS.includes(l) ? 'bonus, post-launch' : 'campaign'} |  |`).join('\n');
  const tricks = [TRICKS.spin, TRICKS.flip, ...TRICKS.grabs].map((t) => `| ${t.name} | level ${t.level} | body crouch (grabs) or board rotation only |  |`).join('\n');
  return `# Asset and audio list

Generated by \`npm run handoff\` from the web build. Every row is something the
Unity build must supply; the web placeholder is the reference for size and
readability, not for style. The last column is for the art and audio contract.

## Gameplay objects
| Id in level data | What it is | Kind | Web placeholder | Final asset / owner |
| --- | --- | --- | --- | --- |
${rows}

## Characters and boards
| Asset | Web placeholder | Notes | Final asset / owner |
| --- | --- | --- | --- |
| Surfer | dark box, 0.4 x 1.1 x 0.4 m | needs ride, carve lean, air, grab crouch, stunned (purple tint) and wipeout poses |  |
${BOARDS.map((b) => `| ${b.name} | pink box, 0.55 x 1.9 m, yellow nose | ${b.desc} Tint shows active power-up (orange boost, blue foil, red magnet) |  |`).join('\n')}

## Trick animations
| Trick | Unlock | Web placeholder | Final asset / owner |
| --- | --- | --- | --- |
${tricks}

## Wave and environment, per biome
| Biome | Web placeholder | Scope | Final asset / owner |
| --- | --- | --- | --- |
${biomes}

Shared wave pieces: barrel wall (checker texture scrolling with distance), flat
water beside the trough, lip line (orange), close-out curtain (dark arc from the
lip over the barrel), foam ball (white wall behind the surfer; hides the view
when it is closer than the camera).

## Effects
| Effect | Trigger in the sim | Web placeholder | Final asset / owner |
| --- | --- | --- | --- |
| Lightning flash | \`bolt\` item passed | white full-screen fade, can be turned off | must keep a reduced-flash option |
| Boost | \`nitroT > 0\` (nitro or lightning) | wider field of view, orange board |  |
| Foil ride | \`foilT > 0\` | surfer lifted 0.45 m, blue board |  |
| Magnet | \`magnetT > 0\` | red board |  |
| Stun | \`stunT > 0\` | purple surfer |  |
| Gust / shockwave | \`s < gustEnd\` | HUD chip only | wind streaks, spray |
| Coin, pearl, wax pickup | item in \`hits\` | item disappears | sparkle |
| Wipeout | \`event == wipe\` | surfer tips over | splash per cause |
| Weather | biome | none | rain, snow, ash, glow per biome |

## Audio
All web sounds are synthesised placeholders (\`web/src/audio.ts\`).
| Sound | Trigger | Web placeholder | Final asset / owner |
| --- | --- | --- | --- |
| Surf loop | always during a run; brighter with speed | filtered noise |  |
| Carve | while riding, louder with carve input | band-passed noise |  |
| Launch | \`event == launch\` | rising saw tone |  |
| Land (no trick) | \`event == land\`, no points | low thump |  |
| Trick landed | \`event == land\`, points > 0 | two-note chime |  |
| Sand dollar / pearl / wax | pickup | blips |  |
| Power-up | foil, magnet, nitro pickup | four-note arpeggio |  |
| Kelp, gust, shockwave | hit | low saw |  |
| Jellyfish | stun | falling saw |  |
| Lightning | \`bolt\` | (reuses wipeout sound) | thunder |
| Wipeout | \`event == wipe\` | falling saw + square |  |
| Level complete | \`event == finish\` | rising four notes |  |
| Music | none in the web build | none | one track per biome, menu track |

## Interface screens
Main menu, level select, board shop, trick book, settings, pause, results,
beta data export (web beta only). In-run HUD: lead-over-foam bar, level progress
bar, score, coins, combo multiplier with timer, power-up and warning chips,
tutorial prompt, trick and biome toast, pause button.
`;
}

/** Seeds whose full Endless course is in handoff/vectors/endless.json (default tuning). */
const ENDLESS_VECTOR_SEEDS = [1, 7, 4294967295];

// Weighted by repetition: mostly pickups and power-ups, so runs last long
// enough to combine rules, but every type appears.
const FUZZ_TYPES = ['dollar', 'dollar', 'pearl', 'wax', 'wax', 'wax', 'foil', 'foil', 'magnet', 'nitro', 'nitro',
  'rock', 'coral', 'kelp', 'kelp', 'jelly', 'jelly', 'ice', 'jetski', 'surfer', 'gust', 'gust', 'berg', 'bolt',
  'bolt', 'vent', 'vent', 'prompt', 'unknown'];

/**
 * Rule fuzz scenarios for the port: random one-level courses holding every
 * item type, random tuning variations and random input. Each records the
 * whole end state and every tick with an event or hits, so a port that drops
 * or bends any rule (foil, wax, bolt, grab choice, chain timeout...) fails.
 */
function fuzzScenarios(count: number): object[] {
  const r = rng(20261212);
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)]!;
  const round = (x: number, k: number): number => Math.round(x * k) / k;
  const out: object[] = [];
  for (let n = 0; n < count; n++) {
    const chunks = Array.from({ length: 1 + Math.floor(r() * 3) }, (_, ci) => {
      const length = 150 + Math.floor(r() * 250);
      const items: Item[] = Array.from({ length: 10 + Math.floor(r() * 40) }, () => {
        const it: Item = { t: pick(FUZZ_TYPES), s: round(r() * length, 4), th: round(r() * 150, 2) };
        if (r() < 0.25) it.air = true;
        if ((it.t === 'gust' || it.t === 'berg') && r() < 0.5) { it.push = round(r() * 200 - 60, 2); it.len = round(r() * 50, 2); }
        return it;
      });
      return {
        id: `fz${n}-${ci}`, length, items,
        ...(r() < 0.5 ? { waveSpeed: round(8 + r() * 8, 2) } : {}),
        ...(r() < 0.3 ? { radius: round(3 + r() * 3, 2) } : {}),
        ...(r() < 0.3 ? { closeOut: [round(r() * 100, 2), round(100 + r() * 100, 2)] } : {}),
      };
    });
    const level: LevelData = { id: `fuzz-${n}`, name: 'fuzz', sky: '', water: '', chunks };
    const t0 = applyBoard(DEFAULT_TUNING, pick(BOARDS));
    const tuning: Tuning = {
      ...t0, trickLevel: 1 + Math.floor(r() * 6), grabMinTicks: Math.floor(r() * 15),
      startGap: 45, barrelBonusGap: round(r() * 20, 2), comboTime: round(1 + r() * 8, 3), repeatDecay: pick([1, 0.5, round(r(), 3)]),
      landToleranceDeg: round(t0.landToleranceDeg * (0.5 + r() * 2), 3),
    };
    const course = compileLevel(level, tuning);
    const rec = new Recorder();
    let st: SimState = createState(course, tuning);
    const trace: unknown[] = [];
    let left = 0;
    let inp = quantize({ carve: 0, stall: false, spin: 0, grab: 0 });
    for (let k = 0; k < 2400 && st.mode !== 'wiped' && st.mode !== 'done'; k++) {
      if (left-- <= 0) {
        left = 1 + Math.floor(r() * 40);
        inp = quantize({
          carve: r() < 0.5 ? pick([1, 1, -1, 0]) : r() * 2 - 1, stall: r() < 0.1,
          spin: pick([-1, 0, 0, 1]), grab: pick([0, 0, 1, 2, 3]),
        });
      }
      rec.push(inp);
      st = step(st, inp, tuning, course);
      if (st.event || st.hits.length) trace.push([st.tick, st.event, [...st.hits], st.coins, st.points, st.combo, st.lastLabel, st.lastTurns, st.lastFlips, st.lastGrab, [...st.chain]]);
    }
    const { hits: _h, event: _e, ...end } = st;
    out.push({ level, tuning, frames: rec.frames, end, trace });
  }
  return out;
}

const sha = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 16);

export const HAND_WRITTEN = ['README.md', 'sim-spec.md', 'beta-findings.md'];

export interface BuildOptions {
  frozen: boolean;
  /** Output folder; default `<root>/handoff`. Elsewhere, the hand-written docs are copied in from `<root>/handoff`. */
  out?: string;
  /** Frozen dry run only: build even though beta-findings.md is not filled in (the problems are still reported). */
  allowEmptyFindings?: boolean;
}

/** Why `<root>/handoff/beta-findings.md` is not ready for a FROZEN package; empty when it is. */
export function frozenFindingsProblems(root: string): string[] {
  const p = path.join(root, 'handoff', 'beta-findings.md');
  return findingsProblems(fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '') as string[];
}

export function build(root: string, opts: BuildOptions): string {
  const home = path.join(root, 'handoff');
  const out = path.resolve(opts.out ?? home);
  // A frozen package is the contract for store builds: refuse it while the
  // beta findings are still the template (the freeze needs people).
  const problems = opts.frozen ? frozenFindingsProblems(root) : [];
  if (problems.length && !opts.allowEmptyFindings) {
    throw new Error(`refusing a FROZEN package: handoff/beta-findings.md ${problems.join('; ')}`);
  }
  if (out !== home) {
    for (const doc of HAND_WRITTEN) {
      const src = path.join(home, doc);
      if (fs.existsSync(src)) { fs.mkdirSync(out, { recursive: true }); fs.copyFileSync(src, path.join(out, doc)); }
    }
  }
  const files: Record<string, string> = {};
  const write = (rel: string, text: string): void => {
    const p = path.join(out, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, text);
    files[rel] = sha(text);
  };
  for (const dir of ['data', 'levels', 'replays', 'vectors']) fs.rmSync(path.join(out, dir), { recursive: true, force: true });

  for (const name of ['tuning', 'tricks', 'boards']) {
    write(`data/${name}.json`, fs.readFileSync(path.join(root, 'sim/data', `${name}.json`), 'utf8'));
  }
  for (const l of ALL_LEVELS) write(`levels/${l.id}.json`, fs.readFileSync(path.join(root, 'levels', `${l.id}.json`), 'utf8'));
  write('levels/campaign.json', JSON.stringify({
    campaign: CAMPAIGN.map((l) => l.id), bonus: BONUS.map((l) => l.id), endlessPool: ENDLESS_POOL.map((l) => l.id),
  }, null, 2) + '\n');

  const replays = goldenReplays();
  const index = replays.map((r) => {
    write(`replays/${r.name}.json`, JSON.stringify(r) + '\n');
    return { file: `${r.name}.json`, level: r.level, seed: r.seed ?? null, about: r.about, ...r.expect };
  });
  write('replays/index.json', JSON.stringify(index, null, 2) + '\n');
  write('asset-list.md', assetList());

  // Test vectors for the port: fdlibm cos and mulberry32 bit patterns, and
  // whole Endless courses (every segment and item) for a few seeds, so the
  // course builder is checked far past where the golden runs end.
  write('vectors/cos.json', fs.readFileSync(path.join(root, 'sim/test/cos-vectors.json'), 'utf8'));
  write('vectors/endless.json', JSON.stringify(ENDLESS_VECTOR_SEEDS.map((seed) => {
    const c = buildEndless(ENDLESS_POOL, seed, DEFAULT_TUNING);
    return {
      seed, length: c.length,
      segs: c.segs.map((g) => [g.id, g.biome, g.s0, g.s1, g.waveSpeed, g.radius, g.close0, g.close1]),
      items: c.items.map((it) => [it.t, it.s, it.th]),
    };
  })) + '\n');
  write('vectors/fuzz.json', JSON.stringify(fuzzScenarios(300)) + '\n');

  for (const doc of HAND_WRITTEN) {
    const p = path.join(out, doc);
    if (fs.existsSync(p)) files[doc] = sha(fs.readFileSync(p, 'utf8'));
  }
  // No timestamp: an unchanged game must produce an identical package.
  fs.writeFileSync(path.join(out, 'MANIFEST.json'), JSON.stringify({
    package: 'Surf Run web-to-Unity handoff',
    status: opts.frozen ? 'FROZEN' : 'PROVISIONAL: tuning not frozen, no beta data',
    replayVersion: 2,
    files,
  }, null, 2) + '\n');

  const causes = index.reduce<Record<string, number>>((a, r) => {
    const k = r.mode === 'done' ? 'finished' : r.cause || 'time limit';
    a[k] = (a[k] ?? 0) + 1;
    return a;
  }, {});
  const where = out === home ? 'handoff/' : out;
  const warn = problems.length ? `\nWARNING: frozen with unfinished beta findings (dry run only): ${problems.join('; ')}` : '';
  return `${where} written: ${Object.keys(files).length} files, ${replays.length} golden replays ` +
    `(${Object.entries(causes).map(([k, n]) => `${n} ${k}`).join(', ')}); item hits: ` +
    MUST_TOUCH.map((t) => `${t} ${touched[t]}`).join(', ') + warn;
}
