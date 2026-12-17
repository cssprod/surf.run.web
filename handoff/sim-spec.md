# Surf Run simulation spec

> **Status: describes the built sim (remodel, revision 2).** `sim/src/` in the
> web repo implements this document and the golden replays in `replays/` were
> recorded on it. Where the first draft was ambiguous, the text below states
> what the code does. Every number is a starting value that lives in
> `data/tuning.json`; nothing has been play-tested and the tuning is not
> frozen (see `MANIFEST.json`).

The rules of the game, written so they can be ported to C# line by line. The
reference implementation is `sim/src/` in the web repo (`types.ts`,
`lateral.ts`, `section.ts`, `hash.ts`, `course.ts`, `step.ts`, `items.ts`,
`tricks.ts`, `loadout.ts`, `summary.ts`, `replay.ts`, re-exported by
`index.ts`). Names in
`code style` are keys in `data/tuning.json` unless stated; the value in
brackets after a key is its starting value.

What the player is told, in full:
1. Steer left and right anywhere: the floor and both waves.
2. Hold the POWER pad to crouch: it carves hard, ducks you for a moment under anything that flies, and charges your jump. Swipe up to jump: the longer you crouched, the higher. Lift without swiping and you just stand up.
3. Ramps and lips throw you into the air: draw a circle with your steering thumb to spin (one circle 360, two 720; the way you draw it is the way you turn). A spin is always safe. Hold GRAB to grab.
4. Hit something hard and you wipe out, unless you carry a shield. Trip on something soft and the foam is on your tail; trip again and it gets you.
5. In a tube, go all the way round before the exit. The water inside is clear.

Told later, in the Trick Book, when the flips unlock at level 3: "In the air,
push your steering thumb up and hold for a front flip, down for a backflip.
Flips are the one trick you must finish before you land."

## 1. Ground rules
- The simulation is a pure function: `step(state, input, tuning, course)`
  returns the next state. No clock, no rendering, no engine physics, no DOM.
- It advances in fixed ticks of `dt = 1 / tickHz` seconds (`tickHz` 60). The
  view may render at any rate; it never changes the state.
- All numbers are 64-bit floats (`double`). Bit fields (`ev`, `gemMask`) are
  32-bit integers.
- **`step` calls no library maths function.** Only `+ - * /`, comparisons,
  `floor`, `abs`, `min`, `max` and the truncated remainder `%`. `PI` is the
  literal `3.141592653589793`. `sin` and `cos` appear only in `section.ts`
  (section 3.3), which the view and the tools use and `step` never calls.
- **One copy of the sideways arithmetic.** `lateral.ts` holds the
  arithmetic-only helpers `halfWidth`, `tubeK`, `tiltAt`, `slideP`,
  `lateralStep` and the three path helpers of section 6.4. `step`,
  `section.ts`, the level tools, the bots and the input layer all import them
  from there; nothing re-implements them.
- The only randomness is the seeded generator of section 11, used only to
  build Endless courses. Nothing in `step` is random.
- Every tuning value is a number (flags are 0 or 1), so the tuning panel can
  list them all. Speeds are absolute metres per second (they are no longer
  offsets from the wave speed).
- Input is quantized (section 2) before every step, in play and in replays.

## 2. Input (one per tick)
```ts
interface Input { steer: number; jump: boolean; crouch: boolean; revive: boolean; spin: number; flip: number; grab: boolean }
const NO_INPUT: Input = { steer: 0, jump: false, crouch: false, revive: false, spin: 0, flip: 0, grab: false };
```
| Field | Values | Meaning |
| --- | --- | --- |
| `steer` | -1 to 1 in steps of 0.05, + is right | Sideways steering, on the water and (weaker) in the air |
| `jump` | held flag | The sim detects the press. Riding and standing: hop (charged by the crouch just released, 6.2 and 6.6), or a perfect launch. In the air: only the late perfect (6.6) |
| `crouch` | held flag | Riding: hard carve while held, a duck for `duckTime` after the press, the jump charge, and no hop. In the air: nothing |
| `revive` | flag | Acts only on a wiped state (section 8.3). The game sets it for one tick after the player has paid |
| `spin` | -1, 0, 1 | In the air: spin while not 0 (section 9.1). -1 turns clockwise seen from above (label `Backside`), 1 counter-clockwise (`Frontside`). The rider rides regular-foot facing the toe rail, so a counter-clockwise turn leads with the chest: frontside |
| `flip` | -1, 0, 1 | In a big air: flip while not 0. 1 backflip, -1 front flip (section 9.1) |
| `grab` | held flag | In a big air: hold the equipped grab (section 9.1) |

`quantize(i)`: `steer = round(clamp(steer, -1, 1) * 20) / 20` (and -0 becomes
0); `spin` and `flip` become their sign (-1, 0 or 1; NaN is 0); the flags are
kept. Every touch, gesture, tilt, keyboard or assist detail lives in the input
layer of the web build and reaches the sim only as these seven values (the
web build turns finger circles into `spin`, a held push into `flip`, and
releases `crouch` on the tick it sends a jump).

## 3. Coordinates and the channel

### 3.1 Coordinates
- `s`: metres along the course. A level file is written in **authored
  metres**; the compiled course is in **world metres**:
  `world = authored * seg.ls`, where `ls` is `lengthScale` (3.5) in a level
  (Endless: section 11), and a chunk's speed is `waveSpeed * speedScale`
  (3.5). Both scale together, so every authored gap keeps its duration in
  seconds while the game runs at 35 to 70 m/s. This is the one place the
  brief's "lengths and wave speeds kept" is stretched: the numbers in the
  files are untouched, the world they are played in is 3.5 times larger.
- `x`: signed arc length across the water surface from the centre line, in
  **reference metres** (the channel at `refRadius` 4). Negative is the left
  wave. The rideable strip is `-W <= x <= W`.
- `h`: metres above the local water surface (0 = riding).

### 3.2 Cross-section (reference channel)
| Quantity | Formula | Value |
| --- | --- | --- |
| Floor half-width `a` | `floorHalf` | 5.5 m (floor 11 m wide, flat, uniform: there is no centre trough) |
| Wall radius `R` | `wallRadius` | 6.6 m, a circular arc tangent to the floor on each side |
| Lip | `lipAngleDeg` | 100 degrees of arc on each wall |
| Half-width `W` | `a + R * lipAngleDeg * PI / 180` | 17.0192 m (34 m lip to lip along the water) |
| Tube radius `Rt` | `W / PI` | 5.4174 m: the same 34 m strip rolled shut, lips stitched at the top |

Chunk `radius` (default `refRadius`) gives `scale = seg.radius / refRadius`.
The sim always works in reference metres; `scale` makes a narrow chunk
tighter by dividing these half-widths by it (`half / scale`), and only these:
`hitHalfWidth`, `pickHalfWidth`, `airPickHalfWidth`, `rampHalfWidth`,
`ventHalfWidth`, `sharkHalfWidth`, `nearMissWidth`. Not scaled:
`magnetRadius`, `sharkReach`, `sharkLeapReach`, `lipLandMargin`, every height.
`scale` steps at a chunk border in the sim, on purpose (one tick, no blend);
the view blends its drawn scale over `viewScaleBlend` (40 world m) centred on
the border with `viewScale(s, course)` in `section.ts`, so the lab, the game
and the port draw the same thing.

Derived each tick (arithmetic only, `lateral.ts`):
- Tube blend `k` for the segment's tube span `[close0, close1)` (world metres,
  -1 if none), with `L = tubeLead` (80):
  `k = 0` if no span or `s < close0 - L` or `s >= close1 + L`;
  `k = (s - (close0 - L)) / L` before the span; `k = 1` inside;
  `k = 1 - (s - close1) / L` after it. `compileLevel` guarantees the lead-in
  and lead-out lie inside the span's own segment (section 4.2), so `k` never
  jumps at a segment border.
- `inTube = close0 <= s < close1`.
- `noLaunch = inTube or (k > 0 and s < close0) or (s >= close1 and k > tubeLaunchMaxK)`
  (0.5): no lip, ramp or vent launch while a tube is forming or just behind
  its exit; launches return 40 m after the exit.
- Tilt (radians): `open = 0` for `|x| <= a`, else `sign(x) * (|x| - a) / R`;
  `tube = x / Rt`; `tilt = (1 - k) * open + k * tube`.
- Slide profile `slideP(t) = (4 / PI) * t - (4 / (PI * PI)) * t * |t|`: 0 on
  the floor, 1 at vertical, 0 again at the top of a tube, odd in `t`.
- Slide strength `slide = wallSlide * (1 - k * (1 - tubeSlideMul))` (7, 0.5):
  the wall pulls half as hard inside a tube, so a part-way steer still loops.
- Wall fraction `w = max(0, (|x| - a) / (W - a))` (0 floor, 1 lip).

### 3.3 Shape for drawing (`section.ts`, not used by `step`)
`crossSection(x, scale, k, t, out)` writes position `(px, py)`, normal and
tilt. The position is the **integral of the unit tangent** `(cos tilt, sin
tilt)` along `x`, so arc length is exact for every `k` and the normal is the
true normal. `tilt` is piecewise linear in `x`, so the integral is closed-form.
With `u = |x|`, `sg = sign(x)`, `c = k / Rt`, `c1 = (1 - k) / R + k / Rt`:
```
floor(u):  c == 0 ? (u, 0) : (sin(c * u) / c, (1 - cos(c * u)) / c)
u <= a:    (fx, fy) = floor(u);                    tl = c * u
u >  a:    (ax, ay) = floor(a); ta = c * a; tl = ta + c1 * (u - a)
           fx = ax + (sin(tl) - sin(ta)) / c1;     fy = ay + (cos(ta) - cos(tl)) / c1
out: px = sg * fx * scale; py = fy * scale; tilt = sg * tl; normal = (-sin(tilt), cos(tilt))
```
`tl` equals the `tilt` of section 3.2 (a test compares `tiltAt` and this on a
grid of `x` and `k`). At `k = 0` this is the open channel (lips 7.75 m high
and 24 m apart); at `k = 1` it is the closed circle of radius `Rt`; in
between the lips rise and curl over. Tests: lip-to-lip polyline length equals
`2 * W` within 0.1% for `k = 0, 0.25, 0.5, 0.75, 1`; the two lips meet at
`k = 1`; continuity at the floor seam.

## 4. Level data and the compiled course

### 4.1 Level file, format 2 (`levels/<id>.json`)
```ts
interface LevelData { format: 2; id: string; name: string; sky: string; water: string; dark?: boolean; chunks: Chunk[] }
interface Chunk { id: string; length: number; waveSpeed?: number; radius?: number;
  closeOut?: number[];   // [from, to] authored metres in the chunk: a tube over exactly these metres
  tubeLoops?: number;    // full loops required before the tube exit, default 0
  weight?: number;       // Endless pick weight, default 1, 0 = never
  items: Item[] }
interface Item { t: string; s: number;   // authored metres from the chunk start
  x: number;             // -1 = left lip, 0 = centre line, +1 = right lip
  air?: boolean;         // pickup that is only reachable in the air
  h?: number;            // display height in metres (view only)
  text?: string;         // prompt id
  push?: number; len?: number;  // gust, berg: m/s (+ = right) and authored metres
  leap?: boolean;        // jetski (shark): leaps at the rider. Default false
  gem?: number;          // pearl only: its bit, 0 to 5, unique in the level, written by the tool and never re-used
  add?: boolean }        // true = added by the remodel; absent = an item of the original level
```
Ids, names, order, chunk ids, `length`, `waveSpeed`, `radius`, `closeOut` and
`weight` are exactly those of the original files. The original files are kept
unchanged in `levels/legacy/`. Par scores are **not** in the level files: they
live in `levels/par.json` (`{ <levelId>: number }`, written by `tools/par.ts`).
`levels/index.ts` stays the registry (`CAMPAIGN`, `BONUS`, `ALL_LEVELS`) and
also exports `PAR`.

### 4.2 Compile
`compileLevel(d, t, par = 0)` lays the chunks end to end:
```ts
interface Seg { id: string; biome: number; s0: number; s1: number;      // world metres
  ls: number;             // world metres per authored metre in this segment
  speed: number;          // (waveSpeed ?? t.waveSpeed) * speedScale
  radius: number; scale: number; close0: number; close1: number; tubeLoops: number }
interface CItem { t: string; s: number; x: number;   // world metres, reference metres (x * W)
  air: boolean; h: number; text: string; push: number; len: number; leap: boolean;
  gem: number;            // pearl bit, else -1
  sub: boolean }          // a hazard inside a tube span: under the wave, never tested (section 7)
interface Biome { name: string; sky: string; water: string; dark: boolean }
interface Course { id: string; endless: boolean; length: number; segs: Seg[]; items: CItem[]; biomes: Biome[];
  speedStep: number;      // levelSpeedStep, or endlessSpeedStep
  capDist: number;        // Endless: distance where speedCap is reached; levels: 0
  par: number; coinsPlaced: number; gems: number; hash: string }
```
- `s`, `length`, `closeOut` and `len` are multiplied by the segment's `ls`;
  items are sorted by `s` (stable). `closeOut` counts only when it has two
  numbers.
- **Tube room.** A span needs `closeOut[0] * ls >= tubeLead` and
  `(length - closeOut[1]) * ls >= tubeLead`. `compileLevel` throws otherwise
  (the shipped chunks have 280 m and at least 140 m; the editor shows the
  error instead of saving).
- `sub = true` for every `rock`, `coral`, `kelp`, `ice`, `surfer`, `jetski`
  and `jelly` with `close0 <= s <= close1` in its own segment. The exit is
  included: a hazard exactly on `close1` is touched (6.9) on the same tick the
  exit grace is set (6.10), so the grace could not cover it.
- Defaults: chunk `waveSpeed` is the tuning key `waveSpeed` (12), `radius` is
  `refRadius`, gust `push` `gustPush` (6) and `len` `gustLen` (40 authored),
  berg `bergPush` (12) and `bergLen` (4 authored), sign + if absent.
- Format 1 input (an old editor level from `surfrun.custom`, items with `th`
  and no `x`): `x = m(th)` on the right side with the map of section 10.2,
  rounded to 3 decimals and clamped to `[0, 1]`; pushes by the formulas of
  rule 7 there with `side = 1` (the same formulas the migration uses, so an
  old level plays the same from the editor and from a shipped file), a
  missing `push` taking the tuning default (`gustPush`, `bergPush`);
  `tubeLoops` 0; pearls numbered 0, 1, ... in `s` order, and any pearl after
  the 30th gets `gem = -1`.
- Format 2: a pearl without `gem` gets `gem = -1` (it scores but sets no
  bit). A `gem` outside 0 to 29, or the same `gem` twice in a level, throws;
  so does a `closeOut` with `to <= from`.
- A level may hold at most 30 pearls with a bit (`gemMask` is 32-bit).
  Shipped levels hold exactly 6, with `gem` 0 to 5.
- `hash` = `fnv1a32` (section 11) of the string made of, for every segment,
  `id|round(s0*1000)|round(s1*1000)|round(close0*1000)|round(close1*1000)|tubeLoops;`
  and, for every item, `t|round(s*1000)|round(x*1000);`, written as 8 hex
  digits. Integers only, so every language prints the same string.

## 5. State
```ts
type Mode = 'ride' | 'air' | 'wiped' | 'done';
type Cause = '' | 'rock' | 'coral' | 'ice' | 'crash' | 'shark' | 'closeout' | 'foam';
type Launch = '' | 'hop' | 'lip' | 'ramp' | 'vent';

interface SimState {
  tick: number; mode: Mode; cause: Cause;
  ev: number;                    // EV bits set on this tick only
  hits: readonly number[];       // course.items indices that had an effect on this tick
  s: number; v: number; x: number; vx: number; h: number; vh: number;
  seg: number; nextItem: number; speedLevel: number;
  crouch: boolean; duckT: number; duckCd: number; jumpHeld: boolean; jumpBuf: number;
  charge: number;                // ticks crouch has been held riding, at most chargeTicksFull
  launch: Launch; launchTick: number; launchVy: number; perfect: boolean;
  lipSide: number;       // the lip a lip air left (-1 left, 1 right), else 0 (the lip drop, 6.4)
  lipArmed: boolean;     // the lip will launch (6.5); starts true
  spin: number; flip: number; spinDir: number; grabTicks: number;
  points: number; coins: number; gems: number; gemMask: number;
  combo: number; comboT: number; bestCombo: number;
  lastTrick: number; lastLabel: string; prevLabel: string;
  shield: number; foilT: number; magnetT: number; doubleT: number; nitroT: number; invulnT: number; foamT: number;
  pushV: number; pushEnd: number;
  tubeK: number; inTube: boolean; tubeTravel: number; tubeLoops: number; tubeOpen: boolean;
  tubeWarned: number;            // index of the last segment whose tube was announced, -1
  leapItem: number; leapTick: number; leapX1: number; leapAimed: boolean;   // armed leaping shark, -1 if none
  revives: number;
  // run counters, only ever rising
  nAirs: number; nTricks: number; nSpins: number; n720: number; nFlips: number; nGrabs: number; bestTrick: number;
  nLoops: number; bestTubeLoops: number; nTubes: number; nPerfect: number; nNear: number; nSmash: number;
  nDodge: number; nDuck: number; nStumble: number; nShield: number; nRamp: number; nLipL: number; nLipR: number;
  nearStreak: number; nearT: number; bestNear: number; nOver: number;          // 7.3 feats
  coinRun: number; coinT: number; nCoinRuns: number; nMilestone: number;
  airTicks: number; wallTicks: number; topSpeed: number;
}
const EV = { LAUNCH: 1, LAND: 2, WIPE: 4, FINISH: 8, PICKUP: 16, STUMBLE: 32, SHIELD: 64, REVIVE: 128,
  SPEEDUP: 256, TUBE_WARN: 512, TUBE_IN: 1024, LOOP: 2048, TUBE_OPEN: 4096, TUBE_OUT: 8192,
  PERFECT: 16384, NEAR: 32768, SMASH: 65536, LEAP: 131072, DODGE: 262144, BOOST: 524288,
  COMBO_BREAK: 1048576, PUSH: 2097152, SNAP: 4194304,
  OVER: 8388608, COIN_RUN: 16777216, MILESTONE: 33554432 };
```
`createState(course, t)`: everything 0, `''`, `false` or -1 (`leapItem`,
`tubeWarned`), except `mode = 'ride'`, `spinDir = 1`,
`shield = startShields` (0), `nitroT = course.endless ? headStartTime : 0`
(2: every Endless run opens on the rocket; levels never do), and the start
point: `s` = 0, or, when `startDist > 0` (0), the `s0` of the first segment
with `s0 >= startDist` (the last segment if there is none); `seg` that
segment; `nextItem` the first item with `item.s >= s`;
`speedLevel = floor(s / speedStepDist)`; `v = cruise(s)` (section 6.3);
`topSpeed = v`. A head start therefore begins at a chunk border, at the speed
that distance has earned, and the skipped metres count in the score.

## 6. Tick order
**Before anything:** if `prev.mode` is `done`, return `prev` (with `ev` 0 and
`hits` empty). If it is `wiped`: when `input.revive` and
`prev.revives < reviveMax` (1) apply the revive of section 8.3 and return;
otherwise return `prev` (with `ev` 0 and `hits` empty).

Otherwise copy the state, `tick += 1`, `ev = 0`, `hits = []`, `dt = 1 / tickHz`,
then run 6.1 to 6.11 in order. **Whenever a step sets `mode = 'wiped'`, the
tick ends there:** return the state at once; nothing later in the tick runs
(no advance, no items, no tube events, no finish).

### 6.1 Segment, tube blend, timers
1. While `s >= segs[seg].s1` and a next segment exists: `seg += 1`.
2. `scale`, `tubeK`, `inTube`, `noLaunch`, `slide` from section 3.2 with the
   current `s`.
3. `foilT`, `magnetT`, `doubleT`, `invulnT`, `foamT`, `duckT`, `duckCd` each fall by `dt`
   to a floor of 0. `nitroT` likewise; on the tick it reaches 0 from above,
   `invulnT = max(invulnT, nitroGrace)` (1).
4. `push = (s < pushEnd and tubeK == 0) ? pushV : 0`. Wind and bergs do not
   reach into a tube or its mouth.

### 6.2 Input edges
`steer = clamp(input.steer, -1, 1)`. If `input.jump` and not `prev.jumpHeld`:
`jumpBuf = jumpBufferTicks` (12); else `jumpBuf = max(0, jumpBuf - 1)`.
`pressed` = that rising edge. `jumpHeld = input.jump`.

Crouch and duck:
```
if input.crouch and not prev.crouch and mode == 'ride' and duckCd == 0: duckT = duckTime      // 0.8
if not input.crouch and prev.crouch: duckT = 0; duckCd = duckRearm                            // 0.3
crouch  = input.crouch
ducking = mode == 'ride' and crouch and duckT > 0
```
The hard carve lasts as long as crouch is held. The **duck** (low body) is a
timed move: it lasts `duckTime` from the press and needs a release of
`duckRearm` before the next. Holding crouch for a whole run, or landing with
it held, ducks nothing. A launch sets `duckT = 0`.

The jump charge (after the duck lines, before `crouch = input.crouch`):
```
if input.crouch and mode == 'ride':          charge = min(chargeTicksFull, charge + 1)    // 48
else if input.crouch or not prev.crouch:     charge = 0
```
So the charge counts the ticks crouch is held while riding and survives
exactly one tick after the release (the release tick), so that a jump on
that tick (6.6) uses it. Standing up without a jump drops it; a press one
tick later is a plain hop.

### 6.3 Forward speed
```
steps  = floor(s / speedStepDist)                         // speedStepDist 400
levels:  cruise = min(speedCap, segs[seg].speed + steps * course.speedStep)   // levelSpeedStep 1.5, speedCap 70
Endless: cruise = endlessCurve(s)
endlessCurve(s):                                          // the Endless speed table
    q = steps * speedStepDist
    points (0, endlessV0), (endlessD1, endlessV1), .., (endlessD4, endlessV4)
         = (0, 35), (1600, 50), (4000, 62), (7600, 72), (11200, 80)
    q >= endlessD4: endlessV4
    else, with (d0, v0) the last point at or below q and (d1, v1) the next:
         v0 + (v1 - v0) * (q - d0) / (d1 - d0)
```
Speed is flat inside each 400 m step, so the time between two distances at
cruise is an exact sum (`endlessSeconds(s0, s1)`, with its inverse
`endlessAhead(s0, sec)`, used by the generator of section 11). The table
reaches 50 m/s about 38 s into a run and its top, 80 m/s, about 3 min in.
If `steps > speedLevel`: `speedLevel = steps`, set `SPEEDUP`.
`target = cruise * (nitroT > 0 ? nitroMul : 1)` (1.5).
`v += (target - v) * min(1, speedRelax * dt)` (1.2). `topSpeed = max(topSpeed, v)`.
Speed is automatic, rises with distance (never with score), and is the same on
the water and in the air.

### 6.4 Sideways move (`lateralStep` in `lateral.ts`)
Riding:
```
vmax   = steerSpeed * (crouch ? crouchSpeedMul : 1)       // 15, 1.75
rate   = steerRate  * (crouch ? crouchRateMul  : 1)       // 11, 2
if steer * vx < 0: rate = rate * steerReverseMul          // 1.5: a steer against the board's motion bites harder
target = steer * vmax - slide * slideP(tilt) + push       // slide from section 3.2
```
In the air: `target = steer * airSteerSpeed` (10), `rate = airSteerRate` (6.5).
**The lip drop**: in a lip air (`lipSide != 0`, section 6.5), if
`-lipSide * target < lipDropSpeed` (7.5) then `target = -lipSide * lipDropSpeed`.
Then `vx += (target - vx) * min(1, rate * dt)`; in a lip air, if
`-lipSide * vx < lipDropSpeed` then `vx = -lipSide * lipDropSpeed`;
`dx = vx * dt`; `x += dx`.
If riding and `w > 0`: `wallTicks += 1`.

The lip drop is why nobody camps on a lip: a lip air always travels down the
face it left at `lipDropSpeed` or more, whatever the steer. Steering toward
the channel lands lower still; steering back at the lip does nothing. The
distance grows with the air time, so a bigger air lands lower: a plain lip air
(51 air moves) lands 6.375 m down the 11.52 m wall (55%), a perfect one 7.75 m
(67%), and a high-`pop` board further. `vx` is kept on landing, so the drop
flows into the next carve; the same lip throws again only after the climb back.

Consequences to keep when tuning: distance moved equals `steerSpeed` times
hold time (a 4-tick tap is 1 m; a quarter-second hold is 3.75 m, about two
hazard widths); holding into a wall still climbs at 8 m/s; letting go slides
you to the floor; a steer of about 0.47 holds a line at vertical in the open
and 0.23 in a tube.

Path helpers, all built on `lateralStep` and exported for the tools, the bots
and the input layer (they are not called by `step`):
- `holdSteer(x, k, t)`: the steer that cancels the slide at `x`
  (`slide * slideP(tilt) / steerSpeed`, rounded up to the next 0.05, with the
  sign of `x`). The input layer's hold-line assist uses it.
- `lipArcX(ticks, t)`: metres travelled down the face from the lip `ticks`
  after a lip launch with no steering (the lip drop: 1.5 m at 0.2 s, 3.0 at
  0.4 s, 4.5 at 0.6 s, 6.5 at 52 ticks). The level tools hang the lip air
  coins on it.
- `loopX(x0, dir, crouch, ticks, t)`: `x` after `ticks` of full steer `dir`
  inside a tube, starting at rest at `x0`, wrapped to `(-W, W]`.

### 6.5 Bounds
- Riding, `inTube`: `tubeTravel += dx`. If `x > W`: `x -= 2 * W`; if
  `x <= -W`: `x += 2 * W`. `n = floor(|tubeTravel| / (2 * W))`; while
  `tubeLoops < n`: `tubeLoops += 1`, `nLoops += 1`, `combo += 1` (section 9.2),
  `points += tubeLoopScore * comboMult(combo)` (500), set `LOOP`; if
  `tubeLoops >= segs[seg].tubeLoops` and not `tubeOpen`: `tubeOpen = true`,
  set `TUBE_OPEN`. `bestTubeLoops = max(bestTubeLoops, tubeLoops)`.
- Riding, not `inTube`, `|x| >= W`: let `side = sign(x)`.
  `x = side * W`. If not `noLaunch` and `vx * side >= lipMinSpeed` (4):
  `vx = -side * lipKick` (7.5), and
  - `lipArmed`: **lip launch**: `launch('lip', lipVy)` (13), then
    `lipSide = side`, `lipArmed = false`, `nLipR` or `nLipL` += 1;
  - not `lipArmed`: **a snap**: no air, set `SNAP` (the rider is turned back
    down the face).
  Otherwise `vx = 0` (you ride the crest; nobody launches by drifting, and
  never while a tube is forming).
- Riding, not `inTube`, `|x| < W`, not `lipArmed`, and
  `|x| - floorHalf <= lipRearmFrac * (W - floorHalf)` (0.3: the lower 30% of
  the face, or the floor): `lipArmed = true`. **The lip launches once per
  trip up the face**: after a lip air the rider must ride down into the lower
  part of the wave before either lip launches again (ramps and vents always
  launch). Together with the lip drop (6.4) this is what stops a rider from
  staying at the top doing tricks, and from finishing a level by holding one
  side.
- In the air: if `lipArmed` and `launch == 'hop'` and `tick - launchTick <= perfectEarlyTicks`
  (12) and `|x| >= W` and `vx * sign(x) >= lipMinSpeed` and not `noLaunch`:
  the hop becomes a perfect lip launch (`x = side * W`, `vx = -side * lipKick`,
  `launch('lip', lipVy)` with `perfect` forced, then `lipSide = side`,
  `lipArmed = false`). Then
  clamp `x` to `[-W, W]`.

`launch(kind, vy)`: `mode = 'air'`, `launch = kind`, `launchTick = tick`,
`launchVy = vy`, `lipSide = 0`, `vh = vy`, `spin = flip = 0`, `grabTicks = 0`, `duckT = 0`,
`nAirs += 1`, set `LAUNCH`. For `lip`, `ramp` and `vent`: if `jumpBuf > 0` (or
forced): `perfect = true`, `vh = vy * perfectMul` (1.2), `points +=
perfectBonus * comboMult(combo)` (50), refresh the combo timer, `nPerfect += 1`,
`jumpBuf = 0`, set `PERFECT`; else `perfect = false`. For `hop`:
`perfect = false`, `h` keeps its value (0).

### 6.6 Vertical
Riding (and still riding after 6.5): if `jumpBuf > 0` and not `inTube` and not
`crouch`: `jumpBuf = 0`,
`vy = jumpVy * (1 + (chargeJumpMul - 1) * charge / chargeTicksFull)` (11, 1.1, 48),
`charge = 0`, `launch('hop', vy)`. No hops inside a tube
and none while crouching (the buffer keeps running, so standing up within
0.2 s still hops; a ramp or lip reached while crouched with the buffer set is
still a perfect launch). A jump pressed while crouched therefore hops on the
release tick with the full charge it has counted. The charge only changes
the hop: lip, ramp and vent launches (and a hop turned into one) ignore it.

In the air (including the tick of a launch):
1. Late perfect: if `pressed` and `launch` is `lip`, `ramp` or `vent` and not
   `perfect` and `tick - launchTick <= perfectLateTicks` (6) and
   `tick > launchTick`: `perfect = true`, `vh += (perfectMul - 1) * launchVy`,
   bonus and counters as in `launch`.
2. `vh -= gravity * dt` (30); `h += vh * dt`; `airTicks += 1`.
3. Tricks (section 9.1).
4. If `h <= 0`: land (section 9.1). A bad landing with the foam already
   chasing wipes the rider out, and the tick ends there.

Air times at the starting values: hop 0.73 s (apex 1.925 m on the 60 Hz rule);
fully charged hop (vy 12.1) 0.8 s, apex 2.34 m: over a surfer (2.0) with good
timing, never over a buoy (2.4) or out of a leaping shark's band (2.6) on a
`pop` 1.0 board (the Fish, Gun and Trickster raise every hop with `pop`; the
Trickster's plain hop already peaks at 2.79 m); lip 0.87 s; ramp
1.0 s (3.75 m); vent 1.13 s; perfect ramp 1.2 s (5.4 m); perfect vent 1.36 s.
A late perfect adds the same speed a little later, so slightly less height.

### 6.7 Advance
`s += v * dt`. If riding, not `inTube` and `combo > 0`: `comboT -= dt`; at
`comboT <= 0`: `combo = 0`, `comboT = 0`, set `COMBO_BREAK`.

### 6.8 Arm a leaping shark
If `leapItem == -1`: scan items `i = nextItem, nextItem + 1, ...` while
`i < items.length` and `items[i].s - s <= v * sharkLeapLead` (1.0 s). For the
first `jetski` with `leap` and not `sub`: `leapItem = i`, `leapTick = tick`,
`leapAimed = |x| <= a + sharkLeapReach` (9, so 14.5 m of the 17 m half-width),
`leapX1 = clamp(x, -(a + sharkLeapReach), a + sharkLeapReach)`, set `LEAP`.
Stop the scan there. The shark is now aimed at where the rider was, on the
floor or on a wall.

### 6.9 Items
While `nextItem < items.length` and `items[nextItem].s <= s`: `touch(item)`
(section 7); if it had an effect push its index on `hits`; `nextItem += 1`.
A wipeout inside `touch` ends the tick, as everywhere, after those two steps:
the item that wiped the rider is in `hits` and `nextItem` has moved past it,
so a revive does not meet it again.

### 6.10 Tube events (using `s` before and after 6.7 on this tick)
- Warn: let `j` be the first segment index, from `seg` upward while
  `segs[j].s0 <= s + v * tubeWarn` (3 s), that has a span with `close0 > s`.
  If there is one, `close0 - s <= v * tubeWarn` and `tubeWarned != j`:
  `tubeWarned = j`, set `TUBE_WARN`. One warning per tube, whatever the speed
  does afterwards.
- Enter (`s` crossed `close0`): `tubeTravel = 0`, `tubeLoops = 0`,
  `tubeOpen = (segs[seg].tubeLoops == 0)`, `nTubes += 1`, set `TUBE_IN`.
- Rocket: on every tick with `inTube`, riding or in the air, if `nitroT > 0`
  and not `tubeOpen`: `tubeOpen = true`, set `TUBE_OPEN`. `inTube` is the
  value of 6.1 (from `s` at the start of the tick), so on the entry tick the
  rocket opens the tube one tick later, and on the exit tick it is checked
  before the exit. The three tests use the segment of 6.1.
- Exit (`s` crossed `close1`): set `TUBE_OUT`. If not `tubeOpen`: the
  **close-out** (section 8.1). If the rider is still up:
  `tubeOpen = true`, `invulnT = max(invulnT, tubeExitGrace)` (1.2). The rider
  keeps `x`; the top of the tube unrolls into the two lips; the rider blinks
  for the grace time like after any other save.
- In the air inside a tube nothing wraps and no travel is counted.

### 6.11 Finish
If `s >= course.length` and the mode is `ride` or `air`: `mode = 'done'`,
`points += finishBonus` (500), set `FINISH`.

### 6.12 Double score
With `p0` the `points` of the state the tick started from: if `doubleT > 0`
and `points > p0`, then `points += points - p0`. Ticks that ended earlier (a
wipeout or a soft hit that returned) are not doubled. Coins and distance are
not points, so 2x doubles tricks, loops, feats, smashes, pearls and bonuses.

## 7. Items
All tests are made on the tick the rider passes the item. An item with `sub`
does nothing at all (the wave has rolled over it; the view draws it as a dark
shape outside the tube wall). `ix = itemX(item, tick, t)` (section 7.2).
`d = |x - ix|`; inside a tube, if `d > W` then `d = 2 * W - d`. A scaled
half-width `q` is tested as `d <= q / scale`.
`top = h + (ducking ? crouchHeight : standHeight)` (1.0, 1.8), with
`ducking = mode == 'ride' and crouch and duckT > 0` read when the item is
touched, not from 6.2: a launch earlier in the same tick has already set
`mode = 'air'` and `duckT = 0`, so an item touched on a launch tick sees a
standing rider (the only tick where the two differ).
`immune = invulnT > 0 or nitroT > 0`.

"Had an effect" (for `hits`): a pick, a smash, a hit that was applied (a
stumble, a popped shield or a wipeout), a near miss, a dodge, a push, a
launch, and every `bolt`. A hazard that does nothing because the rider is
immune (blinking or on the rocket's *pass* list) is not in `hits`.

Pick test for every pickup: `magnetT > 0 and d <= magnetRadius` (8, any
height), or, for a normal pickup, `d <= pickHalfWidth` (1.4) and `h <= pickMaxH`
(1.6); for an `air` pickup, `d <= airPickHalfWidth` (1.8) and `h >= airPickMinH`
(0.8). A pick sets `PICKUP`.

"On the water" means `foilT == 0` and `h <` the item's height. While
`foilT > 0` the rider hovers over everything that floats. While `nitroT > 0`
the rider is immune; an item whose **Rocket** column says *smash* that would
have hit is smashed instead: `points += smashScore * comboMult(combo)` (50),
refresh the combo timer, `nSmash += 1`, set `SMASH`. *Pass* means nothing
happens.

| id (graphic) | Rule | Rocket |
| --- | --- | --- |
| `dollar` (gold coin) | pick: `coins += 1` | |
| `pearl` (blue gem) | pick: `gems += 1`, `gemMask` bit `item.gem` set (if 0 or more), `points += gemScore` (100, not multiplied) | |
| `wax` (code-built) | pick: if `shield < shieldMax` (1) then `shield += 1`, else `points += waxFullScore` (100) | |
| `foil` (code-built) | pick: `foilT = foilTime` (6): hover | |
| `magnet` | pick: `magnetT = magnetTime` (8) | |
| `double` (2x badge) | pick: `doubleT = doubleTime` (10): double score (6.12). Placed by the Endless generator only | |
| `nitro` (rocket board) | pick: `nitroT = nitroTime` (3), set `BOOST` | |
| `rock` | `d <= hitHalfWidth` (1.0) on the water, height `rockHeight` (1.2): hard hit `rock`. A hop clears it | smash |
| `coral` (buoy) | same, height `coralHeight` (2.4): hard hit `coral`. Go round, or clear it from a ramp or lip | smash |
| `kelp` (crate) | same, height `kelpHeight` (1.2): **soft hit** | smash |
| `ice` (code-built) | moves (7.2); height `iceHeight` (1.6): hard hit `ice` | smash |
| `surfer` (code-built rival) | moves; height `surferHeight` (2.0): hard hit `crash` | pass |
| `jetski` (shark fin) | moves. Without `leap`: on the water, height `finHeight` (1.4): hard hit `shark`. With `leap`: see 7.1 | pass |
| `jelly` (code-built) | hovers from `jellyLow` (1.2) to `jellyHigh` (3.2): if `d <= hitHalfWidth` and `top > jellyLow` and `h < jellyHigh`: soft hit. Foil does not help. Duck or go round | pass |
| `gust`, `berg` | always: `pushV = item.push`, `pushEnd = item.s + item.len`, set `PUSH` | |
| `bolt` | always an effect, at any `x` (no sideways width test); if riding with `w >= boltMinWall` (0.5): `nitroT = max(nitroT, boltTime)` (1.5), `points += boltScore * comboMult(combo)` (100), refresh the combo timer, set `BOOST` ("ride high") | |
| `ramp` (new, code-built) | riding, not `noLaunch`, `d <= rampHalfWidth` (1.8): `launch('ramp', rampVy)` (15), `nRamp += 1`. In the air with `launch == 'hop'` and `tick - launchTick <= perfectEarlyTicks` and not `noLaunch` and `d <= rampHalfWidth`: the same launch with `perfect` forced | |
| `vent` | as `ramp` with `ventHalfWidth` (1.8) and `ventVy` (17); a vent is not counted in `nRamp` | |
| `prompt` | no rule | |

Near miss: passing a `rock`, `coral`, `ice`, `surfer` or non-leaping `jetski`
on the water without a hit, with `d <= nearMissWidth / scale` (2.0), not
`immune`: a close call (7.3), set `NEAR`. Hopping right over one of them (in
the air from a hop, `d <= hitHalfWidth / scale`, not `immune`) is a close
call too: `nOver += 1`, set `OVER`; the touch counts as a hit.

### 7.3 Feats

- Close call: `nearStreak = nearT > 0 ? nearStreak + 1 : 1`,
  `nearT = nearStreakTime` (3 s), `bestNear = max(bestNear, nearStreak)`,
  `points += nearMissScore * min(nearStreak, nearStreakMax) * comboMult(combo)`
  (50, at most 5x), refresh the combo timer, `nNear += 1`.
- Coin run: each `dollar` picked sets `coinRun = coinT > 0 ? coinRun + 1 : 1`
  and `coinT = coinRunGap` (0.8 s). When `coinRun % coinRunEvery == 0` (10):
  `points += coinRunScore * comboMult(combo)` (100), `nCoinRuns += 1`, set
  `COIN_RUN`.
- In 6.7, after `s` moves: `nearT` and `coinT` count down by `dt`; reaching 0
  sets that streak to 0. While riding or in the air,
  `m = floor(s / distMilestone)` (500 m); when `m > nMilestone`:
  `nMilestone = m`, `points += distMilestoneScore` (250), set `MILESTONE`.

Launch speeds (`jumpVy`, `lipVy`, `rampVy`, `ventVy`) are multiplied by the
board's `pop` in `applyLoadout`, not in `step`.

### 7.1 Leaping shark
A `jetski` with `leap` is harmless as a fin. It is armed in 6.8, one second
before the rider reaches it, and lands on `leapX1`. When the rider passes it
(`touch`), with `leapItem` equal to its index:
```
inWidth = |x - leapX1| <= sharkHalfWidth / scale                    // 1.3
inZone  = inWidth and top > sharkBelly and h < sharkTop             // 1.4, 2.6
if inZone and not immune:          hard hit 'shark'
else if leapAimed and not immune:  DODGE: points += sharkDodgeScore * comboMult(combo + 1)   // 100
                                   combo += 1; comboT = comboTime; nDodge += 1; set DODGE
                                   if inWidth and ducking: nDuck += 1
else:                              nothing (no points, no event)
leapItem = -1
```
So a dodge is only paid to a rider the shark was really aimed at and who was
not protected: move away, or press CROUCH as it comes and let it sail over. A
rider beyond its reach (the top 2.5 m under a lip) is not attacked and earns
nothing. Standing still, or hopping into it (a hop peaks at 1.925 m, inside the
shark's band), is a hit. Because a duck lasts 0.8 s and the warning comes
1.0 s ahead, a counted duck always began after the `LEAP` event. If the shark
was never armed (rider revived on top of it) it does nothing. The view draws
the leap from the fin's position at `leapTick` to `leapX1`, head-high as the
rider arrives.

### 7.2 Moving items
`itemX(item, tick, t)` with `time = tick / tickHz`,
`tri(ph) = 4 * |ph - floor(ph + 0.5)| - 1`:
- `ice`: `side = item.x < 0 ? -1 : 1`;
  `d = ((|item.x| - iceDrift * time) % W + W) % W` (3.4 m/s);
  `x = side * d`. It slides down its wall to the centre and starts again.
- `jetski`: `ph = time / sharkPeriod + item.s * moverPhasePerM` (4 s, 0.0037);
  `x = clamp(item.x + sharkAmp * tri(ph), -(a + sharkReach), a + sharkReach)` (4.5, 2).
- `surfer`: same form with `surferPeriod` (7) and `surferAmp` (6), clamped to
  `[-(W - 1), W - 1]`.
- everything else: `item.x`.
This is the only item position function; `touch`, the bots and the view use it.

## 8. Hits, the foam and the revive

### 8.1 Hard hit (`rock`, `coral`, `ice`, `crash`, `shark`, `foam`)
```
if immune: nothing
else if shield > 0: shield -= 1; invulnT = hitGrace (1.2); combo = 0; comboT = 0; nShield += 1; set SHIELD
else: mode = 'wiped'; cause = <cause>; set WIPE          // the tick ends here
```
One hit is a wipeout unless a shield bubble is carried. There are no hearts.

**Close-out** (the tube exit of 6.10 with `tubeOpen` false) is its own rule:
```
if shield > 0: shield -= 1; invulnT = hitGrace; combo = 0; comboT = 0; nShield += 1; set SHIELD
else: mode = 'wiped'; cause = 'closeout'; set WIPE
```
`invulnT` does **not** protect from a close-out (blinking after a stumble is
not a pass). The rocket does, because it opens the tube (6.10), on the water
or in the air. A shield absorbs it.

### 8.2 Soft hit (crate, jellyfish, an unfinished flip) and the foam
```
if immune: nothing
else if foamT > 0: hard hit with cause 'foam'
else: combo = 0; comboT = 0; v *= stumbleSpeedMul (0.75); foamT = foamChase (6);
      invulnT = stumbleGrace (0.6); nStumble += 1; set STUMBLE
```
The foam ball is no longer a lead to manage and there is no stall. It is the
second chance: after a stumble it chases for six seconds, and a second stumble
in that time is a wipeout.

### 8.3 Revive
On a wiped state with `input.revive` and `revives < reviveMax`: `tick += 1`,
`mode = 'ride'`, `cause = ''`, `h = vh = vx = 0`,
`x = clamp(x, -a, a)`, `v = cruise * reviveSpeedMul` (0.8),
`invulnT = reviveGrace` (2.5), `foamT = 0`, `duckT = 0`, `launch = ''`,
`lipSide = 0`, `lipArmed = true`, `spin = flip = 0`, `grabTicks = 0` (a wipeout in the air
leaves no air behind), `combo = 0`,
`comboT = 0`, `tubeOpen = true`, `leapItem = -1`, `revives += 1`,
`ev = REVIVE`, `hits = []`. Exactly these fields: everything else (`s`,
`seg`, `nextItem`, `crouch`, `jumpBuf`, `shield`, the other timers, the
counters) keeps its value, and none of 6.1 to 6.11 runs on that tick. The flag is part of the recorded input, so a revived run
replays exactly. Paying for it is the game's business, never the sim's.

## 9. Tricks, combo, score

### 9.1 Air tricks
`TRICKS` is `data/tricks.json`: `xpPerLevel`, `spin {name, score, level}`,
`flip {...}`, `grabs [{name, mult, level}]`. A trick is usable when its
`level <= trickLevel` (99 in the file; the game passes the player level).
`grabIndex` (1) is the 1-based grab the player has equipped.
`tol = landToleranceDeg` (45, already multiplied by the board's `land`).

Each air tick, with `S = input.spin`, `F = input.flip`, `G = input.grab`
(after `quantize`, each -1, 0 or 1 / a flag). The spin needs
`spin.level <= trickLevel`, the backflip (`F = 1`) `flip.level`, the front
flip (`F = -1`) `front.level`. A locked flip falls through to the spin
branch; a locked grab does nothing.
- `launch == 'hop'`: if `S != 0`: `spin += S * spinRateDeg * dt` (600). Nothing else.
- big air (`lip`, `ramp`, `vent`):
  - `F != 0` and that flip is usable: **the flip.** `flip > 0` is a backflip,
    `flip < 0` a front flip. Let `m = |flip|`, `dir = F` if `m == 0`, else the
    sign of `flip`.
    - `F != dir` (pushed the other way mid-flip): `flip += F * flipRateDeg * dt`
      (640): it turns back.
    - else, with `whole = 360 * floor(m / 360)`: if `m == whole` and `m > 0` (a
      flip is done and the command is still held) the next flip **starts only
      if it fits**: `need = (360 - tol) / flipRateDeg`,
      `h + vh * need - 0.5 * gravity * need * need >= 0`; if it does not fit
      the flip stays where it is (and counts as not rotating this tick).
      Otherwise `m += flipRateDeg * dt`; if `m >= whole + 360` then
      `m = whole + 360` exactly; `flip = dir * m`.
    The first flip has no guard: started too late it lands short (8.2).
  - else `S != 0` and the spin is usable: **the spin, with its guard.** Let
    `m = |spin|`, `whole = 360 * floor(m / 360)`.
    - If `m == whole` (at rest on a whole turn, which includes 0): if
      `m == 0` (at the first spinning tick, and again whenever a released spin
      has unwound to 0) set `spinDir = S`; then
      `need = (360 - tol) / spinRateDeg` and the next turn **starts only if it
      fits**: `h + vh * need - 0.5 * gravity * need * need >= 0`. If it does
      not fit, the spin stays where it is.
    - If a turn is under way or has just been allowed:
      `m += spinRateDeg * dt`; if `m >= whole + 360` then `m = whole + 360`
      exactly (the turn is done; the next tick asks the guard again).
      `spin = spinDir * m`. (A command of the other sign during the air keeps
      turning the way the spin began.)
  - then, independently: `G` and the equipped grab is usable: `grabTicks += 1`
    (a grab can be held through a spin or a flip).
  - an axis that is not being rotated this tick squares up: it moves toward
    `360 * round(angle / 360)` by at most `squareRateDeg * dt` (500, never
    less than `spinRateDeg`) and stops exactly on it. Less than half a turn
    unwinds, more completes.

So holding the spin command from launch to landing is safe: the board does as many whole
turns as fit and then holds the pose. Letting go of a spin is safe too: a turn
that was allowed to start can always be finished or unwound in the air that
is left, to within `tol`. A flip is the risky one: the first has no guard, so
it must be started early enough; holding the command after it is safe (a
second flip starts only if it fits).

Landing (`h <= 0`): `h = 0`, `vh = 0`, `mode = 'ride'`,
`x = clamp(x, -(W - lipLandMargin), W - lipLandMargin)` (1.5), set `LAND`.
- Hop: no score, no combo, never a stumble; `lastTrick` and `lastLabel` keep
  their values. A hop spin is for show.
- Big air, with `offUpright(d) = min(|d| % 360, 360 - |d| % 360)`:
  - `offUpright(flip) > tol`: an unfinished flip (either way): `lastTrick = 0`,
    `lastLabel = ''`, then the air state is cleared (last bullet) and only
    then the soft hit (8.2) is applied, so a foam wipe ends the tick with the
    air state already cleared. **A spin never causes a stumble.**
  - else `turns = floor((|spin| + tol) / 360)`, `flips = round(|flip| / 360)`,
    `fl = flip < 0 ? front : flip` (the trick of `tricks.json`),
    `grabbed = grabTicks >= grabMinTicks` (10);
    `pts = turns * spin.score + flips * fl.score + (grabbed ? grabTicks * dt * grabScorePerSec * grab.mult : 0)` (200, 300, 300 per second).
    The game shows the trick in progress during the air with the same words
    (`airName`, view only: a started spin counts as 180, then whole halves).
    Label parts joined with `" + "`: `"Frontside <turns*360>"` when `spin > 0`
    or `"Backside <turns*360>"`, `fl.name` (`"Backflip"`, `"Front Flip"`) or
    `"<n>x <fl.name>"`, the grab name. If `pts > 0`: when
    `max(offUpright(spin), offUpright(flip)) <= cleanLandDeg` (12) add
    `cleanBonus` (100) and prefix `"Clean "`;
    when the label equals `prevLabel` multiply by `staleMul` (0.5);
    `combo += 1`, `comboT = comboTime`, `bestCombo = max(bestCombo, combo)`; `pts *= comboMult(combo)`;
    `points += pts`; counters (`nTricks`, `nSpins += turns`,
    `n720 += 1` if `turns >= 2`, `nFlips += flips`, `nGrabs`, `bestTrick`);
    `prevLabel = label`. In both cases (also when `pts` is 0)
    `lastTrick = pts`, `lastLabel = label`.
- Every landing, hops included: `spin = flip = 0`, `grabTicks = 0`, `launch = ''`, `lipSide = 0`.
  `nFlips` counts flips of both directions.

What fits at the starting values (a turn takes 44 ticks, 0.733 s; a second
turn needs another `(360 - tol) / 500` s to start):
- Longboard and any board with `pop` 1.0: every big air fits one clean 360
  (lip 0.87 s, ramp 1.0 s, perfect ramp 1.2 s), with the rest of the air for
  a grab. A flip (0.72 s) fits every big air.
- A second turn is admitted only when the guard sees it fits, so the result
  depends on the board's `pop` and `land` and on how the air began. Measured
  on the built sim with the spin command held from the launch (a plain air starts the spin
  after the late-perfect window, a perfect air from the launch tick; "hop onto
  it" is the forced perfect of a hop that reaches the launcher, which starts
  the air higher):

  | Board | ramp | perfect ramp | vent | perfect vent | hop onto a vent |
  | --- | --- | --- | --- | --- | --- |
  | Longboard, Shortboard (`pop` 1.0) | clean 360 | clean 360 | clean 360 | clean 360 | rough 720 |
  | Twin Fin (0.95) | clean 360 | clean 360 | clean 360 | clean 360 | clean 360 |
  | Fish (1.1) | clean 360 | clean 360 | clean 360 | clean 720 | clean 720 |
  | Big-Wave Gun (1.05) | clean 360 | clean 360 | clean 360 | rough 720 | clean 720 |
  | Trickster (1.2) | clean 360 | clean 720 (rough with a late press) | clean 360 | clean 720 | clean 720 |

  So the Longboard gets a 720 only from a hop onto a vent, the Fish is the
  first board with a clean 720 from a perfect vent, and the Trickster lands
  720s from perfect ramps.
- The level linter checks ramps for `pop` 0.95 to 1.2 (section 10.4).

### 9.2 Combo
`comboMult(n) = n <= 0 ? 1 : min(comboMax, 1 + comboStep * (n - 1))` (5, 0.5).
A landed trick, a tube loop and a shark dodge add a step and set
`comboT = comboTime` (5); every step also sets `bestCombo = max(bestCombo, combo)`. "Refresh the combo timer" (perfect launch, near miss,
smash, bolt) means: if `combo > 0` then `comboT = comboTime`. The timer runs
only while riding outside a tube (6.7). A stumble or a popped shield resets it.

### 9.3 Score
`score(st, t) = floor(st.s) + coinScore * st.coins + floor(st.points)` (10).

### 9.4 Finishing, par and stars
- Finishing is reaching `course.length` alive, on the water or in the air. A
  revive still counts. Endless ends by wipeout (or at the end of the course).
- `par` comes from `levels/par.json`: midway between the clean bot's score and
  the trick bot's score, rounded to 100 (`tools/par.ts`). A test proves the
  trick bot reaches it on at least one of five fixed seeds.
- Stars are awarded by the meta-game from the `RunSummary`: **Flag** = finished;
  **Trophy** = finished with `score >= par`; **Gems** = all six blue gems of
  the level found, across any number of runs (`gemMask` OR-ed into the save).

### 9.5 Run summary
```ts
type RunMode = 'level' | 'endless' | 'daily' | 'custom';
interface RunSummary { level: string; mode: RunMode; seed?: number; finished: boolean; cause: Cause;
  ticks: number; seconds: number; dist: number; score: number; par: number;
  coins: number; coinsPlaced: number; gems: number; gemMask: number; bestCombo: number;
  airs: number; tricks: number; spins: number; spins720: number; flips: number; grabs: number; bestTrick: number;
  loops: number; bestTubeLoops: number; tubes: number; perfects: number; nearMisses: number; smashes: number;
  dodges: number; ducks: number; stumbles: number; shieldsUsed: number; ramps: number; lipLeft: number; lipRight: number;
  airSeconds: number; wallSeconds: number; topSpeed: number; revives: number;
  bestNearStreak: number; overs: number; coinRuns: number; milestones: number;   // 7.3
  hitless: boolean }      // no stumble, no shield used, no revive
```
`summarize(st, course, t, mode, seed?)` builds it; it is the only object the
meta-game reads from a run. `spins` is the total of turns, `spins720` the
number of landed tricks with two or more turns, `dist = floor(s)`,
`seconds = ticks / tickHz`, `airSeconds` and `wallSeconds` likewise from
`airTicks` and `wallTicks`. The game shell sets `mode`
(`custom` for editor levels; a replay being watched is never summarized), and
the meta-game pays nothing for `custom` (economy section 10).

## 10. Conversion of the original levels
`tools/migrate-levels.ts` is a pure function of `levels/legacy/<id>.json`,
`levels/overrides.json` and the tuning; `npm run levels` writes
`levels/<id>.json`. It uses no clock and no random numbers: where a choice is
needed it uses `hash = fnv1a32(chunk.id + ':' + itemIndex)`. It imports the
path helpers of section 6.4 and `cruiseAt` from the sim, so coins hung on an
air arc or a tube spiral follow the real rule. A test re-runs it and requires
byte-identical files, and requires that, with `add` items removed, every chunk
holds the legacy items one for one, in order, with the same `t`, `s`, `air`
and `text`. That test is the proof that the levels were converted and not
replaced. **No legacy item is ever moved along `s`, removed or renamed.**

### 10.1 What is copied unchanged
Level id, name, order, `sky`, `water`, `dark`; chunk ids, `length`,
`waveSpeed`, `radius`, `closeOut`, `weight`; each item's `t`, `s`, `air`,
`text`, `len`. Prompt ids stay (`carve`, `pump`, `rock`, `launch`, `trick`,
`stall`, `kelp`, `power`, `finish`); the web build gives them new words.
`tubeLoops` is added: 1 on `storm-close`, `arctic-close` and `lava-close`,
0 (absent) on `coral-closeout` and `night-close`.

What the conversion changes in effect, stated plainly: the 17 legacy hazards
and 2 pushes that lie inside the five tube spans (plus the rock exactly on the
`lava-close` exit) stay in the files but are
`sub` (harmless, drawn outside the tube wall), because a hazard on the inside
of a tube that must be looped cannot be made fair (section 10.5).

### 10.2 From the old angle `th` to `x`
The floor has five **slots** two hazard widths apart:
`slot(j) = j * 2 * hitHalfWidth / W` for `j = -2 .. 2` (x = 0, +/-2, +/-4 m;
normalized 0, +/-0.1175, +/-0.2350). A hazard blocks the interval
`[ix - hitHalfWidth / scale, ix + hitHalfWidth / scale]`; five slots filled
block the floor from -5 to +5 m with no gap.
1. **Radial map.** `seam = floorHalf / W = 0.3232`.
   `m(th) = seam * th / 90` for `th <= 90`, else
   `seam + (1 - seam) * (th - 90) / 60`. The old lower wall becomes half of
   the floor at nearly true scale; the old upper wall becomes the whole new
   wall, so the pearls at 143 and the launch lines end at the lip. `x` is
   rounded to 3 decimals.
2. **Runs.** Consecutive `dollar`, `pearl` and `wax` items of a chunk with
   gaps of 12 m or less form a run.
3. **Side.** The first run of a chunk is on the right when
   `(level index + chunk index)` is even, else on the left. Each following
   run of the chunk takes the other side.
4. **Unfold.** Inside a run the side also flips after every local minimum of
   `th` with `th <= 30`. A weave that used to touch the trough now crosses
   the floor and climbs the other wave.
5. **Pickups.** `x = side * m(th)`.
   - 5a. **Air pickups** keep `air`. One that lies within 20 authored metres
     after a legacy `vent` (or follows such a pickup within 12 m) keeps that
     vent's `x`: all 21 vent coins of Lava Tubes stay on their vents. The
     others (the groups at `th >= 140`) hang on the real lip-launch arc of
     their side: the j-th of a group sits `lipArcX(ticks_j)` inside the lip,
     with `ticks_j = round((0.1 + dS_j / cruiseAt) * tickHz)` and `dS_j` its
     world distance from the first of the group (at most 0.91 m inside, well
     within `airPickHalfWidth`), display height `h` from the lip arc.
   - 5b. **Tube lines.** In a chunk with a `closeOut`, the legacy pickups with
     `s` inside the span leave their straight line and go onto the loop
     itself: `x = loopX(side * a, side, false, ticks, t) / W` with `ticks` the
     ride time from the mouth to that `s` at `cruiseAt`. Same items, same
     `s`, same order; following them standing with one side held completes
     the loop.
6. **Hazards.**
   - H0: a hazard that sat on a pickup (within 12 degrees and 3 m) stays on it.
   - H1: a trough hazard (`th <= 12`) goes to floor slot `(hash % 5) - 2`; the
     first of each chunk takes slot 0 (so an idle rider still fails). If that
     slot is within 1.5 m of a pickup within 3 authored m, or would leave no
     free floor interval 3 m wide within 1.5 s of travel, try slots
     `+1, -1, +2, -2` from it (wrapped into -2 .. 2) and take the first that
     passes. If none passes, keep the hashed slot and write the item to the
     exception list (below).
   - H2: a low partner (`th` 12 to 50, within 4 m of an H1 hazard) takes the
     adjoining slot on the side of its run: a block 4 m wide.
   - H3: everything else, including `ice`, `surfer`, `jetski`, `vent`,
     `jelly`, `foil`, `magnet`, `nitro` and `bolt`: `side * m(th)` with the
     side of the nearest run.
7. **Pushes.** `gust`: `push = side * sign(old) * gustPush * |old| / 45`;
   `berg`: `side * sign(old) * bergPush * |old| / 140`, with the side of the
   nearest run ("up the wall" becomes "toward that run's wave").
8. **Sharks.** A legacy `jetski` gets `leap: true` unless it is in the first
   chunk of its level that has one (that fin teaches the plain fin). Result,
   asserted in the migrate test: Hurricane Alley 2 of its 3 leap
   (`storm-run`; not `storm-squall`), Lava Tubes 0 of 1.

`levels/overrides.json`:
`{ <chunkId>: { add?: Item[]; remove?: number[]; x?: { <legacyIndex>: number } } }`.
`remove` may only name `add` items. `x` may re-place a legacy item sideways
(sideways placement is the conversion's own product; `s` is not). Every entry
is listed in the migrate test's snapshot, so a hand fix is always visible.
The tool also writes `levels/exceptions.json` (generated, checked in): the
legacy items for which a placement rule could not be met. The linter reads it
as an allow-list, and the test fails if it grows past 12 entries.

### 10.3 Enrichment (all `add: true`, generated by the same tool)
| Level | Ramps | Wall rows | Added sharks (leaping) | Leaping in all | Gems legacy + added | Tube (authored m) | Lip lines | Coins placed (target, +/-10%) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Sunset Cove | 3 | 0 | 2 (1, slow and prompted) | 1 | 3 + 3 | none | 2 | 250 |
| Coral Shallows | 4 | 4 | 2 (1) | 1 | 6 + 0 | 780 to 860, loops optional | 3 | 270 |
| Bioluminescent Night | 3 | 4 | 2 (1), plus 3 floor `jelly` | 1 | 5 + 1 | 635 to 720, loops optional | 2 | 240 |
| Hurricane Alley | 4 | 5 | 0 | 2 | 4 + 2 | 875 to 960, one loop | 3 | 320 |
| Arctic Fjord | 4 | 5 | 2 (2) | 2 | 5 + 1 | 875 to 960, one loop | 3 | 345 |
| Lava Tubes | 2 (its 7 vents launch) | 4 | 2 (1) | 1 | 5 + 1 | 675 to 760, one loop | 2 | 255 |

Counts are starting values; the linter of 10.4 is the acceptance, and rows or
ramps are added through `overrides.json` until it passes.
- **Trail fill.** Between two consecutive non-air coins of a run, one coin at
  the midpoint (`s` and `x` averaged; in a tube, on the loop path). Trails
  read as trails at 35 m/s and up.
- **Ramp sites.** For a level with `n` ramps, split its authored length into
  `n` equal parts. In each part take the first legacy H1 hazard (in `s`
  order) that is not `noLaunch`, is 60 authored metres or more from another
  ramp, 1.6 s from a leaping shark, and has a clear landing (below). If a
  part has none, the site is the part's midpoint on slot 0.
- **Ramp.** The ramp stands in the site's slot, 18 world metres before it.
  The site's row is completed to all five floor slots with the site's hazard
  id (the centre of the part uses `rock`), so the floor is closed and the
  choice is real: **take the ramp, or go round on a wall.** Sunset Cove, the
  teaching level (`openRows`), leaves the two outer slots open: its rows are
  three hazards wide, so a player who misses the ramp can still ride round on
  the floor's edge (beta: its full rows were a first player's main wipeout).
  Five `air` coins
  at flight times 0.15, 0.275, 0.4, 0.525 and 0.65 s at the cruise speed of
  the spot. Why 18 m: a ramp air is above a 2.4 m buoy from 0.22 to 0.73 s
  even with the lowest `pop` (0.95); 18 m is crossed in 0.69 s at 26 m/s
  (Sunset Cove just after a stumble) and in 0.225 s at 80 m/s. **Clear
  landing:** no hard or soft hazard within 2 m sideways of the ramp's `x`
  from the row to `1.5 s * cruise` past the ramp (the longest air, a perfect
  Trickster ramp, is 1.44 s).
- **Wall rows.** Four hazards across one wall at wall fractions 0.18, 0.38,
  0.58 and 0.78 (2.3 m apart, so the wall is closed from its foot to 1.5 m
  under the lip), using a static id of the biome with owner art: `coral`
  (buoy) in Coral Shallows and Bioluminescent Night, `rock` in Hurricane
  Alley, Arctic Fjord and Lava Tubes. Rows alternate left and right, never
  both walls within 2.5 s, never within 1.5 s of a ramp row, never where
  `k > 0`. A wall rider must drop to the floor, cross to the other wave, or
  launch off the lip over the row. This is what stops a high line from being
  a free pass; the leaping shark now reaches up the walls too (6.8).
- **Lip line.** On the wall the chunk's main run is not using and that has no
  wall row within 2 s: six coins from the wall foot (`|x| = 0.34`) to the lip
  over 20 authored metres, then three `air` coins on the arc of rule 5a.
- **Tube.** After rule 5b and the trail fill, added coins continue the loop
  path every 3.5 authored metres to the exit. A `wax` shield on slot 0, 12
  authored metres before the mouth of the first tube that requires a loop
  (Hurricane Alley), and a `prompt` (`tube`) 3 s before the first tube of
  Coral Shallows.
- **Sunset Cove's sharks.** A plain fin in `cove-stall`, and in `cove-finish`
  one leaping shark with a `prompt` (`shark`: "DUCK!") 2 s ahead and nothing
  else to do for 2 s either side of it.
- **Ramp lead-in.** Three water coins at 0.15, 0.35 and 0.55 s (cruise)
  before each ramp, on a straight path from the last water coin within 2.5 s
  (else the ramp's own line) onto the ramp's `x`, so following the coins takes
  the ramp over its row. A coin is skipped near a hazard or another pickup,
  and on single-line levels where it would make a second line.
- **No lure.** No coin line leads into a hard hazard (`rock`, `coral`, `ice`,
  `surfer`, `jetski`) outside a tube span. A water coin in a hazard's hit lane
  from 0.6 s before it to 2 m past it is moved sideways, more the nearer it
  is (at least 60% of the step, all of it at the hazard), so the line passes
  2.2 reference metres from the hazard's centre: a line through a row of
  buoys becomes a slalom. Original coins keep `t`, `s` and order; only `x`
  moves. An added coin with nowhere clear to go is dropped. A coin leading
  onto a ramp in its lane before the hazard is the way over it and stays. The
  lint (rule `lure`) fails a water coin within `hitHalfWidth + 0.4` m of a
  hard hazard's centre in the last 0.25 s before it. Beta: a first player
  wiped where the coins led him.
- **Floor trail.** A coin every 8 authored metres through a free floor slot
  wherever the main run is on a wall, earliest chunks first, **only until the
  level reaches its coin target** in the table. **Not on the first three
  levels** (Sunset Cove, Coral Shallows, Bioluminescent Night; `single` in the
  tool's plan): there a player follows one line of coins at a time. Instead
  each coin run is carried on past its last coin, up to five coins 4 authored
  metres apart on the same `x`, where no hazard, launcher or other coin is in
  the way, until the target is met; and a lip line keeps its six-coin climb
  only where no other water coin runs beside it (otherwise one marker coin
  under the lip and the three `air` coins).
- **Added gems**, in this order until the level has six: the top of lip lines
  2, 4, ...; then one on the top seam of the tube (`x = 1`) halfway through;
  then above ramp arcs in `s` order (reachable only with the perfect launch).
  Each pearl gets a fixed `gem` number: legacy pearls 0.. in `s` order, added
  ones after them. A later override can never renumber a saved gem.

### 10.4 Checks (`tools/level-lint.ts`)
Static checks (need only the level files and the sim's arithmetic helpers;
run in the migrate test):
- Legacy items one for one; ids, lengths, speeds, radius, `closeOut`, `weight`
  unchanged; pearls exactly six with `gem` 0 to 5, unique; coins placed within
  10% of the table; leaping sharks per level as in the table.
- On the three `single` levels: no two water coins (not `air`, outside tube
  spans, `|x| < 1`) within 3 authored metres along the wave and more than
  4.5 m apart across it. Two lines side by side start at Hurricane Alley.
- Outside ramp rows there is, through every 1.5 s of travel, a free floor
  interval at least 3 m wide; rows of any kind (ramp, wall, gate) are 0.9 s or
  more apart at the top speed of the spot.
- No hazard within 1.5 m of a coin it did not sit on in the original, except
  the entries of `exceptions.json`.
- Leaping sharks are 1.6 s or more from launchers, tube mouths and each other.
- No `add` hazard in the last 60 authored metres of a level. (Legacy hazards
  there stay where the original put them: 12 items in five levels.)
- No launcher where it cannot fire (`noLaunch`), none of the `add` kind within
  `tubeLead` of a span.
- Every ramp: with `pop` 0.95, 1.0 and 1.2, perfect and not, at 0.75 and 1.0
  times cruise, the rider is above the row when crossing it, the landing is
  clear, and at least four of the five air coins are inside the pick window.
- Every launcher's air coins are collected by a scripted launch (`lateralStep`
  plus the vertical rule) with no steering.
- Every tube lasts at least 1.6 times the **Longboard's** standing loop time.
  At the starting values a loop takes 2.43 s standing (2.70 s on the
  Longboard, 1.35 s crouched, 4.2 s at a steer of 0.6); the five tubes last
  5.0 to 5.8 s.

Bot checks (need the sim and `tools/bots.ts`; run in `levels.test.ts`):
- The clean bot finishes every level and replays exactly; the trick bot
  reaches par on one of five seeds; required loops are completed.
- **Not trivial.** A rider who holds any constant line fails: 35 bots, one per
  metre of `x` from -17 to +17 (using `holdSteer` on the walls, looping in
  tubes), must each wipe out on every level after Sunset Cove; on Sunset Cove
  every floor line must (the walls of the tutorial level are free). A
  lip-to-lip yo-yo bot must wipe out on every level after Sunset Cove.
- An idle rider wipes out on every level.
- The loop-following bot (holds one side from the mouth, standing) collects at
  least 80% of each tube's coins.

Resulting runs (start speed, end speed, world length, time): Sunset Cove 35 to
49 m/s, 3360 m, about 80 s; Coral Shallows 42 to 59, 3815 m, 76 s;
Bioluminescent Night 44 to 58, 3325 m, 65 s; Hurricane Alley 45.5 to 62,
4165 m, 77 s; Arctic Fjord 47 to 64, 4165 m, 75 s; Lava Tubes 52.5 to 68,
3500 m, 58 s.

### 10.5 Why tubes are clear water
Inside the five spans the original files hold rocks, buoys, crates, an ice
block, a gust and a berg push (for example `storm-close`: rocks at 100, 136,
172 and a gust at 110). A rider who must loop comes down the far wall at 15 to
26 m/s sideways with the camera rolled and cannot hop; whatever `x` such a
hazard is given, some loop from some entry point runs into it. So:
- those items are `sub` (section 4.2): still in the file, at their `s`, drawn
  as dark shapes behind the tube wall, never tested;
- pushes are off wherever `k > 0` (6.1);
- the legacy coin line of each span lies on the loop path (rule 5b), so the
  gold shows the way instead of pointing at the seam;
- leaving a tube gives `tubeExitGrace` of safety (6.10) against hazards just
  past an exit. A hazard exactly on the exit (`lava-close` rock at 180) is
  `sub` (4.2), because it is touched before the grace is set on that tick. The
  buoy 20 authored m after the Coral Shallows tube is 1.26 s past the exit at
  cruise, just outside the 1.2 s grace: it is in sight and must be steered
  round.
A tube is therefore one clear question, "did you go round?", told three
seconds ahead by the warning chip, the loop ring and the coin spiral.

## 11. Endless mode
`fnv1a32(str)`: `h = 2166136261`; for each ASCII byte `h = imul(h XOR byte,
16777619)` as uint32. Exported from the sim; used for the level tool's
choices, the course hash, and the Daily and weekly seeds (economy section 7).

`buildEndless(levels, seed, tuning, opts?: { total?: number; campaign?: number })`
builds one long course. `levels` is `ALL_LEVELS` of `levels/index.ts` (the one
pool for Endless and the Daily Challenge; the handoff package writes it out as
`levels/campaign.json`), `campaign` is the number of leading levels that are
campaign biomes (5; default all; clamped to 1 .. `levels.length`), `total`
defaults to `endlessTotal` (60000 world metres). `levels` may also hold
format 1 files (converted as in 4.2). `course.id = 'endless'`,
`course.endless = true`, `speedStep = 0`, every segment's `speed` is
`endlessV0` (35 m/s: chunk wave speeds are ignored, speed never drops at a
biome change; the cruise speed is the table `endlessCurve` of 6.3), and
`capDist = endlessD4` (11200, where the table reaches its top).

**Stretch.** A chunk written for 35 m/s would be played at up to 2.3 times its
authored pace. So each Endless segment gets its own length scale, fixed when
it is laid at world distance `D`:
```
ratio = max(1, cruiseAt(D) / ((chunk.waveSpeed ?? waveSpeed) * speedScale))
ls    = lengthScale * (1 + endlessStretch * (ratio - 1))            // endlessStretch 0.6
```
At 80 m/s a Sunset Cove chunk is laid 1.77 times longer and plays at 1.29
times its authored pace; a Lava chunk 1.31 times longer, 1.16 times its pace.
Rising speed makes Endless harder, but within a bound. Tubes stretch with
their chunk: at 80 m/s they last 4.6 to 5.3 s, at least 1.7 Longboard loops.

Generator (mulberry32), all arithmetic on unsigned 32-bit integers:
```
state a = seed as uint32
next():
  a = (a + 0x6D2B79F5) as uint32
  x = a
  x = imul(x XOR (x >>> 15), x OR 1)
  x = x XOR (x + imul(x XOR (x >>> 7), x OR 61))
  return ((x XOR (x >>> 14)) as uint32) / 4294967296
```
Build, with running authored distance `S = 0`, world distance `D = 0`,
`prev = -1`, `lastTube = -10000`, and `n = 0, 1, 2, ...` while `D < total`
(tested once per biome section):
1. `m = n < endlessBonusFromBiome ? campaign : levels.length` (3: the bonus
   biome, Lava Tubes, can appear from the fourth section on, for everyone).
   `lo = m > 2 ? 1 : 0`: the first level is the tutorial, quiet on purpose,
   so it opens the run and is never drawn again.
   `b = lo + floor(next() * (m - lo))`; if `n == 0` then `b = 0` (the run
   always starts in the first biome; the draw is still made); else if
   `b == prev` then `b = b + 1 < m ? b + 1 : lo`. `prev = b`.
2. `all` = that level's chunks with `(weight ?? 1) > 0`, in file order.
   **Tiers**: `pool = tierPool(all, n)`: in section 0 all of them; else the
   easiest `k = max(1, ceil(count * frac))` with
   `frac = min(1, endlessTierStart + (n - 1) * endlessTierStep)` (0.5, 0.25:
   half the chunks in section 1, three quarters in section 2, all from
   section 3), where a chunk's hardness is its number of `rock`, `coral`,
   `kelp`, `ice`, `surfer`, `jetski`, `jelly`, `berg`, `bolt` and `gust`
   items divided by its length (ties: file order); kept in file order.
   `sum` = total of their weights.
3. Transition chunk: id `transition-<n>`, length `endlessTransitionLen` (80),
   default radius, no tube, `side = n even ? 1 : -1`: five `dollar` at
   `s = 20, 30, 40, 50, 60`, `x = 0.2 * side`; a `ramp` at `s = 66`,
   `x = 0.2 * side`; three `air` `dollar` at `s = 69, 72, 75`, same `x`.
4. `end = S + endlessBiomeLength` (1000). While `S < end`:
   `r = next() * sum`; walk the pool subtracting each weight and take the
   first chunk where `r <= 0` (if none, the first chunk of the pool).
   Tube spacing: if the pick has a `closeOut` and
   `S - lastTube < endlessTubeMinGap` (250), take instead the next chunk in
   pool order without one (the search wraps round to the start of the pool;
   if every chunk of the tier has a tube, the first chunk of `all` without
   one; if there is none the pick stays); if the pick has none and
   `S - lastTube > endlessTubeMaxGap` (450): take the first pool chunk with a
   `closeOut`, or, if the pool has none (Sunset Cove), the **generated tube
   chunk**: id `tube-<count>` (`count` from 0 over the whole course), length
   130, `closeOut` `[30, 100]`, default radius, a `dollar` at
   `s = 30, 33.5, ..., 96.5` (20 coins) with
   `x = round3(loopX(0.2 * side * W, side, false, ticks, t) / W)`,
   `ticks = round((s - 30) * ls / cruise * tickHz)`, where `ls` is the
   segment's length scale at `D` (stretch rule above, default wave speed) and
   `cruise = cruiseAt(D + 30 * ls)` (the speed at its mouth). (A 60 m span lasted 1.49
   Longboard loops at 80 m/s, below the guarantee below; 70 m lasts 1.74.) `mirror = next() < 0.5` (always drawn). Add the
   chunk with its `prompt` items removed, with every `x` and `push` negated
   when `mirror`, with `tubeLoops = n >= endlessLoopFromBiome ? 1 : 0` (2); if
   it has a `closeOut`, `lastTube = S + closeOut[1]`. `S += length`,
   `D += length * ls`.
   Authored power-ups (`magnet`, `foil`, `nitro`, `wax`) are left out with
   the prompts.
Every segment records its biome index `b`. Items are compiled and sorted as in
section 4.2. Then, on the compiled items, with the same generator:
5. **Breathers.** For every tube, every item listed under Tiers (not `sub`)
   with `close1 < s <= endlessAhead(close1, endlessBreather)` (2.5 s) is
   removed: a few seconds of open water after each tube exit.
6. **Power-ups**, one at a time, from `prev = 0` and `last = ''`:
   `lo = endlessAhead(prev, endlessPowerMin)`,
   `hi = endlessAhead(prev, endlessPowerMax)` (15, 25 s); stop when
   `hi > length - tubeLead`. `want = endlessAhead(prev, endlessPowerMin +
   next() * (endlessPowerMax - endlessPowerMin))`; `kinds` = `ENDLESS_POWERS`
   (`magnet, foil, nitro, wax, double`) without `last`, kind
   `kinds[floor(next() * kinds.length)]`. Try `s = want`, then
   `want + 10, want - 10, want + 20, want - 20, ...` while inside
   `[lo, hi]`, and at each `s` the lanes `x = f * floorHalf` for
   `f = 0, -0.45, 0.45, -0.8, 0.8`; the first free spot wins. A spot is free
   when `s - lead >= 0` (`lead = endlessPowerLead * 6`, 30 m),
   `s <= length - tubeLead`, no tube span `[close0, close1]` overlaps
   `[s - lead, s + ahead]` (`ahead = 0.5 * endlessCurve(s)`), and no
   blocker (not `sub`) lies in `[s - lead - ahead, s + ahead]`: a blocker is a
   Tiers item, a `ramp` or a `vent`; `ice`, `surfer`, `jetski`, `berg`,
   `gust`, `ramp` and `vent` block every lane, the others when
   `|item.x - x| < 2.5`. Place the power-up at `(s, x)` and `endlessPowerLead`
   (5) `dollar` at `s - 6, s - 12, ..`, same `x`, then `last = kind`,
   `prev = s`. If no spot is free, nothing is placed and `prev = hi` (the
   sweep finds this never happens). Items are sorted by `s` again (stable,
   generated items after the laid ones at equal `s`). Pearls in Endless have `gem = -1` (they score but set no bit).
The same seed always gives the same course. A replay stores the seed.

Pacing (tested in `endless-sweep.test.ts` on 500 seeds): every two
power-ups are 15 to 25 s apart at cruise and never the same kind, each led in
by its coins on a clear lane; no hard item within 2.5 s of a tube exit; and a
row of static hazards that shares no free floor 3 m wide with the row before
(a forced lane change) comes at least 1 s after it (rows flown over from a
ramp or vent excepted).

What this guarantees (tested in `endless.test.ts` on 20 fixed seeds to
`endlessTotal`): because `lastTube` starts at -10000, the first chunk after
`transition-0` is always a tube (loop-free, a few seconds into a first run),
so a new player meets a tube in the first Endless run; no two tubes are closer than
`endlessTubeMinGap`; the gap between tubes is never more than
`endlessTubeMaxGap` plus one chunk length, plus a transition chunk when a
biome section ends inside the gap (the spacing rule is not applied to the
transition chunk), plus the next tube chunk's `closeOut[0]`;
every tube lasts 1.6 Longboard loop times at `cruiseAt`; the static checks of
10.4 that concern time (free floor interval, 0.9 s between rows, shark
spacing, ramp flights) hold at `cruiseAt` across chunk joins and mirrors with
the time limits multiplied by `endlessLintSlack` (0.75). If a seed fails,
`endlessStretch` is the knob. A bot on the `STOCK` tuning (Longboard) must
pass 12,000 m on a fixed seed, since that is the Daily Challenge gold medal.

## 12. Boards, upgrades, trick unlocks
`data/boards.json`: `{ id, name, price, desc, turn, land, pop }`.
`data/upgrades.json`: `{ id, name, keys: { <tuningKey>: number[] }, prices: number[] }`
(the value of each key at upgrade level 1, 2, ...; level 0 is the tuning
default). Only upgrades that change the sim are in this file; upgrades that
only change the wallet or the revive price live in the meta-game's catalogue.
```ts
applyLoadout(t: Tuning, board: Board, upgrades: Record<string, number>, playerLevel: number, grabIndex: number): Tuning
```
returns a copy with `steerSpeed * board.turn`; `landToleranceDeg * board.land`;
`jumpVy`, `lipVy`, `rampVy`, `ventVy` each `* board.pop`; every key of every
upgrade in `upgrades` set to its value for that level; `trickLevel =
playerLevel`; `grabIndex`. `applyLoadout` knows nothing about game modes: the
game shell decides what to pass. For the Head Start it passes
`{ ...save.upgrades, 'up.headstart': mode == 'endless' && save.headStartOn ? owned level : 0 }`
(a shell test covers this), so `startDist` stays 0 and `headStartTime` keeps
its default (2 s of rocket, which only Endless courses use: Endless, the
weekly wave and the Daily Challenge) in levels, in the Daily Challenge and
when the switch is off. The upgrade makes it 3 s and skips 1, 2 or 3 km. The replay stores
the complete tuning, so board, upgrades and level never need to be known to
replay a run. `STOCK` is the Daily Challenge loadout: the first board, no
upgrades, `trickLevel` 3 (Spin, Rail Grab, Tail Grab, Backflip, Front Flip), `grabIndex`
1, `reviveMax` 0.

Player level from lifetime `xp`: `playerLevel(xp) = 1 + floor(sqrt(max(0, xp) / xpPerLevel))`
(`xpPerLevel` 4000 in `tricks.json`); `xpForLevel(n) = xpPerLevel * (n - 1)^2`.
(`sqrt` here is outside `step`.) Unlock levels in `tricks.json`: Spin 1 (200
points), Rail Grab 1 (x1), Tail Grab 2 (x1.3), Backflip 3 (300, key `flip`), Front
Flip 3 (300, key `front`), Stalefish 5
(x1.6), Indy 8 (x1.9), Method 12 (x2.2), Rocket Air 16 (x2.5), Superhero 20
(x3.0). One grab is equipped at a time, so the controls never grow.

## 13. Exported contract (`sim/src/index.ts`)
```ts
type Tuning = typeof import('../data/tuning.json');
const DEFAULT_TUNING: Tuning; const TRICKS; const BOARDS: Board[]; const UPGRADES: Upgrade[]; const STOCK: Tuning; const EV; const NO_INPUT: Input;
compileLevel(d: LevelData | LegacyLevel, t?: Tuning, par?: number): Course   // LegacyLevel = format 1 (section 4.2)
buildEndless(levels: LevelData[], seed: number, t?: Tuning, opts?: { total?: number; campaign?: number }): Course
endlessCurve(s, t): number; endlessSeconds(s0, s1, t): number; endlessAhead(s0, sec, t): number   // 6.3
tierPool(pool: Chunk[], n: number, t: Tuning): Chunk[]; ENDLESS_POWERS                          // section 11
createState(c: Course, t?: Tuning): SimState
step(prev: SimState, input: Input, t: Tuning, c: Course): SimState
score(st: SimState, t: Tuning): number
comboMult(n: number, t: Tuning): number
cruiseAt(s: number, seg: Seg, c: Course, t: Tuning): number          // section 6.3 without nitro
itemX(it: CItem, tick: number, t: Tuning): number
summarize(st: SimState, c: Course, t: Tuning, mode: RunMode, seed?: number): RunSummary
applyLoadout(t, board, upgrades, playerLevel, grabIndex): Tuning
playerLevel(xp: number): number; xpForLevel(level: number): number
rng(seed: number): () => number; fnv1a32(s: string): number
// lateral.ts (arithmetic only; used by step, tools, bots, input layer)
halfWidth(t: Tuning): number                                          // W
tubeK(s: number, seg: Seg, t: Tuning): number
tiltAt(x: number, k: number, t: Tuning): number
slideP(tilt: number): number
lateralStep(o: { x: number; vx: number }, steer: number, crouch: boolean, air: boolean, k: number, push: number, t: Tuning): number  // returns dx
holdSteer(x: number, k: number, t: Tuning): number
lipArcX(ticks: number, t: Tuning): number
loopX(x0: number, dir: number, crouch: boolean, ticks: number, t: Tuning): number
// also in lateral.ts (arithmetic only): PI, tubeRadius(t), inTubeAt(s, seg), noLaunchAt(s, seg, k, t),
// slideStrength(k, t), wallFrac(x, t), verticalStep(o: { h; vh }, t), airTicks(vy, t), wrapX(x, W),
// loopTicks(x0, steer, crouch, t, maxTicks?) (one loop from rest; the loop times of 10.4 start at x0 = 0), cruiseAt
// section.ts (drawing and tools only; the only file with sin and cos)
crossSection(x: number, scale: number, k: number, t: Tuning, out: { px: number; py: number; nx: number; ny: number; tilt: number }): void
viewScale(s: number, c: Course, t: Tuning): number
segAt(s: number, c: Course): number                                   // segment index holding s (binary search)
// hash.ts: fnv1a32, rng, hex8(n) (8 lowercase hex digits)
// replay.ts
quantize(i: Input): Input
type Frame = [steer20: number, flags: number, count: number]
// flags: bit0 jump, bit1 crouch, bit2 revive, bit3 grab, bit4 spin +1, bit5 spin -1, bit6 flip +1, bit7 flip -1
interface Replay { version: 4; level: string; mode: RunMode; seed?: number; tuning: Tuning;
  course: { hash: string; total?: number };                           // checked before the run starts
  frames: Frame[]; name?: string; about?: string;
  checkpoints?: { tick: number; s: number; v: number; x: number; vx: number; h: number; points: number; coins: number; mode: Mode }[];
  expect: { ticks: number; s: number; score: number; coins: number; gems: number; mode: Mode; cause: Cause } }
class Recorder { frames: Frame[]; push(i: Input): void; finish(c: Course, t: Tuning, end: SimState, mode: RunMode, seed?: number): Replay }
// finish re-runs the recorded input from createState once: it keeps only inputs that advanced the state (drops the
// wait on a wiped or finished state), writes a checkpoint after every 300th tick, and sets course.total = course.length
// for Endless (buildEndless with that total rebuilds the same course)
decodeFrames(frames: Frame[]): Input[]
runReplay(r: Replay, c: Course): SimState        // throws if r.version != 4 or r.course.hash != c.hash, before the first step
replayMatches(r: Replay, end: SimState): boolean // exact: ticks, s (===), score, coins, gems, mode, cause
```
Names other packages rely on and that must not be renamed without changing
them too: everything above; in the web repo `ITEM_STYLE` and `hex` of
`web/src/items.ts` (used by `tools/handoff-gen.ts`), and the bot names
`cleanBot`, `trickBot`, `idleBot`, `lineBot`, `yoyoBot`, `loopBot` of
`tools/bots.ts`.

## 14. Tuning keys and starting values
Units: (w) world metres, (a) authored metres, (r) reference metres across the
channel, (s) seconds; speeds m/s; plain numbers are factors or counts.
- World: `tickHz 60, refRadius 4, floorHalf 5.5 (r), wallRadius 6.6 (r), lipAngleDeg 100, lengthScale 3.5, speedScale 3.5, waveSpeed 12, tubeLead 80 (w), tubeWarn 3 (s), tubeLaunchMaxK 0.5, tubeSlideMul 0.5, tubeExitGrace 1.2 (s), viewScaleBlend 40 (w, view only)`.
- Speed: `speedRelax 1.2, speedStepDist 400 (w), levelSpeedStep 1.5, speedCap 70, endlessV0 35, endlessD1 1600 (w), endlessV1 50, endlessD2 4000 (w), endlessV2 62, endlessD3 7600 (w), endlessV3 72, endlessD4 11200 (w), endlessV4 80, nitroMul 1.5, stumbleSpeedMul 0.75, reviveSpeedMul 0.8`.
- Steering: `steerSpeed 15, steerRate 11, steerReverseMul 1.5, crouchSpeedMul 1.75, crouchRateMul 2, duckTime 0.8 (s), duckRearm 0.3 (s), wallSlide 7, airSteerSpeed 10, airSteerRate 6.5, lipMinSpeed 4, lipKick 7.5, lipDropSpeed 7.5, lipRearmFrac 0.3, lipLandMargin 1.5 (r)`.
- Air: `jumpVy 11, gravity 30, jumpBufferTicks 12, chargeTicksFull 48, chargeJumpMul 1.1, lipVy 13, rampVy 15, ventVy 17, perfectMul 1.2, perfectEarlyTicks 12, perfectLateTicks 6, perfectBonus 50`.
- Tricks and combo: `spinRateDeg 600, flipRateDeg 640, squareRateDeg 500, landToleranceDeg 45, cleanLandDeg 12, cleanBonus 100, staleMul 0.5, grabScorePerSec 300, grabMinTicks 10, grabIndex 1, trickLevel 99, comboTime 5 (s), comboStep 0.5, comboMax 5`.
- Score: `coinScore 10, gemScore 100, tubeLoopScore 500, nearMissScore 50, nearStreakTime 3, nearStreakMax 5, coinRunGap 0.8, coinRunEvery 10, coinRunScore 100, distMilestone 500, distMilestoneScore 250, smashScore 50, sharkDodgeScore 100, boltScore 100, waxFullScore 100, finishBonus 500`.
- Sizes (r for widths, metres for heights): `pickHalfWidth 1.4, pickMaxH 1.6, airPickHalfWidth 1.8, airPickMinH 0.8, magnetRadius 8, hitHalfWidth 1, nearMissWidth 2, rampHalfWidth 1.8, ventHalfWidth 1.8, sharkHalfWidth 1.3, standHeight 1.8, crouchHeight 1, rockHeight 1.2, kelpHeight 1.2, finHeight 1.4, iceHeight 1.6, surferHeight 2, coralHeight 2.4, jellyLow 1.2, jellyHigh 3.2, sharkBelly 1.4, sharkTop 2.6`.
- Timers and protection (s): `foilTime 6, magnetTime 8, doubleTime 10, nitroTime 3, nitroGrace 1, boltTime 1.5, boltMinWall 0.5 (fraction), hitGrace 1.2, stumbleGrace 0.6, foamChase 6, reviveGrace 2.5, reviveMax 1, startShields 0, shieldMax 1, headStartTime 2, startDist 0 (w)`.
- Movers and pushes: `iceDrift 3.4, sharkAmp 4.5 (r), sharkPeriod 4 (s), sharkReach 2 (r), sharkLeapReach 9 (r), sharkLeapLead 1 (s), surferAmp 6 (r), surferPeriod 7 (s), moverPhasePerM 0.0037 (per w), gustPush 6, gustLen 40 (a), bergPush 12, bergLen 4 (a)`.
- Endless: `endlessBiomeLength 1000 (a), endlessTransitionLen 80 (a), endlessTubeMinGap 250 (a), endlessTubeMaxGap 450 (a), endlessLoopFromBiome 2, endlessBonusFromBiome 3, endlessStretch 0.6, endlessTierStart 0.5, endlessTierStep 0.25, endlessBreather 2.5 (s), endlessPowerMin 15 (s), endlessPowerMax 25 (s), endlessPowerLead 5, endlessLintSlack 0.75, endlessTotal 60000 (w)`.
- Fixed by this spec and not tuning (they are shapes, not feel): the contents
  of the transition chunk and of the generated tube chunk (section 11), the
  mirror chance 0.5, the five floor slots, the power-up lanes, coin spacing,
  search step and clearances (section 11, step 6).
- Removed with the old rules: `endlessWaveSpeed, endlessSpeedStep, overdriveStep, overdriveDist, speedMax (replaced by the Endless speed table), barrelRadius, startLead, startGap, maxGap, turnRateDeg, turnSpeedFalloff, wavePushDeg, climbCost, dropGain, cruiseOffset, highLineBonus, min/maxSpeedOffset, flatBonus, stallRate, stallFloorOffset, launchMinOffset, launchVy, launchVyPerSpeed, airGravity, landThetaDeg, landBoost, perfectLandDeg, landBonus, comboTimeMax, waxTime, barrelBonus*, every *Deg hit width, kelpSlow, stunTime, nitroBoost, closeOutSpeedMul, pearlValue, jetski*, surferAmpDeg, iceDriftDeg, gustPushDeg, bergPushDeg, boltMinThetaDeg, ventVy (re-valued), endlessSpeedRamp`.

## 15. Replays and the parity tests
A replay file (`replays/*.json`) is the `Replay` of section 13, version 4.
Version 4 (this revision) added `spin`, `flip` and `grab` to the input
(flag bits 3 to 7) and moved the air tricks off `jump` and `crouch`; a
version 3 file means other rules and is refused.
- `tuning` is the complete tuning the run used. Load it from the replay.
- `course.hash` must equal the `hash` of the course the port has built
  **before** the run starts: from `levels/<level>.json`, from
  `levels/probes/<level>.json` for the rule probes, or, when `level` is
  `endless`, with `buildEndless(endlessPool, seed, tuning, { campaign:
  endlessCampaign, total: course.total })` (both lists in
  `levels/campaign.json`). Daily and weekly runs are Endless courses too. A mismatch means the level data differ (for
  example a re-converted level) and is reported as such, not as a rule bug.
- `frames` is run-length encoded input `[steer * 20, flags, count]` (flags as in section 13); apply the
  same input for `count` ticks. The counts add up to `expect.ticks`.
- `checkpoints` are taken after every 300th tick to find where a port first
  diverges. Whole-number floats appear as JSON integers.

A port passes a replay when `ticks`, `coins`, `gems`, `mode`, `cause`, `score`
**and `s`** match exactly (`s` compared as the 17-significant-digit value in
the file, i.e. bit for bit), and so does every field of every checkpoint. The
sim is built to be bit-exact (sections 1 and 16), and `score` contains
`floor(s)`, so a tolerance on `s` would only hide a divergence. As a
diagnostic only, the test runner prints "floating-point mode differs" when
`s` is within 1e-6 but not equal.

The package holds 36 replays (`replays/index.json` lists each with its end
state), generated by `tools/handoff-gen.ts` with the bots of `tools/bots.ts`:
- for each of the six levels a clean run (`<id>-clean`, finishes) and a
  trick run (`<id>-tricks`, trick bot seed 1), both on `STOCK` (12);
- three idle runs (`sunset-cove-idle`, `coral-shallows-idle`,
  `hurricane-alley-idle`; each ends in a wipeout);
- four Endless runs on `STOCK`: `endless-seed1-clean` to 6,500 m (past the
  speed cap), `endless-seed2-clean`, `endless-seed4-tricks`,
  `endless-seed5-tricks` (90 s each); a run cut off by the generator ends in
  `ride` or `air`, which the port must reproduce like any other end;
- three boards, the trick bot on Coral Shallows with the Shortboard, the Fish
  and the Trickster (`board-<id>`);
- thirteen rule probes on small levels written for them
  (`levels/probes/*.json`, from `tools/probes.ts`), one for each of: a tube
  loop (`probe-tube-loop`); a close-out wipe (`probe-closeout`); a close-out
  absorbed by a shield (`probe-closeout-shield`); a rocket picked up in the
  air inside a tube opening it (`probe-rocket-air`); a shield hit
  (`probe-shield-hit`); a rock passed on a hydrofoil (`probe-foil`); a stumble then the foam (`probe-foam`, a crate then a
  jellyfish); a revive (`probe-revive`); a perfect ramp
  (`probe-perfect-ramp`); the spin command held through ramp airs, a clean 360 each, no
  stumble (`probe-spin-held`); a shark ducked (`probe-shark-duck`); a shark
  not aimed, rider high on the wall, nothing happens
  (`probe-shark-unaimed`); a rocket smashing a rock, a buoy, a crate and an
  ice block (`probe-rocket-smash`); and a head start (`probe-head-start`,
  Endless seed 3 with Head Start level 1).
Between them they touch every item id of section 7 (in `hits`) plus a leap,
a lip launch on each side and a required loop, or generation fails.

Tests in the web repo that state the rules: one unit test per rule of sections
6 to 9, written with inline scripted inputs (they do not import the bots),
including one each for "a wipe ends the tick", "close-out ignores
invulnerability", "one tube warning per tube", "tube room is enforced",
"far from the shark = nothing", "a held crouch does not duck twice"; a
property test (10,000 seeded random-input runs: no NaN, `|x| <= W`, record
and replay identical); the migration tests and lint of section 10; the bots
of 10.4; Endless determinism and the guarantees of section 11; and
`sim/test/golden.test.ts`, which replays every file of `replays/` on the
current sim (course hash, every checkpoint, the end state) and requires the
package's `data/` and `levels/` files to be copies of the repo's, so any
change to the rules, the data or the levels fails it until the package is
regenerated.

## 16. Porting notes (where C# differs from JavaScript)
- `round(x)` here is `floor(x + 0.5)`. C#'s `Math.Round` rounds halves to even;
  do not use it.
- `step` needs no `Math.Sin`, `Math.Cos`, `Math.Sqrt` or `Math.Pow`. If a
  port's `step` calls one, it is not following this document.
- `mod` and `%` are the truncated remainder (result takes the sign of the left
  operand). The ice position's double-mod form makes it non-negative; keep it.
- Keep the operation order of each formula as written; do not let the compiler
  fuse or reorder floating-point operations (avoid `float`, avoid Burst
  fast-math for the sim).
- `dt` is `1.0 / tickHz` computed each step; `W` is computed from the tuning
  each step as written in 3.2, not cached as a rounded literal.
- `ev` and `gemMask` are 32-bit; use a `[Flags] enum : int` with the values of
  section 5. `fnv1a32` and the generator need wrapping unsigned 32-bit
  multiplication (`unchecked`).
- `hits` is the only allocation `step` makes besides the new state.
- Label strings are part of the state but not of the parity check.
- A missing optional field takes the default named in this spec.
- The spin guard compares `m == whole` exactly; this is safe because a
  finished turn is assigned `whole + 360` and a squared-up axis is assigned
  its target, never left to accumulate.
- The channel meander, the camera, the wake, the drawn `sub` hazards and all
  effects are view-only. The sim's channel is straight.
