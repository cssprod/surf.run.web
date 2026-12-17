# Hero frames: every picture the game can show

The boy in play is a painted picture per pose (`web/src/scene/surfer.ts`,
`posePainted`). Today the pictures come from the owner's pose sheet
(`art-src/hero-poses.jpg`, 29 poses, about 100 px each). This list is every
frame needed for a sharper, smoother hero. Each row names the file, when the
game shows it and what it should look like.

## Rules for every frame

- **Camera:** the in-game view (`art-src/hero-in-game-reference.jpg`):
  behind him and a little above, looking up the channel. The board points
  away from the camera, up the screen. Use the same camera, lens and distance
  in every frame.
- **Same spot:** the middle of the board stays on the same pixel in every
  frame, and so does the point between his feet in the riding frames. Draw
  every frame on the same canvas size and never crop to the figure.
- **Canvas:** 512 x 512 px with a transparent background (PNG or WebP with
  alpha). In the ride frame he is about 380 px tall, feet 60 px above the
  bottom edge.
- **Board:** deliver two layers per frame, the boy and the board. Riding
  frames use only the boy (the game draws the 3D board under him). Air frames
  use both, so the board turns with him. If two layers are too much work,
  leave the board out of the riding frames and keep it in the air frames.
- **Look:** the character sheet's boy, with tousled brown hair, orange
  hibiscus shorts, a bead necklace and wristbands, on the yellow board with a
  cream stripe and a green palm. Draw no shadow on the floor; the game draws
  its own shadow and spray.
- **Loops:** a looping set must flow from its last frame back to its first.
- **Names:** `web/public/art/hero/<name>.webp`, with the frame number as
  `-1`, `-2` and so on.

## 1. Riding (boy only, feet on the board)

| # | File | Frames | When the game shows it | Pose |
|---|---|---|---|---|
| 1 | `ride-1..4` | 4, loop | riding straight | low surf stance, knees bent, arms out for balance; a small bob up and down |
| 2 | `lean-toe-1..2` | 2 | steering right (light, then full) | leaning right over his toes, right arm low, left arm up |
| 3 | `lean-heel-1..2` | 2 | steering left (light, then full) | sitting back over his heels to the left, chest up, arms forward |
| 4 | `carve-toe-1..2` | 2 | crouch held while turning right | deep crouch leaning right, hand near the water |
| 5 | `carve-heel-1..2` | 2 | crouch held while turning left | deep crouch sitting back to the left |
| 6 | `duck-toe-1..2` | 2 | duck (first 0.8 s of crouch), turning right | going down, then a full tuck, head low, right hand trailing in the water |
| 7 | `duck-heel-1..2` | 2 | the same, turning left | the same, left hand trailing |
| 8 | `charge-1..2` | 2 | thumb held on the pad before a jump | compressing, then fully loaded |
| 9 | `land-1..3` | 3 | the first 0.3 s after landing | impact with knees deep, a squash, then rising back to ride |
| 10 | `stumble-1..4` | 4, loop | stumble after a bad landing or a bump | arms windmilling, wobbling, about to fall |
| 11 | `tube-1..2` | 2, loop | inside the barrel | crouched low, one hand trailing on the wave wall, looking ahead |

## 2. Launch and air (boy and board)

| # | File | Frames | When the game shows it | Pose |
|---|---|---|---|---|
| 12 | `pop-1..2` | 2 | the first 0.1 s of a lip or ramp launch | springing up, legs extending, board leaving the water |
| 13 | `hop-1..2` | 2 | a small hop off the flat (rise, then fall) | knees up, board under his feet |
| 14 | `air-rise` | 1 | rising in a big air, no trick | stretched out, arms wide |
| 15 | `air-apex` | 1 | at the top | relaxed, looking down at the water |
| 16 | `air-fall` | 1 | falling, no trick | knees pulling up, arms forward |
| 17 | `air-preland` | 1 | the last 0.2 s before landing | knees bent, board flat, ready |

## 3. Spins (boy and board, the whole body turning)

Draw one full turn to the right in eight steps of 45°, all in the same spin
pose (knees tucked, arms wrapped in). The game mirrors them for a spin to the
left.

| # | File | Frames | Angle seen from behind |
|---|---|---|---|
| 18 | `spin-0` | 1 | 0° (his back to the camera, as in ride) |
| 19 | `spin-45` | 1 | 45° turned to the right |
| 20 | `spin-90` | 1 | 90° (his left side to the camera, the board side-on) |
| 21 | `spin-135` | 1 | 135° |
| 22 | `spin-180` | 1 | 180° (facing the camera, the board's nose toward us) |
| 23 | `spin-225` | 1 | 225° |
| 24 | `spin-270` | 1 | 270° (his right side) |
| 25 | `spin-315` | 1 | 315° |
| 26 | `spin-square` | 1 | the spin ends square: a styled pose held until he lands |

## 4. Flips (boy and board, turning head over heels)

Eight steps of 45° each, for the back flip (nose up and over backwards) and
for the front flip (nose down and over forwards).

| # | File | Frames |
|---|---|---|
| 27 | `backflip-0..315` | 8 (0, 45, 90, 135, 180, 225, 270, 315°) |
| 28 | `frontflip-0..315` | 8 (the same angles) |

## 5. Grabs (boy and board)

Each grab has three frames: reaching for the board, the held pose (shown for
as long as the grab button is held), and letting go. Each grab's name is the
one in `sim/data/tricks.json`.

| # | File | Frames | The grab |
|---|---|---|---|
| 29 | `grab-rail-1..3` | 3 | Rail Grab: front hand grabs the toe-side rail in the middle |
| 30 | `grab-tail-1..3` | 3 | Tail Grab: back hand grabs the tail |
| 31 | `grab-stalefish-1..3` | 3 | Stalefish: back hand reaches behind the back leg to the heel-side rail |
| 32 | `grab-indy-1..3` | 3 | Indy: back hand grabs the toe-side rail between the feet |
| 33 | `grab-method-1..3` | 3 | Method: front hand on the heel-side rail, board pulled up behind him, back arched |
| 34 | `grab-rocket-1..3` | 3 | Rocket Air: both hands on the nose, board vertical, legs straight |
| 35 | `grab-superhero-1..3` | 3 | Superhero: one hand on the board, body stretched out flying, legs off the board |

## 6. Wipeout (boy and board)

| # | File | Frames | Pose |
|---|---|---|---|
| 36 | `wipeout-1..6` | 6 | 1 hit and thrown forward, 2 flying with arms out, 3 and 4 tumbling, 5 splashing in, 6 head popping up with the board floating beside him |

## 7. Power-ups (boy only; the game draws the bubble, foil, flame and ring)

| # | File | Frames | When | Pose |
|---|---|---|---|---|
| 37 | `hover-1..2` | 2, loop | hover foil (board lifted on a strut) | standing tall and calm, arms relaxed |
| 38 | `rocket-1..2` | 2, loop | rocket board | leaning forward into the speed, hair blown back |
| 39 | `magnet-1..2` | 2, loop | magnet | ride pose, one arm raised as if pulling coins in (no ring; the game draws it) |
| 40 | `shield` | 0 | wax shield | uses the ride frames; the game draws the bubble |

## 8. Start, finish and menus (nice to have)

| # | File | Frames | When | Pose |
|---|---|---|---|---|
| 41 | `start-1..3` | 3 | the start of a run | pops up from lying on the board to standing |
| 42 | `finish-1..3` | 3 | crossing the finish | fist pump, arms up, a shaka |
| 43 | `results` | 1 | results screen, facing the camera | big smile, holding the board upright beside him (the sheet's front view) |
| 44 | `shop-front`, `shop-side`, `shop-back` | 3 | shop preview | standing like the character sheet |

## Count

| Group | Frames |
|---|---|
| Riding | 26 |
| Launch and air | 8 |
| Spins | 9 |
| Flips | 16 |
| Grabs | 21 |
| Wipeout | 6 |
| Power-ups | 6 |
| **Needed in play** | **92** |
| Start, finish, menus (nice to have) | 10 |

**The first set to paint**, if you do them in stages:
- `ride-1`, `lean-toe-2`, `lean-heel-2`, `carve-toe-1`, `carve-heel-1`,
  `duck-toe-2`, `land-1` and `stumble-1`;
- `pop-1`, `air-apex`, the 8 spin angles, `backflip-180` and `frontflip-180`;
- the held frame (`-2`) of each of the 7 grabs, and `wipeout-2`.

That is 30 frames, one per pose the game uses today, but in the in-game view.
The rest add the in-between frames that make him move smoothly.
