# Meta-game and economy specification

> **Status: target specification for the remodel.** It replaces the Phase 2
> draft (one currency, three boards, rewarded ads). Numbers are starting values
> to tune in the beta; an economy test (section 13) holds them together.

Everything here is pure TypeScript in `meta/` (no DOM, no `Date`: the caller
passes `now` and the day strings), with unit tests in `meta/test/`. The
meta-game reads one thing from a run, the `RunSummary` of
`handoff/sim-spec.md` section 9.5, and writes one thing into a run, the tuning
made by `applyLoadout` (sim-spec section 12).

## 1. Principles
- **No real-money flow exists.** There is no payment backend, no price in
  money anywhere, no checkout screen, no "coming soon" stub. The shop spends
  earned currency only. `PaymentProvider { available(): boolean; products(): Product[]; purchase(id): Promise<Result> }`
  ships with one implementation, `NullPayments` (`available()` false, no
  products), and the shop draws no paid section while it is unavailable. A
  test asserts this. If a real store is ever attached it may sell one-time
  cosmetic packs only, behind a parent gate: never coins, gems, revives or
  upgrades.
- Both currencies are **earned in play**. No ads of any kind.
- Every reward is fixed and shown before it is earned: no chests, no random
  rewards (a test asserts no reward table uses randomness).
- Nothing is lost by missing a day; no energy, lives or timers that punish
  leaving; no countdown on any offer; no notifications; no free text, chat,
  friends or profiles.
- Power is earned, never bought, and the Daily Challenge uses one fixed
  loadout so there is always a board where only skill counts.

Why a player comes back:

| Clock | Goal | Paid in | Where |
| --- | --- | --- | --- |
| This run (60 to 120 s) | finish, a star, beat my best or the next rival, loop the tube | score, coins, XP | HUD, results |
| Today (5 to 15 min) | daily gift, three missions, Daily Challenge medal | coins, 1 to 2 gems | Today screen, one dot on the menu |
| This week | weekly Endless board, save for a board or an upgrade | rank, items | Ranks, shop |
| Months | level ladder and its tricks, achievements, all 36 gems, the whole catalogue, monthly set | tricks, titles, cosmetics | Profile |

## 2. Currencies
- **Coins** (soft). 1 per gold coin collected, kept whether or not the run is
  finished. Wallet payout = run coins x (1 + 0.10 x Coin Value level), rounded
  down. The multiplier never touches the score.
- **Gems** (rare). Never farmable. Sources: each of the 36 level gems the
  first time it is picked up (1 each); stars; level-ups; achievements; the
  daily gift; a full set of daily missions; a gold Daily Challenge medal. A
  level gem already owned, and every gem in Endless and the Daily Challenge,
  is a **ghost gem**: 100 points in the run and 5 coins in the wallet.

### Earn rates (pickups only)
The converted levels place about 290 coins each (250 to 345, sim-spec 10.3).

| Player | Picks | Finishes | Coins per run | Score per run |
| --- | --- | --- | --- | --- |
| Beginner | 30%, wipes mid-level | 2 in 10 | about 50 | about 2,500 |
| Regular | 50% | 7 in 10 | about 130 | about 7,000 |
| Skilled | 75% | 9 in 10 | about 210 | about 11,000 |

A run with its results screen is about 90 s, so a Regular player on 12 minutes
a day plays 8 runs.

## 3. Shop catalogue
Tabs: Boards, Designs, Wake, Shorts, Upgrades. Any cosmetic can be tried on the
3D surfer before buying. A purchase is one tap and one confirm; an item the
player cannot afford shows how many coins are missing and nothing else.
`meta/data/catalog.json` holds every entry as
`{ id, kind, name, desc, price: { coins?: number; gems?: number }, unlock?: { level?: number; stars?: number; achievement?: string } }`;
boards and upgrades take their prices from `sim/data/boards.json` and
`sim/data/upgrades.json`.

### 3.1 Boards (`sim/data/boards.json`; they change the sim)
| id | Name | Price | turn | land | pop | Role |
| --- | --- | --- | --- | --- | --- | --- |
| `longboard` | Longboard | 0 | 0.90 | 1.30 | 1.00 | starter, forgiving landings |
| `shortboard` | Shortboard | 500 | 1.20 | 0.85 | 1.00 | carver |
| `fish` | Fish | 1,200 | 1.00 | 1.00 | 1.10 | more air |
| `twinfin` | Twin Fin | 2,800 | 1.10 | 1.10 | 0.95 | steady all-rounder |
| `gun` | Big-Wave Gun | 5,000 | 0.95 | 1.20 | 1.05 | safe at top speed |
| `trickster` | Trickster | 8,000 | 1.10 | 0.80 | 1.20 | the 720 board |

`turn` multiplies `steerSpeed`; `land` multiplies `landToleranceDeg`; `pop`
multiplies `jumpVy`, `lipVy`, `rampVy`, `ventVy`. The three stats of every
board sum to 3.05 to 3.2: boards are sidegrades, the later ones specialists.
The shop shows three bars with an up or down arrow against the Longboard (the
arrow carries the meaning, never colour alone). Total 17,500 coins.

### 3.2 Cosmetics (view only; they never reach the sim or a replay)
| Kind | Default (free, the owner's art) | For coins | For gems | Earned only |
| --- | --- | --- | --- | --- |
| Board design `deck.*` | `deck.palm` yellow with cream stripe and green palm | `hibiscus`, `stripe`, `lime`, `sunset` 400 each; `sharkbite`, `lightning` 1,200 each | `lava` 15, `rainbow` 25 | `gold` (18 stars), `kahuna` (level 30) |
| Wake and spray `wake.*` | `wake.white` | `aqua`, `pink`, `gold`, `lime` 300 each; `violet`, `glitter` 800 each | `rainbow` 20 | `ember` (level 14) |
| Shorts `shorts.*` | `shorts.hibiscus` orange hibiscus | `bluewave`, `greenpalm`, `redstripe`, `purplestar` 300 each; `sharktooth`, `nightglow` 800 each | `golden` 15 | `storm` (level 7), `aurora` (level 22) |

Totals: designs 4,000 coins and 40 gems; wake 2,800 and 20; shorts 2,800 and
15. Cosmetics 9,600 coins and 75 gems.

### 3.3 Upgrades (`sim/data/upgrades.json`; earned with coins)
| id | Name | What each level does | Tuning key changed | Prices | Total |
| --- | --- | --- | --- | --- | --- |
| `up.magnet` | Magnet Time | 9, 10, 11, 12, 13 s | `magnetTime` (8) | 300 / 600 / 1,200 / 2,400 / 4,500 | 9,000 |
| `up.rocket` | Rocket Time | 3.3, 3.6, 3.9, 4.2, 4.5 s | `nitroTime` (3) | same | 9,000 |
| `up.hover` | Hover Time | 7, 8, 9, 10, 11 s | `foilTime` (6) | same | 9,000 |
| `up.coin` | Coin Value | wallet payout +10% per level | none (meta only) | same | 9,000 |
| `up.wax` | Wax Kit | L1 start with a shield; L2 carry two; L3 start with two | `startShields` 1, 1, 2; `shieldMax` 1, 2, 2 | 800 / 2,000 / 4,000 | 6,800 |
| `up.headstart` | Head Start | Endless only, switchable: begin on the rocket for 3 / 4.5 / 6 s | `headStartTime` | 600 / 1,500 / 3,000 | 5,100 |
| `up.lifeguard` | Lifeguard | L1 a paid revive costs 1 gem; L2 two free revives a day | none (meta only) | 1,500 / 3,500 | 5,000 |

Upgrades total 52,900. **Whole launch catalogue: 80,000 coins and 75 gems.**
No power-up is sold as a consumable: power-ups come only from the course.

### 3.4 Revive
One per run (`reviveMax` 1). The first of each day is free; after that 2 gems
(1 with Lifeguard). Offered on the wipeout sheet as a second button beside
Retry, with no timer, and not shown at all if the player cannot pay. Never in
the Daily Challenge. The game sends the sim's `revive` input only after the
gems are spent.

## 4. The arithmetic
Regular player: 12 minutes on a day played, 8 runs, 5.5 days in 7.

| Coins per play day | Amount | How |
| --- | --- | --- |
| Pickups | 1,040 | 8 runs x 130 |
| Daily missions | 305 | 2.3 of 3 done x 100, plus the 150 bonus on half the days |
| Daily gift | 250 | 1,750 per 7-step card, one step per play day |
| Daily Challenge | 150 | average of the 100 / 200 / 300 medals |
| One-offs over six weeks | 555 | level-ups to 22 (7,560) + about 65% of achievement coins (7,800) + stars (3,000) = 18,360 over 33 play days |
| **Total** | **about 2,300** | |

- **First board.** Regular: after run 3, 390 picked up + 100 (first star) + 60
  (level 2) + 100 (first mission) = 650, enough for the Shortboard (500);
  after run 2 only 420. Beginner: run 5 (250 + day-1 gift 100 + first
  achievement 50 + level 2 60 + first mission 100 = 560). This keeps the beta
  gate of 3 to 5 runs before the first board.
- **Cadence.** The cheapest items (300) are 2 to 3 runs; mid items (1,200 to
  2,400) half a day to a day; the dearest (8,000) about three and a half days.
- **Everything.** 80,000 / 2,300 = 35 play days, about six weeks for the
  Regular; about two weeks for a keen player (30 minutes, 20 runs, about 5,700
  a day); about 80 play days for a casual one (5 minutes, about 1,000 a day).
- **Gems, one time:** 36 level gems + 30 from stars + 35 from the ladder + 60
  from achievements = 161. **Recurring** for the Regular: about 7.5 a week
  (gift 3.1, mission sets 2.75, gold medals 1.65). Six weeks: about 110 + 45 =
  155 earned; cosmetics take up to 75; the rest is about 40 paid revives. Gems
  feel scarce and never block play.

## 5. XP, player level and tricks
- XP = the score of every run, added up (as today), plus mission XP.
- `xpPerLevel` is 4,000 (scores are about five times the old game's):
  level `n` needs `4,000 x (n - 1)^2`. Regular (56,000 XP a play day): level 2
  after the first run, 3 on day one, 5 on day two, 8 on day four, 12 in week
  two, 16 in week three, 20 in week five, 25 in week eight, 30 in week eleven.
- Trick unlocks (`sim/data/tricks.json`, passed to the sim as `trickLevel`):
  Spin and Rail Grab 1, Tail Grab 2, Backflip 3, Stalefish 5, Indy 8, Method
  12, Rocket Air 16, Superhero 20. The player equips one grab in the Trick
  Book (`save.grab`, default the best unlocked).
- Each level-up pays `30 x level` coins. Levels 5, 10, 15, 20, 25, 30 also pay
  3, 4, 5, 6, 7, 10 gems and a title: Grom, Ripper, Charger, Pro, Legend,
  Kahuna. Ladder-only cosmetics at 7, 14, 22, 30 (section 3.2).

## 6. Stars, level gems, unlocks
- Three independent stars per level, kept once earned: **Flag** finish the
  level; **Trophy** finish with a score of at least the level's `par`;
  **Gems** find all six blue gems of the level, across any number of runs.
- Each star, first time: 100 coins and 1 gem. All three in a level: another
  200 coins and 2 gems. Totals: 3,000 coins, 30 gems, 18 stars.
- Level select shows the three criteria with live numbers ("Score 6,200 of
  7,400", "Gems 4 of 6" as filled slots).
- Unlocks: each campaign level needs the one before it finished. Endless and
  the Daily Challenge open after Sunset Cove is finished (earlier than
  before: it is the mode that keeps players). Lava Tubes opens when the
  campaign is finished. `settings.unlockAll` stays as a testing switch.

## 7. Today: gift, missions, Daily Challenge
- **Daily gift.** A 7-step card: 100, 150, 200, 1 gem + 100, 300, 400,
  500 + 3 gems. It advances one step per local calendar day on which the game
  is opened, the days need not be consecutive, it never resets, and after
  step 7 it starts again. Tomorrow's gift is always visible.
- **Daily missions.** Three a day, the same for everyone, chosen by a hash of
  the UTC date: one from each group, tiered by player level (1 to 4, 5 to 11,
  12 and up).
  - Collect: coins in total 300 / 600 / 1,000; coins in one run 100 / 170 /
    240; pick up 2 / 3 / 4 gems (ghost gems count).
  - Skill: land 5 / 12 / 20 tricks; loop tubes 2 / 5 / 8 times; 2 / 5 / 10
    perfect launches; dodge 1 / 3 / 6 leaping sharks; reach combo x1.5 / x2.5
    / x4; launch off both lips in one run; 5 / 12 / 25 near misses.
  - Journey: surf 10 / 20 / 35 km; reach 2,500 / 5,000 / 9,000 m in Endless;
    earn a star; finish a level without a hit; play the Daily Challenge.
  Each pays 100 coins and 500 XP; all three: another 150 coins and 1 gem. One
  free swap a day; a mission the player cannot do yet (needs a locked level)
  is swapped automatically. At the day change unfinished missions are simply
  replaced. When all three are done the screen says "All done for today" and
  shows tomorrow's gift: an honest place to stop.
- **Daily Challenge.** One Endless course for everyone:
  `buildEndless(ALL_LEVELS, hash(UTC date), STOCK)`, with the `STOCK` loadout
  (Longboard, no upgrades, every trick, Rail Grab, no revive). Unlimited
  tries, best distance counts. Medals: bronze 2,500 m (about 1 minute), silver
  6,000 m (about 2 minutes, just past top speed), gold 12,000 m (about 3
  minutes 20). They pay 100 / 200 / 300 coins, gold adds 1 gem; a better medal
  later the same day pays the difference.
- **Monthly trophy (second wave; first on the cut list).** Medals earn 1 / 2 /
  3 points; at 12, 30 and 55 points the month pays 500 coins, the month's wake
  colour, and the month's board design plus 5 gems. Each month has one themed
  set (design, wake, shorts; six biome sets at launch); the shorts are in the
  shop for 800 that month. Two months later the whole set moves to a "Past
  Swells" shelf for coins (1,200 / 900 / 800), so nothing is ever gone for good.

## 8. Achievements and stats
Twenty achievements, three tiers each: bronze 50 coins, silver 150 coins and
1 gem, gold 400 coins and 2 gems (12,000 coins and 60 gems in all). Each is a
predicate over `save.stats`:

| id | Name | Bronze / silver / gold |
| --- | --- | --- |
| `dist` | Long Paddle | 50 / 300 / 1,500 km surfed |
| `coins` | Treasure Hunter | 2,000 / 20,000 / 75,000 coins collected |
| `tricks` | Trickster | 25 / 250 / 1,500 tricks landed |
| `combo` | On a Roll | combo x2 / x3.5 / x5 |
| `loops` | Tube Rat | 5 / 50 / 300 tube loops |
| `tube3` | Washing Machine | 2 / 3 / 4 loops in one tube |
| `sharks` | Shark Dodger | 5 / 50 / 250 leaping sharks dodged |
| `ducks` | Limbo | 3 / 30 / 150 sharks ducked under |
| `perfect` | Perfect Pop | 10 / 100 / 500 perfect launches |
| `near` | Close Call | 25 / 250 / 1,500 near misses |
| `smash` | Crate Crusher | 10 / 100 / 500 rocket smashes |
| `gems` | Gem Finder | 12 / 24 / 36 level gems |
| `stars` | Star Surfer | 6 / 12 / 18 stars |
| `endless` | Endless Summer | 3,000 / 7,000 / 14,000 m in one Endless run |
| `daily` | Daily Rider | 3 / 20 / 75 Daily Challenges played |
| `medals` | Medal Shelf | 1 / 10 / 40 gold medals |
| `lips` | Both Sides | both lips in one run, 1 / 20 / 100 runs |
| `spin720` | Spin Doctor | 1 / 10 / 50 720s |
| `flips` | Flip Out | 5 / 50 / 250 backflips |
| `hitless` | Flawless | a level without a hit: 1 level / all 6 / all 6 with three stars |

Stats page (Profile): runs, time played, distance, coins, gems, tricks by
type, best combo, loops, sharks dodged, perfect launches, top speed, per-level
bests, per-board distance, days surfed.

## 9. Leaderboards
```ts
interface Entry { pid: string; name: string; score: number; dist: number; board: string; revived: boolean;
  day: string; build: string; cpu?: boolean; replay?: Replay }
interface LeaderboardProvider { id: 'local' | 'shared';
  submit(board: string, entry: Entry): Promise<{ rank: number }>;
  top(board: string, n: number): Promise<Entry[]>;
  around(board: string, pid: string, n: number): Promise<Entry[]> }
```
- Boards: `level:<id>` (score, all time), `endless` (score, all time),
  `endless:<ISO week>` (resets Monday UTC), `daily:<UTC date>` (distance,
  stock loadout).
- **`LocalProvider`** (always present; localStorage `surfrun.board.<board>`):
  the player's own ten best runs per board, plus **Rivals**: nine named game
  characters (Coach Kai, Mako, Pearl, Nalu, Tiki, Reef, Luna, Bolt, Shelly)
  whose scores are real bot runs generated at build time (`tools/rivals.ts`
  writes `meta/data/rivals.json`, each with its replay, so it can be watched).
  Rival rows carry a "CPU" tag and are never passed off as people. No score is
  invented or adjusted to the player.
- **`SharedProvider`** (hosted preview): the same interface over the shared
  database the hosted preview offers, one row per player per board (a better
  run replaces it), chosen at boot only if the database is detected; any error
  falls back to Local and the screen says "This device". The first time Ranks
  is opened the player is asked once, in plain words, "Show your surf name and
  best scores to other players?" (On / Off, changeable in Settings). Off means
  nothing is sent.
- **Safety.** No accounts and no typed names. A surf name is generated
  (adjective + sea animal + two digits, for example "Sunny Otter 27",
  re-rollable from fixed word lists) and stored with a random id; nothing else
  is collected.
- **Fairness.** Upgrades and boards are allowed on level and Endless boards
  and shown as a small kit icon; revived runs are marked; the Daily Challenge
  is the equal-kit board. The shared provider rejects impossible scores
  (score above `dist + 10 x coinsPlaced + a bound per second`). Second wave:
  the top ten carry their replay and the client re-simulates them in idle
  time and hides rows that do not reproduce, which also gives "watch the top
  run".

## 10. Settling a run
`settleRun(save, summary, now, days): { save, report }` is one pure function.
In order: wallet coins (with Coin Value and 5 per ghost gem); new level gems
(`gemMask` not yet in the save); stars; XP and level-ups; best score and
distance; missions; Daily Challenge medal; achievements; stats. `report`
lists every change for the results screen plus one `nextGoal` line, chosen in
this order: an item now affordable; a star within 15%; a mission within 20%; a
rival within 10%; the next trick unlock.

## 11. Save schema (`localStorage` key `surfrun.save`, version 2)
```ts
interface Save {
  v: 2; coins: number; gems: number; xp: number;
  best: Record<string, { score: number; dist: number; done: boolean; stars: number /* bits 1 flag, 2 trophy, 4 gems */; gemMask: number }>;
  boards: string[]; board: string; grab: number;
  cosmetics: { owned: string[]; deck: string; wake: string; shorts: string };
  upgrades: Record<string, number>; headStartOn: boolean;
  daily: { utcDay: string; missions: { id: string; goal: number; have: number; done: boolean }[]; swapped: boolean; bonusPaid: boolean;
           giftStep: number; giftDay: string; reviveDay: string; freeRevivesUsed: number;
           challenge: { utcDay: string; best: number; medal: number } };
  month: { id: string; points: number; claimed: number };
  achievements: Record<string, number>;      // tier reached, 0 to 3
  stats: Record<string, number>;
  profile: { pid: string; name: string };
  seen: string[];                             // one-time hints and prompts already shown
  legacy?: { best: Record<string, { score: number; dist: number }> };
  settings: { music: number; sfx: number; haptics: boolean; shake: boolean; flashes: boolean; reduceMotion: boolean;
    control: 'touch' | 'tilt'; touchAnalog: boolean; sens: number; tiltRange: number; tiltDead: number; tiltInvert: boolean;
    crouchToggle: boolean; leftHanded: boolean; buttonSize: number; quality: 'auto' | 'high' | 'medium' | 'low'; fps: boolean;
    online: 'ask' | 'on' | 'off'; tester: string; unlockAll: boolean };
}
```
`migrate(raw: unknown): Save` is pure and total:
- **No `v` (today's save `{ coins, xp, best, settings: { volume, sens, unlockAll } }`):**
  keep `coins`; for each `best[id]` keep `done` (it becomes the Flag star) and
  `dist`, set `score` 0 (the scoring scale changed, so the first new run sets
  a best) and move the old score to `legacy.best`; `settings.volume` becomes
  both `music` and `sfx`; `sens` and `unlockAll` carry over; `boards` and
  `board` are accepted if an older save still has them and the ids exist,
  else `['longboard']`. XP: `xp = max(xp, 4000 x (oldLevel - 1)^2)` with
  `oldLevel = 1 + floor(sqrt(xp / 1500))`, so nobody drops a level or loses a
  trick.
- Every other field takes its default by explicit merge on load (the old
  `persist()` dropped unknown fields); unknown fields are preserved.
- The raw old string is copied once to `surfrun.save.v1`. A corrupt save gives
  defaults and keeps the raw string under `surfrun.save.bad`.
- Tests: empty, today's shape, the older shape with boards, garbage, and a
  round trip of a full version 2 save.

Other keys: `surfrun.replay` (last run), `surfrun.board.<board>` (local
boards), `surfrun.events` (beta log), `surfrun.custom`, `surfrun.tuning`,
`surfrun.view`. Settings has "Export save" and "Import save" (a text file),
because a child's progress in localStorage is easy to lose.

## 12. Beta events (`web/src/track.ts`)
Kept: `session_start`, `session_end`, `run_start`, `run_end` (same fields;
`cause` takes the new causes; `chunk` ids are unchanged), `run_quit`,
`purchase { item, price, wallet }`. New: `upgrade`, `mission_done`,
`daily_claim`, `medal`, `star`, `levelup`, `revive { free }`,
`control { mode }`. `tools/beta-report.mjs` gains the new causes; the gate
"3 to 5 runs before the first board" stays.

## 13. The economy test
`meta/test/economy.test.ts` simulates the three profiles of section 2 day by
day with fixed summaries and asserts: first board in 3 to 5 runs; the whole
catalogue in 30 to 50 Regular play days; one 5,000-coin item affordable by
Regular day 7; the wallet never negative; gems earned in six weeks at least
the gem price of every cosmetic; no reward table random; the payment provider
is `NullPayments`.
