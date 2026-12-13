// Package checks shared by the frozen dry run (tools/handoff-dryrun.mjs) and its test.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
  const p = path.join(dir, d.name);
  return d.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')];
});

/**
 * Same rule as the Unity repo's tools/sync-handoff.sh verify(): every file in
 * MANIFEST.json exists with the first 16 hex digits of its SHA-256, and the
 * folder holds nothing the manifest does not list. Returns a list of problems.
 */
export function verifyManifest(dir) {
  const mp = path.join(dir, 'MANIFEST.json');
  if (!fs.existsSync(mp)) return ['no MANIFEST.json'];
  const files = JSON.parse(fs.readFileSync(mp, 'utf8')).files ?? {};
  if (!Object.keys(files).length) return ['manifest lists no files'];
  const bad = [];
  for (const [rel, want] of Object.entries(files)) {
    const p = path.join(dir, rel);
    if (!fs.existsSync(p)) { bad.push(`missing: ${rel}`); continue; }
    const got = createHash('sha256').update(fs.readFileSync(p)).digest('hex').slice(0, 16);
    if (got !== want) bad.push(`hash mismatch: ${rel} (${got} != ${want})`);
  }
  for (const rel of walk(dir)) if (rel !== 'MANIFEST.json' && !(rel in files)) bad.push(`not in manifest: ${rel}`);
  return bad;
}

/**
 * Differences between two packages other than the manifest's status field.
 * A frozen package must equal the provisional one except for that field.
 */
export function packageDiff(a, b) {
  const diffs = [];
  const fa = walk(a).sort();
  const fb = walk(b).sort();
  for (const rel of new Set([...fa, ...fb])) {
    const pa = path.join(a, rel);
    const pb = path.join(b, rel);
    if (!fs.existsSync(pa) || !fs.existsSync(pb)) { diffs.push(`only in one package: ${rel}`); continue; }
    if (rel === 'MANIFEST.json') {
      const ma = JSON.parse(fs.readFileSync(pa, 'utf8'));
      const mb = JSON.parse(fs.readFileSync(pb, 'utf8'));
      const keys = new Set([...Object.keys(ma), ...Object.keys(mb)]);
      for (const k of keys) if (k !== 'status' && JSON.stringify(ma[k]) !== JSON.stringify(mb[k])) diffs.push(`MANIFEST.json field differs: ${k}`);
    } else if (!fs.readFileSync(pa).equals(fs.readFileSync(pb))) diffs.push(`content differs: ${rel}`);
  }
  return diffs;
}

/**
 * Runs the Unity repo's real tools/sync-handoff.sh --verify --frozen against a
 * package outside that repo. The script only checks <its own repo>/handoff, so
 * it is copied unchanged into a scratch root next to the package:
 * <scratch>/tools/sync-handoff.sh and <scratch>/handoff/. Returns
 * { ran: false, reason } if the Unity repo or bash/python3 is missing.
 */
export function unityVerifyFrozen(pkgDir, unityRepo, scratch) {
  const script = path.join(unityRepo, 'tools', 'sync-handoff.sh');
  if (!fs.existsSync(script)) return { ran: false, reason: `no ${script}` };
  fs.rmSync(scratch, { recursive: true, force: true });
  fs.mkdirSync(path.join(scratch, 'tools'), { recursive: true });
  fs.copyFileSync(script, path.join(scratch, 'tools', 'sync-handoff.sh'));
  fs.cpSync(pkgDir, path.join(scratch, 'handoff'), { recursive: true });
  try {
    const out = execFileSync('bash', [path.join(scratch, 'tools', 'sync-handoff.sh'), '--verify', '--frozen'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { ran: true, ok: true, output: out.trim() };
  } catch (err) {
    if (err.code === 'ENOENT') return { ran: false, reason: 'bash not found' };
    return { ran: true, ok: false, output: `${err.stdout ?? ''}${err.stderr ?? ''}`.trim() };
  }
}
