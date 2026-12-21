// Generates the machine-made parts of the handoff package from the sim in
// sim/src, the data in sim/data, the format-2 levels and the bots. See
// handoff.mjs. Hand-written files (README.md, sim-spec.md, beta-findings.md)
// are left alone. The golden replays are listed in handoff/sim-spec.md
// section 15; sim/test/golden.test.ts replays every one of them exactly.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ALL_LEVELS, BONUS, CAMPAIGN } from '../levels/index';
import {
  BOARDS, DEFAULT_TUNING, EV, Recorder, STOCK, TRICKS, applyLoadout, buildEndless, compileLevel, createState, quantize, step,
  type Course, type Replay, type SimState, type Tuning,
} from '../sim/src/index';
import { ITEM_STYLE, hex } from '../web/src/items';
import { cleanBot, idleBot, planBot, trickBot, type Bot } from './bots';
import { HEAD_START_TUNING, PROBES, PROBE_LEVELS, probeLevel } from './probes';

/** Number of leading levels of ALL_LEVELS that are campaign biomes (sim-spec 11, `campaign`). */
export const ENDLESS_CAMPAIGN = CAMPAIGN.length;

/** Rebuilds the course of a golden replay from the web repo's sources (used by sim/test/golden.test.ts). */
export function courseOfReplay(r: Replay): Course {
  if (r.level === 'endless') {
    return buildEndless(ALL_LEVELS, r.seed!, r.tuning, { campaign: ENDLESS_CAMPAIGN, total: r.course.total });
  }
  const L = ALL_LEVELS.find((l) => l.id === r.level) ?? probeLevel(r.level);
  if (!L) throw new Error(`golden replay for an unknown level ${r.level}`);
  return compileLevel(L, r.tuning);
}

/** Every item id with a rule in sim-spec section 7; each must take effect in at least one replay. */
const MUST_TOUCH = ['dollar', 'pearl', 'wax', 'foil', 'magnet', 'nitro', 'rock', 'coral', 'kelp', 'ice', 'surfer', 'jetski',
  'jelly', 'gust', 'berg', 'bolt', 'ramp', 'vent'];

interface Cover { touched: Record<string, number>; leaps: number; lipL: number; lipR: number; requiredLoops: number }

const endlessTicks = 60 * 90;

function record(name: string, about: string, c: Course, t: Tuning, bot: Bot, cover: Cover,
  opts: { seed?: number; maxTicks?: number; untilS?: number; check?: (states: SimState[]) => string } = {}): Replay {
  const states: SimState[] = [];
  const rec = new Recorder();
  let st = createState(c, t);
  const max = opts.maxTicks ?? 200000;
  // as runBot, but a wiped rider whose bot asks for a revive (and may have one) goes on
  while (st.tick < max && st.mode !== 'done' && (opts.untilS === undefined || st.s < opts.untilS)) {
    const i = quantize(bot(st));
    if (st.mode === 'wiped' && !(i.revive && st.revives < t.reviveMax)) break;
    rec.push(i);
    st = step(st, i, t, c);
    states.push(st);
    for (const h of st.hits) cover.touched[c.items[h]!.t] = (cover.touched[c.items[h]!.t] ?? 0) + 1;
    if (st.ev & EV.LEAP) cover.leaps++;
    if (st.ev & EV.LOOP && c.segs[st.seg]!.tubeLoops > 0) cover.requiredLoops++;
  }
  cover.lipL += st.nLipL;
  cover.lipR += st.nLipR;
  const why = opts.check?.(states);
  if (why) throw new Error(`golden replay ${name}: ${why}`);
  return { ...rec.finish(c, t, st, c.endless ? 'endless' : 'level', opts.seed), name, about };
}

function goldenReplays(cover: Cover): Replay[] {
  const out: Replay[] = [];
  // levels: clean and trick runs on the starter loadout (STOCK = Longboard, trick level 3)
  for (const L of ALL_LEVELS) {
    const c = compileLevel(L, STOCK);
    out.push(record(`${L.id}-clean`, 'Clean bot (coins and pearls, no tricks) on the STOCK loadout; finishes the level.', c, STOCK, cleanBot(c, STOCK), cover,
      { check: (ss) => (ss[ss.length - 1]!.mode === 'done' ? '' : 'the clean bot did not finish') }));
    const trickRunner = L.id === 'lava-tubes'
      ? planBot(c, STOCK, { arm: true, air: ['spin', 'spingrab', 'grab', 'flip', 'front', 'spin'], seed: 1,
        want: new Set(c.items.flatMap((item, index) => item.t === 'foil' ? [index] : [])) })
      : trickBot(c, STOCK, 1);
    out.push(record(`${L.id}-tricks`, 'Trick bot (seed 1: armed launches, spins both ways, grabs, back and front flips, charged hops) on the STOCK loadout.', c, STOCK, trickRunner, cover));
  }
  for (const id of ['sunset-cove', 'coral-shallows', 'hurricane-alley']) {
    const c = compileLevel(ALL_LEVELS.find((l) => l.id === id)!, STOCK);
    out.push(record(`${id}-idle`, 'No input at all; ends in a wipeout.', c, STOCK, idleBot(), cover,
      { check: (ss) => (ss[ss.length - 1]!.mode === 'wiped' ? '' : 'idle did not wipe') }));
  }
  // Endless: the pool of ALL_LEVELS with the first five as campaign biomes
  const endless = (seed: number, t: Tuning): Course => buildEndless(ALL_LEVELS, seed, t, { campaign: ENDLESS_CAMPAIGN });
  {
    const c = endless(1, STOCK);
    out.push(record('endless-seed1-clean', 'Endless seed 1, clean bot on STOCK, to 6,500 m (past the speed cap at 5,600 m).', c, STOCK, cleanBot(c, STOCK), cover,
      { seed: 1, untilS: 6500, check: (ss) => (ss[ss.length - 1]!.s >= 6000 ? '' : 'did not pass 6000 m') }));
  }
  {
    const c = endless(2, STOCK);
    out.push(record('endless-seed2-clean', 'Endless seed 2, clean bot on STOCK, 90 s or until a wipeout.', c, STOCK, cleanBot(c, STOCK), cover, { seed: 2, maxTicks: endlessTicks }));
  }
  for (const seed of [4, 5]) {
    const c = endless(seed, STOCK);
    out.push(record(`endless-seed${seed}-tricks`, `Endless seed ${seed}, trick bot (seed ${seed}) on STOCK, 90 s or until a wipeout.`, c, STOCK,
      trickBot(c, STOCK, seed), cover, { seed, maxTicks: endlessTicks }));
  }
  // boards: the same trick bot on Coral Shallows with three boards' multipliers
  const coral = ALL_LEVELS[1]!;
  for (const id of ['shortboard', 'fish', 'trickster']) {
    const b = BOARDS.find((x) => x.id === id)!;
    const t = applyLoadout(DEFAULT_TUNING, b, {}, 3, 1);
    const c = compileLevel(coral, t);
    out.push(record(`board-${id}`, `Trick bot (seed 2) on ${coral.name} with the ${b.name} (turn ${b.turn}, land ${b.land}, pop ${b.pop}), trick level 3.`,
      c, t, trickBot(c, t, 2), cover));
  }
  // rule probes on small levels (tools/probes.ts)
  for (const p of PROBES) {
    const c = compileLevel(probeLevel(p.level)!, p.tuning);
    out.push(record(p.name, p.about, c, p.tuning, p.bot(c, p.tuning), cover, { check: p.check }));
  }
  {
    const c = endless(3, HEAD_START_TUNING);
    out.push(record('probe-head-start', 'Endless seed 3 with Head Start level 1 (startDist 1000, a 2 s rocket): starts at the first chunk border past 1,000 m; clean bot for 20 s.',
      c, HEAD_START_TUNING, cleanBot(c, HEAD_START_TUNING), cover, {
        seed: 3, maxTicks: 60 * 20,
        check: (ss) => (ss[0]!.s >= 1000 ? '' : 'did not start past 1000 m'),
      }));
  }
  const missing = MUST_TOUCH.filter((t) => !cover.touched[t]);
  if (missing.length) throw new Error(`golden replays never touch: ${missing.join(', ')}`);
  if (!cover.leaps || !cover.lipL || !cover.lipR || !cover.requiredLoops) {
    throw new Error(`golden replays miss a leap, a lip launch on each side or a required loop: ${JSON.stringify({ ...cover, touched: undefined })}`);
  }
  return out;
}

/** What each item looks like in the web build now (web/src/scene/props.ts and the owner's sheets). */
const LOOKS: Record<string, string> = {
  dollar: 'gold coin (owner art)', pearl: 'blue gem (owner art)', wax: 'shield bubble (code-built)',
  rock: 'rock (owner art)', coral: 'buoy (owner art)', kelp: 'crate (owner art)', jelly: 'jellyfish (code-built)',
  ice: 'ice block (code-built)', jetski: 'shark fin (owner art); leaping shark when `leap`', surfer: 'rival surfer (code-built)',
  gust: 'wind streaks (code-built)', berg: 'iceberg (code-built)', bolt: 'lightning (code-built)', vent: 'steam vent (code-built)',
  foil: 'hydrofoil (code-built)', magnet: 'magnet (owner art)', nitro: 'rocket board (owner art)', ramp: 'ramp (code-built)',
  prompt: 'none (tutorial chip in the HUD)',
};

function assetList(): string {
  const ids = [...Object.keys(ITEM_STYLE).filter((id) => id !== 'prompt'), 'ramp'];
  const rows = ids.map((id) => {
    const s = ITEM_STYLE[id];
    return `| \`${id}\` | ${s ? s.label : 'Ramp'} | ${s ? s.kind : 'launcher'} | ${LOOKS[id] ?? ''}${s ? `; editor marker ${hex(s.color)}` : ''} |  |`;
  }).join('\n');
  const biomes = ALL_LEVELS.map((l) =>
    `| ${l.name} | sky ${l.sky}, water ${l.water}${l.dark ? ', dark' : ''} | ${BONUS.includes(l) ? 'bonus' : 'campaign'} |  |`).join('\n');
  const tricks = [TRICKS.spin, TRICKS.flip, TRICKS.front, ...TRICKS.grabs].map((t) => `| ${t.name} | level ${t.level} |  |`).join('\n');
  return `# Asset and audio list

Generated by \`npm run handoff\` from the web build. Every row is something the
Unity build must supply; the web look is the reference for size and
readability. The last column is for the art and audio contract. The owner's
painted sheets are cut into \`web/public/art/*.webp\` in the web repo.

## Gameplay objects
| Id in level data | What it is | Kind | Web look | Final asset / owner |
| --- | --- | --- | --- | --- |
${rows}

Hazards with \`sub\` (inside a tube span) are drawn as dark shapes outside the
tube wall. Hit widths are the sim's (\`hitHalfWidth\`, \`rampHalfWidth\`, ...),
so a model must not look wider or narrower than its rule.

## Characters and boards
| Asset | Notes | Final asset / owner |
| --- | --- | --- |
| Surfer | poses: ride, carve lean, crouch carve, duck, hop, air, spin (both ways), backflip, front flip, grab, stumble, wipeout, blink (invulnerable) |  |
${BOARDS.map((b) => `| ${b.name} | ${b.desc} (turn ${b.turn}, land ${b.land}, pop ${b.pop}) |  |`).join('\n')}

Shop cosmetics (board designs, wake colours, shorts) are listed in
\`meta/data/catalog.json\` of the web repo.

## Trick animations
| Trick | Unlock | Final asset / owner |
| --- | --- | --- |
${tricks}

## Wave and environment, per biome
| Biome | Web look | Scope | Final asset / owner |
| --- | --- | --- | --- |
${biomes}

Shared wave pieces: the open channel (flat floor between two circular wave
walls), foam on both lips, the tube (the channel rolled shut, with a loop ring
at the mouth), the V wake behind the board, pooled spray, horizon per biome.

## Effects
| Effect | Trigger in the sim | Final asset / owner |
| --- | --- | --- |
| Rocket | \`nitroT > 0\` (rocket or lightning) |  |
| Hover | \`foilT > 0\` |  |
| Magnet | \`magnetT > 0\` |  |
| Shield bubble | \`shield > 0\`; pops on \`SHIELD\` |  |
| Blink | \`invulnT > 0\` |  |
| Foam chasing | \`foamT > 0\` |  |
| Push | \`PUSH\` (gust, berg) |  |
| Pickup sparkle | \`PICKUP\` |  |
| Smash | \`SMASH\` |  |
| Shark leap | \`LEAP\`, drawn from \`leapTick\` to \`leapX1\` |  |
| Tube warning, loop ring | \`TUBE_WARN\`, \`LOOP\`, \`TUBE_OPEN\` |  |
| Wipeout | \`WIPE\`, per \`cause\` |  |

## Audio
All web sounds are synthesised (\`web/src/audio.ts\`); the event mapping is
\`web/src/app/fx.ts\`. Vibration is an extra (\`web/src/haptics.ts\`; iOS has none).
| Sound | Trigger | Final asset / owner |
| --- | --- | --- |
| Surf loop, carve | always during a run; brighter with speed and carve |  |
| Hop, launch, ramp | \`LAUNCH\` by \`launch\` kind |  |
| Perfect | \`PERFECT\` |  |
| Land, trick, combo | \`LAND\` (with or without points), combo step |  |
| Coin, gem, power-up | \`PICKUP\` by item |  |
| Stumble splash, shield break, smash, near miss spray | \`STUMBLE\`, \`SHIELD\`, \`SMASH\`, \`NEAR\` |  |
| Speed up | \`SPEEDUP\` |  |
| Shark | \`LEAP\` |  |
| Tube in, loop, tube open | \`TUBE_IN\`, \`LOOP\`, \`TUBE_OPEN\` |  |
| Lightning | \`bolt\` |  |
| Revive, wipeout, finish | \`REVIVE\`, \`WIPE\`, \`FINISH\` |  |
| Shop: click, equip, purchase, denied, reward, star | interface |  |
| Music | scenes menu, run, tube, boost, results |  |

## Interface screens
Loading, home (menu), levels, Endless and Daily, today (gift, missions, Daily
Challenge), shop, ranks, profile and trick book, settings (with the parent
gate), pause, wipeout (revive), results. In-run HUD: score, coins, distance or
level progress, combo, shields, power-up timers, warning chips ("DUCK!",
"LOOP IT!"), tutorial prompts, toasts, pause button, touch buttons.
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
  // run everything first, so a failing check leaves the old package in place
  const cover: Cover = { touched: {}, leaps: 0, lipL: 0, lipR: 0, requiredLoops: 0 };
  const replays = goldenReplays(cover);
  for (const dir of ['data', 'levels', 'replays']) fs.rmSync(path.join(out, dir), { recursive: true, force: true });

  for (const name of ['tuning', 'tricks', 'boards', 'upgrades']) {
    write(`data/${name}.json`, fs.readFileSync(path.join(root, 'sim/data', `${name}.json`), 'utf8'));
  }
  for (const l of ALL_LEVELS) write(`levels/${l.id}.json`, fs.readFileSync(path.join(root, 'levels', `${l.id}.json`), 'utf8'));
  write('levels/par.json', fs.readFileSync(path.join(root, 'levels', 'par.json'), 'utf8'));
  write('levels/campaign.json', campaignJson());
  for (const L of PROBE_LEVELS) write(`levels/probes/${L.id}.json`, JSON.stringify(L, null, 1) + '\n');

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
    status: opts.frozen ? 'FROZEN' : 'PROVISIONAL: tuning not frozen, no play-test or beta data',
    replayVersion: 3,
    files,
  }, null, 2) + '\n');

  const ends = index.reduce<Record<string, number>>((a, r) => {
    const k = r.mode === 'done' ? 'finished' : r.mode === 'wiped' ? r.cause : 'stopped';
    a[k] = (a[k] ?? 0) + 1;
    return a;
  }, {});
  return `handoff/ written: ${Object.keys(files).length} files, ${replays.length} golden replays ` +
    `(${Object.entries(ends).map(([k, n]) => `${n} ${k}`).join(', ')}); item hits: ` +
    MUST_TOUCH.map((t) => `${t} ${cover.touched[t]}`).join(', ') +
    `; leaps ${cover.leaps}, lip launches ${cover.lipL} left / ${cover.lipR} right, required loops ${cover.requiredLoops}`;
}

/** `levels/campaign.json`: campaign order, bonus, the Endless pool and its campaign count. */
export function campaignJson(): string {
  return JSON.stringify({
    campaign: CAMPAIGN.map((l) => l.id),
    bonus: BONUS.map((l) => l.id),
    endlessPool: ALL_LEVELS.map((l) => l.id),
    endlessCampaign: ENDLESS_CAMPAIGN,
  }, null, 2) + '\n';
}
