#!/usr/bin/env node
// Builds the Phase 4 handoff package in handoff/ from the current sim, data
// and levels. Run: npm run handoff            (provisional package)
//                  npm run handoff -- --frozen (after the Phase 3 tuning freeze)
// Hand-written files (README.md, sim-spec.md, beta-findings.md) are left alone.
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const gen = await server.ssrLoadModule('/../tools/handoff-gen.ts');
  const summary = gen.build(process.cwd(), { frozen: process.argv.includes('--frozen') });
  console.log(summary);
} finally {
  await server.close();
}
