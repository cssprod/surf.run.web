# Surf Run sim: C# reference port

A plain C# port of `handoff/sim-spec.md`, written from the handoff package
alone. It shows the package is enough to rebuild the game, and gives the Unity
build a sim that already passes every golden replay.

- `SurfRun.Sim/`: a Unity package (`com.surfrun.sim`).
  - `Runtime/`: the sim. No UnityEngine (`noEngineReferences`), `double`
    throughout, and a JSON reader with no dependencies. `Fdlibm.cs` is the
    bit-exact `cos` (see below).
  - `Tests/`: NUnit 3 tests that read only `handoff/`: every golden replay
    (each checkpoint compared exactly, then the final result), the `cos`
    vectors, mulberry32, quantize and rounding, the data loaders.
- `dotnet/`: SDK projects that build those same folders without Unity.

## Run the tests
```
npm run port        # = dotnet test port/csharp/dotnet/Tests/SurfRun.Sim.Tests.csproj
```
This needs the .NET 8 SDK (Ubuntu: `apt-get install -y dotnet-sdk-8.0`). The
tests look for the nearest `handoff/MANIFEST.json` above the test folder or the
working directory; set `SURFRUN_HANDOFF=/path/to/handoff` to test a different copy.

Run it after `npm run handoff`. If a C# test fails while `npm test` passes,
either the spec changed and the port has not caught up, or the port has a bug.
Fix the port, and the spec if it was unclear.

## In Unity
1. Package Manager, *Add package from disk*, pick `SurfRun.Sim/package.json`
   (or add `"com.surfrun.sim": "file:<path>/port/csharp/SurfRun.Sim"` to
   `Packages/manifest.json`). Unity 2021.3 or later (C# 9).
2. Add it to `"testables"` in `Packages/manifest.json`, then run the tests in
   the Test Runner (Edit Mode). Set `SURFRUN_HANDOFF` if the project is not
   inside this repo.
3. Load data with `GameData.Load(path => textAsset.text)`. The reader takes
   paths relative to the package root (`data/tuning.json`, `levels/<id>.json`),
   so TextAssets, StreamingAssets and Addressables all work.
4. Drive it with a fixed 60 Hz accumulator: `Replays.Quantize(input)`, then
   `sim.Step(state, input, tuning, course)`. Never call it from `Update` with a
   variable `dt`. The view reads the state and never writes it.

Keep IL2CPP and Burst fast-math away from `Runtime/`. Plain IL2CPP keeps IEEE
`double` semantics; fast-math would not.

## Why `Fdlibm.cs`
The tick formula calls `cos`. JavaScript's `Math.cos` (V8) is fdlibm, while
.NET's `Math.Cos` calls the platform library. On Linux it disagrees with V8 in
the last bit on about 3% of inputs, so every replay drifted from tick 300 on.
Phones use other libraries again. `Fdlibm.cs` is fdlibm's `cos`. The web sim
uses the same algorithm (`sim/src/fdlibm.ts`), so both builds give the same
bits on every browser and device. `handoff/data/cos-vectors.json` pins the
values.

## API in brief
| Web (`sim/src`) | C# |
| --- | --- |
| `compileLevel(d, t)` | `Simulation.CompileLevel(d, t)` |
| `buildEndless(levels, seed, t)` | `Simulation.BuildEndless(levels, seed, t)` |
| `createState(c, t)` / `step(...)` | `Simulation.CreateState(c, t)` / `new Simulation(tricks).Step(...)` |
| `itemTheta`, `score`, `comboMult`, `applyBoard`, `playerLevel` | same names on `Simulation` |
| `quantize`, `decodeFrames`, `runReplay`, `replayMatches`, `Recorder` | `Replays.Quantize`, `Replays.Decode`, `Replays.Run`, `Replays.Matches`, `Recorder` |
| `TRICKS` (module constant) | passed to `new Simulation(tricks)` |
| mode / cause strings | `Mode`, `WipeCause` enums; `Names.Of(...)` gives the replay strings |
