// Frozen dry run (tools/handoff-dryrun.mjs as a test): a FROZEN package built
// into a temp folder differs from the provisional one only in MANIFEST status,
// passes the Unity repo's hash rule, and the real frozen build is refused while
// handoff/beta-findings.md is the template. Never writes to handoff/.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { build, frozenFindingsProblems } from '../../tools/handoff-gen';
// @ts-expect-error plain .mjs tool, no type declarations
import { packageDiff, unityVerifyFrozen, verifyManifest } from '../../tools/handoff-check.mjs';

const root = path.resolve(__dirname, '../..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'surfrun-frozen-test-'));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));
const manifestBefore = fs.readFileSync(path.join(root, 'handoff/MANIFEST.json'), 'utf8');
const prov = path.join(tmp, 'provisional');
const frozen = path.join(tmp, 'frozen');
const unity = path.resolve(root, '../surf_run_android');

describe('frozen handoff dry run', () => {
  it('builds both packages into a temp folder, leaving handoff/ alone', () => {
    build(root, { frozen: false, out: prov });
    const summary = build(root, { frozen: true, out: frozen, allowEmptyFindings: true });
    expect(JSON.parse(fs.readFileSync(path.join(frozen, 'MANIFEST.json'), 'utf8')).status).toBe('FROZEN');
    expect(fs.readFileSync(path.join(root, 'handoff/MANIFEST.json'), 'utf8')).toBe(manifestBefore);
    if (frozenFindingsProblems(root).length) expect(summary).toContain('WARNING: frozen with unfinished beta findings');
  });

  it('frozen differs from provisional only in the status field', () => {
    expect(packageDiff(prov, frozen)).toEqual([]);
    expect(verifyManifest(frozen)).toEqual([]);
    expect(verifyManifest(prov)).toEqual([]);
  });

  it('the committed provisional package equals a fresh provisional build', () => {
    expect(packageDiff(prov, path.join(root, 'handoff'))).toEqual([]);
  });

  it('refuses a real frozen build while beta-findings.md is the template', () => {
    const problems = frozenFindingsProblems(root);
    if (!problems.length) return; // findings filled in by people: nothing to refuse
    expect(problems.join(' ')).toMatch(/No beta has been run yet|generated beta-data block/);
    expect(() => build(root, { frozen: true, out: path.join(tmp, 'refused') })).toThrow(/refusing a FROZEN package/);
    expect(fs.existsSync(path.join(tmp, 'refused'))).toBe(false);
  });

  it.skipIf(!fs.existsSync(path.join(unity, 'tools/sync-handoff.sh')))('Unity sync-handoff.sh --verify --frozen accepts the frozen copy and rejects the provisional one', () => {
    const ok = unityVerifyFrozen(frozen, unity, path.join(tmp, 'u1'));
    expect(ok).toMatchObject({ ran: true, ok: true });
    const no = unityVerifyFrozen(prov, unity, path.join(tmp, 'u2'));
    expect(no).toMatchObject({ ran: true, ok: false });
    expect(no.output).toContain('not frozen');
  });
});
