// Generates the machine-made parts of the handoff package. See handoff.mjs.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_LEVELS, BONUS, CAMPAIGN } from '../levels/index';
import {
  BOARDS, DEFAULT_TUNING, Recorder, TRICKS, applyBoard, buildEndless, compileLevel, createState, quantize, step,
  type Course, type Replay, type Tuning,
} from '../sim/src/index';
import { ITEM_STYLE, hex } from '../web/src/items';
import { hold, idle, jumper, linerBot, tricksterBot, type Bot } from './bots';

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
  for (const seed of [1, 2]) {
    const c = buildEndless(ALL_LEVELS, seed, T);
    out.push(record(`endless-seed${seed}-clear`, 'Endless course from this seed; coin-following bot for 200 s or until a wipeout.', c, T, linerBot(c), seed));
  }
  for (const seed of [4, 5]) {
    const c = buildEndless(ALL_LEVELS, seed, T);
    out.push(record(`endless-seed${seed}-tricks`, 'Endless course from this seed; trick bot.', c, T, tricksterBot(c, seed), seed));
  }
  const missing = MUST_TOUCH.filter((t) => !touched[t]);
  if (missing.length) throw new Error(`golden replays never touch: ${missing.join(', ')}`);
  return out;
}

const BOARD_LOOK: Record<string, string> = {
  longboard: 'yellow longboard with a white stripe and a palm, 2.2 x 0.64 m',
  shortboard: 'coral-red pointed shortboard with a white zig-zag, 1.8 x 0.56 m',
  fish: 'mint fish with a swallow tail and scale pattern, 1.6 x 0.62 m',
};

function assetList(): string {
  const rows = Object.entries(ITEM_STYLE).filter(([, s]) => s.kind !== 'prompt')
    .map(([id, s]) => `| \`${id}\` | ${s.label} | ${s.kind} | ${s.look}; ${hex(s.color)}, ${s.width} m wide |  |`).join('\n');
  const biomes = ALL_LEVELS.map((l) =>
    `| ${l.name} | sky ${l.sky}, water ${l.water}${l.dark ? ', short sight distance' : ''} | ${BONUS.includes(l) ? 'bonus, post-launch' : 'campaign'} |  |`).join('\n');
  const tricks = [TRICKS.spin, TRICKS.flip, ...TRICKS.grabs].map((t) => `| ${t.name} | level ${t.level} | body crouch (grabs) or board rotation only |  |`).join('\n');
  return `# Asset and audio list

Generated by \`npm run handoff\` from the web build. Every row is something the
Unity build must supply. The web build's cartoon models (\`web/src/look/\`) are
the reference for size, readability and style (\`docs/ART_DIRECTION.md\`). The
last column is for the art and audio contract.

## Gameplay objects
| Id in level data | What it is | Kind | Web build | Final asset / owner |
| --- | --- | --- | --- | --- |
${rows}

## Characters and boards
| Asset | Web build | Notes | Final asset / owner |
| --- | --- | --- | --- |
| Surfer | cartoon kid, about 1.3 m: messy brown hair, orange hibiscus board shorts | needs ride, carve lean, air, grab crouch, stunned (dizzy stars) and wipeout poses |  |
${BOARDS.map((b) => `| ${b.name} | ${BOARD_LOOK[b.id] ?? 'cartoon board'} | ${b.desc} Power-ups show as effects around the board (blue foil strut, pink magnet ring, orange boost flames), never a recolour |  |`).join('\n')}

## Trick animations
| Trick | Unlock | Web build | Final asset / owner |
| --- | --- | --- | --- |
${tricks}

## Wave and environment, per biome
| Biome | Web build (level colours) | Scope | Final asset / owner |
| --- | --- | --- | --- |
${biomes}

Shared wave pieces (web build: \`web/src/look/water.ts\`, colours per biome in
\`web/src/look/biomes.ts\`): barrel wall (deep-to-lip colour gradient, ripple
rings streaming past, flow streaks, sparkles), flat water beside the trough, a
foamy lip of white puffs shedding spray (the launch marker), close-out curtain
(a deeper water sheet over the barrel), foam ball (tumbling white puffs behind
the surfer), and a distant set piece per biome (lighthouse island, reef islands,
night island, sea stacks, snowy mountains, volcano).

## Effects
| Effect | Trigger in the sim | Web build | Final asset / owner |
| --- | --- | --- | --- |
| Lightning flash | \`bolt\` item passed | white full-screen fade, can be turned off | must keep a reduced-flash option |
| Boost | \`nitroT > 0\` (nitro or lightning) | wider field of view, orange flames at the tail |  |
| Foil ride | \`foilT > 0\` | surfer lifted 0.45 m on a blue strut and wing |  |
| Magnet | \`magnetT > 0\` | pink ring spinning around the surfer |  |
| Stun | \`stunT > 0\` | dizzy stars circling the head |  |
| Gust / shockwave | \`s < gustEnd\` | HUD chip; gust swirls on the wall | wind streaks, spray |
| Coin, pearl, wax pickup | item in \`hits\` | star burst in the item's colour | sparkle |
| Riding | \`mode == ride\` | two white wake lines from the rails, rail spray | |
| Wipeout | \`event == wipe\` | surfer tips over, arms up | splash per cause |
| Weather | biome | rain streaks, snow, ash and sparks, glowing plankton | rain, snow, ash, glow per biome |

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

const sha = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 16);

export function build(root: string, opts: { frozen: boolean }): string {
  const out = path.join(root, 'handoff');
  const files: Record<string, string> = {};
  const write = (rel: string, text: string): void => {
    const p = path.join(out, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, text);
    files[rel] = sha(text);
  };
  for (const dir of ['data', 'levels', 'replays']) fs.rmSync(path.join(out, dir), { recursive: true, force: true });

  for (const name of ['tuning', 'tricks', 'boards']) {
    write(`data/${name}.json`, fs.readFileSync(path.join(root, 'sim/data', `${name}.json`), 'utf8'));
  }
  for (const l of ALL_LEVELS) write(`levels/${l.id}.json`, fs.readFileSync(path.join(root, 'levels', `${l.id}.json`), 'utf8'));
  write('levels/campaign.json', JSON.stringify({
    campaign: CAMPAIGN.map((l) => l.id), bonus: BONUS.map((l) => l.id), endlessPool: ALL_LEVELS.map((l) => l.id),
  }, null, 2) + '\n');

  const replays = goldenReplays();
  const index = replays.map((r) => {
    write(`replays/${r.name}.json`, JSON.stringify(r) + '\n');
    return { file: `${r.name}.json`, level: r.level, seed: r.seed ?? null, about: r.about, ...r.expect };
  });
  write('replays/index.json', JSON.stringify(index, null, 2) + '\n');
  write('asset-list.md', assetList());

  for (const doc of ['README.md', 'sim-spec.md', 'beta-findings.md']) {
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
  return `handoff/ written: ${Object.keys(files).length} files, ${replays.length} golden replays ` +
    `(${Object.entries(causes).map(([k, n]) => `${n} ${k}`).join(', ')}); item hits: ` +
    MUST_TOUCH.map((t) => `${t} ${touched[t]}`).join(', ');
}
