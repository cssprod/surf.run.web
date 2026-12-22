// Shared beta-data analysis for tools/beta-report.mjs (console numbers) and
// tools/beta-findings.mjs (the generated block in handoff/beta-findings.md).
// Pure functions plus small file readers; no network, no clock.
// Export format: web/src/track.ts exportEvents() -> { tester, exported, build, events: [{ t, e, ... }] }.
import fs from 'node:fs';
import path from 'node:path';

/** Phase 3 gate targets; keep in step with the table in docs/beta-plan.md. */
export const TARGETS = {
  firstLevel: { min: 60, max: 80 }, // first-try completion %, first campaign level
  lastLevel: { min: 25, max: 40 }, // first-try completion %, last campaign level
  chunkCeiling: 35, // % of a level's wipeouts in one chunk (suggested; agree before round 2)
  runsToBoard: { min: 3, max: 5 }, // median runs before the first board purchase
  minRuns: 50, // fewer runs on a level is too thin to tune
};

export const BLOCK_START = '<!-- beta-findings:generated:start (tools/beta-findings.mjs; do not edit inside) -->';
export const BLOCK_END = '<!-- beta-findings:generated:end -->';
export const TUNING_HEADING = '## Tuning changes from the beta';

/** Parses one export file. Throws an Error with a plain reason if it is not a beta export. */
export function parseExport(text, name = 'export') {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error(`${name}: not JSON`); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error(`${name}: not an export object`);
  if (!Array.isArray(data.events)) throw new Error(`${name}: no events array (is this a replay file?)`);
  const bad = data.events.findIndex((e) => !e || typeof e !== 'object' || typeof e.t !== 'number' || typeof e.e !== 'string');
  if (bad >= 0) throw new Error(`${name}: event ${bad} has no numeric t or string e`);
  return { tester: typeof data.tester === 'string' ? data.tester : '', build: typeof data.build === 'string' ? data.build : '', file: name, events: data.events };
}

/** Reads every *.json in a folder (sorted). Malformed files are skipped with a reason, not fatal. */
export function loadFolder(dir) {
  const exports = [];
  const skipped = [];
  const names = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.json')).sort() : [];
  for (const f of names) {
    try { exports.push(parseExport(fs.readFileSync(path.join(dir, f), 'utf8'), f)); } catch (err) { skipped.push({ file: f, reason: err.message }); }
  }
  return { label: path.basename(path.resolve(dir)), dir, exports, skipped };
}

/** Reads explicit files (the beta-report.mjs interface). */
export function loadFiles(files) {
  const exports = [];
  const skipped = [];
  for (const f of files) {
    try { exports.push(parseExport(fs.readFileSync(f, 'utf8'), path.basename(f))); } catch (err) { skipped.push({ file: path.basename(f), reason: err.message }); }
  }
  return { exports, skipped };
}

export const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : null);
const share = (a, b) => (b ? (100 * a) / b : null);

/** Campaign order and level names from the repo (handoff/levels/campaign.json and levels/*.json). */
export function readLevelInfo(root) {
  const camp = JSON.parse(fs.readFileSync(path.join(root, 'handoff/levels/campaign.json'), 'utf8'));
  const names = {};
  for (const id of [...camp.campaign, ...camp.bonus]) {
    const p = path.join(root, 'levels', `${id}.json`);
    names[id] = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')).name ?? id : id;
  }
  return { campaign: camp.campaign, bonus: camp.bonus, names };
}

/** Aggregates exports into the numbers the gate and the findings need. */
export function analyse(exports) {
  const levels = new Map();
  const lv = (id) => {
    if (!levels.has(id)) levels.set(id, { runs: 0, done: 0, firstRuns: 0, firstDone: 0, coins: 0, quits: 0, chunks: new Map(), causes: new Map() });
    return levels.get(id);
  };
  let returned = 0;
  let buyers = 0;
  const runsToBoard = [];
  const walletAtFirstBoard = [];
  const sessions = [];
  const purchases = new Map();
  const builds = new Set();
  let runs = 0;
  let coins = 0;
  for (const x of exports) {
    if (x.build) builds.add(x.build);
    const events = [...x.events].sort((a, b) => a.t - b.t);
    const days = [...new Set(events.map((e) => new Date(e.t).toISOString().slice(0, 10)))].sort();
    if (days.length > 1 && new Date(days[1]) - new Date(days[0]) === 864e5) returned += 1;
    let mine = 0;
    let bought = false;
    for (const e of events) {
      if (e.e === 'session_end' && typeof e.seconds === 'number') sessions.push(e.seconds);
      if (e.e === 'purchase') {
        purchases.set(e.item, (purchases.get(e.item) ?? 0) + 1);
        if (!bought) { bought = true; buyers += 1; runsToBoard.push(mine); walletAtFirstBoard.push((e.wallet ?? 0) + (e.price ?? 0)); }
      }
      if (e.e === 'run_quit') lv(e.level).quits += 1;
      if (e.e !== 'run_end') continue;
      mine += 1;
      runs += 1;
      const s = lv(e.level);
      const c = Number(e.coins) || 0;
      s.runs += 1;
      s.coins += c;
      coins += c;
      if (e.done) s.done += 1;
      if (e.first) { s.firstRuns += 1; if (e.done) s.firstDone += 1; }
      if (!e.done) {
        s.chunks.set(e.chunk, (s.chunks.get(e.chunk) ?? 0) + 1);
        s.causes.set(e.cause, (s.causes.get(e.cause) ?? 0) + 1);
      }
    }
  }
  const perLevel = new Map();
  for (const [id, s] of levels) {
    const wipes = s.runs - s.done;
    const sorted = (m) => [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).map(([k, n]) => ({ key: k, n, pct: share(n, wipes) }));
    const chunks = sorted(s.chunks);
    perLevel.set(id, {
      ...s, wipes, chunks, causes: sorted(s.causes),
      firstPct: share(s.firstDone, s.firstRuns), donePct: share(s.done, s.runs),
      coinsPerRun: s.runs ? s.coins / s.runs : null, topChunk: chunks[0] ?? null,
    });
  }
  return {
    testers: exports.length, returned, returnedPct: share(returned, exports.length),
    sessions: sessions.length, medianSession: median(sessions),
    runs, coinsPerRun: runs ? coins / runs : null,
    buyers, runsToBoard: median(runsToBoard), walletAtFirstBoard: median(walletAtFirstBoard),
    purchases: [...purchases].sort((a, b) => b[1] - a[1]), builds: [...builds].sort(), levels: perLevel,
  };
}

// Verdicts compare the same whole-percent value the tables show, so a row never
// shows an in-range number marked FAIL (59.6% shows as 60% and passes 60 to 80%).
const shown = (v) => Math.round(v);
const inRange = (v, r) => shown(v) >= r.min && shown(v) <= r.max;
const fmt = (v, digits = 0) => (v === null || v === undefined ? 'n/a' : `${v.toFixed(digits)}`);
const pctS = (v) => (v === null || v === undefined ? 'n/a' : `${Math.round(v)}%`);

/**
 * Gate rows: { measure, target, value, verdict } with verdict PASS, FAIL, THIN, n/a or PEOPLE.
 * THIN: the chunk-ceiling row when no campaign level has targets.minRuns runs yet.
 */
export function gates(stats, info, targets = TARGETS) {
  const rows = [];
  const thin = (s) => (s && s.runs < targets.minRuns ? ` (thin: ${s.runs} runs)` : '');
  const firstId = info.campaign[0];
  const lastId = info.campaign[info.campaign.length - 1];
  const f = stats.levels.get(firstId);
  rows.push({
    measure: `First-try completion, ${info.names[firstId] ?? firstId}`, target: `${targets.firstLevel.min} to ${targets.firstLevel.max}%`,
    value: f && f.firstRuns ? `${pctS(f.firstPct)} of ${f.firstRuns}${thin(f)}` : 'n/a',
    verdict: f && f.firstRuns ? (inRange(f.firstPct, targets.firstLevel) ? 'PASS' : 'FAIL') : 'n/a',
  });
  const l = stats.levels.get(lastId);
  rows.push({
    measure: `First-try completion, ${info.names[lastId] ?? lastId}`, target: `${targets.lastLevel.min} to ${targets.lastLevel.max}%`,
    value: l && l.firstRuns ? `${pctS(l.firstPct)} of ${l.firstRuns}${thin(l)}` : 'n/a',
    verdict: l && l.firstRuns ? (inRange(l.firstPct, targets.lastLevel) ? 'PASS' : 'FAIL') : 'n/a',
  });
  const curve = info.campaign.map((id) => stats.levels.get(id)).filter((s) => s && s.firstRuns);
  const falling = curve.every((s, i) => i === 0 || shown(s.firstPct) <= shown(curve[i - 1].firstPct));
  rows.push({
    measure: 'First-try completion falls level by level', target: 'never rises along the campaign',
    value: curve.length ? curve.map((s) => pctS(s.firstPct)).join(' > ') : 'n/a',
    verdict: curve.length > 1 ? (falling ? 'PASS' : 'FAIL') : 'n/a',
  });
  // A level below minRuns has too few wipeouts to judge a chunk (1 wipe = 100%), so
  // only levels with enough runs decide the verdict. With none, the row is THIN.
  const tops = info.campaign.map((id) => [id, stats.levels.get(id)]).filter(([, s]) => s && s.topChunk);
  const solid = tops.filter(([, s]) => s.runs >= targets.minRuns);
  const pick = (list) => list.reduce((w, cur) => (!w || cur[1].topChunk.pct > w[1].topChunk.pct ? cur : w), null);
  const worst = pick(solid) ?? pick(tops);
  const skippedThin = solid.length ? tops.length - solid.length : 0;
  rows.push({
    measure: 'Largest single-chunk share of a level\'s wipeouts', target: `at most ${targets.chunkCeiling}%`,
    value: worst
      ? `${pctS(worst[1].topChunk.pct)} (${worst[1].topChunk.key}, ${info.names[worst[0]] ?? worst[0]})` +
        (solid.length ? (skippedThin ? ` (${skippedThin} thin level${skippedThin === 1 ? '' : 's'} skipped)` : '') : thin(worst[1]))
      : 'n/a',
    verdict: !worst ? 'n/a' : !solid.length ? 'THIN' : shown(worst[1].topChunk.pct) <= targets.chunkCeiling ? 'PASS' : 'FAIL',
  });
  rows.push({
    measure: 'Runs before the first new board (median)', target: `${targets.runsToBoard.min} to ${targets.runsToBoard.max}`,
    value: stats.buyers ? `${stats.runsToBoard} (${stats.buyers} of ${stats.testers} testers bought)` : 'n/a',
    verdict: stats.buyers ? (inRange(stats.runsToBoard, targets.runsToBoard) ? 'PASS' : 'FAIL') : 'n/a',
  });
  rows.push({ measure: 'Next-day return', target: 'no target (report)', value: stats.testers ? `${stats.returned} (${pctS(stats.returnedPct)})` : 'n/a', verdict: 'n/a' });
  rows.push({ measure: 'Launch scope (decision 7)', target: '5 biomes + Endless, Lava Tubes post-launch', value: 'decided by people', verdict: 'PEOPLE' });
  return rows;
}

/** Console report (the original tools/beta-report.mjs output, plus the gate verdicts). */
export function consoleReport(stats, info, targets = TARGETS) {
  const out = [];
  out.push(`Testers: ${stats.testers}`);
  out.push(`Returned the next day: ${stats.returned} (${pctS(stats.returnedPct)})`);
  out.push(`Median session: ${stats.medianSession ?? 'n/a'} s over ${stats.sessions} sessions`);
  out.push(`Runs before first board purchase: median ${stats.runsToBoard ?? 'n/a'} (${stats.buyers} buyers; target ${targets.runsToBoard.min} to ${targets.runsToBoard.max})`);
  for (const id of orderedLevels(stats, info)) {
    const s = stats.levels.get(id);
    out.push(`\n${id}: ${s.runs} runs${s.runs < targets.minRuns ? `  (under ${targets.minRuns}: too thin to tune)` : ''}`);
    out.push(`  first-try completion ${pctS(s.firstPct)} (${s.firstRuns} first tries) · overall ${pctS(s.donePct)}`);
    out.push(`  coins per run ${fmt(s.coinsPerRun, 1)}`);
    if (s.wipes) {
      out.push(`  wipeouts by chunk: ${s.chunks.map((c) => `${c.key} ${pctS(c.pct)}`).join(', ')}`);
      out.push(`  wipeouts by cause: ${s.causes.map((c) => `${c.key} ${pctS(c.pct)}`).join(', ')}`);
    }
  }
  out.push('\nGate:');
  for (const g of gates(stats, info, targets)) out.push(`  [${g.verdict}] ${g.measure}: ${g.value} (target ${g.target})`);
  return out.join('\n');
}

/** Campaign order first, then bonus, then anything else (custom levels, endless). */
function orderedLevels(stats, info) {
  const known = [...info.campaign, ...info.bonus];
  return [...known.filter((id) => stats.levels.has(id)), ...[...stats.levels.keys()].filter((id) => !known.includes(id)).sort()];
}

const cell = (s) => String(s).replace(/\|/g, '\\|');
const table = (head, rows) => [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n');

/**
 * Markdown for the generated block. rounds: [{ label, exports, skipped }].
 * Deterministic: same exports in, same text out (no dates).
 */
export function renderFindings(rounds, info, targets = TARGETS) {
  const analysed = rounds.map((r) => ({ ...r, stats: analyse(r.exports) }));
  const out = ['## Beta data (generated)', ''];
  out.push(`Generated by \`node tools/beta-findings.mjs\` from ${analysed.length} round${analysed.length === 1 ? '' : 's'}; re-running replaces only this block. ` +
    `Targets: \`docs/beta-plan.md\`. A level with fewer than ${targets.minRuns} runs is marked thin.`);
  out.push('');
  out.push(table(['Round', 'Folder', 'Testers', 'Runs', 'Builds', 'Skipped files'], analysed.map((r) => [
    r.label, `\`${r.label}/\``, r.stats.testers, r.stats.runs, r.stats.builds.join(', ') || 'n/a',
    r.skipped.length ? r.skipped.map((s) => `${s.file} (${s.reason.replace(/^[^:]*: /, '')})`).join('; ') : 'none',
  ])));
  out.push('', '### Gate results', '');
  const perRound = analysed.map((r) => gates(r.stats, info, targets));
  const head = ['Measure', 'Target', ...analysed.flatMap((r) => [r.label, 'Verdict'])];
  out.push(table(head, (perRound[0] ?? gates(analyse([]), info, targets)).map((g, i) => [
    g.measure, g.target, ...perRound.flatMap((rows) => [rows[i].value, rows[i].verdict]),
  ])));
  out.push('', 'Would install on phone (yes / maybe / no) and launch scope come from the survey: fill them in by hand above.');
  for (const r of analysed) {
    out.push('', `### Per level, ${r.label}`, '');
    const ids = orderedLevels(r.stats, info);
    if (!ids.length) { out.push('No runs recorded.'); continue; }
    out.push(table(['Level', 'Runs', 'First-try completion', 'Overall completion', 'Wipeouts', 'Quits', 'Top wipe chunk', 'Top cause', 'Coins per run'], ids.map((id) => {
      const s = r.stats.levels.get(id);
      return [
        `${info.names[id] ?? id}${s.runs < targets.minRuns ? ' (thin)' : ''}`, s.runs, `${pctS(s.firstPct)} of ${s.firstRuns}`, pctS(s.donePct), s.wipes, s.quits,
        s.topChunk ? `${s.topChunk.key} ${pctS(s.topChunk.pct)}` : 'none', s.causes[0] ? `${s.causes[0].key} ${pctS(s.causes[0].pct)}` : 'none', fmt(s.coinsPerRun, 1),
      ];
    })));
  }
  out.push('', '### Economy', '');
  out.push(table(['Measure', ...analysed.map((r) => r.label)], [
    ['Runs before the first board (median)', ...analysed.map((r) => (r.stats.buyers ? r.stats.runsToBoard : 'n/a'))],
    ['Testers who bought a board', ...analysed.map((r) => `${r.stats.buyers} of ${r.stats.testers}`)],
    ['Coins held at first board (median, before paying)', ...analysed.map((r) => r.stats.walletAtFirstBoard ?? 'n/a')],
    ['Coins per run, all levels', ...analysed.map((r) => fmt(r.stats.coinsPerRun, 1))],
    ['Boards bought', ...analysed.map((r) => r.stats.purchases.map(([k, n]) => `${k} ${n}`).join(', ') || 'none')],
    ['Median session (s)', ...analysed.map((r) => r.stats.medianSession ?? 'n/a')],
  ]));
  return out.join('\n') + '\n';
}

/** Template for the hand-written tuning-change table; added once, never regenerated. */
export function tuningTemplate() {
  return [
    TUNING_HEADING, '',
    'Hand-written. One row per change made between rounds; files are `sim/data/tuning.json`, `boards.json`,',
    '`tricks.json` and `levels/*.json` only. Quote the gate number that justified it.', '',
    '| Round | File | Key or chunk | Old | New | Data that justified it |',
    '| --- | --- | --- | --- | --- | --- |',
    '|  |  |  |  |  |  |', '',
  ].join('\n');
}

/**
 * Puts the generated block into a findings file without touching hand-written text.
 * With markers present, only the text between them changes. Without, the block is
 * appended at the end. The tuning-change template is added once if its heading is
 * missing. Idempotent: applying the same block twice gives the same text.
 */
export function mergeFindings(text, block) {
  const wrapped = `${BLOCK_START}\n${block.trimEnd()}\n${BLOCK_END}`;
  const a = text.indexOf(BLOCK_START);
  const b = text.indexOf(BLOCK_END);
  let next;
  if (a >= 0 && b > a) {
    next = text.slice(0, a) + wrapped + text.slice(b + BLOCK_END.length);
  } else if (a >= 0 || b >= 0) {
    throw new Error('beta-findings.md has only one generated-block marker; fix it by hand');
  } else {
    next = `${text.trimEnd()}\n\n${wrapped}\n`;
  }
  if (!next.includes(TUNING_HEADING)) next = `${next.trimEnd()}\n\n${tuningTemplate()}`;
  return next;
}

/**
 * Why a findings file is not ready for a FROZEN package (empty list = ready).
 * Used by tools/handoff-gen.ts in --frozen mode and by the frozen dry run.
 */
export function findingsProblems(text) {
  const problems = [];
  if (!text) return ['handoff/beta-findings.md is missing or empty'];
  if (text.includes('No beta has been run yet')) problems.push('still says "No beta has been run yet"');
  if (/\(to fill in\)/i.test(text)) problems.push('has sections still marked "(to fill in)"');
  const a = text.indexOf(BLOCK_START);
  const b = text.indexOf(BLOCK_END);
  if (a < 0 || b < a) problems.push('has no generated beta-data block (run node tools/beta-findings.mjs --write)');
  else {
    const block = text.slice(a, b);
    const testers = [...block.matchAll(/^\| [^|]+ \| `[^`]*` \| (\d+) \|/gm)].map((m) => Number(m[1]));
    if (!testers.some((n) => n > 0)) problems.push('generated beta-data block has no testers');
  }
  return problems;
}
