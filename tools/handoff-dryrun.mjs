#!/usr/bin/env node
// Frozen dry run: builds a provisional and a FROZEN package into a temp folder
// (never handoff/), then checks that
//   1. the frozen package differs from the provisional one only in MANIFEST.json "status",
//   2. both match their manifests (same hash rule as the Unity repo),
//   3. the Unity repo's tools/sync-handoff.sh --verify --frozen accepts it
//      (the real script, copied next to the temp package; needs ../surf_run_android),
//   4. and reports whether handoff/beta-findings.md is ready (a real
//      `npm run handoff -- --frozen` refuses while it is not),
//   5. and whether the committed handoff/ is up to date with the sources.
// Usage: npm run handoff:dry-run [-- --unity <path>] [-- --keep]
// Exit code 1 if a package check fails; unfinished findings are reported, not
// fatal, because they need people (add --strict to make them fatal).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';
import { packageDiff, unityVerifyFrozen, verifyManifest } from './handoff-check.mjs';

const args = process.argv.slice(2);
const at = args.indexOf('--unity');
const root = process.cwd();
const unity = path.resolve(at >= 0 ? args[at + 1] : path.join(root, '..', 'surf_run_android'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'surfrun-handoff-dryrun-'));
let failed = false;
const report = (ok, line) => { if (!ok) failed = true; console.log(`${ok ? 'ok  ' : 'FAIL'} ${line}`); };

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const gen = await server.ssrLoadModule('/../tools/handoff-gen.ts');
  const prov = path.join(tmp, 'provisional');
  const frozen = path.join(tmp, 'frozen');
  gen.build(root, { frozen: false, out: prov });
  const problems = gen.frozenFindingsProblems(root);
  let refused = '';
  try { gen.build(root, { frozen: true, out: path.join(tmp, 'refused') }); } catch (err) { refused = err.message; }
  gen.build(root, { frozen: true, out: frozen, allowEmptyFindings: true });
  console.log(`dry run in ${tmp}`);

  const diff = packageDiff(prov, frozen);
  report(!diff.length, `frozen package differs from provisional only in MANIFEST status${diff.length ? `: ${diff.join('; ')}` : ''}`);
  const status = JSON.parse(fs.readFileSync(path.join(frozen, 'MANIFEST.json'), 'utf8')).status;
  report(status === 'FROZEN', `frozen MANIFEST status is "${status}"`);
  for (const [name, dir] of [['provisional', prov], ['frozen', frozen]]) {
    const bad = verifyManifest(dir);
    report(!bad.length, `${name} package matches its manifest${bad.length ? `: ${bad.join('; ')}` : ''}`);
  }
  const u = unityVerifyFrozen(frozen, unity, path.join(tmp, 'unity-root'));
  if (u.ran) report(u.ok, `Unity tools/sync-handoff.sh --verify --frozen: ${u.output.split('\n').join(' / ')}`);
  else console.log(`skip Unity sync-handoff.sh (${u.reason}); the hash check above uses the same rule`);

  if (problems.length) {
    console.log(`note beta-findings.md not ready, so npm run handoff -- --frozen is refused: ${problems.join('; ')}`);
    report(!!refused, `real frozen build refuses: ${refused || 'it did NOT refuse'}`);
    if (args.includes('--strict')) failed = true;
  } else {
    report(!refused, 'beta-findings.md is ready; a real frozen build is allowed');
  }
  const stale = packageDiff(prov, path.join(root, 'handoff'));
  console.log(stale.length ? `note committed handoff/ is stale (run npm run handoff): ${stale.join('; ')}` : 'ok   committed handoff/ is up to date');
} finally {
  await server.close();
  if (args.includes('--keep')) console.log(`kept ${tmp}`);
  else fs.rmSync(tmp, { recursive: true, force: true });
}
process.exitCode = failed ? 1 : 0;
