---
name: surfrun-cross-repo-change
description: Use when a Surf Run change in the web repo touches sim rules, tuning, tricks, boards or levels and must reach the Unity Android/iOS build, or when regenerating, freezing or syncing the handoff package. Also when cutting a web beta build.
---

# Surf Run: change once, ship everywhere

The web sim is the source of truth. The Unity build (`cssprod/surf_run_android`,
Android now, iOS planned) must replay recorded web runs bit for bit. So every
gameplay change flows **web -> handoff -> Unity**, never the other way.

## Steps for a gameplay change
1. Change the rule in `sim/` with a test, constants in `sim/data/tuning.json`
   (never inline), visuals in `web/`. Randomness only from the seeded RNG.
2. New level: add it to the `levels` tests so a bot finishes it and replays exactly.
3. `npm run check`. `sim/test/golden.test.ts` breaks on purpose.
4. If a rule changed, update `handoff/sim-spec.md` (hand-written), including
   the numbered tick order.
5. `npm run handoff` (add `-- --frozen` only after the tuning freeze), then
   `npm run check` again and commit the regenerated `handoff/`.
6. In the Unity repo: `tools/sync-handoff.sh ../surf.run.web`, port the
   rule to `Packages/com.surfrun.sim/Runtime/` (same names as `sim/src/index.ts`),
   then `dotnet test dotnet/SurfRun.sln`. The sync also regenerates
   `docs/assets.json` (CI fails if it is stale), and a placeholder colour
   change must be copied into `Assets/SurfRun/Game/ItemStyles.cs` (a test
   compares it with `asset-list.md`). Commit both repos and name the web
   commit in the Unity commit message.
   Before syncing, check this branch has every web commit the Unity handoff
   was built from (`git log` on both): a sync from a branch that lacks them
   drops files such as `handoff/vectors/`.

Both repos are cloned side by side in the cloud environment
(`/home/user/surf.run.web`, `/home/user/surf_run_android`), so step 6 can run
in the same session.

## Rules
- Never re-tune in Unity or edit the Unity repo's `handoff/` copy.
- Feel changes found in the tuning panel (`` ` ``) go back into `tuning.json`.
- Floating point: keep sim maths in `number` (doubles). No `Math.fround`, no
  platform-specific trig shortcuts. The C# side uses `FdLibm` to match V8's `cos`.
- The handoff stays PROVISIONAL until the beta rounds and tuning freeze are done.
  Store builds on Android and iOS refuse a PROVISIONAL package.

## Web beta build
`npm run check`, then deploy the production build; collect exports through
`web/src/track.ts` and run `node tools/beta-report.mjs exports/*.json` for the Phase 3 gate
numbers (`docs/beta-plan.md`).
