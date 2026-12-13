#!/usr/bin/env node
// Builds the Phase 4 handoff package in handoff/ from the current sim, data
// and levels. Run: npm run handoff            (provisional package)
//                  npm run handoff -- --frozen (after the Phase 3 tuning freeze;
//                  refused while handoff/beta-findings.md is still the template)
//                  npm run handoff -- --out <dir>  (write elsewhere, e.g. a temp folder)
// Hand-written files (README.md, sim-spec.md, beta-findings.md) are left alone.
// The frozen dry run (a temp folder, never handoff/) is npm run handoff:dry-run.
import { createServer } from 'vite';

const args = process.argv.slice(2);
const i = args.indexOf('--out');
if (i >= 0 && !args[i + 1]) { console.error('--out needs a folder'); process.exit(1); }
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const gen = await server.ssrLoadModule('/../tools/handoff-gen.ts');
  const summary = gen.build(process.cwd(), { frozen: args.includes('--frozen'), out: i >= 0 ? args[i + 1] : undefined });
  console.log(summary);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await server.close();
}
