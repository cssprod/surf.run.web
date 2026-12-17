# Surf Run: web-to-Unity handoff package

> **SHELVED.** The Unity port is dropped; the web game is the product
> (`docs/ROADMAP.md`). This folder is kept because `sim/test/golden.test.ts`
> replays its golden files on every check, which guards the determinism that
> verified leaderboards depend on. Keep regenerating it with `npm run handoff`
> after rule, tuning or level changes. Nothing below is scheduled work.

Everything the Unity build needs to rebuild the game without re-discovering
anything. If a number or rule is not in this folder, it is lost.

**Status: see `MANIFEST.json`.** A package marked PROVISIONAL was built before
the play-test gates and the tuning freeze: the formats, rules and tests are
final, the numbers and level layouts are not. After the freeze, run
`npm run handoff -- --frozen` in the web repo and replace this folder.

| Item | File | How Unity uses it |
| --- | --- | --- |
| Rules spec | `sim-spec.md` | Source for the C# port: coordinates, state, tick order, every formula, Endless generator |
| Tuning values | `data/tuning.json` | Every gameplay number; load directly or import into a ScriptableObject |
| Boards, upgrades, tricks | `data/boards.json`, `data/upgrades.json`, `data/tricks.json` | Loadout (`applyLoadout`, spec section 12) and trick unlocks |
| Levels | `levels/<id>.json` (format 2, spec 4.1) | Editor script imports them into level assets |
| Campaign order, Endless pool | `levels/campaign.json` | Campaign, bonus, the Endless and Daily pool and how many of it are campaign biomes |
| Par scores | `levels/par.json` | Trophy star (spec 9.4) |
| Probe levels | `levels/probes/*.json` | Small levels used only by the rule-probe replays |
| Golden replays | `replays/*.json`, `replays/index.json` | Parity tests: the C# sim must reproduce each one exactly (spec 15) |
| Beta findings | `beta-findings.md` | Empty until a beta has run |
| Asset and audio list | `asset-list.md` | The art and audio contract |
| Economy design | `docs/economy.md` in the web repo | Coins, gems, shop, revive, Daily Challenge |

`MANIFEST.json` lists every file with the first 16 hex digits of its SHA-256,
so two copies of the package can be compared. The package contains no
timestamp: an unchanged game produces an identical package.

## What does not carry over
The Three.js view, shaders, interface code, synthesised audio and the input
layer. They are rebuilt in Unity. The meta-game (save, shop, missions, Daily
Challenge, leaderboards) is plain TypeScript in `meta/` of the web repo and
follows `docs/economy.md`; it reads only the `RunSummary` of a run (spec 9.5).
The web reference implementation of the rules is `sim/src/` (re-exported by
`sim/src/index.ts`); where this package and that code disagree, the code and
the golden replays win.

## Suggested order for Phase 5
1. Port `sim-spec.md` to plain C# (no MonoBehaviour), `double` throughout,
   following the porting notes of section 16. `lateral.ts` (section 6.4) is
   the one copy of the sideways arithmetic; the input layer and any bots use
   it too.
2. Write the JSON importers and load `data/` and `levels/`. Check the course
   hash of each level (spec 4.2) against the replays before anything else.
3. Run the golden replays in the Unity Test Framework. Start with the probes
   (`probe-closeout`, `probe-foam`, then the rest), then `sunset-cove-idle`,
   then `sunset-cove-clean`, then everything. Each replay has checkpoints
   every 300 ticks to find the first tick that diverges.
4. Only then build the view.

## Keeping the two builds in step
Never re-tune by feel in Unity. Change `tuning.json` in the web repo, run
`npm run handoff`, and re-import. The web repo's `sim/test/golden.test.ts`
replays this folder's golden files and compares its data and level files with
the repo's on every check, so the two cannot drift silently.
