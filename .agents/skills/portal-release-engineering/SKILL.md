---
name: portal-release-engineering
description: Prepare, validate, and publish Surf Run web builds for CrazyGames and other browser game portals with reproducible release checks.
---

# Portal Release Engineering

## Scope
Build configuration, hosting, browser compatibility, portal SDK, submission assets, metadata, QA, deployment, and release rollback readiness.

## Project-specific baseline
- Target repository: `cssprod/surf.run.web`.
- Active portal branch: `release/portal-ready`.
- Portal build command: `npm run build:portal`.
- Full portal check command: `npm run check:portal`.
- Keep GitHub Pages deployment configured to deploy from `release/portal-ready`; do not switch to the default branch.
- Never merge branches or change the original baseline without explicit instruction.

## Workflow
1. Inspect current branch, commit, workflows, Vite mode, environment flags, and portal adapter.
2. Run typecheck, tests, standard build, and portal build as relevant.
3. Inspect generated output and verify required assets, metadata, routes, and relative paths.
4. Test direct loading, refresh, browser back/forward, audio unlock, resize, focus, and offline/slow-network fallback.
5. Verify target portal SDK lifecycle and current official submission requirements.
6. Prepare concise submission metadata, screenshots, icons, and feature declarations from actual game behavior.
7. Confirm ads and monetization do not interrupt active gameplay.
8. Deploy only the requested branch and verify the live artifact after deployment.
9. Record version, commit, build command, test evidence, unresolved checks, and rollback path.

## Acceptance
Reproducible portal build; passing checks; correct branch deployment; no broken assets/routes; target portal requirements checked against current official docs; desktop and mobile smoke tests completed or clearly marked pending.
