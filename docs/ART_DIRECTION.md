# Surf Run: Art Direction

> **The web game is the product.** The owner chose a bright, chunky cartoon
> look from a reference image. This document is that look. The earlier
> realistic direction, written for the shelved Unity build, is archived in
> `archive/docs/ART_DIRECTION-realistic.md`; its WebGL successor plan is
> `docs/ROADMAP.md` Phase 6.

## Current look
The game now plays in the Tube Rider way (rules: `handoff/sim-spec.md`;
meta-game: `docs/economy.md`). This section is the target look and interface
for that remodel (revision 2, after design review). It is built in
`web/src/scene/` and the shell; nothing has been play-tested yet. The owner's painted gameplay image is the reference for
everything in a run.

### The channel
- **Layout:** one symmetric open channel of turquoise water seen from behind
  and above the surfer: a flat floor 11 m wide and, on each side, a wave wall
  that curves up past vertical to a white crest. **Both waves are rideable**
  and both crests are launch lips; the strip is 34 m lip to lip. A landmark
  stands on the horizon.
- **No centre trough and no lane lines.** The floor is one even turquoise
  with caustics and sparkle across its full width. The deep-middle darkening
  and the two beaded foam lines of the old water shader are deleted.
- **Said plainly: the picture keeps its lines, the game has none.** In the
  owner's picture two white foam lines run from the bottom of the frame, past
  the surfer on both sides of the coin line, all the way to the horizon. They
  are ahead of the board, so they are not its wake: they are the centre alley
  the owner asked to remove. The loading screen and the menu use the picture
  as asked, so they will show that alley; the game will not. This needs the
  owner's eye: if the difference bothers them, the fix is a retouch of the
  picture (lines painted out ahead of the surfer), not lines in the game.
- **One mapping.** `scene/profile.ts` wraps the sim's `crossSection(x, scale,
  k)` and is still the only place positions are computed, for the surfer,
  items, camera and water alike. `crossSection` integrates the tilt, so arc
  length is exact in the open channel, in the tube and everywhere in the
  mouth between them, and hit widths on screen are the sim's. Narrow chunks
  use `viewScale(s)` (a 40 m blend at chunk borders). `LEFT_SCALE`,
  `LEFT_GAP`, the scenery-only left wave, the three roof meshes and the
  foam-ball mesh are gone.
- **Meander (view only), kept honest.** The channel winds gently,
  `20 * sin(2 PI s / 1800)` metres, and **the camera and the rider's frame
  follow the channel's tangent**, so the screen always looks straight down
  the channel. The curvature is capped at 0.00025 per metre: over 1.2 s of
  travel at top speed (84 m) the channel bends away by less than 0.9 m, under
  one hit width, so a coin or rock is drawn where it will pass. The meander
  fades to zero from 150 m before a tube, a ramp row or a leaping shark and
  stays zero through them. The horizon heading turns with the tangent, so the
  lighthouse swings. The sim's channel is straight.
- **Open world.** Sight is 220 m (never under 1.6 s of travel, also in dark
  biomes, where hazards get a rim glow). Hazards are drawn up to 1.5 times
  larger beyond 60 m. A soft light shaft stands over gems and ramps so a
  detour can be seen from 120 m, and an edge arrow points to a gem or ramp
  that is off screen. Lines to choose from at any moment: the floor, a high
  line on either wave, a lip launch, a ramp air, a tube loop. Rows of rocks
  or buoys across a wall, and sharks that leap up the walls, mean no line is
  a free pass.

### Wake, spray and water
- **V wake.** Two thick, beaded foam arms and a churned white core run back
  from the tail of the board, drawn in the water shader along the rider's
  last 0.8 s of path (12 samples written in place into a uniform array), so
  the wake bends through carves. It widens on the outside of a turn, stops in
  the air and returns with a splash ring on landing. Its colour is the
  equipped wake cosmetic. The style check is the lower third of the owner's
  picture: arms as thick and beaded as the foam beside the board there,
  droplets on the deck, churned water at the tail. It fades over about 18 m
  behind the board and never appears ahead of it.
- **Spray.** One pooled particle system (512 quads, one draw call, nothing
  allocated per frame): a rooster tail that grows with speed; a rail fan when
  carving hard or crouched; a slash burst when the steering flips at speed;
  bursts on launch and landing; crate splinters; shark exit and entry
  splashes; coin sparkles; drips and exit mist in tubes; a few droplets on the
  lens after big splashes.
- **Crests.** Foam, flecks and spindrift on both lips, the same on each side.
- **Tube interior.** Where a level's close-out was, the two lips rise and curl
  over during the last 80 m and join into a full tube of the same water
  material, darker and greener, with moving light bands, a glowing ring of
  daylight at the exit, coins spiralling round the wall and drips from the
  roof. The water inside is clear: the original level's rocks, buoys and
  crates in that stretch are drawn as dark shapes **outside** the tube,
  seen through the wall, where the wave has rolled over them (the sim's `sub`
  items). The camera rolls with the rider so "down" is always the water under
  the board. The rider blinks for a second on the way out (exit safety).
- **Shadows.** A soft blob shadow under everything, shrinking with height; on
  High one 1024 px soft shadow map for the surfer and near props.

### Objects
- **Owner's art, unchanged:** coin (`dollar`), blue gem (`pearl`), magnet,
  rocket board (`nitro`), rock, buoy (`coral`), crate (`kelp`) and shark fin
  (`jetski`) are the cut-outs from the owner's sheet in `web/public/art/`; the
  board deck is the sheet's board; the Sunset Cove horizon is the plate's sky
  and lighthouse island. The new rows across the floor and the walls are made
  of these same rocks and buoys.
- **Code-built in the same style** (saturated colour blocks, rounded shapes,
  light tops and darker bases, a white foam ring at the waterline, two to four
  colours each): the ramp (wooden planks on two barrels), the shark's body
  for the leap (grey-blue, white belly, the fin art's silhouette), the wax
  shield bubble, the tube, and the existing wax, jelly, ice, rival surfer,
  gust, berg, bolt, vent and foil models.
- **Readability:** coins are gold and round; gems blue; hazards bulky or spiky
  in warm or dark colours and never gold; each power-up keeps one colour and
  one shape. Hazards are drawn at their true hit width; the surfer and
  pickups larger than life. A leaping shark shows a "!" over its fin and turns
  toward the rider before it jumps; a shark that is not aimed at the rider
  (rider right under a lip) shows no "!".
- **Biomes:** the same style in six palettes with their own horizon: sunny
  cove with a lighthouse island, reef atoll, moonlit glowing night, storm,
  arctic fjord, volcano.

### The surfer
A boy of about twelve: messy dark brown hair, orange hibiscus board shorts,
bead necklace, wrist bracelets, on a yellow board with a cream stripe and a
green palm near the tail. A 3D model dressed after the character sheet.
| Pose | When |
| --- | --- |
| Low surf stance, knees bent, arms out (the reference image) | default |
| Deep tuck, inside hand trailing in the water, head below the board's nose line | the duck (first 0.8 s of CROUCH) |
| Carve stance: low but head up, rail buried | CROUCH held after the duck |
| Lean and counter-rotation, board banked | follows sideways speed |
| Compressed, then extended | hop, launch |
| Spin (stops square and holds a styled pose when no more turns fit), backflip, the equipped grab | in the air |
| Flail | stumble |
| Tumble into white water | wipeout |
| Shield bubble; hover strut; rocket flame; magnet ring; blinking | power-ups and safety time |
Shorts, deck and wake colour are parameters taken from the save (view only).

### Camera
Behind and above: 6.5 m back (plus 0.035 m per m/s over 35) and 2.9 m up,
rising to 3.6 m at top speed. Its forward axis is the tangent of the meander
(see The channel). It follows 80% of the rider's sideways position with a
short lag and looks 14 m ahead. Field of view 64 degrees, +12 in portrait,
widening with speed, +8 on the rocket. Roll is a quarter of the wall tilt in
the open and the full tilt inside a tube (capped at 0.35 with Reduce motion).
Shake on landings, hits and smashes.

### Quality
Pixel ratio up to 3. Graphics setting: Auto, High (3), Medium (2), Low (1.5).
Auto starts at `min(devicePixelRatio, 3)`; if the 45-frame average exceeds
19 ms for 2 s it drops the ratio in steps of 0.25 down to 1.25 and then a
tier; it climbs back after 6 s under 12 ms; it never changes inside a tube.
Budget: 120 draw calls, 250k triangles, nothing allocated per frame
(`window.__view.stats`).

### Loading screen and main menu (the owner's gameplay image)
**Sources.** Neither source picture is in the repository today
(`web/public/art` has only a blurred 1152 x 2064 clean plate, `menu-bg.webp`,
and the logo; an already edited 1152 x 2064 copy of the picture exists only
in git history). Before any art work the two files the owner supplied are
copied, untouched, into `art-src/`: `art-src/gameplay.webp` (the gameplay
picture, 1536 x 2752, with SCORE, the coin counter and the pause button
painted into its top) and `art-src/plate.png` (the same scene without surfer,
objects or HUD, 1536 x 2752). Everything below is made from those two. The
outputs are committed; the build never runs an image tool.

- **Loading:** the owner's picture exactly as supplied, at full resolution:
  `art/loading.webp` is 1536 x 2752 (re-encoded only), with
  `art/loading-1080.webp` (1080 x 1935) as the `srcset` choice for small
  screens and slow connections. A plain `<img>` with a preload link, so it
  paints before any script. In portrait it is full-bleed (`object-fit: cover`,
  focus on the surfer). A chunky progress bar (`#loadfill`) and one rotating
  tip (`#loadtip`) at the bottom, then a "TAP TO START" button (`#loadgo`),
  which unlocks sound and, if Tilt is chosen, asks for motion permission.
  Shown for at least 0.8 s.
- **Main menu:** the same picture adjusted (`art/home.webp`, 1536 x 2752, and
  `home-1080.webp`): only the three painted HUD pieces are removed. The two
  supplied pictures are separate paintings and do **not** match pixel for
  pixel (even their skies differ), so the top of one cannot simply be laid
  over the other. `tools/make-hero.sh` (ImageMagick `convert`) instead
  patches three regions, given as fractions of the picture:
  SCORE block x 2 to 30%, y 1.5 to 9.5%; coin counter x 61 to 83%, y 3 to 8%;
  pause button x 85 to 98.5%, y 1.5 to 9.5%. All three lie on open sky. For
  each, the same rectangle is cut from the plate, its colour is matched to
  the picture (per-channel mean and spread measured on a 24 px ring around
  the region in both images), and it is laid in with a 16 px feathered edge.
  - Accepted when, for each region, the mean colour of the 8 px just inside
    the patch edge is within 6 levels of the 8 px just outside it, **and** a
    person has looked at the result at full size.
  - Fallback, in the plan from the start: if a patch shows (a cloud edge, a
    crest fleck), the three regions are retouched by hand once and saved as
    `art-src/home-retouched.png`; the script uses that file when it exists.
  The loading screen cross-fades into the menu on the same picture, with no
  cut; the 3D view is not drawn behind the menu. Live elements sit where the
  painted ones were:
  - top left `#m-player`: level badge with XP ring, title, surf name;
  - top right: coins `#m-coins`, gems `#m-gems`, round orange `#m-settings`;
  - the SURF RUN logo in the sky;
  - one big orange `#m-play` pill over the coin line, above the boy's head,
    naming the next unfinished level;
  - round blue buttons on the two wave faces: left `#m-levels`, `#m-endless`,
    `#m-today`; right `#m-shop`, `#m-ranks`, `#m-tricks`. A dot on Today means
    something can be claimed, and nothing else ever shows a dot.
  The boy, the buoy, the crate and the foam stay uncovered. Slow sparkle and
  foam shimmer only. Sub-screens open over the blurred plate
  (`art/menu-bg.webp`, regenerated from `art-src/plate.png` at 1536 x 2752).
- **Landscape and desktop (how the hosted preview is usually opened):** both
  the loading screen and the menu show the whole portrait picture as a
  centred stage at full height over a blurred, darkened copy of itself; the
  progress bar, the tip and the buttons keep their places on the stage. The
  picture is never cropped to a third of itself.

### Interface style
White, heavy, rounded display type (Titan One, self-hosted in web/public/fonts) with a thick
dark navy outline and a soft drop shadow, on everything. Glossy rounded
buttons with a lighter rim, orange for the main action and blue for the rest,
like the round orange pause button. Icons never rely on colour alone.

### HUD (portrait first)
| Place | Element (id) |
| --- | --- |
| Top left | SCORE `#stats`; under it the combo pill and timer bar `#combo`; in Endless the distance `#dist` and speed pips `#speed` |
| Top right | coins `#coinval`, round orange pause `#pause`; under them this run's gems `#gemval`, shield pip `#shield`, power-up chips with timers `#powers` |
| Top centre | level progress `#prog` with tube and finish marks; in a tube the loop ring `#tubering` (fills as you go round; orange until the tube is open, then green with a tick) |
| Upper middle | toasts `#trick` ("Clean Frontside 360 +400", "PERFECT!", "SPEED UP!", "LOOP! +500", "CLOSE!"); warning chips `#warn`, at most two, **each one says what to do**: "DUCK!" with the crouch icon and a side arrow (leaping shark), "LOOP IT!" with a ring icon (tube ahead that needs a loop), "TUBE!" (optional tube), "HOLD ON" with an arrow (gust), "RIDE HIGH" (bolt) |
| Under the score (portrait); bottom of the free side (landscape) | tutorial plate `#prompt`: an icon and a short line. Never beside the pad: there it lay over the board |
| Bottom left (default) or bottom right (Settings: Controls side) | the control cluster `#ctl`: the POWER pad `#powerpad` (a tall thin pill, 92 x 368 px, at most 22% of the width and 40% of the height (owner's phone test: the doubled 172 px pad was too wide), chevrons up, "HOLD / SWIPE UP"; its bar `#powerfill` is the sim's jump charge, gold, glowing when full) and the round GRAB button `#grabbtn` (78 px, at most 20% of the width, beside it toward the middle, bright only in the air) |
| Bottom corners, behind the buttons | foam froth `#foam` and a draining bar while the foam chases after a stumble |
| Full screen | `#flash` (lightning, only if Flashes is on), `#fps` |
With the cluster showing, the picture is slid away from its side (6% of the
width in portrait, 4% in landscape; `CAMERA_TUNING.padShift*`), so the rider
is not under the pad when he rides that wall.
The middle of the screen stays empty. The old lead meter is gone. During the
second before a leaping shark arrives the power pad pulses. In landscape
the same elements keep their corners; the pad is shorter (150 px). Everything respects the safe-area insets.

### Screens
- **Levels:** six biome cards in their theme colours with lock or three stars
  (Flag, Trophy, Gems), best score (or "Old best" from before the remodel),
  the three criteria with live numbers and six gem slots; the lock card says
  what opens it.
- **Endless hub** (open after the first run): Endless (best, Head Start
  switch with its distance), the Weekly wave (one course for everyone this
  week, weekly rank) and the Daily Challenge (the fixed kit with a picture of
  each of its tricks, medal targets, today's best, when the next course
  arrives).
- **Board Shop:** tabs Boards, Designs, Wake, Shorts, Upgrades; the 3D surfer
  on a small wave as a live preview; three stat bars with arrows for boards;
  try-on for cosmetics; upgrade rows with level pips, the next effect in plain
  numbers ("Magnet 9 s to 10 s", "Head Start 1 km to 2 km") and the price in
  coins or gems. No money anywhere.
- **Today:** gift card, three missions (plus any carried over from
  yesterday), Daily Challenge, monthly track.
- **Ranks:** board tabs, Rivals (tagged CPU) and, only if a grown-up has
  switched online ranks on, Players; watch a rival's replay.
- **Trick Book:** level, XP bar, every trick with how to do it on this device,
  its unlock level, and the grab to equip. The backflip's page says it is the
  one trick that must be finished before landing.
- **Profile:** achievements, gem collection, stats, surf name (re-roll).
- **Pause:** Resume, Retry, Calibrate (Tilt), Settings, Quit, and a controls
  reminder.
- **Wipeout:** cause icon and one tip for that cause; Retry (primary); beside
  it "Keep riding (Free)" or "(2 gems)" only when a revive is available; no
  timer.
- **Results:** stars popping in with their criteria, score count-up, new best
  and rank ("#3, 310 behind Mako"), coins flying to the wallet, gems, XP bar
  and any level-up card (new trick with its button picture), mission ticks,
  one "next goal" line; Next level or Retry, Shop, Menu. After the very first
  run the results screen also announces that Endless and the Daily Challenge
  are open.
- Developer tools stay unlinked: `editor.html` (lip-to-lip axis with the
  floor and its five slots, tube span with required loops and `sub` items
  faded, every item including the ramp and the leaping shark; it refuses a
  level the sim refuses, such as a tube without room), `lab2.html` (the run
  view, `?section=tube&k=0.5`), `lab3.html` (poses, `?prop=ramp`,
  `?leap=sheet`, `?backdrop=Arctic%20Fjord`), the tuning panel.

### Controls
**One scheme is taught: steer with one thumb, act with the other.**
- **Sticks (default; `web/src/input/sticks.ts`, after skate.run.web).** No
  buttons on screen. The thumb on the steering half is a floating stick:
  where it lands is the centre, a sideways drag steers (full at 80 px), the
  centre holds the line. The thumb on the Controls side is the trick stick:
  on the water, down = crouch (charges, ducks), lift or flick up = jump,
  pulled down and lifted = stand up without a jump; in a big air, a drag
  sideways spins, up front flips, down backflips, held still grabs, and a
  second finger grabs. A thin ring shows under each thumb (the trick ring
  orange, glowing when the jump is fully charged).
- **Touch.** Hold the left or right side of the screen to steer;
  the newest finger wins. With "Analog touch" on (default) the steer grows
  with distance from the middle: nothing within 4% of the width, 0.3 just
  outside it, full at 30% of the width; inside a tube any hold is a full
  hold. **The middle is the middle of the play area beside the power pad**
  (the pad's column is not steering area, so neutral sits under the steering
  thumb and a hard turn toward the pad's side is never under the pad; the
  width used is 1.4 times that zone, at most the play area). The empty corner
  of the cluster above GRAB steers like the rest of the screen. **One control cluster, on one side** (Settings: Controls side, Left
  by default, since most players steer with the right thumb): the POWER pad
  and GRAB. A touch that starts on them never steers.
- **The POWER pad** (owner's play-test, first phone build). Hold it: crouch
  (duck for 0.8 s, then carve hard) and the bar fills (0.8 s to full, the
  sim's `charge`). Swipe up on it (26 px from the lowest point of the press):
  jump, crouch let go on the same tick, so the hop takes the charge (up to
  x1.1 take-off speed, apex 1.93 m to 2.34 m). A quick flick up with no hold
  is a plain hop. Lifting without the swipe just stands up, so ducking a
  shark never forces a jump. There is no crouch toggle any more (a toggle
  cannot charge); old saves drop the setting.
- **Air tricks with the steering thumb** (big airs only). Flick sideways:
  spin that way (44 px within 160 ms, right = Backside), another flick the
  same way adds a turn. Or draw a circle:
  spin, clockwise = Backside, counter-clockwise = Frontside; three quarters
  of a circle counts as one, two circles ask for a 720 (the sim's guard
  still refuses a turn that will not fit). Push up and hold: front flip;
  push down and hold: backflip (60 ms hold, mostly vertical, and only while
  the path has not curved, so a circle never flips). A push that began up to
  140 ms before the launch counts, so flicking the thumb as the rider reaches
  the lip works; holding the push is safe (the sim starts a second flip only
  if it fits). Until a trick is
  recognised the thumb keeps steering; while one is commanded the steer is
  held where it was when the air began. A second finger on the play area in
  the air grabs, as does GRAB, and so does holding the POWER pad (it does
  nothing else in the air), so every trick needs only the two thumbs
  already on the screen.
- **Hold-line assist for on/off steering** (keyboard, d-pad, touch with analog
  off; default on). On/off steering cannot hold a high line by itself: full
  steer climbs and launches, none slides down. With the assist, letting go of
  the steering on a wall keeps the rider on that line (the input layer sends
  the sim's `holdSteer` for that spot); steering toward the floor comes down,
  steering outward climbs. It is off inside tubes. The sim sees only steer
  values, so replays are unaffected.
- **Tilt.** Rotate the phone to steer (`deviceorientation`: gamma in portrait,
  beta in landscape with the sign from the screen angle). Dead zone 2 degrees,
  full steer at 16 (setting 8 to 24), 45 ms smoothing, invert option. The
  neutral angle is taken at the start of each run and by "Calibrate" in
  Settings and Pause. In Tilt the whole left half of the screen is CROUCH and
  the whole right half is JUMP (the power pad works too, and in the air a
  finger on the screen draws tricks). iOS asks permission from the tap that selects
  Tilt. If permission is refused, the API is missing, or no reading arrives
  within 1.5 s (as inside the Claude preview frame, where motion sensors are
  blocked), the game says once "Tilt isn't available here. Using touch." and
  runs Touch, keeping the preference; if readings stop mid-run it pauses and
  offers Touch. Nothing ever waits on a sensor.
- **Keyboard.** A/D or arrows steer; S, Down or Shift crouch (hold to
  charge); Space, W or Up jump (a jump while crouch is held lets crouch go
  and takes the charge). In the air: Q / E spin (held), W or Up pressed in
  the air front flip, S or Down pressed in the air backflip, F grab. Esc or
  P pause; R retry; Enter the primary button; backquote the tuning panel.
  Gamepad: stick or d-pad steer, B or LT crouch, A jump; in the air LB / RB
  spin, stick (or d-pad) up / down flip, X or RT grab; Start pause.
- **Settings.** Control (Touch / Tilt), analog touch, touch sensitivity,
  hold-line assist, tilt sensitivity, dead zone, invert, calibrate, controls
  side (Left / Right), button size; music and effects volume;
  vibration; screen shake; flashes (off by default); reduce motion (follows
  the system setting); graphics; show frame rate; surf name; under "Ask a
  grown-up" (parent gate): online ranks (off by default) and "Delete my
  scores"; export and import save; export beta data; reset progress;
  developer: tuning panel, unlock all.

### Feedback
| Event | Picture | Sound (`audio.ts`) | Vibration (`haptics.ts`) |
| --- | --- | --- | --- |
| Coin | pop, sparkle, "+1", counter bump | `dollar`, pitch rising along a streak | `coin` |
| Gem | burst of blue shards, slot fills | gem chime | `success` |
| Launch / perfect | water burst; "PERFECT!" with a field-of-view kick | `launch`, `perfect` | `tap` / `land` |
| Landing | splash ring, trick toast, shake by fall speed | `land`, `trick`, `combo` | `land` / `big` |
| Stumble | flail, shake, froth in the corners, foam bar | hit sound, foam roar | `hit` |
| Shield pop | bubble bursts, surfer blinks | `shieldbreak` | `hit` |
| Shark | "!" over the fin, "DUCK!" chip, CROUCH pulses, exit splash, shadow overhead; "DODGED +100" | `shark` | `tap` |
| Tube | light dims, loop ring, exit glow; "LOOP! +500" | `tubein`, `loop`, the tube music scene, muffled mix | `success` per loop |
| Speed up | chevrons and streaks, "SPEED UP!" | `speedup`, a music layer added | `tap` |
| Rocket | flame, streaks, smashed hazards fly apart | `power`, the boost music scene | `big` on a smash |
| Wipeout | tumble, white-water wash | `wipe` | `big` |
A three-frame render hold on smashes and shield pops (the sim clock is
untouched). Shake, flashes and vibration each have a setting; Reduce motion
removes shake, lens droplets, the menu shimmer and most of the tube roll.
**Vibration is an extra, never the message:** iOS Safari has no vibration API
and `haptics.ts` silently does nothing there, so every event above must read
from its picture and its sound alone. The vibration setting is hidden where
the API is missing.

### Code shape (web build)
`web/src/main.ts` is a boot file; the rest is in these modules.
"Pure" means no DOM, unit tested under `web/test/` or `meta/test/`.
| Module | Does | Pure |
| --- | --- | --- |
| `main.ts` | boot: create view, input, audio, store, router; start the loop | |
| `app/state.ts` | phase, level list, custom level, `window.__surf` | |
| `app/store.ts` | load, `migrate`, backup key, persist; local board storage; hands a `SharedStore` or `null` to the meta-game | storage behind an interface, tested with a fake |
| `app/shared-store.ts` | the one host-specific file: adapter from the hosting page's shared database to `SharedStore` | |
| `app/run.ts` | start a run (`applyLoadout`, Head Start rule, seed), fixed-step loop, recorder, replay playback, revive, finish to `settleRun` | loadout and seed choice are pure functions, tested |
| `app/hud.ts`, `app/toasts.ts`, `app/prompts.ts` | HUD, toasts and warning chips, tutorial plates | chip choice from `ev` bits is pure, tested |
| `app/fx.ts` | maps `ev` bits and hits to audio, haptics, shake, view effects | |
| `app/router.ts` | screens, delegated clicks, key shortcuts | |
| `app/screens/*.ts` | one file per screen | |
| `input/index.ts` | merges sources into `{steer, jump, crouch, revive, spin, flip, grab}`; `setRider(mode, x, tubeK)` and `setAir(launch, spin, flip)` each tick | |
| `input/touch.ts`, `buttons.ts`, `gesture.ts` | zones, analog curve, power pad and grab, air gestures | pure, tested |
| `input/tilt.ts` | permission, calibrate, smoothing, fallback | angle-to-steer pure, tested on recorded angle sequences |
| `input/keys.ts`, `gamepad.ts`, `assist.ts` | keyboard, gamepad, hold-line assist | `assist.ts` pure, tested |
| `meta/src/*` | the whole meta-game (`docs/economy.md`) | all pure |
| `scene/*` | render only, pooled, nothing allocated per frame (the old `view/` helpers it kept now live here too) | |

`CLAUDE.md` describes this layout (updated in the last work package of the
remodel).

### Limit
The reference is a painted illustration; code-built models match its style
and composition with simpler shapes.
