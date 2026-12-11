# Bot plan: find bugs and friction across the whole game

Goal: before each beta round, let scripted players find what would make a
real player quit, so people spend beta time on feel and fun, not on bugs.
Every bot writes findings in one shape (what, where, how to repeat it, how
bad), and every finding that is fixed gets a test that fails without the fix.

What already exists (and stays): sim bots on every level and board
(`tools/bots.ts`, `sim/test/levels.test.ts`, `controls.test.ts`), the random
masher and property test, finger bots through the real input layer
(`web/test/finger-bot.test.ts`), the economy test on stubbed player profiles
(`meta/test/economy.test.ts`), and browser play-tests by touch, sound and
export (`tools/playtest/*.mjs`).

What is missing: nobody yet plays the real levels **through the real
meta-game over days**, walks **every screen and button**, **interrupts** a
run the way a phone does, or measures **how hard each control is for an
imperfect thumb**. The plan fills those gaps, in this order.

## 1. Career bots: the first two weeks, played for real (retention)
Three players (Beginner, Regular, Skilled) are the planner bot with seeded
human error (`lapse`) at three rates. Each plays day by day through the real
meta-game: opens the day, claims the gift, plays the unlocked levels in
order with its real loadout (`runLoadout`), pays for revives as a player
would, settles every run (`settleRun`), and buys the next affordable board
or upgrade. The sim decides every outcome; nothing is a guessed number.

Measures, per player and day: runs before the first finish, first star,
first purchase; days to unlock each level; levels it gets stuck on (more than
N failed runs in a row); missions it cannot complete; days with nothing new
(no unlock, purchase, star, medal or level-up), the strongest quit signal.

Guards (a test): a Beginner finishes Sunset Cove within 5 runs and earns
something new on each of the first 7 days; no level stops a Regular for more
than a day; every mission dealt to a Beginner is completable.

**Built:** `tools/career.ts`, `sim/test/career.test.ts` (four players:
Novice, Beginner, Regular, Skilled). The bots follow their mission card into
Endless and the Daily. The full 14-day log is `docs/career.txt`
(`CAREER_WRITE=1 npx vitest run sim/test/career.test.ts`). The mission guard
became "a Skilled player finishes every kind of mission": players who never
trick cannot finish trick missions, but missions are dealt fresh each day, so
none is stuck on the card.

**Findings (first run):**
- No dead days: every player earns something new (a level, star, level-up,
  purchase, mission or medal) on each of 14 days.
- The campaign is short for a bot: a Regular opens all six levels on day 1,
  the Novice by day 5. Bots read the water perfectly apart from their lapses,
  so humans will be slower; the beta's `level_end` events give the real
  number. If testers also finish in a day, the game needs more levels or a
  harder second star (par) to keep the first week full.
- First finish and first purchase come in the first session for every player.

## 2. Screen crawler (browser)
Walks every screen and state reachable from the home screen by tapping real
buttons (menus, shop with each tab, ranks, today, settings, pause, wipeout,
results, level-up, new-best, locked items, empty and full wallets) at four
sizes (small phone, phone, landscape, tablet) and both control sides.

Checks: no console error; every screen has a way back; Back and Escape do
the same thing; touch targets at least 44 px; no text clipped or overflowing
its box; nothing hidden under the safe area or the control cluster; screens
open within 300 ms; the save is the same after a round trip through screens
that should not change it.

## 3. Interruption bot (browser)
What a phone does to a game: the app goes to the background (visibility),
the screen rotates, the browser blurs, a call takes the audio, the page is
reloaded mid-run. Done at every phase: riding, mid-air, mid-trick, during a
revive offer, on the results screen, mid-purchase.

Checks: the run pauses and resumes exactly (sim state unchanged across the
pause), no input sticks, audio comes back at the set volume, a reload never
loses coins already settled or pays twice, rotation keeps the controls
usable.

## 4. Thumb bots: how hard is each control (feel, by numbers)
The finger bots with human noise: reaction delay (100 to 350 ms), position
jitter, a thumb landing off the edge of the pad, a slow or short swipe, two
thumbs at once. For each action (steer to a lane, duck a shark, hop a rock,
lip launch, flick spin, pushed flip, drawn circle, pad grab, loop a tube) the
success rate at each noise level.

Output: a table that says which control fails first as hands get worse. It
is the evidence for tuning thresholds (`padSwipePx`, `spinFlickPx`,
`flipPx`, the steering zone), and a test keeps every action above a floor at
"average thumb" noise.

## 5. Save and storage fuzzing (meta)
Old save versions, truncated and corrupted saves, a full or unavailable
local storage, two tabs writing at once, the clock moved back and forward
(already guarded for the gift: extend to missions, the Daily Challenge, the
weekly board). Checks: never a crash, never lost progress beyond the last
run, never free coins.

## 6. Endless and Daily sweeps
A seed sweep (thousands of seeds) with the three career players: no
impossible patterns, a difficulty curve that rises smoothly, no dull
stretches (several seconds with nothing to do), and Daily seeds within a
fair band of each other.

## 7. Clarity bot (does the game say it before it hurts)
For every wipeout in every bot run: was there a warning chip or a visible
hazard long enough before it at that speed? Every tutorial prompt appears
before the first time it is needed, never over another prompt, never on a
screen the player cannot read in time. Feeds the level overrides and the
prompt table.

## 8. Long-session performance (browser)
A 20-minute Endless run and 50 menu round trips: frame time trend, memory
growth, pool sizes, listeners added and not removed, audio nodes left alive.

## 9. Beta pipeline check
Career bots write beta exports like testers do; `tools/beta-report.mjs`
reads them; the numbers it prints must match what the bots know happened.
This proves the beta report before real testers depend on it.

## How findings are handled
Each bot prints a ranked list. Crashes, lost progress and stuck inputs are
fixed first; then anything that stops a Beginner; then friction. A fix
lands with a test; a tuning change goes through `tuning.json` and the usual
regeneration (levels, par, rivals, handoff). What cannot be decided by
numbers (feel, art, difficulty taste) is listed for the owner's phone test.

## Order and size
1 and 2 first (retention and broken screens matter most before the beta),
then 3 and 4 (phones and thumbs), then 5 to 9. Each is a few hundred lines
of tooling plus its test; bots 1, 4, 5, 6 and 7 run in `npm test` (fast,
no browser), bots 2, 3 and 8 are `tools/playtest/` scripts run before each
beta build.
