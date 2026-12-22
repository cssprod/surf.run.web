# Surf Run simulation spec

The rules of the game, written so they can be ported to C# line by line. The
reference implementation is `sim/src/index.ts` and `sim/src/replay.ts` in the
web repo. Names in `code style` are keys in `data/tuning.json` unless stated.

## 1. Ground rules
- The simulation is a pure function: `step(state, input, tuning, course)`
  returns the next state. No clock, no rendering, no engine physics.
- It advances in fixed ticks of `dt = 1 / tickHz` seconds (60 per second). The
  view may render at any rate; it never changes the state.
- All numbers are 64-bit floats (`double`). Angles are in degrees and are
  converted with `rad = deg * PI / 180` only inside `cos` (fdlibm's, see section 11).
- The only randomness is the seeded generator in section 9, used only to build
  Endless courses. Nothing in `step` is random.
- All speeds in the tuning that end in `Offset` are relative to the current
  wave speed.

## 2. Input (one per tick)
| Field | Values | Meaning |
| --- | --- | --- |
| `carve` | -1 to 1, in steps of 0.01 | Riding: up (+) or down (-) the wall. In the air: below 0 is a backflip |
| `stall` | bool | Riding: slow down |
| `spin` | -1, 0, 1 | In the air: spin direction |
| `grab` | 0 to 3 | In the air: 0 none, 1 to 3 index into `tricks.json` `grabs` (1-based) |

Input is quantized before every step: `carve = round(clamp(carve, -1, 1) * 100) / 100`
(and -0 becomes 0), `spin` to its sign, `grab` to an integer 0 to 3. Always
step with the quantized value, in play as well as in replays.

"No input" means `carve = 0`, `stall = false`, `spin = 0`, `grab = 0`.

## 3. Level data and the compiled course
A level file is `{ id, name, sky, water, dark?, chunks[] }`. A chunk is
`{ id, length, waveSpeed?, radius?, closeOut?: [from, to], weight?, items[] }`.
An item is `{ t, s, th, air?, text?, push?, len? }` with `s` in metres from the
chunk start and `th` in degrees. `t` is the item type; `air` is `true` or
absent. The sim reads only `chunks` from a level; `name`, `sky`, `water` and
`dark` are for the view. Treat a chunk without `items` as having none.

Compiling a level walks the chunks in order with a running distance `S`:
- one segment per chunk: `s0 = S`, `s1 = S + length`,
  `waveSpeed = chunk.waveSpeed ?? tuning.waveSpeed`,
  `radius = chunk.radius ?? tuning.barrelRadius`,
  `close0 = S + closeOut[0]`, `close1 = S + closeOut[1]` (both -1 if absent);
- every item is copied with `s = S + item.s`;
- then `S += length`.

After compiling, every item's `s` is absolute (metres from the start of the
course); every rule in this spec that reads `item.s` means that value.

Finally all items are sorted by `s` with a **stable** sort (ties keep their
original order). In C# use `OrderBy`, not `List.Sort`. Course length is the
final `S`.

## 4. State
| Field | Start value | Meaning |
| --- | --- | --- |
| `tick` | 0 | Ticks stepped |
| `mode` | `ride` | `ride`, `air`, `wiped`, `done` (lowercase strings) |
| `cause` | `""` | Wipeout cause: `foam`, `landing`, `rock`, `coral`, `ice`, `crash` (lowercase strings; empty string when not wiped out) |
| `event` | empty | This tick only: launch, land, wipe, finish |
| `hits` | empty | This tick only: indices of items touched |
| `s` | 0 | Distance along the wave, m |
| `v` | first segment's wave speed + `startLead` | Forward speed, m/s |
| `theta` | 0 | Angle around the barrel, degrees; 0 is the trough, `lipAngleDeg` is the lip |
| `gap` | `startGap` | Lead over the foam ball, m |
| `seg`, `nextItem` | 0 | Current segment index; index of the next item not yet passed |
| `airH`, `airVy` | 0 | Height off the face (m) and its rate (m/s) |
| `spin`, `flip` | 0 | Rotation since launch, degrees |
| `grab`, `grabTicks` | 0 | Grab chosen for this jump; ticks it was held |
| `points` | 0 | Trick and barrel-bonus points (a float) |
| `coins` | 0 | Coins collected this run |
| `combo`, `comboT`, `bestCombo` | 0 | Tricks in the chain; seconds until it drops; best chain |
| `lastTrick`, `lastLabel` | 0, empty | Points and name of the last landing |
| `lastTurns`, `lastFlips`, `lastGrab` | 0 | What the last landing held: whole spins, whole flips, grab (1-based; 0 = none or held too briefly). Set by every landing, plain ones included |
| `chain` | empty list | Trick keys of the scoring landings in the current chain, in order |
| `stunT`, `foilT`, `magnetT`, `nitroT` | 0 | Seconds remaining |
| `gustPush`, `gustEnd` | 0 | Push on theta (deg/s) while `s < gustEnd` |
| `landTheta` | 0 | Angle to return to after the current jump |

Score shown to the player: `floor(s) + floor(points)`.
Combo multiplier for a chain of `n` tricks: `min(comboMax, 1 + comboStep * (n - 1))`.
Trick key: `turns * 10000 + flips * 100 + grab` (grab 1-based, 0 when it does not count).

## 5. Tick order
If `mode` is wiped or done, nothing changes (only `event` and `hits` are
cleared). Otherwise `tick += 1`, clear `event` and `hits`, then:

**0. Segment, wave speed, timers.**
- While `seg` is not the last and `s >= segs[seg].s1`: `seg += 1`.
- `closing = s >= close0 and s < close1` (of the current segment).
- `wave = segment.waveSpeed * (closing ? closeOutSpeedMul : 1)`.
- If `stunT > 0` the input for this tick is replaced by "no input". (Test
  `stunT` before decreasing it.)
- `stunT`, `foilT`, `magnetT`, `nitroT` each become `max(0, x - dt)`.
- `carve = clamp(input.carve, -1, 1)`; `lip = lipAngleDeg`.

**If riding:**

1. Carve. `turn = turnRateDeg / (1 + turnSpeedFalloff * v)`.
   `gust = (s < gustEnd) ? gustPush : 0`.
   `th0 = theta`; `theta = clamp(th0 + (carve * turn - wavePushDeg + gust) * dt, 0, lip)`.
2. Gravity on the wall. `dh = radius * (cos(th0) - cos(theta))` (height gained).
   `v -= (dh > 0 ? climbCost : dropGain) * dh`.
3. Cruise. `cruise = wave + cruiseOffset + highLineBonus * (theta / lip) + flatBonus * (1 - theta / lip)`.
   `v += (cruise - v) * speedRelax * dt`.
4. Stall, boost, limits. `floor = wave + stallFloorOffset`.
   If `stall` and `v > floor`: `v = max(floor, v - stallRate * dt)`.
   If `nitroT > 0`: `v = max(v, wave + nitroBoost)`.
   `v = clamp(v, wave + minSpeedOffset, wave + maxSpeedOffset)`.
5. Chain timer. If `combo > 0`: `comboT -= dt`; if `comboT <= 0`: `combo = 0`, `comboT = 0`,
   `chain` = empty.
6. Lip launch. If not `closing` and `theta >= lip` and `carve > 0` and
   `v >= wave + launchMinOffset`: launch with
   `airVy = launchVy + launchVyPerSpeed * (v - (wave + launchMinOffset))` and
   `landTheta = landThetaDeg`.

"Launch" means: `mode = air`, `event = launch`, `airH = 0`, set `airVy` and
`landTheta`, and zero `spin`, `flip`, `grab`, `grabTicks`.

**If in the air** (instead of 1 to 6):
- `airVy -= airGravity * dt`; `airH += airVy * dt`.
- `spin += clamp(input.spin, -1, 1) * spinRateDeg * dt`.
  The spin is never locked, whatever its `level` in `tricks.json`.
- If `carve < 0` and the backflip is unlocked (section 8): `flip += -carve * flipRateDeg * dt`.
- If `input.grab > 0` and that grab is unlocked: if `grab == 0` then
  `grab = input.grab`; if `input.grab == grab` then `grabTicks += 1`.
- If `airH <= 0`: land (below). **If the landing wipes out, the tick ends here**:
  steps 7 to 9 are skipped.

Landing: `off(d) = m = abs(d) mod 360; min(m, 360 - m)`.
`o = max(off(spin), off(flip))`. Set `airH = 0`, `airVy = 0`.
- If `o > landToleranceDeg`: wipe out with cause landing.
- Else `turns = round(abs(spin) / 360)`, `flips = round(abs(flip) / 360)`;
  the grab counts if `grab > 0` and `grabTicks >= grabMinTicks`; then
  `grab.mult` is `grabs[grab - 1].mult` (do not index when `grab == 0`).
  `pts = turns * spin.score + flips * flip.score`
  `+ (grab counts ? grabTicks * dt * grabScorePerSec * grab.mult : 0)`.
- If `pts > 0`: if `o <= perfectLandDeg` then `pts += landBonus`. `key` = the
  trick key of (`turns`, `flips`, grab if it counts else 0). `rep = 1`, then
  `rep *= repeatDecay` once for each entry of `chain` equal to `key` (repeated
  multiplication in list order, never `pow`). If `rep < 1` the label gets
  "Repeat" in front; otherwise `combo += 1`.
  Append `key` to `chain`. `comboT = comboTime`; `bestCombo = max(bestCombo, combo)`;
  `pts *= multiplier(combo) * rep`; `points += pts`.
- `lastTurns = turns`, `lastFlips = flips`, `lastGrab` = grab if it counts else 0.
- `lastTrick = pts`. `v += landBoost` (not clamped until the next riding tick).
  `theta = landTheta`. Zero `spin`, `flip`, `grab`, `grabTicks`. `mode = ride`,
  `event = land`.

`lastLabel` is display text only: "Repeat" (if `rep < 1`), "Clean" (if the bonus
applied), "`<turns*360>` Spin", "Backflip" or "`<n>`x Backflip", and the grab
name, joined by " + ". Achievements and other game logic read `lastTurns`,
`lastFlips` and `lastGrab`, never the label.

**Both modes continue:**

7. Move. `s += v * dt`. `gap = min(maxGap, gap + (v - wave) * dt)` using the
   `wave` from step 0. If `gap < barrelBonusGap`: `points += barrelBonusPerSec * dt`.
8. Items. While `nextItem < count` and `items[nextItem].s <= s`: take that
   index, `nextItem += 1`, apply the item (section 6); if it was touched add
   the index to `hits`; if it wiped the surfer out, stop and end the tick.
   Items see the state as it is at that moment: `theta`, `mode` and `s` after
   steps 1 to 7, and after any earlier item in the same tick (a vent that
   launches the surfer makes later items in that tick see `mode = air`).
9. If `gap <= 0`: `gap = 0`, wipe out with cause foam. Otherwise if
   `s >= course length`: `mode = done`, `event = finish`.

"Wipe out" means `mode = wiped`, set `cause`, `event = wipe`.

## 6. Items
`near(h)` is true when riding and `abs(theta - item.th) <= h`.
`pick` is true when `magnetT > 0`, or (item has `air`) the surfer is in the
air, or (no `air`) `near(pickupHalfWidthDeg)`.

| `t` | Touched when | Effect |
| --- | --- | --- |
| `dollar` | `pick` | `coins += 1` |
| `pearl` | `pick` | `coins += pearlValue` |
| `wax` | `pick` | If `combo > 0`: `comboT = min(comboTimeMax, comboT + waxTime)` |
| `foil` / `magnet` / `nitro` | `pick` | `foilT = foilTime` / `magnetT = magnetTime` / `nitroT = nitroTime` |
| `rock`, `coral` | `foilT <= 0` and `near(rockHalfWidthDeg)` | Wipe out, cause rock or coral |
| `kelp` | `foilT <= 0` and `near(kelpHalfWidthDeg)` | `v -= kelpSlow` |
| `jelly` | in the air | `stunT = stunTime` |
| `ice` | riding and `abs(theta - angle(item, tick)) <= iceHalfWidthDeg` | Wipe out, cause ice |
| `jetski`, `surfer` | riding and `abs(theta - angle(item, tick)) <= crashHalfWidthDeg` | Wipe out, cause crash |
| `gust` | always | `gustPush = item.push ?? gustPushDeg`; `gustEnd = item.s + (item.len ?? gustLen)` |
| `berg` | always | Same with `bergPushDeg` and `bergLen` |
| `bolt` | always | If riding and `theta >= boltMinThetaDeg`: `nitroT = max(nitroT, boltTime)` |
| `vent` | `near(ventHalfWidthDeg)` | Launch with `airVy = ventVy`, `landTheta = theta` |
| `prompt` | never | Tutorial text for the view; no rule |

Foil does not protect against ice, jet skis or surfers.

### Moving hazards
`angle(item, tick)` with `time = tick / tickHz` (use the already-incremented tick):
- `ice`: `((item.th - iceDriftDeg * time) mod lip + lip) mod lip`. It drifts down
  the face and re-enters at the lip.
- `jetski`, `surfer`: `ph = time / period + item.s * 0.013`;
  `tri = 4 * abs(ph - floor(ph + 0.5)) - 1`;
  `clamp(item.th + amp * tri, 0, lip - 5)`, with `jetskiPeriod` / `jetskiAmpDeg`
  or `surferPeriod` / `surferAmpDeg`. `item.s` here is the absolute position.
- Everything else: `item.th`.

The view uses the same function to draw them.

## 7. Boards
`data/boards.json`: `{ id, name, price, desc, turn, land, flat }`. A board
changes the tuning for the run: `turnRateDeg *= turn`,
`landToleranceDeg *= land`, `flatBonus += flat`. The first board is the starter
(price 0).

## 8. Trick unlocks and player level
`data/tricks.json` gives each trick a `level`. A trick is unlocked when
`trick.level <= tuning.trickLevel`; the game sets `trickLevel` to the player's
level at the start of the run. Locked inputs are ignored (step "in the air").
Player level from lifetime score `xp` (the sum of every run's score):
`1 + floor(sqrt(xp / xpPerLevel))`.

## 9. Endless mode
`buildEndless(levels, seed, tuning, total = 30000)` builds one long course.
`levels` is the list in `levels/campaign.json` `endlessPool`, in that order;
the course's biome list is that list.
At launch `endlessPool` is the 5 campaign biomes only (decision 7); Lava
Tubes (bonus) joins it with its post-launch update, which changes Endless
courses for every seed. Read the list from the file, never hard-code it.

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
`imul` is 32-bit wrapping multiplication; `>>>` is a logical shift.

Build, with running distance `S = 0`, `prev = -1`, and `n = 0, 1, 2, ...`. The
`S < total` test is made only here, once per biome section, so the finished
course is somewhat longer than `total`:
1. `b = floor(next() * levels.length)`; if `b == prev` then `b = (b + 1) mod levels.length`; `prev = b`.
2. `pool` = that level's chunks with `(weight ?? 1) > 0`, in file order; `sum` = total of their weights.
3. `speedAdd = n * endlessSpeedRamp`. Every chunk added in this section,
   **including the transition chunk**, gets wave speed
   `(chunk.waveSpeed ?? tuning.waveSpeed) + speedAdd`.
4. Add a transition chunk: id `transition-<n>`, length 80, `waveSpeed` =
   `pool[0].waveSpeed ?? tuning.waveSpeed` (before `speedAdd`), default radius,
   no close-out, five `dollar` items at `s = 20, 30, 40, 50, 60`, `th = 40`.
5. `end = S + endlessBiomeLength`. While `S < end` (this inner loop does not
   test `total`): `r = next() * sum`; walk the pool in order subtracting each
   weight from `r` and take the first chunk where `r <= 0`; if none qualifies
   (possible only through rounding), take the **first** chunk of the pool. Add
   it with its `prompt` items removed.

The run starts on `transition-0`, so the starting speed is that segment's wave
speed plus `startLead`.

Every segment records its biome index `b`. Items are sorted as in section 3.
A replay of an Endless run stores the seed. `vectors/endless.json` holds the
whole course (segments `[id, biome, s0, s1, waveSpeed, radius, close0, close1]`
and items `[t, s, th]`) for a few seeds with the default tuning; a port must
build exactly these.

## 10. Replays and the parity tests
A replay file (`replays/*.json`):
```
{ version: 2, level, seed?, tuning, frames, expect, name, about, checkpoints }
```
- `tuning` is the complete tuning the run used (board and player level already
  applied). Load it from the replay, not from `data/tuning.json`. A setting the
  sim gained after the replay was recorded takes the value that gives the old
  rules: a missing `repeatDecay` is 1 (`replayTuning` in `replay.ts`).
  `adDailyCap` (rewarded ads per device per day) is a game setting the sim
  never reads; a replay without it gets 0.
- `frames` is run-length encoded input: `[carve x 100, spin, flags, count]`,
  where `spin` is -1, 0 or 1 as is, `flags` bit 0 is stall and bits 1 to 2 are
  the grab (`grab = flags >> 1`). `carve = first / 100`. Apply the same input
  for `count` ticks. The counts add up to `expect.ticks`.
- `level` is a level id, or `endless` (build with `seed`). `seed` is absent
  for level replays (`null` in `index.json`).
- `expect` is `{ ticks, s, score, coins, mode, cause }` after the last frame.
- `checkpoints` are `{ tick, s, v, theta, gap, points, coins, mode }` after
  every 300th tick while the run lasts, to find where a port first diverges.
  Whole-number floats appear as JSON integers.

A port passes a replay when `ticks`, `coins`, `mode`, `cause` and `score` match
exactly and `s` matches within 1e-6. `replays/index.json` lists every file with
its expected result.

## 11. Porting notes (where C# differs from JavaScript)
- `round(x)` here is `floor(x + 0.5)`. C#'s `Math.Round` rounds halves to even;
  do not use it.
- `cos` is the only transcendental function in `step`, and it is **not** the
  platform's: both builds use fdlibm's `cos` (web `sim/src/fdlibm.ts`, a port
  of the algorithm Node 22's V8 uses). `Math.cos` and `System.Math.Cos` differ
  between engines, C libraries and phones in the last bit, and one such bit
  changes a run. Port fdlibm `cos` (with `__kernel_cos`, `__kernel_sin` and the
  `__ieee754_rem_pio2` reduction for |x| up to 2^19 * pi/2) and test it
  against the web repo's `sim/test/cos-vectors.json`.
- `mod` everywhere in this spec is the truncated remainder (the `%` operator
  of JavaScript and C#; `math.fmod` in Python), whose result takes the sign of
  the left operand. The ice angle's double-mod form makes it non-negative;
  keep it.
- Keep the operation order of each formula as written; do not let the compiler
  fuse or reorder floating-point operations (avoid `float`, avoid Burst
  fast-math for the sim).
- `dt` is computed as `1.0 / tickHz` each step, not a rounded literal.
- A missing optional field (`waveSpeed`, `radius`, `push`, `len`, `weight`,
  `air`) takes the default named in this spec.
