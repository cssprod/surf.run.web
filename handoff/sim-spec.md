# Surf Run simulation spec

> **Status: target specification for the remodel.** The sim is being rewritten
> to this document; until `npm run handoff` has been run on the new sim, the
> replays in this package still belong to the old single-wall game. Every
> number is a starting value that lives in `data/tuning.json`.

The rules of the game, written so they can be ported to C# line by line. The
reference implementation is `sim/src/` in the web repo (`types.ts`,
`section.ts`, `course.ts`, `step.ts`, `items.ts`, `tricks.ts`, `loadout.ts`,
`summary.ts`, `replay.ts`, re-exported by `index.ts`). Names in `code style`
are keys in `data/tuning.json` unless stated; the value in brackets after a key
is its starting value.

What the player is told, in full:
1. Steer left and right anywhere: the floor and both waves.
2. JUMP hops low things and launches you off ramps and lips. Hold it in the air to spin.
3. CROUCH carves hard and ducks under anything that flies.
4. Hit something hard and you wipe out, unless you carry a shield. Trip on something soft and the foam is on your tail; trip again and it gets you.
5. In a tube, go all the way round before the exit.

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
- The only randomness is the seeded generator of section 11, used only to
  build Endless courses. Nothing in `step` is random.
- Every tuning value is a number (flags are 0 or 1), so the tuning panel can
  list them all. Speeds are absolute metres per second.
- Input is quantized (section 2) before every step, in play and in replays.

## 2. Input (one per tick)
```ts
interface Input { steer: number; jump: boolean; crouch: boolean; revive: boolean }
const NO_INPUT: Input = { steer: 0, jump: false, crouch: false, revive: false };
```
| Field | Values | Meaning |
| --- | --- | --- |
| `steer` | -1 to 1 in steps of 0.05, + is right | Sideways steering, on the water and (weaker) in the air |
| `jump` | held flag | The sim detects the press. Riding: hop, or a perfect launch. In the air: hold to spin |
| `crouch` | held flag | Riding: hard carve and duck. In the air: hold to grab. With `jump` in the air: backflip |
| `revive` | flag | Acts only on a wiped state (section 8.3). The game sets it for one tick after the player has paid |

`quantize(i)`: `steer = round(clamp(steer, -1, 1) * 20) / 20` (and -0 becomes
0); the flags are kept. Crouch "toggle" and every touch, tilt or keyboard
detail live in the input layer of the web build and never reach the sim.

## 3. Coordinates and the channel

### 3.1 Coordinates
- `s`: metres along the course. A level file is written in **authored
  metres**; the compiled course is in **world metres**:
  `world = authored * lengthScale` (3.5), and a chunk's speed is
  `waveSpeed * speedScale` (3.5). Both scale together, so every authored gap
  keeps its duration in seconds while the game runs at 35 to 70 m/s.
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
tighter by dividing every hit, pick and launcher half-width by it
(`half / scale`). The view multiplies the drawn cross-section by `scale`.
Heights are never scaled.

Derived each tick (arithmetic only):
- Tube blend `k` for the segment's tube span `[close0, close1)` (world metres,
  -1 if none), with `L = tubeLead` (80):
  `k = 0` if no span or `s < close0 - L` or `s >= close1 + L`;
  `k = (s - (close0 - L)) / L` before the span; `k = 1` inside;
  `k = 1 - (s - close1) / L` after it.
- `inTube = close0 <= s < close1`. `closing = k > 0`.
- Tilt (radians): `open = 0` for `|x| <= a`, else `sign(x) * (|x| - a) / R`;
  `tube = x / Rt`; `tilt = (1 - k) * open + k * tube`.
- Slide profile `p(t) = (4 / PI) * t - (4 / (PI * PI)) * t * |t|`: 0 on the
  floor, 1 at vertical, 0 again at the top of a tube, odd in `t`.
- Wall fraction `w = max(0, (|x| - a) / (W - a))` (0 floor, 1 lip).

### 3.3 Shape for drawing (`section.ts`, not used by `step`)
`crossSection(x, scale, k, t, out)` writes position `(px, py)` and normal:
- open: `|x| <= a`: `(x, 0)`; else `phi = (|x| - a) / R`:
  `(sign * (a + R * sin(phi)), R - R * cos(phi))`.
- tube: `alpha = x / Rt`: `(Rt * sin(alpha), Rt - Rt * cos(alpha))`.
- result: `((1 - k) * open + k * tube) * scale`; normal `(-sin(tilt), cos(tilt))`
  with the blended `tilt` of 3.2. Arc length along `x` is kept for every `k`,
  so widths on screen are the sim's.
The open lips stand 7.75 m high and 24 m apart; in a tube mouth they rise and
close to a circle 10.8 m across. The view uses the same linear `k` as the sim.

## 4. Level data and the compiled course

### 4.1 Level file, format 2 (`levels/<id>.json`)
```ts
interface LevelData { format: 2; id: string; name: string; sky: string; water: string; dark?: boolean; par: number; chunks: Chunk[] }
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
  add?: boolean }        // true = added by the remodel; absent = an item of the original level
```
Ids, names, order, chunk ids, `length`, `waveSpeed`, `radius`, `closeOut` and
`weight` are exactly those of the original files. The original files are kept
unchanged in `levels/legacy/`.

### 4.2 Compile
`compileLevel(d, t)` lays the chunks end to end:
```ts
interface Seg { id: string; biome: number; s0: number; s1: number;      // world metres
  speed: number;          // (waveSpeed ?? t.waveSpeed) * speedScale
  radius: number; scale: number; close0: number; close1: number; tubeLoops: number }
interface CItem { t: string; s: number; x: number;   // world metres, reference metres (x * W)
  air: boolean; h: number; text: string; push: number; len: number; leap: boolean;
  gem: number }           // bit index of a pearl in s order, else -1
interface Biome { name: string; sky: string; water: string; dark: boolean }
interface Course { id: string; endless: boolean; length: number; segs: Seg[]; items: CItem[]; biomes: Biome[];
  speedStep: number;      // levelSpeedStep, or endlessSpeedStep
  capDist: number;        // Endless: distance where speedCap is reached; levels: 0
  par: number; coinsPlaced: number; gems: number }
```
- `s`, `length`, `closeOut` and `len` are multiplied by `lengthScale`; items
  are sorted by `s` (stable). `closeOut` counts only when it has two numbers.
- Defaults: chunk `waveSpeed` is the tuning key `waveSpeed` (12), `radius` is
  `refRadius`, gust `push` `gustPush` (6) and `len` `gustLen` (40 authored),
  berg `bergPush` (12) and `bergLen` (4 authored), sign + if absent.
- Format 1 input (an old editor level from `surfrun.custom`, items with `th`
  and no `x`): `x = m(th)` on the right side with the map of section 10.2,
  `push = sign(push) * gustPush` (or `bergPush`).
- A level may hold at most 30 pearls (`gemMask` is 32-bit). Shipped levels
  hold exactly 6.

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
  crouch: boolean; jumpHeld: boolean; jumpBuf: number;
  launch: Launch; launchTick: number; launchVy: number; perfect: boolean;
  spin: number; flip: number; spinDir: number; grabTicks: number;
  points: number; coins: number; gems: number; gemMask: number;
  combo: number; comboT: number; bestCombo: number;
  lastTrick: number; lastLabel: string; prevLabel: string;
  shield: number; foilT: number; magnetT: number; nitroT: number; invulnT: number; foamT: number;
  pushV: number; pushEnd: number;
  tubeK: number; inTube: boolean; tubeTravel: number; tubeLoops: number; tubeOpen: boolean;
  leapItem: number; leapTick: number; leapX1: number;   // armed leaping shark, -1 if none
  revives: number;
  // run counters, only ever rising
  nAirs: number; nTricks: number; nSpins: number; nFlips: number; nGrabs: number; bestTrick: number;
  nLoops: number; bestTubeLoops: number; nTubes: number; nPerfect: number; nNear: number; nSmash: number;
  nDodge: number; nDuck: number; nStumble: number; nShield: number; nRamp: number; nLipL: number; nLipR: number;
  airTicks: number; wallTicks: number; topSpeed: number;
}
const EV = { LAUNCH: 1, LAND: 2, WIPE: 4, FINISH: 8, PICKUP: 16, STUMBLE: 32, SHIELD: 64, REVIVE: 128,
  SPEEDUP: 256, TUBE_WARN: 512, TUBE_IN: 1024, LOOP: 2048, TUBE_OPEN: 4096, TUBE_OUT: 8192,
  PERFECT: 16384, NEAR: 32768, SMASH: 65536, LEAP: 131072, DODGE: 262144, BOOST: 524288,
  COMBO_BREAK: 1048576, PUSH: 2097152 };
```
`createState(course, t)`: everything 0, `''`, `false` or -1 (`leapItem`),
except `mode = 'ride'`, `v = cruise(0)` (section 6.3), `spinDir = 1`,
`shield = startShields` (0), `nitroT = headStartTime` (0), `topSpeed = v`.

## 6. Tick order
**Before anything:** if `prev.mode` is `done`, return `prev` (with `ev` 0 and
`hits` empty). If it is `wiped`: when `input.revive` and
`prev.revives < reviveMax` (1) apply the revive of section 8.3 and return;
otherwise return `prev` (with `ev` 0 and `hits` empty).

Otherwise copy the state, `tick += 1`, `ev = 0`, `hits = []`, `dt = 1 / tickHz`,
then:

### 6.1 Segment, tube blend, timers
1. While `s >= segs[seg].s1` and a next segment exists: `seg += 1`.
2. `scale`, `tubeK`, `inTube`, `closing` from section 3.2 with the current `s`.
3. `foilT`, `magnetT`, `invulnT`, `foamT` each fall by `dt` to a floor of 0.
   `nitroT` likewise; on the tick it reaches 0 from above,
   `invulnT = max(invulnT, nitroGrace)` (1).
4. `push = s < pushEnd ? pushV : 0`.

### 6.2 Input edges
`steer = clamp(input.steer, -1, 1)`. If `input.jump` and not `prev.jumpHeld`:
`jumpBuf = jumpBufferTicks` (12); else `jumpBuf = max(0, jumpBuf - 1)`.
`pressed` = that rising edge. `jumpHeld = input.jump`; `crouch = input.crouch`.

### 6.3 Forward speed
```
steps  = floor(s / speedStepDist)                         // speedStepDist 400
base   = segs[seg].speed + steps * course.speedStep       // levelSpeedStep 1.5, endlessSpeedStep 2.5
cruise = min(speedCap, base)                              // speedCap 70
if course.endless and base >= speedCap and s > course.capDist:
    cruise = min(speedMax, speedCap + floor((s - course.capDist) / overdriveDist) * overdriveStep)   // 80, 1000, 1
```
If `steps > speedLevel`: `speedLevel = steps`, set `SPEEDUP`.
`target = cruise * (nitroT > 0 ? nitroMul : 1)` (1.5).
`v += (target - v) * min(1, speedRelax * dt)` (1.2). `topSpeed = max(topSpeed, v)`.
Speed is automatic, rises with distance (never with score), and is the same on
the water and in the air.

### 6.4 Sideways move
Riding:
```
vmax   = steerSpeed * (crouch ? crouchSpeedMul : 1)       // 15, 1.75
rate   = steerRate  * (crouch ? crouchRateMul  : 1)       // 9, 2
target = steer * vmax - wallSlide * p(tilt) + push        // wallSlide 7
```
In the air: `target = steer * airSteerSpeed` (10), `rate = airSteerRate` (5).
Then `vx += (target - vx) * min(1, rate * dt)`; `dx = vx * dt`; `x += dx`.
If riding and `w > 0`: `wallTicks += 1`.

Consequences to keep when tuning: distance moved equals `steerSpeed` times
hold time (a 4-tick tap is 1 m, a quarter-second hold is one lane); holding
into a wall still climbs at 8 m/s; letting go slides you to the floor; a steer
of about 0.47 holds a line at vertical.

### 6.5 Bounds
- Riding, `inTube`: `tubeTravel += dx`. If `x > W`: `x -= 2 * W`; if
  `x <= -W`: `x += 2 * W`. `n = floor(|tubeTravel| / (2 * W))`; while
  `tubeLoops < n`: `tubeLoops += 1`, `nLoops += 1`, `combo += 1` (section 9.2),
  `points += tubeLoopScore * comboMult(combo)` (500), set `LOOP`; if
  `tubeLoops >= segs[seg].tubeLoops` and not `tubeOpen`: `tubeOpen = true`,
  set `TUBE_OPEN`. `bestTubeLoops = max(bestTubeLoops, tubeLoops)`.
  If `nitroT > 0` and not `tubeOpen`: `tubeOpen = true`, set `TUBE_OPEN`.
- Riding, not `inTube`, `|x| >= W`: let `side = sign(x)`.
  If not `closing` and `vx * side >= lipMinSpeed` (4): **lip launch**:
  `x = side * W`, `vx = -side * lipKick` (5), `launch('lip', lipVy)` (13),
  `nLipR` or `nLipL` += 1. Otherwise `x = side * W`, `vx = 0` (you ride the
  crest; nobody launches by drifting, and never while a tube is forming).
- In the air: if `launch == 'hop'` and `tick - launchTick <= perfectEarlyTicks`
  (12) and `|x| >= W` and `vx * sign(x) >= lipMinSpeed` and not `closing`: the
  hop becomes a perfect lip launch (`x = side * W`, `vx = -side * lipKick`,
  `launch('lip', lipVy)` with `perfect` forced). Then clamp `x` to `[-W, W]`.

`launch(kind, vy)`: `mode = 'air'`, `launch = kind`, `launchTick = tick`,
`launchVy = vy`, `vh = vy`, `spin = flip = 0`, `grabTicks = 0`, `nAirs += 1`,
set `LAUNCH`. For `lip`, `ramp` and `vent`: if `jumpBuf > 0` (or forced):
`perfect = true`, `vh = vy * perfectMul` (1.2), `points += perfectBonus *
comboMult(combo)` (50), refresh the combo timer, `nPerfect += 1`, `jumpBuf = 0`,
set `PERFECT`; else `perfect = false`. For `hop`: `perfect = false`, `h` keeps
its value (0).

### 6.6 Vertical
Riding (and still riding after 6.5): if `jumpBuf > 0` and not `inTube`:
`jumpBuf = 0`, `launch('hop', jumpVy)` (11). No hops inside a tube.

In the air (including the tick of a launch):
1. Late perfect: if `pressed` and `launch` is `lip`, `ramp` or `vent` and not
   `perfect` and `tick - launchTick <= perfectLateTicks` (6) and
   `tick > launchTick`: `perfect = true`, `vh += (perfectMul - 1) * launchVy`,
   bonus and counters as in `launch`.
2. `vh -= gravity * dt` (30); `h += vh * dt`; `airTicks += 1`.
3. Tricks (section 9.1).
4. If `h <= 0`: land (section 9.1).

Air times at the starting values: hop 0.73 s (apex 2.0 m); lip 0.87 s; ramp
1.0 s (3.75 m); vent 1.13 s; perfect ramp 1.2 s (5.4 m); perfect vent 1.36 s.
A late perfect adds the same speed a little later, so slightly less height.

### 6.7 Advance
`s += v * dt`. If riding, not `inTube` and `combo > 0`: `comboT -= dt`; at
`comboT <= 0`: `combo = 0`, `comboT = 0`, set `COMBO_BREAK`.

### 6.8 Arm a leaping shark
If `leapItem == -1`: scan items from `nextItem` while
`item.s - s <= v * sharkLeapLead` (1.0 s). For the first `jetski` with `leap`:
`leapItem` = its index, `leapTick = tick`,
`leapX1 = clamp(x, -(a + sharkReach), a + sharkReach)` (2), set `LEAP`. Stop
the scan there. The shark is now aimed at where the rider was.

### 6.9 Items
While `items[nextItem].s <= s`: `touch(item)` (section 7); if it had an effect
push its index on `hits`; `nextItem += 1`; stop if the rider wiped out. If
wiped, return.

### 6.10 Tube events (using `s` before and after 6.7 on this tick)
- Warn: the first tick with `close0 - s <= v * tubeWarn` (3 s) for a span
  ahead: set `TUBE_WARN`.
- Enter (`s` crossed `close0`): `tubeTravel = 0`, `tubeLoops = 0`,
  `tubeOpen = (segs[seg].tubeLoops == 0) or (nitroT > 0)`, `nTubes += 1`, set
  `TUBE_IN`.
- Exit (`s` crossed `close1`): set `TUBE_OUT`. If not `tubeOpen`: hard hit,
  cause `closeout` (section 8.1). If the rider survives, `tubeOpen = true`.
  The rider keeps `x`; the top of the tube unrolls into the two lips.
- In the air inside a tube nothing wraps and no travel is counted.

### 6.11 Finish
If `s >= course.length` and the mode is `ride` or `air`: `mode = 'done'`,
`points += finishBonus` (500), set `FINISH`.

## 7. Items
All tests are made on the tick the rider passes the item. `ix = itemX(item,
tick, t)` (section 7.2). `d = |x - ix|`; inside a tube, if `d > W` then
`d = 2 * W - d`. A half-width `q` is tested as `d <= q / scale`.
`top = h + (crouch and mode == 'ride' ? crouchHeight : standHeight)` (1.0, 1.8).

Pick test for every pickup: `magnetT > 0 and d <= magnetRadius` (8, any
height), or, for a normal pickup, `d <= pickHalfWidth` (1.4) and `h <= pickMaxH`
(1.6); for an `air` pickup, `d <= airPickHalfWidth` (1.8) and `h >= airPickMinH`
(0.8). A pick sets `PICKUP`.

"On the water" below means `foilT == 0` and `h <` the item's height. While
`foilT > 0` the rider hovers over everything that floats. While `nitroT > 0`
the rider is immune, and the four static hazards are **smashed** instead:
`points += smashScore * comboMult(combo)` (50), refresh the combo timer,
`nSmash += 1`, set `SMASH`.

| id (graphic) | Rule |
| --- | --- |
| `dollar` (gold coin) | pick: `coins += 1` |
| `pearl` (blue gem) | pick: `gems += 1`, `gemMask` bit `item.gem` set, `points += gemScore` (100, not multiplied) |
| `wax` (code-built) | pick: if `shield < shieldMax` (1) then `shield += 1`, else `points += waxFullScore` (100) |
| `foil` (code-built) | pick: `foilT = foilTime` (6): hover |
| `magnet` | pick: `magnetT = magnetTime` (8) |
| `nitro` (rocket board) | pick: `nitroT = nitroTime` (3), set `BOOST` |
| `rock` | `d <= hitHalfWidth` (1.0) on the water, height `rockHeight` (1.2): hard hit `rock`. A hop clears it |
| `coral` (buoy) | same, height `coralHeight` (2.4): hard hit `coral`. Go round, or clear it from a ramp or lip |
| `kelp` (crate) | same, height `kelpHeight` (1.2): **soft hit** |
| `ice` (code-built) | moves (7.2); height `iceHeight` (1.6): hard hit `ice` |
| `surfer` (code-built rival) | moves; height `surferHeight` (2.0): hard hit `crash`. Never smashed: the rocket passes through |
| `jetski` (shark fin) | moves. Without `leap`: on the water, height `finHeight` (1.4): hard hit `shark`. With `leap`: see 7.1. Never smashed |
| `jelly` (code-built) | hovers from `jellyLow` (1.2) to `jellyHigh` (3.2): if `d <= hitHalfWidth` and `top > jellyLow` and `h < jellyHigh`: soft hit. Foil does not help. Duck or go round |
| `gust`, `berg` | always: `pushV = item.push`, `pushEnd = item.s + item.len`, set `PUSH` |
| `bolt` | always an effect; if riding with `w >= boltMinWall` (0.5): `nitroT = max(nitroT, boltTime)` (1.5), `points += boltScore * comboMult(combo)` (100), set `BOOST` ("ride high") |
| `ramp` (new, code-built) | riding, not `closing`, `d <= rampHalfWidth` (1.8): `launch('ramp', rampVy)` (15), `nRamp += 1`. In the air with `launch == 'hop'` and `tick - launchTick <= perfectEarlyTicks` and `d <= rampHalfWidth`: the same launch with `perfect` forced |
| `vent` | as `ramp` with `ventHalfWidth` (1.8) and `ventVy` (17) |
| `prompt` | no rule |

Near miss: passing a `rock`, `coral`, `ice`, `surfer` or non-leaping `jetski`
on the water without a hit, with `d <= nearMissWidth / scale` (2.0), not
immune: `points += nearMissScore * comboMult(combo)` (25), refresh the combo
timer, `nNear += 1`, set `NEAR`.

Launch speeds (`jumpVy`, `lipVy`, `rampVy`, `ventVy`) are multiplied by the
board's `pop` in `applyLoadout`, not in `step`.

### 7.1 Leaping shark
A `jetski` with `leap` is harmless as a fin. It is armed in 6.8, one second
before the rider reaches it, and lands on `leapX1`. When the rider passes it
(`touch`), with `leapItem` equal to its index:
- hit zone: `|x - leapX1| <= sharkHalfWidth / scale` (1.3) and
  `top > sharkBelly` (1.4) and `h < sharkTop` (2.6);
- in the zone and not immune (`invulnT`, `nitroT`): hard hit `shark`;
- otherwise: `points += sharkDodgeScore * comboMult(combo + 1)` (100),
  `combo += 1`, `comboT = comboTime`, `nDodge += 1`, set `DODGE`; and if the rider was inside the
  width but under the belly, `nDuck += 1`.
Then `leapItem = -1`. So: move a lane, or crouch and let it sail over, or be
high on a wall where it cannot reach (`sharkReach`). Standing still, or
hopping into it, is a hit. If it was never armed (rider revived on top of it)
it does nothing. The view draws the leap from the fin's position at `leapTick`
to `leapX1`, head-high as the rider arrives.

### 7.2 Moving items
`itemX(item, tick, t)` with `time = tick / tickHz`,
`tri(ph) = 4 * |ph - floor(ph + 0.5)| - 1`:
- `ice`: `side = item.x < 0 ? -1 : 1`;
  `d = ((|item.x| - iceDrift * time) % W + W) % W` (3.4 m/s);
  `x = side * d`. It slides down its wall to the centre and starts again.
- `jetski`: `ph = time / sharkPeriod + item.s * moverPhasePerM` (4 s, 0.0037);
  `x = clamp(item.x + sharkAmp * tri(ph), -(a + sharkReach), a + sharkReach)` (4.5).
- `surfer`: same form with `surferPeriod` (7) and `surferAmp` (6), clamped to
  `[-(W - 1), W - 1]`.
- everything else: `item.x`.
This is the only item position function; `touch`, the bots and the view use it.

## 8. Hits, the foam and the revive

### 8.1 Hard hit (`rock`, `coral`, `ice`, `crash`, `shark`, `closeout`, `foam`)
```
if invulnT > 0 or nitroT > 0: nothing            // closeout is the one exception: only tubeOpen avoids it
else if shield > 0: shield -= 1; invulnT = hitGrace (1.2); combo = 0; comboT = 0; nShield += 1; set SHIELD
else: mode = 'wiped'; cause = cause; set WIPE
```
One hit is a wipeout unless a shield bubble is carried. There are no hearts.

### 8.2 Soft hit (crate, jellyfish, bad landing) and the foam
```
if invulnT > 0 or nitroT > 0: nothing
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
`invulnT = reviveGrace` (2.5), `foamT = 0`, `combo = 0`, `comboT = 0`,
`tubeOpen = true`, `leapItem = -1`, `revives += 1`, `ev = REVIVE`. The flag is
part of the recorded input, so a revived run replays exactly. Paying for it is
the game's business, never the sim's.

## 9. Tricks, combo, score

### 9.1 Air tricks
`TRICKS` is `data/tricks.json`: `xpPerLevel`, `spin {name, score, level}`,
`flip {...}`, `grabs [{name, mult, level}]`. A trick is usable when its
`level <= trickLevel` (99 in the file; the game passes the player level).
`grabIndex` (1) is the 1-based grab the player has equipped.

Each air tick, with `J = input.jump`, `C = input.crouch`:
- `launch == 'hop'`: if `J`: `spin += spinDir * spinRateDeg * dt` (500). Nothing else.
- big air (`lip`, `ramp`, `vent`):
  - `J` and `C` and the flip is usable: `flip += flipRateDeg * dt` (500).
  - else `J`: on the first spinning tick of this air, `spinDir = steer < 0 ? -1 : steer > 0 ? 1 : spinDir`; `spin += spinDir * spinRateDeg * dt`.
  - else `C` and the equipped grab is usable: `grabTicks += 1`.
  - an axis that is not being rotated this tick squares up: it moves toward
    `360 * round(angle / 360)` by at most `squareRateDeg * dt` (360). Less than
    half a turn unwinds, more completes. Letting go is always safe.

Landing (`h <= 0`): `h = 0`, `vh = 0`, `mode = 'ride'`,
`x = clamp(x, -(W - lipLandMargin), W - lipLandMargin)` (1.5), set `LAND`.
- Hop: no score, no combo, never a stumble. `spin = 0`. A hop spin is for show.
- Big air: `off = max(offUpright(spin), offUpright(flip))` with
  `offUpright(d) = min(|d| % 360, 360 - |d| % 360)`.
  - `off > landToleranceDeg` (45, times the board's `land`): soft hit (8.2);
    `lastTrick = 0`, `lastLabel = ''`.
  - else `turns = round(|spin| / 360)`, `flips = round(|flip| / 360)`,
    `grabbed = grabTicks >= grabMinTicks` (10);
    `pts = turns * spin.score + flips * flip.score + (grabbed ? grabTicks * dt * grabScorePerSec * grab.mult : 0)` (200, 300, 300 per second).
    Label parts joined with `" + "`: `"<turns*360> Spin"`, `"Backflip"` or
    `"<n>x Backflip"`, the grab name. If `pts > 0`: when
    `off <= cleanLandDeg` (12) add `cleanBonus` (100) and prefix `"Clean "`;
    when the label equals `prevLabel` multiply by `staleMul` (0.5);
    `combo += 1`, `comboT = comboTime`, `bestCombo = max`; `pts *= comboMult(combo)`;
    `points += pts`; counters (`nTricks`, `nSpins += turns`, `nFlips += flips`,
    `nGrabs`, `bestTrick`); `prevLabel = label`.
    `lastTrick = pts`, `lastLabel = label`.
  - `spin = flip = 0`, `grabTicks = 0`, `launch = ''`.

What fits at the starting values: ramp 500 degrees (a 360 with room, or a
backflip, or a 360 plus a short grab); perfect ramp 600; perfect vent 680,
which lands as a 720 inside the tolerance; a board with `pop` 1.1 or more
makes the 720 clean.

### 9.2 Combo
`comboMult(n) = n <= 0 ? 1 : min(comboMax, 1 + comboStep * (n - 1))` (5, 0.5).
A landed trick, a tube loop and a shark dodge add a step and set
`comboT = comboTime` (5). "Refresh the combo timer" (perfect launch, near miss,
smash, bolt) means: if `combo > 0` then `comboT = comboTime`. The timer runs
only while riding outside a tube (6.7). A stumble or a popped shield resets it.

### 9.3 Score
`score(st, t) = floor(st.s) + coinScore * st.coins + floor(st.points)` (10).

### 9.4 Finishing, par and stars
- Finishing is reaching `course.length` alive, on the water or in the air. A
  revive still counts. Endless ends by wipeout (or at the end of the course).
- `par` is stored in the level file: midway between the clean bot's score and
  the trick bot's score, rounded to 100 (`tools/par.ts`). A test proves the
  trick bot reaches it on at least one of five fixed seeds.
- Stars are awarded by the meta-game from the `RunSummary`: **Flag** = finished;
  **Trophy** = finished with `score >= par`; **Gems** = all six blue gems of
  the level found, across any number of runs (`gemMask` OR-ed into the save).

### 9.5 Run summary
```ts
interface RunSummary { level: string; endless: boolean; seed?: number; finished: boolean; cause: Cause;
  ticks: number; seconds: number; dist: number; score: number; par: number;
  coins: number; coinsPlaced: number; gems: number; gemMask: number; bestCombo: number;
  airs: number; tricks: number; spins: number; flips: number; grabs: number; bestTrick: number;
  loops: number; bestTubeLoops: number; tubes: number; perfects: number; nearMisses: number; smashes: number;
  dodges: number; ducks: number; stumbles: number; shieldsUsed: number; ramps: number; lipLeft: number; lipRight: number;
  airSeconds: number; wallSeconds: number; topSpeed: number; revives: number;
  hitless: boolean }      // no stumble, no shield used, no revive
```
`summarize(st, course, t, seed?)` is the only object the meta-game reads.

## 10. Conversion of the original levels
`tools/migrate-levels.ts` is a pure function of `levels/legacy/<id>.json`,
`levels/overrides.json` and `levels/par.json`; `npm run levels` writes
`levels/<id>.json`. It uses no clock and no random numbers: where a choice is
needed it uses `hash = FNV-1a(chunk.id + ':' + itemIndex)`. A test re-runs it
and requires byte-identical files, and requires that, with `add` items
removed, every chunk holds the legacy items one for one, in order, with the
same `t`, `s`, `air` and `text`. That test is the proof that the levels were
converted and not replaced.

### 10.1 What is copied unchanged
Level id, name, order, `sky`, `water`, `dark`; chunk ids, `length`,
`waveSpeed`, `radius`, `closeOut`, `weight`; each item's `t`, `s`, `air`,
`text`, `len`. Prompt ids stay (`carve`, `pump`, `rock`, `launch`, `trick`,
`stall`, `kelp`, `power`, `finish`); the web build gives them new words.
`tubeLoops` is added: 1 on `storm-close`, `arctic-close` and `lava-close`,
0 (absent) on `coral-closeout` and `night-close`.

### 10.2 From the old angle `th` to `x`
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
5. **Pickups.** `x = side * m(th)`. Legacy `air` pickups keep `air` and are
   re-hung on the lip-launch arc of their side: in a group (gaps of 12 m or
   less) the j-th sits at `|x| * W = max(W - 4.5, W - lipKick * (0.15 + dS_j / vChunk))`
   where `dS_j` is its world distance from the first of the group and `vChunk`
   the chunk's speed, with display height `h` from the lip arc.
6. **Hazards.**
   - H0: a hazard that sat on a pickup (within 12 degrees and 3 m) stays on it.
   - H1: a trough hazard (`th <= 12`) goes to one of three floor lanes,
     `x = -0.215, 0, +0.215`, chosen by `hash % 3`; the first of each chunk
     takes the centre lane (so an idle rider still fails). Step to the next
     lane until it is 1.5 m clear of any pickup within 3 m and the three lanes
     are never all blocked within 1.5 s of travel.
   - H2: a low partner (`th` 12 to 50, within 4 m of an H1 hazard) takes the
     neighbouring lane on the side of its run: a two-lane gate.
   - H3: everything else, including `ice`, `surfer`, `jetski`, `vent`,
     `jelly`, `foil`, `magnet`, `nitro` and `bolt`: `side * m(th)` with the
     side of the nearest run.
7. **Pushes.** `gust`: `push = side * sign(old) * gustPush * |old| / 45`;
   `berg`: `side * sign(old) * bergPush * |old| / 140`, with the side of the
   nearest run ("up the wall" becomes "toward that run's wave").
8. **Sharks.** Every legacy `jetski` gets `leap: true`, except in a level's
   first chunk that has one.

### 10.3 Enrichment (all `add: true`, generated by the same tool)
| Level | Trail fill | Ramps | Added sharks (leap) | Gems legacy + added | Tube (authored m) | Lip lines | Coins placed (target, +/-10%) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Sunset Cove | yes | 3 | 1 (no leap, with the `kelp` prompt chunk) | 3 + 3 | none | 2 | 250 |
| Coral Shallows | yes | 4 | 2 (1) | 6 + 0 | 780 to 860, loops optional | 3 | 310 |
| Bioluminescent Night | yes | 3 | 2 (1), plus 3 floor `jelly` | 5 + 1 | 635 to 720, loops optional | 2 | 265 |
| Hurricane Alley | yes | 4 | 0 (its 3 fins leap) | 4 + 2 | 875 to 960, one loop | 3 | 320 |
| Arctic Fjord | yes | 4 | 2 (2) | 5 + 1 | 875 to 960, one loop | 3 | 345 |
| Lava Tubes | yes | 2 (its 7 vents launch) | 2 (1) | 5 + 1 | 675 to 760, one loop | 2 | 255 |

- **Trail fill.** Between two consecutive non-air coins of a run, one coin at
  the midpoint (`s` and `x` averaged). Trails read as trails at 35 m/s and up.
- **Ramp.** In the lane of a cluster of two or more static hazards, 6
  authored metres before it; the cluster is completed to a row of three
  across the floor lanes; five `air` coins at flight times 0.2, 0.35, 0.5,
  0.65, 0.8 s at the cruise speed of that spot. Checked: at 21 world metres
  the row is crossed 0.60 s after the ramp at 35 m/s and 0.30 s at 70 m/s,
  both inside the 0.2 to 0.8 s in which a ramp air is above a buoy (2.4 m).
  No hard hazard in the ramp's lane for the next 26 authored metres (landing
  at top speed). Not within 60 authored metres of another ramp, never where
  `closing`.
- **Lip line.** On the wall the chunk's main run is not using: six coins from
  the wall foot (`|x| = 0.34`) to the lip over 20 authored metres, then three
  `air` coins on the return arc. Every second line of a level carries an
  added gem at the top.
- **Tube.** A spiral of 16 coins that follows a rider who simply holds one
  side from the mouth (so following the gold completes the loop), one gem at
  the top seam (`x = 1`) halfway through where a gem is owed, and a `wax`
  shield on the centre line 12 authored metres before the first tube that
  requires a loop (Hurricane Alley).
- **Floor trail.** A coin every 8 authored metres through the open lane
  wherever the main run is on a wall.
- **Added gems** sit on detours: above a ramp arc (needs the perfect launch),
  at the top of a lip line, in the tube.
- `levels/overrides.json` (`{ <chunkId>: { add: Item[], remove: number[] } }`)
  holds hand fixes; `remove` may only name `add` items.

### 10.4 Checks (`tools/level-lint.ts`, run by the tests)
- The clean bot finishes every level; an idle rider wipes out on every level.
- Moves the player is forced to make are 0.9 s or more apart at the top speed
  of that spot; one floor lane is always open through any 1.5 s window.
- No hazard within 1.5 m of a coin it did not sit on in the original.
- Leaping sharks are 1.6 s or more from launchers, tube mouths and each other.
- Nothing hard within 1.2 s after a tube exit or in the last 60 authored
  metres of a level.
- Every tube lasts at least 1.6 times the standing loop time at its speed.
  Checked at the starting values: the five tubes last 5.0 to 5.8 s; a loop
  takes about 2.7 s holding one side (the slide slows the climb and speeds the
  fall) and about 1.4 s crouched.
- Coins placed are within 10% of the table; pearls are exactly six.

Resulting runs (start speed, end speed, world length, time): Sunset Cove 35 to
49 m/s, 3360 m, about 80 s; Coral Shallows 42 to 59, 3815 m, 76 s;
Bioluminescent Night 44 to 58, 3325 m, 65 s; Hurricane Alley 45.5 to 62,
4165 m, 77 s; Arctic Fjord 47 to 64, 4165 m, 75 s; Lava Tubes 52.5 to 68,
3500 m, 58 s.

## 11. Endless mode
`buildEndless(levels, seed, tuning, total = 60000)` builds one long course
(`total` in world metres). `levels` is `levels/campaign.json` `endlessPool`,
in that order; the course's biome list is that list. `course.endless = true`,
`speedStep = endlessSpeedStep`, every segment's `speed` is
`endlessWaveSpeed * speedScale` (10, so 35 m/s: chunk wave speeds are ignored,
speed never drops at a biome change), and
`capDist = speedStepDist * ceil((speedCap - speed) / endlessSpeedStep)` (5600).
Speed therefore runs 35 m/s rising 2.5 every 400 m to 70 at 5600 m (about
1 min 55 s), then 1 more per 1000 m to `speedMax` 80.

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
Build, in authored metres, with running distance `S = 0`, `prev = -1`,
`lastTube = -10000`, and `n = 0, 1, 2, ...` while `S * lengthScale < total`
(tested once per biome section):
1. `b = floor(next() * levels.length)`; if `n == 0` then `b = 0` (the run
   always starts in the first biome; the draw is still made); else if
   `b == prev` then `b = (b + 1) mod levels.length`. `prev = b`.
2. `pool` = that level's chunks with `(weight ?? 1) > 0`, in file order;
   `sum` = total of their weights.
3. Transition chunk: id `transition-<n>`, length 80, default radius, no tube,
   `side = n even ? 1 : -1`: five `dollar` at `s = 20, 30, 40, 50, 60`,
   `x = 0.2 * side`; a `ramp` at `s = 66`, `x = 0.2 * side`; three `air`
   `dollar` at `s = 69, 72, 75`, same `x`.
4. `end = S + endlessBiomeLength` (1000). While `S < end`:
   `r = next() * sum`; walk the pool subtracting each weight and take the
   first chunk where `r <= 0` (if none, the first chunk of the pool).
   Tube spacing: if the pick has a `closeOut` and
   `S - lastTube < endlessTubeMinGap` (250), take instead the next chunk in
   pool order without one; if the pick has none and
   `S - lastTube > endlessTubeMaxGap` (450) and the pool has a chunk with a
   `closeOut`, take the first such chunk instead. `mirror = next() < 0.5`
   (always drawn). Add the chunk with its `prompt` items removed, with every
   `x` and `push` negated when `mirror`, with `tubeLoops = n >= 2 ? 1 : 0`;
   if it has a `closeOut`, `lastTube = S + closeOut[1]`.
Every segment records its biome index `b`. Items are compiled and sorted as in
section 4.2. Pearls in Endless have `gem = -1` (they score but set no bit).
The same seed always gives the same course. A replay stores the seed.

## 12. Boards, upgrades, trick unlocks
`data/boards.json`: `{ id, name, price, desc, turn, land, pop }`.
`data/upgrades.json`: `{ id, name, keys: { <tuningKey>: number[] }, prices: number[] }`
(the value of each key at upgrade level 1, 2, ...; level 0 is the tuning default).
```ts
applyLoadout(t: Tuning, board: Board, upgrades: Record<string, number>, playerLevel: number, grabIndex: number): Tuning
```
returns a copy with `steerSpeed * board.turn`; `landToleranceDeg * board.land`;
`jumpVy`, `lipVy`, `rampVy`, `ventVy` each `* board.pop`; every key of every
owned upgrade set to its value; `trickLevel = playerLevel`; `grabIndex`. The
replay stores this complete tuning, so board, upgrades and level never need to
be known to replay a run. `STOCK` is the Daily Challenge loadout: the first
board, no upgrades, `trickLevel` 99, `grabIndex` 1, `reviveMax` 0.

Player level from lifetime `xp`: `playerLevel(xp) = 1 + floor(sqrt(max(0, xp) / xpPerLevel))`
(`xpPerLevel` 4000 in `tricks.json`); `xpForLevel(n) = xpPerLevel * (n - 1)^2`.
Unlock levels in `tricks.json`: Spin 1 (200 points), Rail Grab 1 (x1), Tail
Grab 2 (x1.3), Backflip 3 (300), Stalefish 5 (x1.6), Indy 8 (x1.9), Method 12
(x2.2), Rocket Air 16 (x2.5), Superhero 20 (x3.0). One grab is equipped at a
time, so the controls never grow.

## 13. Exported contract (`sim/src/index.ts`)
```ts
type Tuning = typeof import('../data/tuning.json');
const DEFAULT_TUNING: Tuning; const TRICKS; const BOARDS: Board[]; const UPGRADES: Upgrade[]; const STOCK: Tuning; const EV; const NO_INPUT: Input;
compileLevel(d: LevelData, t?: Tuning): Course
buildEndless(levels: LevelData[], seed: number, t?: Tuning, total?: number): Course
createState(c: Course, t?: Tuning): SimState
step(prev: SimState, input: Input, t: Tuning, c: Course): SimState
score(st: SimState, t: Tuning): number
comboMult(n: number, t: Tuning): number
cruiseAt(s: number, seg: Seg, c: Course, t: Tuning): number          // section 6.3 without nitro
itemX(it: CItem, tick: number, t: Tuning): number
summarize(st: SimState, c: Course, t: Tuning, seed?: number): RunSummary
applyLoadout(t, board, upgrades, playerLevel, grabIndex): Tuning
playerLevel(xp: number): number; xpForLevel(level: number): number; rng(seed: number): () => number
// section.ts (drawing and tools only)
halfWidth(t: Tuning): number                                          // W
tubeK(s: number, seg: Seg, t: Tuning): number
tiltAt(x: number, k: number, t: Tuning): number
crossSection(x: number, scale: number, k: number, t: Tuning, out: { px: number; py: number; nx: number; ny: number; tilt: number }): void
// replay.ts
quantize(i: Input): Input
type Frame = [steer20: number, flags: number, count: number]         // flags: bit0 jump, bit1 crouch, bit2 revive
interface Replay { version: 3; level: string; seed?: number; tuning: Tuning; frames: Frame[]; name?: string; about?: string;
  checkpoints?: { tick: number; s: number; v: number; x: number; vx: number; h: number; points: number; coins: number; mode: Mode }[];
  expect: { ticks: number; s: number; score: number; coins: number; gems: number; mode: Mode; cause: Cause } }
class Recorder { frames: Frame[]; push(i: Input): void; finish(c: Course, t: Tuning, end: SimState, seed?: number): Replay }
decodeFrames(frames: Frame[]): Input[]; runReplay(r: Replay, c: Course): SimState; replayMatches(r: Replay, end: SimState): boolean
```

## 14. Tuning keys and starting values
- World: `tickHz 60, refRadius 4, floorHalf 5.5, wallRadius 6.6, lipAngleDeg 100, lengthScale 3.5, speedScale 3.5, waveSpeed 12, tubeLead 80, tubeWarn 3`.
- Speed: `speedRelax 1.2, speedStepDist 400, levelSpeedStep 1.5, speedCap 70, endlessWaveSpeed 10, endlessSpeedStep 2.5, overdriveStep 1, overdriveDist 1000, speedMax 80, nitroMul 1.5, stumbleSpeedMul 0.75, reviveSpeedMul 0.8`.
- Steering: `steerSpeed 15, steerRate 9, crouchSpeedMul 1.75, crouchRateMul 2, wallSlide 7, airSteerSpeed 10, airSteerRate 5, lipMinSpeed 4, lipKick 5, lipLandMargin 1.5`.
- Air: `jumpVy 11, gravity 30, jumpBufferTicks 12, lipVy 13, rampVy 15, ventVy 17, perfectMul 1.2, perfectEarlyTicks 12, perfectLateTicks 6, perfectBonus 50`.
- Tricks and combo: `spinRateDeg 500, flipRateDeg 500, squareRateDeg 360, landToleranceDeg 45, cleanLandDeg 12, cleanBonus 100, staleMul 0.5, grabScorePerSec 300, grabMinTicks 10, grabIndex 1, trickLevel 99, comboTime 5, comboStep 0.5, comboMax 5`.
- Score: `coinScore 10, gemScore 100, tubeLoopScore 500, nearMissScore 25, smashScore 50, sharkDodgeScore 100, boltScore 100, waxFullScore 100, finishBonus 500`.
- Sizes: `pickHalfWidth 1.4, pickMaxH 1.6, airPickHalfWidth 1.8, airPickMinH 0.8, magnetRadius 8, hitHalfWidth 1, nearMissWidth 2, rampHalfWidth 1.8, ventHalfWidth 1.8, sharkHalfWidth 1.3, standHeight 1.8, crouchHeight 1, rockHeight 1.2, kelpHeight 1.2, finHeight 1.4, iceHeight 1.6, surferHeight 2, coralHeight 2.4, jellyLow 1.2, jellyHigh 3.2, sharkBelly 1.4, sharkTop 2.6`.
- Timers and protection: `foilTime 6, magnetTime 8, nitroTime 3, nitroGrace 1, boltTime 1.5, boltMinWall 0.5, hitGrace 1.2, stumbleGrace 0.6, foamChase 6, reviveGrace 2.5, reviveMax 1, startShields 0, shieldMax 1, headStartTime 0`.
- Movers and pushes: `iceDrift 3.4, sharkAmp 4.5, sharkPeriod 4, sharkReach 2, sharkLeapLead 1, surferAmp 6, surferPeriod 7, moverPhasePerM 0.0037, gustPush 6, gustLen 40, bergPush 12, bergLen 4`.
- Endless: `endlessBiomeLength 1000, endlessTubeMinGap 250, endlessTubeMaxGap 450`.
- Removed with the old rules: `barrelRadius, startLead, startGap, maxGap, turnRateDeg, turnSpeedFalloff, wavePushDeg, climbCost, dropGain, cruiseOffset, highLineBonus, min/maxSpeedOffset, flatBonus, stallRate, stallFloorOffset, launchMinOffset, launchVy, launchVyPerSpeed, airGravity, landThetaDeg, landBoost, perfectLandDeg, landBonus, comboTimeMax, waxTime, barrelBonus*, every *Deg hit width, kelpSlow, stunTime, nitroBoost, closeOutSpeedMul, pearlValue, jetski*, surferAmpDeg, iceDriftDeg, gustPushDeg, bergPushDeg, boltMinThetaDeg, ventVy (re-valued), endlessSpeedRamp`.

## 15. Replays and the parity tests
A replay file (`replays/*.json`) is the `Replay` of section 13, version 3.
- `tuning` is the complete tuning the run used. Load it from the replay.
- `frames` is run-length encoded input `[steer * 20, flags, count]`; apply the
  same input for `count` ticks. The counts add up to `expect.ticks`.
- `level` is a level id, or `endless` (build with `seed`).
- `checkpoints` are taken after every 300th tick to find where a port first
  diverges. Whole-number floats appear as JSON integers.

A port passes a replay when `ticks`, `coins`, `gems`, `mode`, `cause` and
`score` match exactly and `s` matches within 1e-6. The package holds 30
replays: for each of the six levels a clean run and a trick run (12); three
idle runs; four Endless runs (two clean, two trick, one of them past 6000 m);
three boards; and eight rule probes: a tube loop, a tube close-out, a shield
hit, a stumble into the foam, a revive, a perfect ramp, a shark ducked, a
rocket smash. Between them they must touch every item id of section 7 plus a
leap, a lip launch on each side and a required loop, or generation fails.

Tests in the web repo that state the rules: one unit test per rule of sections
6 to 9; a property test (10,000 seeded random-input runs: no NaN, `|x| <= W`,
record and replay identical); the migration tests of section 10; a bot that
finishes every level and replays exactly; an idle rider that wipes out on
every level; Endless determinism and tube spacing.

## 16. Porting notes (where C# differs from JavaScript)
- `round(x)` here is `floor(x + 0.5)`. C#'s `Math.Round` rounds halves to even;
  do not use it.
- `step` needs no `Math.Sin`, `Math.Cos` or `Math.Pow`. If a port's `step`
  calls one, it is not following this document.
- `mod` and `%` are the truncated remainder (result takes the sign of the left
  operand). The ice position's double-mod form makes it non-negative; keep it.
- Keep the operation order of each formula as written; do not let the compiler
  fuse or reorder floating-point operations (avoid `float`, avoid Burst
  fast-math for the sim).
- `dt` is `1.0 / tickHz` computed each step; `W` is computed from the tuning
  each step as written in 3.2, not cached as a rounded literal.
- `ev` and `gemMask` are 32-bit; use a `[Flags] enum : int` with the values of
  section 5.
- `hits` is the only allocation `step` makes besides the new state.
- Label strings are part of the state but not of the parity check.
- A missing optional field takes the default named in this spec.
- The channel meander, the camera, the wake and all effects are view-only.
  The sim's channel is straight.
