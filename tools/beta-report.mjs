#!/usr/bin/env node
// Turns beta data exports (Settings > Export beta data, web/src/track.ts) into
// the numbers the Phase 3 gate asks for (docs/beta-plan.md).
// Usage: node tools/beta-report.mjs exports/*.json
//
// Events read (written by web/src/main.ts, web/src/app/run.ts and the shop and
// today screens): session_start, session_end {seconds, runs}, control {mode},
// run_start {level, mode, board, plevel, seed, kit, grabIndex}, run_end {level, mode, done,
// first, cause, dist, chunk, score, coins, wallet, combo, board, seed, seconds, grabIndex},
// run_quit {level, mode, dist, chunk}, revive {free, level, dist},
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
const levels = new Map(); // level id -> stats (campaign and bonus levels, mode 'level')
const lv = (id) => {
  if (!levels.has(id)) levels.set(id, { runs: 0, done: 0, firstRuns: 0, firstDone: 0, coins: 0, quits: 0, chunks: new Map(), causes: new Map() });
  return levels.get(id);
};
const endless = new Map(); // mode (endless, daily) -> { runs, dist[], causes }
let testers = 0;
let returned = 0;
const runsToBoard = [];
const runsToAfford = [];
const sessions = [], active = [];
const sessionRuns = [];
const controls = new Map();
const trickLandings = new Map(); // level id -> observed landing score/airtime
const trickStats = (id) => {
  if (!trickLandings.has(id)) trickLandings.set(id, { count: 0, clean: 0, points: 0, airSeconds: 0, labels: new Map(), byLabel: new Map() });
  return trickLandings.get(id);
};
let revives = 0;
let freeRevives = 0;
let custom = 0;
const count = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);

for (const f of files) {
  const { events = [] } = JSON.parse(fs.readFileSync(f, 'utf8'));
  testers += 1;
  const days = [...new Set(events.map((e) => new Date(e.t).toISOString().slice(0, 10)))].sort();
  if (days.length > 1 && new Date(days[1]) - new Date(days[0]) === 864e5) returned += 1;
  let runs = 0;
  let bought = false;
  let afforded = false;
  for (const e of events) {
    if (e.e === 'session_end') { if (Number.isFinite(e.activeSeconds)) active.push(e.activeSeconds); sessions.push(e.seconds); sessionRuns.push(e.runs); }
    if (e.e === 'control') count(controls, e.mode);
    if (e.e === 'revive') { revives += 1; if (e.free) freeRevives += 1; }
    if (e.e === 'purchase' && !bought && BOARD_IDS.has(e.item)) { bought = true; runsToBoard.push(runs); }
    if (e.e === 'run_quit' && e.mode === 'level') lv(e.level).quits += 1;
    if (e.e === 'trick_land') {
      const kit = Array.isArray(e.kit) ? e.kit.join('+') : 'unknown-kit';
      const strategy = [e.level || 'unknown-level', e.board || 'unknown-board', `L${e.trickLevel ?? '?'}`, `G${e.grabIndex ?? '?'}`, kit].join(' / ');
      const s = trickStats(strategy);
      s.count += 1;
      s.clean += e.clean ? 1 : 0;
      s.points += Number(e.points) || 0;
      s.airSeconds += Number(e.airSeconds) || 0;
      const label = String(e.label || 'unlabelled');
      s.labels.set(label, (s.labels.get(label) || 0) + 1);
      if (!s.byLabel.has(label)) s.byLabel.set(label, { count: 0, clean: 0, points: 0, airSeconds: 0 });
      const ls = s.byLabel.get(label);
      ls.count += 1;
      ls.clean += e.clean ? 1 : 0;
      ls.points += Number(e.points) || 0;
      ls.airSeconds += Number(e.airSeconds) || 0;
    }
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
    if (!e.done) {
      count(s.chunks, e.chunk);
      count(s.causes, e.cause);
    }
  }
}

console.log(`Testers: ${testers}`);
console.log(`Returned the next day: ${returned} (${pct(returned, testers)})`);
if (active.length) console.log(`Active surfing: median ${median(active)} s, mean ${Math.round(active.reduce((a, b) => a + b, 0) / active.length)} s over ${active.length} measured sessions`);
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
  console.log(`  first-try completion ${pct(s.firstDone, s.firstRuns)} (${s.firstRuns} first tries) · overall ${pct(s.done, s.runs)} · quit ${s.quits}`);
  console.log(`  coins per run ${(s.coins / s.runs).toFixed(1)}`);
  if (wipes) {
    console.log(`  wipeouts by chunk: ${top(s.chunks, wipes)}`);
    console.log(`  wipeouts by cause: ${top(s.causes, wipes)}`);
  }
}
for (const [mode, s] of endless) {
  console.log(`\n${mode}: ${s.runs} runs, median distance ${median(s.dist)} m`);
  console.log(`  ends by cause: ${top(s.causes, s.runs)}`);
}
for (const [id, s] of trickLandings) {
  const labels = [...s.labels].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, n]) => `${name} ${n}`).join(', ');
  console.log(`\n${id} trick landings: ${s.count}${s.count < 30 ? '  (small sample: descriptive only)' : ''}`);
  console.log(`  clean ${pct(s.clean, s.count)} · avg ${(s.points / s.count).toFixed(1)} points/landing · ${(s.airSeconds ? s.points / s.airSeconds : 0).toFixed(1)} points/air-second`);
  console.log(`  avg airtime ${(s.airSeconds / s.count).toFixed(2)} s · common tricks: ${labels || 'none'}`);
  for (const [label, v] of [...s.byLabel].sort((a, b) => b[1].count - a[1].count)) {
    const rate = v.airSeconds ? (v.points / v.airSeconds).toFixed(1) : 'n/a';
    console.log(`    ${label}: n=${v.count}, clean ${pct(v.clean, v.count)}, avg ${(v.points / v.count).toFixed(1)} pts, ${rate} pts/air-second, avg air ${(v.airSeconds / v.count).toFixed(2)} s`);
  }
}
