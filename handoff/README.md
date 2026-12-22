# Surf Run: web-to-Unity handoff package

Everything the Unity build needs to rebuild the game without re-discovering
anything. If a number or rule is not in this folder, it is lost.

**Status: see `MANIFEST.json`.** A package marked PROVISIONAL was built before
the Phase 3 tuning freeze: the formats, rules and tests are final, the numbers
and level layouts are not. After the freeze, run `npm run handoff -- --frozen`
in the web repo and replace this folder.

| Item | File | How Unity uses it |
| --- | --- | --- |
| Movement and rules spec | `sim-spec.md` | Source for the C# port: state, tick order, every formula |
| Tuning values | `data/tuning.json` | Load directly or import into a ScriptableObject |
| Boards, tricks, prices | `data/boards.json`, `data/tricks.json` | Same |
| Level chunks | `levels/<id>.json` | Editor script imports into level assets |
| Campaign order | `levels/campaign.json` | Campaign, bonus and Endless pool lists (launch Endless pool = the 5 campaign biomes) |
| Golden replays | `replays/*.json`, `replays/index.json` | Parity tests: the C# sim must reproduce each result |
| Test vectors | `vectors/cos.json`, `vectors/endless.json` | fdlibm `cos` and mulberry32 bit patterns; full Endless courses (segments and items) for seeds 1, 7 and 4294967295 with the default tuning; `vectors/fuzz.json`: 300 random rule scenarios (course, tuning, input, full end state, every event) |
| Beta findings | `beta-findings.md` | Art and polish priorities |
| Asset and audio list | `asset-list.md` | The art and audio contract |
| Economy design | `../docs/economy.md` in the web repo | Ads and purchase rules for Phase 6 |

`MANIFEST.json` lists every file with the first 16 hex digits of its SHA-256,
so two copies of the package can be compared.

## What does not carry over
The Three.js rendering, shaders, interface code, synthesised audio and
placeholder art. They are rebuilt in Unity. The web reference implementation of
the rules is `sim/src/index.ts` and `sim/src/replay.ts`; where this package and
that code disagree, the code and the golden replays win.

## Suggested order for Phase 5
1. Port `sim-spec.md` to plain C# (no MonoBehaviour), `double` throughout.
2. Write the JSON importers and load `data/` and `levels/`.
3. Run the golden replays in the Unity Test Framework. Start with
   `sunset-cove-idle` (no input), then `sunset-cove-clear`, then the rest.
   Each replay has checkpoints every 300 ticks to find the first tick that
   diverges.
4. Only then build the view.

## Keeping the two builds in step
Never re-tune by feel in Unity. Change `tuning.json` in the web repo, run
`npm run handoff`, and re-import. The web repo's own tests replay this folder's
golden files on every check, so the two cannot drift silently.
