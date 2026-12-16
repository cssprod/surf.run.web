#!/usr/bin/env node
// Turns beta data exports (Settings > Export beta data) into the numbers the
// Phase 3 gate asks for. Usage: node tools/beta-report.mjs exports/*.json
import fs from 'node:fs';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('usage: node tools/beta-report.mjs <export.json> [...]');
  process.exit(1);
}
const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : 'n/a');
const levels = new Map(); // id -> stats
const lv = (id) => {
  if (!levels.has(id)) levels.set(id, { runs: 0, done: 0, firstRuns: 0, firstDone: 0, coins: 0, chunks: new Map(), causes: new Map() });
  return levels.get(id);
};
let testers = 0;
let returned = 0;
const runsToBoard = [];
const sessions = [];

for (const f of files) {
  const { events = [] } = JSON.parse(fs.readFileSync(f, 'utf8'));
  testers += 1;
  const days = new Set(events.map((e) => new Date(e.t).toISOString().slice(0, 10)));
  if (days.size > 1) {
    const [first, second] = [...days].sort();
    if (new Date(second) - new Date(first) === 864e5) returned += 1;
  }
  let runs = 0;
  let bought = false;
  for (const e of events) {
    if (e.e === 'session_end') sessions.push(e.seconds);
    if (e.e === 'purchase' && !String(e.item).includes(':') && !bought) { bought = true; runsToBoard.push(runs); }
    if (e.e !== 'run_end') continue;
    runs += 1;
    const s = lv(e.level);
    s.runs += 1;
    s.coins += e.coins;
    if (e.done) s.done += 1;
    if (e.first) { s.firstRuns += 1; if (e.done) s.firstDone += 1; }
    if (!e.done) {
      s.chunks.set(e.chunk, (s.chunks.get(e.chunk) ?? 0) + 1);
      s.causes.set(e.cause, (s.causes.get(e.cause) ?? 0) + 1);
    }
  }
}

const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : 'n/a');
console.log(`Testers: ${testers}`);
console.log(`Returned the next day: ${returned} (${pct(returned, testers)})`);
console.log(`Median session: ${median(sessions)} s over ${sessions.length} sessions`);
console.log(`Runs before first board purchase: median ${median(runsToBoard)} (${runsToBoard.length} buyers; target 3 to 5)`);
for (const [id, s] of levels) {
  const wipes = s.runs - s.done;
  console.log(`\n${id}: ${s.runs} runs${s.runs < 50 ? '  (under 50: too thin to tune)' : ''}`);
  console.log(`  first-try completion ${pct(s.firstDone, s.firstRuns)} (${s.firstRuns} first tries) · overall ${pct(s.done, s.runs)}`);
  console.log(`  coins per run ${(s.coins / s.runs).toFixed(1)}`);
  const top = (m) => [...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${pct(n, wipes)}`).join(', ');
  if (wipes) {
    console.log(`  wipeouts by chunk: ${top(s.chunks)}`);
    console.log(`  wipeouts by cause: ${top(s.causes)}`);
  }
}
