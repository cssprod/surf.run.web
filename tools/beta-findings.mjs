#!/usr/bin/env node
// Turns folders of beta exports (one folder per round) into the generated
// findings block for handoff/beta-findings.md: gate numbers with PASS / FAIL,
// per-level completion, wipeouts and coins, and economy numbers.
//
// Usage (from the repo root):
//   node tools/beta-findings.mjs exports/round1 [exports/round2]          print the block
//   node tools/beta-findings.mjs exports/round1 exports/round2 --write    write it into handoff/beta-findings.md
//   options: --file <path> (findings file for --write), --chunk-ceiling <pct> (default 35)
//
// --write replaces only the text between the generated-block markers (appending
// the block the first time) and adds the hand-written tuning-change table once.
// Hand-written text is never changed; re-running with the same exports is a no-op.
// Writing changes beta-findings.md, so run `npm run handoff` afterwards.
import fs from 'node:fs';
import path from 'node:path';
import { TARGETS, loadFolder, mergeFindings, readLevelInfo, renderFindings, tuningTemplate } from './beta-lib.mjs';

const USAGE = 'usage: node tools/beta-findings.mjs <round-folder> [...] [--write] [--file handoff/beta-findings.md] [--chunk-ceiling 35]';
const fail = (msg) => {
  console.error(`${msg}\n${USAGE}`);
  process.exit(1);
};
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  if (v === undefined || v.startsWith('--')) fail(`${name} needs a value`);
  args.splice(i, 2);
  return v;
};
const file = opt('--file') ?? 'handoff/beta-findings.md';
const ceilingArg = opt('--chunk-ceiling');
const ceiling = ceilingArg === undefined ? undefined : Number(ceilingArg);
if (ceiling !== undefined && (ceilingArg.trim() === '' || !Number.isFinite(ceiling) || ceiling < 0 || ceiling > 100)) {
  fail(`--chunk-ceiling must be a number from 0 to 100, got "${ceilingArg}"`);
}
const write = args.includes('--write');
const dirs = args.filter((a) => !a.startsWith('--'));
const unknown = args.filter((a) => a.startsWith('--') && a !== '--write');
if (unknown.length) fail(`unknown option: ${unknown.join(', ')}`);
if (!dirs.length) fail('no round folder given');
const missing = dirs.filter((d) => !fs.existsSync(d) || !fs.statSync(d).isDirectory());
if (missing.length) {
  console.error(`not a folder: ${missing.join(', ')}`);
  process.exit(1);
}
const targets = ceiling === undefined ? TARGETS : { ...TARGETS, chunkCeiling: ceiling };
const rounds = dirs.map(loadFolder);
for (const r of rounds) {
  for (const s of r.skipped) console.error(`${r.label}: skipped ${s.reason}`);
  if (!r.exports.length) console.error(`${r.label}: no usable exports`);
}
const block = renderFindings(rounds, readLevelInfo(process.cwd()), targets);
if (!write) {
  process.stdout.write(`${block}\n${tuningTemplate()}`);
} else {
  const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const after = mergeFindings(before, block);
  if (after === before) console.log(`${file}: unchanged`);
  else {
    fs.writeFileSync(path.resolve(file), after);
    console.log(`${file}: generated block written. Run npm run handoff (the manifest hashes this file).`);
  }
}
