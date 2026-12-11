#!/usr/bin/env node
// Turns beta data exports (Settings > Export beta data, web/src/track.ts) into
// the numbers the Phase 3 gate asks for (docs/beta-plan.md).
// Usage: node tools/beta-report.mjs exports/*.json
//
// Events read (written by web/src/main.ts, web/src/app/run.ts and the shop and
// today screens): session_start, session_end {seconds, runs}, control {mode, scheme},
// run_start {level, mode, board, plevel, seed, kit}, run_end {level, mode, done,
// first, cause, dist, chunk, score, coins, wallet, combo, board, seed, seconds},
// run_quit {level, mode, dist, chunk}, run_left {level, mode, dist, chunk, phase} (page closed mid-run), revive {free, level, dist},
// purchase / upgrade {item, price, wallet, level}, levelup, mission_done, star,
// medal, daily_claim.
import fs from 'node:fs';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('usage: node tools/beta-report.mjs <export.json> [...]');
  process.exit(1);
}
const boards = JSON.parse(fs.readFileSync(new URL('../sim/data/boards.json', import.meta.url), 'utf8'));
const BOARD_IDS = new Set(boards.map((b) => b.id));
const FIRST_NEW = boards.find((b) => b.price > 0);   // the Shortboard, 500 coins

const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : 'n/a');
const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : 'n/a');
/**
 * A whole export, or a piece of one copied out of the text box: a run of
 * events (`{...},{...}`), with or without the closing `]}` (testers paste what
 * they selected). Unreadable input throws.
 */
function parseExport(text) {
  const t = text.trim();
  try { return JSON.parse(t); } catch { /* a piece: below */ }
  let body = t.slice(t.indexOf('{"t":'));
  body = body.replace(/\]\s*\}\s*$/, '').replace(/,\s*$/, '');
  return { events: JSON.parse(`[${body}]`) };
}
const levels = new Map();
// level id -> Map(metre -> wipeouts and revives there): the same metre is the same obstacle
const spots = new Map();
const spot = (level, dist) => {
  if (!spots.has(level)) spots.set(level, new Map());
  count(spots.get(level), Math.floor(dist));
}; // level id -> stats (campaign and bonus levels, mode 'level')
const lv = (id) => {
  if (!levels.has(id)) levels.set(id, { runs: 0, done: 0, firstRuns: 0, firstDone: 0, coins: 0, quits: 0, left: 0, toFinish: [], chunks: new Map(), causes: new Map() });
  return levels.get(id);
};
const endless = new Map(); // mode (endless, daily) -> { runs, dist[], causes }
let testers = 0;
let returned = 0;
const runsToBoard = [];
const runsToAfford = [];
const sessions = [];
const sessionRuns = [];
const controls = new Map();
let revives = 0;
let freeRevives = 0;
let custom = 0;
const count = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);

for (const f of files) {
  const { events = [] } = parseExport(fs.readFileSync(f, 'utf8'));
  testers += 1;
  const days = [...new Set(events.map((e) => new Date(e.t).toISOString().slice(0, 10)))].sort();
  if (days.length > 1 && new Date(days[1]) - new Date(days[0]) === 864e5) returned += 1;
  let runs = 0;
  let bought = false;
  const triesOn = new Map(); // level -> runs so far, until its first finish (then -1)
  let afforded = false;
  for (const e of events) {
    // builds before 2026-12-10 wrote no mode: a run on 'endless' was Endless, anything else a level
    if ((e.e === 'run_end' || e.e === 'run_quit' || e.e === 'run_left') && !e.mode) e.mode = e.level === 'endless' ? 'endless' : 'level';
    if (e.e === 'revive' && e.level !== 'endless') spot(e.level, e.dist);
    if (e.e === 'run_left' && e.mode === 'level') lv(e.level).left += 1;
    if (e.e === 'session_end') { sessions.push(e.seconds); sessionRuns.push(e.runs); }
    if (e.e === 'control') count(controls, e.mode === 'touch' && e.scheme ? `touch (${e.scheme})` : e.mode);
    if (e.e === 'revive') { revives += 1; if (e.free) freeRevives += 1; }
    if (e.e === 'purchase' && !bought && BOARD_IDS.has(e.item)) { bought = true; runsToBoard.push(runs); }
    if (e.e === 'run_quit' && e.mode === 'level') lv(e.level).quits += 1;
    if (e.e !== 'run_end') continue;
    runs += 1;
    if (!afforded && FIRST_NEW && e.wallet >= FIRST_NEW.price) { afforded = true; runsToAfford.push(runs); }
    if (e.mode === 'custom') { custom += 1; continue; }
    if (e.mode !== 'level') {
      if (!endless.has(e.mode)) endless.set(e.mode, { runs: 0, dist: [], causes: new Map() });
      const s = endless.get(e.mode);
      s.runs += 1;
      s.dist.push(e.dist);
      count(s.causes, e.cause || 'end of course');
      continue;
    }
    const s = lv(e.level);
    s.runs += 1;
    s.coins += e.coins;
    if (e.done) s.done += 1;
    if (e.first) { s.firstRuns += 1; if (e.done) s.firstDone += 1; }
    const tries = triesOn.get(e.level) ?? 0;
    if (tries >= 0) {
      if (e.done) { s.toFinish.push(tries + 1); triesOn.set(e.level, -1); } else triesOn.set(e.level, tries + 1);
    }
    if (!e.done) {
      count(s.chunks, e.chunk);
      count(s.causes, e.cause);
      spot(e.level, e.dist);
    }
  }
}

console.log(`Testers: ${testers}`);
console.log(`Returned the next day: ${returned} (${pct(returned, testers)})`);
console.log(`Median session: ${median(sessions)} s, ${median(sessionRuns)} runs, over ${sessions.length} sessions`);
console.log(`Controls used: ${[...controls].map(([k, n]) => `${k} ${n}`).join(', ') || 'none recorded'}`);
console.log(`Runs before the first new board (${FIRST_NEW?.name}, ${FIRST_NEW?.price} coins): ` +
  `bought after median ${median(runsToBoard)} runs (${runsToBoard.length} buyers); ` +
  `could afford it after median ${median(runsToAfford)} runs (${runsToAfford.length} testers); target 2 to 5`);
console.log(`Revives: ${revives} (${freeRevives} free)${custom ? `; editor runs ignored: ${custom}` : ''}`);
const top = (m, total) => [...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${pct(n, total)}`).join(', ');
for (const [id, s] of levels) {
  const wipes = s.runs - s.done;
  console.log(`\n${id}: ${s.runs} runs${s.runs < 50 ? '  (under 50: too thin to tune)' : ''}`);
  console.log(`  first-try completion ${pct(s.firstDone, s.firstRuns)} (${s.firstRuns} first tries) · overall ${pct(s.done, s.runs)} · quit ${s.quits} · left mid-run ${s.left}`);
  console.log(`  coins per run ${(s.coins / s.runs).toFixed(1)}`);
  if (s.toFinish.length) console.log(`  runs to the first finish: median ${median(s.toFinish)} (${s.toFinish.length} testers; the career bots take 1 to 2)`);
  if (wipes) {
    console.log(`  wipeouts by chunk: ${top(s.chunks, wipes)}`);
    console.log(`  wipeouts by cause: ${top(s.causes, wipes)}`);
  }
  const hot = [...(spots.get(id) ?? [])].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (hot.length) console.log(`  wipe spots hit more than once (wipeouts + revives): ${hot.map(([m, n]) => `${m} m x${n}`).join(', ')}`);
}
for (const [mode, s] of endless) {
  console.log(`\n${mode}: ${s.runs} runs, median distance ${median(s.dist)} m`);
  console.log(`  ends by cause: ${top(s.causes, s.runs)}`);
}
