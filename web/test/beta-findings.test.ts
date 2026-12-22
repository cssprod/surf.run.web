// tools/beta-findings.mjs: tester exports (web/src/track.ts format) -> the
// generated block in handoff/beta-findings.md. Synthetic exports only.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs tool, no type declarations
import * as lib from '../../tools/beta-lib.mjs';

const root = path.resolve(__dirname, '../..');
const info = lib.readLevelInfo(root);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'surfrun-beta-test-'));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

const DAY = 864e5;
const T0 = Date.UTC(2027, 0, 4, 12);
interface Run { level: string; done: boolean; chunk?: string; cause?: string; coins?: number }
/** One tester's export: runs in order (first try per level marked like main.ts), optional purchase after `buyAfter` runs. */
function exportOf(tester: string, runs: Run[], opts: { buyAfter?: number; nextDay?: boolean } = {}): string {
  const events: Record<string, unknown>[] = [{ t: T0, e: 'session_start' }];
  const seen = new Set<string>();
  let t = T0;
  runs.forEach((r, i) => {
    if (opts.buyAfter === i) events.push({ t: (t += 1000), e: 'purchase', item: 'fish', price: 150, wallet: 20 });
    events.push({ t: (t += 1000), e: 'run_start', level: r.level });
    events.push({
      t: (t += 60000), e: 'run_end', level: r.level, done: r.done, first: !seen.has(r.level), cause: r.done ? '' : (r.cause ?? 'rock'),
      chunk: r.chunk ?? 'c1', coins: r.coins ?? 10, score: 100,
    });
    seen.add(r.level);
  });
  events.push({ t: (t += 1000), e: 'session_end', seconds: 300, runs: runs.length });
  if (opts.nextDay) events.push({ t: T0 + DAY, e: 'session_start' });
  return JSON.stringify({ tester, exported: '2027-01-05T00:00:00.000Z', build: '2027-01-03T10:00', events });
}
function folder(name: string, files: Record<string, string>): string {
  const d = path.join(tmp, name);
  fs.mkdirSync(d, { recursive: true });
  for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(d, f), text);
  return d;
}
const cove = 'sunset-cove', fjord = 'arctic-fjord';

describe('beta findings', () => {
  it('parses exports and rejects malformed ones with a reason', () => {
    expect(lib.parseExport(exportOf('a', [{ level: cove, done: true }])).events.length).toBeGreaterThan(0);
    expect(() => lib.parseExport('{not json', 'x.json')).toThrow(/not JSON/);
    expect(() => lib.parseExport('{"version":2,"frames":[]}', 'r.json')).toThrow(/no events/);
    expect(() => lib.parseExport('{"events":[{"e":"run_end"}]}', 'b.json')).toThrow(/numeric t/);
  });

  it('an empty folder gives a block with no data and n/a verdicts', () => {
    const r = lib.loadFolder(folder('empty', {}));
    expect(r.exports).toEqual([]);
    const block = lib.renderFindings([r], info);
    expect(block).toContain('| empty | `empty/` | 0 | 0 |');
    expect(block).toContain('No runs recorded.');
    expect(block).not.toMatch(/PASS|FAIL/);
    expect(lib.findingsProblems(lib.mergeFindings('# Beta findings\n', block))).toContain('generated beta-data block has no testers');
  });

  it('skips a malformed export and still reports the rest', () => {
    const r = lib.loadFolder(folder('mixed', {
      'good.json': exportOf('good', [{ level: cove, done: true }]),
      'broken.json': '{"tester":"x","events":',
      'notes.txt': 'ignored',
    }));
    expect(r.exports.map((x: { tester: string }) => x.tester)).toEqual(['good']);
    expect(r.skipped).toEqual([{ file: 'broken.json', reason: 'broken.json: not JSON' }]);
    expect(lib.renderFindings([r], info)).toContain('broken.json (not JSON)');
  });

  it('computes gate verdicts, per-level numbers and economy, and two rounds side by side', () => {
    // Round 1: Sunset Cove first try 1 of 4 (25%: FAIL), all wipes in one chunk (THIN: 4 runs is under minRuns), board after 1 run (FAIL).
    const r1 = lib.loadFolder(folder('round1', {
      'a.json': exportOf('a', [{ level: cove, done: false, chunk: 'cove-rocks' }, { level: cove, done: true }], { buyAfter: 1, nextDay: true }),
      'b.json': exportOf('b', [{ level: cove, done: false, chunk: 'cove-rocks' }]),
      'c.json': exportOf('c', [{ level: cove, done: false, chunk: 'cove-rocks' }]),
      'd.json': exportOf('d', [{ level: cove, done: true, coins: 30 }]),
    }));
    // Round 2: cove 7 of 10 (70%: PASS), fjord 3 of 10 (30%: PASS), wipes spread, board after 4 runs.
    const r2files: Record<string, string> = {};
    for (let i = 0; i < 10; i++) {
      const runs: Run[] = [
        { level: cove, done: i < 7, chunk: `c${i}` }, { level: 'coral-shallows', done: i < 6, chunk: `k${i}` },
        { level: 'bioluminescent-night', done: i < 5, chunk: `n${i}` }, { level: 'hurricane-alley', done: i < 4, chunk: `h${i}` },
        { level: fjord, done: i < 3, chunk: `f${i}`, cause: 'ice' },
      ];
      r2files[`t${i}.json`] = exportOf(`t${i}`, runs, { buyAfter: 4 });
    }
    const r2 = lib.loadFolder(folder('round2', r2files));
    const s1 = lib.analyse(r1.exports);
    expect(s1.returned).toBe(1);
    expect(s1.runsToBoard).toBe(1);
    expect(s1.levels.get(cove).firstPct).toBe(25);
    expect(s1.levels.get(cove).topChunk).toMatchObject({ key: 'cove-rocks', pct: 100 });
    const g1 = Object.fromEntries(lib.gates(s1, info).map((g: { measure: string; verdict: string }) => [g.measure, g.verdict]));
    expect(g1['First-try completion, Sunset Cove']).toBe('FAIL');
    expect(g1['First-try completion, Arctic Fjord']).toBe('n/a');
    expect(g1["Largest single-chunk share of a level's wipeouts"]).toBe('THIN');
    // with a minRuns the round meets, the same data FAILs the chunk ceiling
    const g1low = Object.fromEntries(lib.gates(s1, info, { ...lib.TARGETS, minRuns: 1 }).map((g: { measure: string; verdict: string }) => [g.measure, g.verdict]));
    expect(g1low["Largest single-chunk share of a level's wipeouts"]).toBe('FAIL');
    expect(g1['Runs before the first new board (median)']).toBe('FAIL');
    const g2 = Object.fromEntries(lib.gates(lib.analyse(r2.exports), info, { ...lib.TARGETS, minRuns: 10 }).map((g: { measure: string; verdict: string }) => [g.measure, g.verdict]));
    expect(g2['First-try completion, Sunset Cove']).toBe('PASS');
    expect(g2['First-try completion, Arctic Fjord']).toBe('PASS');
    expect(g2['First-try completion falls level by level']).toBe('PASS');
    expect(g2["Largest single-chunk share of a level's wipeouts"]).toBe('PASS');
    expect(g2['Runs before the first new board (median)']).toBe('PASS');

    const block = lib.renderFindings([r1, r2], info);
    expect(block).toContain('| Measure | Target | round1 | Verdict | round2 | Verdict |');
    expect(block).toContain('### Per level, round1');
    expect(block).toContain('### Per level, round2');
    expect(block).toContain('Sunset Cove (thin)');
    expect(block).toMatch(/\| Runs before the first board \(median\) \| 1 \| 4 \|/);
    expect(lib.renderFindings([r1, r2], info)).toBe(block); // deterministic
  });

  it('verdicts use the rounded value shown in the table', () => {
    // 250 Sunset Cove runs, all first tries, 99 wipeouts in three chunks.
    const statsOf = (firstDone: number, done: number, chunks: [string, number][]) => {
      const wipes = 250 - done;
      const sorted = chunks.map(([key, n]) => ({ key, n, pct: (100 * n) / wipes }));
      const s = { runs: 250, done, firstRuns: 250, firstDone, wipes, chunks: sorted, causes: [], firstPct: (100 * firstDone) / 250, topChunk: sorted[0] };
      return { testers: 1, returned: 0, returnedPct: 0, buyers: 0, runsToBoard: null, levels: new Map([[cove, s]]) };
    };
    const rows = (st: unknown) => Object.fromEntries(lib.gates(st, info).map((g: { measure: string; value: string; verdict: string }) => [g.measure, g]));
    // 149 of 250 = 59.6% shows as 60% and passes "60 to 80%"; 35 of 99 = 35.4% shows as 35% and passes "at most 35%".
    const pass = rows(statsOf(149, 151, [['c1', 35], ['c2', 32], ['c3', 32]]));
    expect(pass['First-try completion, Sunset Cove']).toMatchObject({ value: '60% of 250', verdict: 'PASS' });
    expect(pass["Largest single-chunk share of a level's wipeouts"]).toMatchObject({ value: '35% (c1, Sunset Cove)', verdict: 'PASS' });
    // 148 of 250 = 59.2% shows as 59% and fails; 36 of 99 = 36.4% shows as 36% and fails.
    const fail = rows(statsOf(148, 151, [['c1', 36], ['c2', 32], ['c3', 31]]));
    expect(fail['First-try completion, Sunset Cove']).toMatchObject({ value: '59% of 250', verdict: 'FAIL' });
    expect(fail["Largest single-chunk share of a level's wipeouts"]).toMatchObject({ value: '36% (c1, Sunset Cove)', verdict: 'FAIL' });
  });

  it('chunk ceiling: thin levels do not decide the verdict', () => {
    // Sunset Cove: 60 runs, wipes spread over 5 chunks (20% each). Arctic Fjord: 3 runs, 1 wipe (100% in one chunk).
    const files: Record<string, string> = {};
    for (let i = 0; i < 60; i++) {
      const rs: Run[] = [{ level: cove, done: i % 2 === 0, chunk: `c${i % 5}` }];
      if (i < 3) rs.push({ level: fjord, done: i > 0, chunk: 'f3' });
      files[`t${i}.json`] = exportOf(`t${i}`, rs);
    }
    const g = Object.fromEntries(lib.gates(lib.analyse(lib.loadFolder(folder('thin-chunk', files)).exports), info)
      .map((x: { measure: string; value: string; verdict: string }) => [x.measure, x]));
    const row = g["Largest single-chunk share of a level's wipeouts"];
    expect(row.verdict).toBe('PASS');
    expect(row.value).toBe('20% (c0, Sunset Cove) (1 thin level skipped)');
    // only thin levels: the worst is shown, marked thin, with a THIN verdict
    const only = Object.fromEntries(lib.gates(lib.analyse(lib.loadFolder(folder('thin-only', {
      'a.json': exportOf('a', [{ level: fjord, done: false, chunk: 'f3' }, { level: fjord, done: true }]),
    })).exports), info).map((x: { measure: string; value: string; verdict: string }) => [x.measure, x]));
    expect(only["Largest single-chunk share of a level's wipeouts"]).toMatchObject({ value: '100% (f3, Arctic Fjord) (thin: 2 runs)', verdict: 'THIN' });
  });

  it('writes into the marked block only, idempotently, keeping hand-written text', () => {
    const hand = fs.readFileSync(path.join(root, 'handoff/beta-findings.md'), 'utf8');
    const r = lib.loadFolder(path.join(tmp, 'round2'));
    const once = lib.mergeFindings(hand, lib.renderFindings([r], info));
    expect(once.startsWith(hand.trimEnd())).toBe(true);
    expect(once).toContain(lib.BLOCK_START);
    expect(once).toContain(lib.TUNING_HEADING);
    expect(lib.mergeFindings(once, lib.renderFindings([r], info))).toBe(once);
    // a new round replaces the block; text edited by hand around it survives
    const edited = once.replace('|  |  |  |  |  |  |', '| 2 | tuning.json | comboMax | 8 | 6 | chain scores |') + '\nNote kept.\n';
    const again = lib.mergeFindings(edited, lib.renderFindings([lib.loadFolder(path.join(tmp, 'round1')), r], info));
    expect(again).toContain('| 2 | tuning.json | comboMax | 8 | 6 | chain scores |');
    expect(again).toContain('\nNote kept.\n');
    expect(again).toContain('### Per level, round1');
    expect(again.split(lib.BLOCK_START).length).toBe(2);
    expect(() => lib.mergeFindings(`x\n${lib.BLOCK_START}\n`, 'y')).toThrow(/one generated-block marker/);
  });

  it('findingsProblems: the committed template is not ready; a filled-in file is', () => {
    const hand = fs.readFileSync(path.join(root, 'handoff/beta-findings.md'), 'utf8');
    expect(lib.findingsProblems(hand).length).toBeGreaterThan(0);
    const block = lib.renderFindings([lib.loadFolder(path.join(tmp, 'round2'))], info);
    expect(lib.findingsProblems(lib.mergeFindings('# Beta findings\n\nRound 2 summary.\n', block))).toEqual([]);
  });

  it('CLI: prints the block, --write is idempotent, the report prints verdicts', () => {
    const file = path.join(tmp, 'findings.md');
    fs.writeFileSync(file, '# Beta findings\n\nHand-written.\n');
    const run = (script: string, ...a: string[]): string => execFileSync('node', [path.join(root, 'tools', script), ...a], { cwd: root, encoding: 'utf8' });
    const r1 = path.join(tmp, 'round1'), r2 = path.join(tmp, 'round2');
    expect(run('beta-findings.mjs', r1, r2)).toContain('### Gate results');
    expect(run('beta-findings.mjs', r1, r2, '--write', '--file', file)).toContain('written');
    const first = fs.readFileSync(file, 'utf8');
    expect(first.startsWith('# Beta findings\n\nHand-written.\n')).toBe(true);
    expect(run('beta-findings.mjs', r1, r2, '--write', '--file', file)).toContain('unchanged');
    expect(fs.readFileSync(file, 'utf8')).toBe(first);
    // bad option values exit with usage and write nothing
    const bad = (...a: string[]): string => {
      try { execFileSync('node', [path.join(root, 'tools', 'beta-findings.mjs'), ...a], { cwd: root, encoding: 'utf8', stdio: 'pipe' }); } catch (err) { return String((err as { stderr: string }).stderr); }
      throw new Error(`expected failure: ${a.join(' ')}`);
    };
    const hand = fs.readFileSync(path.join(root, 'handoff/beta-findings.md'), 'utf8');
    expect(bad(r1, '--write', '--file')).toMatch(/--file needs a value[\s\S]*usage:/);
    expect(bad(r1, '--file', '--write')).toMatch(/--file needs a value/);
    expect(fs.readFileSync(path.join(root, 'handoff/beta-findings.md'), 'utf8')).toBe(hand);
    expect(bad(r1, '--chunk-ceiling', 'abc')).toMatch(/--chunk-ceiling must be a number from 0 to 100, got "abc"/);
    expect(bad(r1, '--chunk-ceiling', '150')).toMatch(/0 to 100/);
    expect(bad(r1, '--chunk-ceiling', '')).toMatch(/0 to 100/);
    expect(bad(r1, '--chunk-ceiling')).toMatch(/--chunk-ceiling needs a value/);
    expect(bad(r1, '--chunk-celing', '40')).toMatch(/unknown option: --chunk-celing/);
    expect(run('beta-findings.mjs', r1, '--chunk-ceiling', '40')).toContain('at most 40%');
    const report = run('beta-report.mjs', ...fs.readdirSync(r2).map((f) => path.join(r2, f)));
    expect(report).toContain('Testers: 10');
    expect(report).toContain('[PASS] First-try completion, Sunset Cove');
  });
});
