#!/usr/bin/env node
// Turns beta data exports (Settings > Export beta data) into the numbers the
// Phase 3 gate asks for, with PASS / FAIL against docs/beta-plan.md.
// Usage: node tools/beta-report.mjs exports/*.json
// For the findings block in handoff/beta-findings.md use tools/beta-findings.mjs.
import { analyse, consoleReport, loadFiles, readLevelInfo } from './beta-lib.mjs';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('usage: node tools/beta-report.mjs <export.json> [...]');
  process.exit(1);
}
const { exports, skipped } = loadFiles(files);
for (const s of skipped) console.error(`skipped ${s.reason}`);
console.log(consoleReport(analyse(exports), readLevelInfo(process.cwd())));
