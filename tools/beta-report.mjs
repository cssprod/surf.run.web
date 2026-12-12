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
// economy preview (events carry preview: true; ads and purchases are simulated)
const econ = { testers: 0, adViews: 0, adDays: 0, offers: new Map(), rewards: new Map(), continues: 0, payers: 0, products: new Map(), toBoardDoubled: [], toBoardPlain: [] };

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
  let doubled = false;
  let paid = false;
  const adDays = new Set();
  const inc = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const e of events) {
    if (e.e === 'session_end') sessions.push(e.seconds);
    if (e.e === 'ad_offer') inc(econ.offers, e.placement);
    if (e.e === 'ad_reward') {
      inc(econ.rewards, e.placement);
      econ.adViews += 1;
      adDays.add(new Date(e.t).toISOString().slice(0, 10));
      if (e.placement === 'double') doubled = true;
    }
    if (e.e === 'run_continue') econ.continues += 1;
    if (e.e === 'iap_success') { paid = true; inc(econ.products, e.product); }
    if (e.e === 'purchase' && !bought) {
      bought = true;
      runsToBoard.push(runs);
      (doubled ? econ.toBoardDoubled : econ.toBoardPlain).push(runs);
    }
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
  if (events.some((e) => e.preview)) econ.testers += 1;
  econ.adDays += adDays.size;
  if (paid) econ.payers += 1;
}

const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : 'n/a');
console.log(`Testers: ${testers}`);
console.log(`Returned the next day: ${returned} (${pct(returned, testers)})`);
console.log(`Median session: ${median(sessions)} s over ${sessions.length} sessions`);
console.log(`Runs before first board purchase: median ${median(runsToBoard)} (${runsToBoard.length} buyers; target 3 to 5)`);
if (econ.testers) {
  const rate = (p) => `${econ.rewards.get(p) ?? 0}/${econ.offers.get(p) ?? 0} (${pct(econ.rewards.get(p) ?? 0, econ.offers.get(p) ?? 0)})`;
  console.log(`\nEconomy preview (${econ.testers} testers; simulated ads and purchases)`);
  console.log(`  ad views per active ad day: ${econ.adDays ? (econ.adViews / econ.adDays).toFixed(1) : 'n/a'}`);
  console.log(`  ads watched / offered: double coins ${rate('double')}, continue ${rate('continue')}, daily ${rate('daily')}, free Shells ${rate('shells')}`);
  console.log(`  continues used: ${econ.continues}`);
  console.log(`  would-pay testers (any preview purchase): ${econ.payers} (${pct(econ.payers, econ.testers)})`);
  console.log(`  preview purchases: ${[...econ.products].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`);
  console.log(`  runs before first board: median ${median(econ.toBoardDoubled)} with doubled coins (${econ.toBoardDoubled.length}), ${median(econ.toBoardPlain)} without (${econ.toBoardPlain.length})`);
}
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
