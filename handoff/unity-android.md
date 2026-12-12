# Unity 6 Android build: technical guide

How the Unity repo (`surf.run.unity`) is laid out and how each part of this
package lands in it. The release schedule, gates and store work are in
`android-release-plan.md`; ads and purchases in `economy.md`; the look in
`ART_DIRECTION.md` (all three are copied into this folder).

## 1. Repository
```
surf.run.unity/
  .gitattributes          LFS: *.png *.psd *.tga *.exr *.fbx *.wav *.ogg *.mp4; YAML merge for *.unity *.prefab *.asset
  .gitignore              Unity template (Library/, Temp/, Obj/, Build*/, Logs/, UserSettings/)
  tools/sync-handoff.*    copy web handoff/, verify MANIFEST.json hashes, fail on mismatch
  .github/workflows/      GameCI: tests on push, Android AAB nightly, on-device tests weekly
  Assets/SurfRun/
    Handoff/              this folder, verbatim; never edited by hand
    Sim/                  SurfRun.Sim.asmdef        (noEngineReferences: true)
    Data/                 SurfRun.Data.asmdef       JSON -> C# objects; editor importer -> ScriptableObjects
    Game/                 SurfRun.Game.asmdef       tick driver, run flow, save, progression, economy rules
    View/                 SurfRun.View.asmdef       wave, surfer, items, camera, effects, audio
    UI/                   SurfRun.UI.asmdef         UI Toolkit screens and HUD
    Services/             SurfRun.Services.asmdef   ads, IAP, analytics, cloud save, remote config adapters
    Tests/EditMode/       parity tests, economy tests
    Tests/PlayMode/       tick driver, input, smoke test of a full run
```
Dependencies point one way: `Sim` <- `Data` <- `Game` <- `View`/`UI`;
`Services` implements interfaces declared in `Game`. `Sim` and `Data` never
reference `UnityEngine`, so the parity tests run fast and identically
everywhere.

## 2. Code map (web to C#)
| Web (`sim/src/`) | C# (`SurfRun.Sim`) | Notes |
| --- | --- | --- |
| `Tuning` (`tuning.json`) | `sealed class Tuning` | All `double`; loaded from JSON, never edited at run time in release builds |
| `applyBoard`, `playerLevel`, `xpForLevel` | `Boards.Apply`, `Progress.PlayerLevel`, `Progress.XpForLevel` | |
| `Input`, `NO_INPUT` | `struct SimInput`, `SimInput.None` | |
| `quantize` | `SimInput.Quantize` | `Floor(x + 0.5)`, not `Math.Round`; -0 becomes 0 |
| `Item`, `Chunk`, `LevelData`, `Seg`, `Course` | same names | |
| `compileLevel` | `Course.Compile` | Stable `OrderBy(i => i.S)` |
| `rng` (mulberry32) | `Mulberry32` | `uint` arithmetic in `unchecked`; `Math.imul` is a 32-bit wrapping multiply |
| `buildEndless` | `Course.BuildEndless` | Same seed, same course; covered by `endless-*` replays |
| `itemTheta` | `Items.Theta` | |
| `SimState`, `createState`, `step` | `SimState` (class with `Clone()`), `Sim.Create`, `Sim.Step` | `Step` returns a new state, as on the web; reuse two buffers in the game loop to avoid garbage |
| `score`, `comboMult` | `Sim.Score`, `Sim.ComboMult` | |
| `Replay`, `Recorder`, `decodeFrames`, `runReplay`, `replayMatches` | same names | Pass rule in `sim-spec.md` section 10 |
| `Math.cos` | `SimMath.Cos` | Port of V8's fdlibm `ieee754::cos`; never `System.Math.Cos` or `Mathf` |

Enums (`Mode`, `WipeCause`, `SimEvent`) are C# enums with the lowercase JSON
names mapped explicitly in the importer.

## 3. Parity tests
- One `[TestCaseSource]` over `Handoff/replays/index.json`; each case loads
  the replay, builds the course (level id or `endless` + seed), runs it with
  the replay's own `tuning`, and asserts `ticks`, `coins`, `mode`, `cause`,
  `score` exactly and `s` within 1e-6.
- On failure, compare the 300-tick checkpoints and report the first tick and
  field that diverge.
- Run in Edit Mode on every push and on an ARM64 phone with IL2CPP (Test
  Runner "Run on device", or a GameCI job against a connected or cloud
  device) at least weekly and before every release.
- A user replay saved from the phone must also replay exactly in the web
  build (`web` replay import), which closes the loop in both directions.

## 4. Run loop
```csharp
// SurfRun.Game.RunDriver (MonoBehaviour), simplified
const int MaxTicksPerFrame = 5;
double acc;
SimState prev, cur;            // two buffers
void Update() {
  acc += Time.unscaledDeltaTime;            // pause sets a flag, not timeScale
  int n = 0;
  while (acc >= Dt && n++ < MaxTicksPerFrame) {
    var input = SimInput.Quantize(touch.Sample());
    recorder.Push(input);
    (prev, cur) = (cur, Sim.Step(cur, input, tuning, course));
    events.Dispatch(cur);                   // launch, land, wipe, finish, hits -> view, audio, haptics
    acc -= Dt;
  }
  if (n > MaxTicksPerFrame) acc = 0;        // drop time after a hitch, never skip ticks inside a step
  view.Render(prev, cur, acc / Dt);         // interpolate s, theta, airH only
}
```
`Dt = 1.0 / tuning.TickHz`, computed, not a literal. Application pause
(phone call, home button) pauses the run and shows the pause screen.

## 5. Touch input
| Sim input | Gesture (default) | Notes |
| --- | --- | --- |
| `carve` -1..1 | Vertical drag on the right two-thirds of the screen, relative to touch-down point | Sensitivity setting; dead zone 3% |
| `stall` | Hold a finger on the left third | |
| `spin` | Horizontal swipe while in the air | Sign only |
| `grab` 1..3 | Three buttons that appear only in the air | Lock unearned grabs (trick book) |

Left-handed mode mirrors the layout. Input System `EnhancedTouch`, sampled
once per tick. Haptics through Android `Vibrator` effects (light tick for
pickup, medium for landing, heavy for wipeout), off in settings.

## 6. Save schema (local JSON, mirrored to Unity Cloud Save)
```json
{
  "version": 1,
  "coins": 0, "shells": 0, "xp": 0,
  "best": { "sunset-cove": { "score": 0, "dist": 0, "done": false } },
  "boards": ["longboard"], "board": "longboard",
  "cosmetics": { "owned": [], "equipped": { "skin": null, "suit": null, "trail": null, "celebration": null } },
  "pass": { "season": 1, "xp": 0, "premium": false, "claimed": [] },
  "daily": { "streakDay": 0, "lastClaimUtc": null, "challengeSeed": null },
  "ads": { "rewardedToday": 0, "dayUtc": null, "lifetimeRuns": 0 },
  "settings": { "volume": 0.7, "music": 0.7, "sens": 1, "fps30": false, "flash": true, "shake": true, "haptics": true, "leftHanded": false, "tier": "auto" }
}
```
Field names follow the web `Save` in `web/src/main.ts` where they overlap.
Entitlements (`surfrun.club`, passes) are restored from Google Play on every
launch, not trusted from this file. Merge rule for cloud conflicts: take the
higher of each currency's lifetime earned, union of owned items.

## 7. Service interfaces (declared in `SurfRun.Game`)
```csharp
public interface IAds      { bool RewardedReady(string placement); Task<bool> ShowRewarded(string placement); }
public interface IStore    { Task Init(); bool Owns(string productId); Task<PurchaseResult> Buy(string productId); Task Restore(); }
public interface IAnalytics{ void Track(string name, IReadOnlyDictionary<string, object> data = null); }
public interface ICloudSave{ Task<string> Load(); Task Save(string json); }
public interface IRemoteConfig { T Get<T>(string key, T fallback); }
```
Editor and tests use fakes. Release adapters: AdMob mediation (or Unity
LevelPlay), Unity IAP, Firebase Analytics/Crashlytics/Remote Config, Unity
Cloud Save with Play Games Services sign-in. Initialise SDKs after the first
frame of the menu to protect start-up time and ANR rate. The consent form
(Google UMP) runs before any ad SDK initialises.

## 8. Android player settings
| Setting | Value |
| --- | --- |
| Scripting backend | IL2CPP |
| Target architectures | ARM64 (add ARMv7 only if device data needs it) |
| API compatibility | .NET Standard 2.1 |
| Minimum API level | 26 (Android 8); raise it once soft-launch device data shows who is left out |
| Target API level | Google Play's current requirement (set explicitly, never "automatic highest" without checking) |
| Graphics APIs | Vulkan, then OpenGL ES 3.2 fallback |
| Rendering | URP, one Renderer asset per tier (Low, Mid, High) |
| Frame rate | `Application.targetFrameRate = 60` (30 in battery mode); Adaptive Performance for thermal feedback |
| Orientation | Landscape left and right |
| Build | Android App Bundle; Play Asset Delivery: base + fast-follow packs per biome |
| Stripping | Managed stripping Medium with a `link.xml` for Newtonsoft and service SDKs |
| Keystore | Upload key outside the repo; CI reads it from encrypted secrets |
| Version | `versionCode` from CI build number; `bundleVersion` semantic |

## 9. CI matrix
| Job | Trigger | Steps |
| --- | --- | --- |
| verify | every push | sync-handoff check, Edit Mode tests (parity, economy) |
| playmode | every push to main | Play Mode tests |
| android | nightly, tags | IL2CPP AAB build, size report, upload to Play internal track on tags |
| device | weekly, before release | parity tests on an ARM64 device or Firebase Test Lab |

## 10. Definition of done for a feature
Rules come from the web repo (never re-tuned in Unity). Unity-only work
(view, UI, services, cosmetics) has an Edit Mode or Play Mode test where it
has logic, runs at 60 fps on the Low tier, respects the accessibility
settings, and fires the analytics events listed in `economy.md`.
