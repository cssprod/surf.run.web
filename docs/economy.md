# Meta-game and economy specification

> **Status: target specification (revision 3).** Revision 2 built the
> earned-only economy that is in the code today. Revision 3 adds the Phase 8
> real-money layer of `docs/ROADMAP.md`: section 1 (principles) and
> section 14 (gem packs, premium items, ads, Surf Pass), not built yet. Numbers are starting values to tune in the beta; an economy
> test (section 13) holds them together. Nothing here has been play-tested.

Everything here is pure TypeScript in `meta/` (no DOM, no `Date`, no storage:
the caller passes `now`, the day strings and the stored text), with unit tests
in `meta/test/`. The meta-game reads one thing from a run, the `RunSummary` of
`handoff/sim-spec.md` section 9.5, and writes one thing into a run, the tuning
made by `applyLoadout` (sim-spec section 12).

## 1. Principles
- **Pay to have more fun, never to win** (owner decision, `docs/ROADMAP.md`
  Phase 8). Coins are earned in play and never sold. Gems are earned in play
  (every source in section 2 stays) and, from Phase 8, also sold in packs.
  Gems buy super-premium items and "more fun" extras (section 14), never
  power that an earned item cannot match.
- **Today the build sells nothing for money.** `PaymentProvider` in
  `meta/src/payments.ts` ships with one implementation, `NullPayments`
  (`available()` false, no products), and the shop draws no paid section while
  it is unavailable. A test asserts this. Phase 8 adds a provider per platform
  behind the same interface (`web/src/platform/`). Until then this section and
  section 14 are the target, not the build.
- **Young players are protected.** The game is rated for everyone and many
  players are 9 to 14. Every purchase sits behind the age screen and the
  parent gate (Phase 9), with prices in local money shown first, a monthly
  spending limit and a purchase history. No paid loot boxes and no random
  paid rewards.
- **Ads are rewarded only and always opt-in.** No banners, and no
  interstitials of our own. Where a portal requires breaks, they come only on
  results, never during a run. One remove-ads bundle grants the rewarded
  bonuses without the video. Players under the age threshold get
  child-directed ad settings.
- Every reward is fixed and shown before it is earned: no chests with random
  contents, no random rewards (a test asserts no reward table uses
  randomness).
- Missing a day costs nothing that was already earned; no energy, lives or
  timers that punish leaving; no countdown on any offer; no notifications; no
  free text, chat or friends.
- Power is earned, never bought, and the Daily Challenge uses one fixed
  loadout so there is always a board where only skill counts. Ranked replays
  record the board they were surfed on.
- **One hero for now.** Players customize the boy's gear (boards, decks,
  wakes, shorts and later outfit slots), not his body. The rider creator is
  shelved in `archive/rider-creator/`.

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
- **Gems** (rare). They cannot be farmed by replaying: every source is
  one-time or once a day. Sources: each of the 36 level gems the first time
  it is picked up (1 each); stars; level-ups; achievements; the daily gift; a
  full set of daily missions; a gold Daily Challenge medal. A level gem
  already owned, and every gem in Endless and the Daily Challenge, is a
  **ghost gem**: 100 points in the run and 5 coins in the wallet.
- The daily sources follow the device's clock. A player who sets the clock
  forward gets tomorrow's gift early; that is accepted and out of scope (no
  server exists to check against). Setting it back gives nothing (section 7).

### Earn rates (pickups only)
The converted levels place about 270 coins each (229 to 345, sim-spec 10.3).
The first three levels show one line of coins at a time (owner's play-test:
two lines side by side come from Hurricane Alley on), which took Coral
Shallows from 292 coins to 260 and Bioluminescent Night from 259 to 229;
Sunset Cove keeps its 250. The single line was lengthened to make up most of
what the second line paid.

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
`{ id, kind, name, desc, price: { coins?: number; gems?: number }, unlock?: { level?: number; stars?: number; achievement?: string } }`.
Boards take their prices from `sim/data/boards.json`; upgrades that change
the sim take theirs from `sim/data/upgrades.json`; the two upgrades that only
change the wallet or the revive price (`up.coin`, `up.lifeguard`) are defined
in `catalog.json` alone and never reach the sim.

### 3.1 Boards (`sim/data/boards.json`; they change the sim)
| id | Name | Price | turn | land | pop | Role |
| --- | --- | --- | --- | --- | --- | --- |
| `longboard` | Longboard | 0 | 0.90 | 1.30 | 1.00 | starter, forgiving |
| `shortboard` | Shortboard | 500 | 1.20 | 0.85 | 1.00 | carver |
| `fish` | Fish | 1,200 | 1.00 | 1.00 | 1.10 | more air, the first clean 720 |
| `twinfin` | Twin Fin | 2,800 | 1.10 | 1.10 | 0.95 | steady all-rounder |
| `gun` | Big-Wave Gun | 5,000 | 0.95 | 1.20 | 1.05 | safe at top speed |
| `trickster` | Trickster | 8,000 | 1.10 | 0.80 | 1.20 | 720s from any ramp |

`turn` multiplies `steerSpeed`; `land` multiplies `landToleranceDeg` (how
early an extra spin turn may start, and how far off a backflip may land);
`pop` multiplies `jumpVy`, `lipVy`, `rampVy`, `ventVy`. The three stats of
every board sum to 3.05 to 3.2: boards are sidegrades, the later ones
specialists. The shop shows three bars with an up or down arrow against the
Longboard (the arrow carries the meaning, never colour alone). Total 17,500
coins.

### 3.2 Cosmetics (view only; they never reach the sim or a replay)
| Kind | Default (free, the owner's art) | For coins | For gems | Earned only |
| --- | --- | --- | --- | --- |
| Board design `deck.*` | `deck.palm` yellow with cream stripe and green palm | `hibiscus`, `stripe`, `lime`, `sunset` 400 each; `sharkbite`, `lightning` 1,200 each | `lava` 15, `rainbow` 25 | `gold` (18 stars), `kahuna` (level 30) |
| Wake and spray `wake.*` | `wake.white` | `aqua`, `pink`, `gold`, `lime` 300 each; `violet`, `glitter` 800 each | `rainbow` 20 | `ember` (level 14) |
| Shorts `shorts.*` | `shorts.hibiscus` orange hibiscus | `bluewave`, `greenpalm`, `redstripe`, `purplestar` 300 each; `sharktooth`, `nightglow` 800 each | `golden` 15 | `storm` (level 7), `aurora` (level 22) |

Totals: designs 4,000 coins and 40 gems; wake 2,800 and 20; shorts 2,800 and
15. Cosmetics 9,600 coins and 75 gems.

### 3.3 Upgrades (earned with coins)
| id | Name | What each level does | Tuning key changed | Prices | Total |
| --- | --- | --- | --- | --- | --- |
| `up.magnet` | Magnet Time | 9, 10, 11, 12, 13 s | `magnetTime` (8) | 300 / 600 / 1,200 / 2,400 / 4,500 | 9,000 |
| `up.rocket` | Rocket Time | 3.3, 3.6, 3.9, 4.2, 4.5 s | `nitroTime` (3) | same | 9,000 |
| `up.hover` | Hover Time | 7, 8, 9, 10, 11 s | `foilTime` (6) | same | 9,000 |
| `up.coin` | Coin Value | wallet payout +10% per level | none (meta only, `catalog.json`) | same | 9,000 |
| `up.wax` | Wax Kit | L1 start with a shield; L2 carry two; L3 start with two | `startShields` 1, 1, 2; `shieldMax` 1, 2, 2 | 800 / 2,000 / 4,000 | 6,800 |
| `up.headstart` | Head Start | Endless only, switchable: start about 1 / 2 / 3 km in, at the speed that distance has earned, on a 3 s rocket (every Endless run starts on a 2 s one) | `startDist` 1000, 2000, 3000; `headStartTime` 3, 3, 3 | 600 / 1,500 / 3,000 | 5,100 |
| `up.lifeguard` | Lifeguard | L1 a paid revive costs 1 gem; L2 two free revives a day | none (meta only, `catalog.json`) | 1,500 / 3,500 | 5,000 |

Upgrades total 52,900. **Whole launch catalogue: 80,000 coins and 75 gems.**
No power-up is sold as a consumable: power-ups come only from the course (in
Endless, one every 15 to 25 s, never the same twice running: magnet, hover,
rocket, wax and 2x score; sim-spec 11).

Head Start is a real skip (sim-spec section 5, `createState`): the run begins
at the first chunk border at or after the distance, already up the Endless
speed table (about 44, 52 or 57 m/s), and the skipped metres count in the score.
It saves 25 to 60 seconds of the opening on every Endless run, which is
what a player who buys it wants. It is never applied in levels or the Daily
Challenge: the game shell passes level 0 for it there and when the switch is
off (sim-spec section 12).

### 3.4 Revive
One per run (`reviveMax` 1). The first of each local day is free; after that
2 gems (1 with Lifeguard). Offered on the wipeout sheet as a second button
beside Retry, with no timer, and not shown at all if the player cannot pay.
Never in the Daily Challenge. The game sends the sim's `revive` input only
after the gems are spent.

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

- **First board (Shortboard, 500).** Both profiles are counted with the same
  sources: pickups, the day-1 gift (100), level 2 (60), the first daily
  mission (100), and the Flag star (100) if the profile finishes.
  - Regular: after run 2, 260 + 100 + 60 + 100 + 100 = 620. **Run 2.**
    (Without the mission and the star it is 420, and run 3 gives 550.)
  - Beginner (no finish, level 2 after run 2, first mission in run 4): after
    run 5, 250 + 100 + 60 + 100 = 510. **Run 5.**
  The gate is therefore **2 to 5 runs before the first board**. The old
  Phase 2 gate said 3 to 5; it cannot be met by both profiles once the day-1
  gift exists, and a child who can afford a first board after two runs is
  not a problem. `docs/beta-plan.md` and `tools/beta-report.mjs` use it.
  **Simulated result, pending tuning:** with the missions really dealt (20
  days, `meta/test/economy.test.ts`), the Regular holds 500 after run 1 (a
  finished first run also completes two missions) and the Beginner needs up
  to 6 runs, so the simulated gate is **1 to 6 runs**, not 2 to 5. The
  play-test and beta decide whether to reprice.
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
  Spin and Rail Grab 1, Tail Grab 2, Backflip and Front Flip 3, Stalefish 5, Indy 8, Method
  12, Rocket Air 16, Superhero 20. The player equips one grab in the Trick
  Book (`save.grab`, default the best unlocked). The backflip is the one trick
  that can be landed badly; its unlock card says so and shows how.
- Each level-up pays `30 x level` coins. Levels 5, 10, 15, 20, 25, 30 also pay
  3, 4, 5, 6, 7, 10 gems and a title: Grom, Ripper, Charger, Pro, Legend,
  Kahuna. Ladder-only cosmetics at 7, 14, 22, 30 (section 3.2).

## 6. Stars, level gems, unlocks
- Three independent stars per level, kept once earned: **Flag** finish the
  level; **Trophy** finish with a score of at least the level's par
  (`levels/par.json`); **Gems** find all six blue gems of the level, across
  any number of runs.
- Each star, first time: 100 coins and 1 gem. All three in a level: another
  200 coins and 2 gems. Totals: 3,000 coins, 30 gems, 18 stars.
- Level select shows the three criteria with live numbers ("Score 6,200 of
  7,400", "Gems 4 of 6" as filled slots).
- Unlocks: each campaign level needs the one before it finished. Lava Tubes
  opens when the campaign is finished. **Endless and the Daily Challenge open
  after the player's first run, whatever its result.** Sunset Cove has no tube
  (it never had a close-out, and tubes go only where close-outs were), and a
  beginner finishes it two times in ten; without this a first session could
  pass without the owner's headline feature. Endless always shows a loop-free
  tube within its first half minute (sim-spec section 11), and Sunset Cove
  itself now has one prompted leaping shark. `settings.unlockAll` stays as a
  testing switch.

## 7. Today: gift, missions, Daily Challenge

### The two clocks
- **Local day** (`localDay(now, tzOffsetMinutes)`, one function, tested): the
  daily gift, the daily missions and the free revive all change at local
  midnight, when a child is asleep, never in the middle of an after-school
  session.
- **UTC day**: only the Daily Challenge course and its leaderboard, because
  everyone must surf the same course. Its card says when the next course
  arrives.
- `save.daily.maxDay` holds the latest local day ever seen. A day earlier
  than it (the clock was set back) hands out nothing new. Forward changes are
  out of scope (section 2).

### Daily gift
A 7-step card: 100, 150, 200, 1 gem + 100, 300, 400, 500 + 3 gems. It advances
one step per local day on which the game is opened, the days need not be
consecutive, it never resets, and after step 7 it starts again. Tomorrow's
gift is always visible. (The brief asks for a "streak"; a streak that resets
is a punishment for missing a day, so this one cannot be broken.)

### Daily missions
Three a local day, chosen by `fnv1a32('missions:' + localDay)` (sim-spec
section 11): one from each group, tiered by player level (1 to 4, 5 to 11, 12
and up).
- Collect: coins in total 300 / 600 / 1,000; coins in one run 100 / 170 /
  240; pick up 2 / 3 / 4 gems (ghost gems count).
- Skill: land 5 / 12 / 20 tricks; loop tubes 2 / 5 / 8 times; 2 / 5 / 10
  perfect launches; dodge 1 / 3 / 6 leaping sharks; reach combo x1.5 / x2.5
  / x4; launch off both lips in one run; 5 / 12 / 25 near misses.
- Journey: surf 10 / 20 / 35 km; reach 2,500 / 5,000 / 9,000 m in Endless;
  earn a star; finish a level without a hit; play the Daily Challenge.

Each pays 100 coins and 500 XP; all three: another 150 coins and 1 gem. One
free swap a day.

**Only missions the player can do are dealt.** Every mission in
`missions.json` carries `needs`, a list from `tube`, `leap`, `endless`,
`daily`, `star`, `level:<id>`, and `reachable(save)` answers each: `leap` is
always true (Sunset Cove has one); `endless`, `daily` and `tube` are true
once the first run has been played; `star` while any star is still unearned;
`level:<id>` when that level is unlocked. The draw skips missions whose needs
are not met, so day one before the first run deals only pickups, tricks,
near misses and distance. A test deals for a fresh save and for every unlock
state and asserts every mission dealt can be completed.

**Progress is kept across the day change.** A mission that is started but not
finished at local midnight stays for one more day as a fourth, "carried over"
row and pays the same when finished; untouched and finished missions are
replaced. When all are done the screen says "All done for today" and shows
tomorrow's gift: an honest place to stop.

### Daily Challenge
One Endless course for everyone:
`buildEndless(ALL_LEVELS, fnv1a32('daily:' + utcDate), STOCK, { campaign: 5 })`,
the same pool and the same builder as Endless. Lava Tubes chunks can appear
only from the fourth biome section on (about 11 km in), for every player
alike, so a player who has only surfed Sunset Cove does not meet vents in the
first minutes. The `STOCK` loadout: Longboard, no upgrades, no revive, and a
fixed trick set (Spin, Rail Grab, Tail Grab, Backflip, Front Flip). The Daily card shows
that kit with the button picture for each trick, because a new player has not
unlocked the backflip yet. Unlimited tries, best distance counts. Medals:
bronze 2,500 m (about 1 minute), silver 6,000 m (about 2 minutes, just past
top speed), gold 12,000 m (about 3 minutes 20). They pay 100 / 200 / 300
coins, gold adds 1 gem; a better medal later the same day pays the
difference. A bot on the `STOCK` tuning must reach 12,000 m in the sim tests,
so the gold medal is known to be possible on that board.

### Monthly trophy (second wave; first on the cut list)
Medals earn 1 / 2 / 3 points; at 12, 30 and 55 points the month pays 500
coins, the month's wake colour, and the month's board design plus 5 gems.
Each month has one themed set (design, wake, shorts; six biome sets at
launch); the shorts are in the shop for 800 that month. Two months later the
whole set moves to a "Past Swells" shelf for coins (1,200 / 900 / 800), so
nothing is ever gone for good.

## 8. Achievements and stats
Twenty achievements, three tiers each: bronze 50 coins, silver 150 coins and
1 gem, gold 400 coins and 2 gems (12,000 coins and 60 gems in all). Each is a
predicate over `save.stats`, which `settleRun` fills from `RunSummary` fields:

| id | Name | Bronze / silver / gold | Summary field |
| --- | --- | --- | --- |
| `dist` | Long Paddle | 50 / 300 / 1,500 km surfed | `dist` |
| `coins` | Treasure Hunter | 2,000 / 20,000 / 75,000 coins collected | `coins` |
| `tricks` | Trickster | 25 / 250 / 1,500 tricks landed | `tricks` |
| `combo` | On a Roll | combo x2 / x3.5 / x5 | `bestCombo` |
| `loops` | Tube Rat | 5 / 50 / 300 tube loops | `loops` |
| `tube3` | Washing Machine | 2 / 3 / 4 loops in one tube | `bestTubeLoops` |
| `sharks` | Shark Dodger | 5 / 50 / 250 leaping sharks dodged | `dodges` |
| `ducks` | Limbo | 3 / 30 / 150 sharks ducked under | `ducks` |
| `perfect` | Perfect Pop | 10 / 100 / 500 perfect launches | `perfects` |
| `near` | Close Call | 25 / 250 / 1,500 near misses | `nearMisses` |
| `smash` | Crate Crusher | 10 / 100 / 500 rocket smashes | `smashes` |
| `gems` | Gem Finder | 12 / 24 / 36 level gems | `gemMask` |
| `stars` | Star Surfer | 6 / 12 / 18 stars | stars |
| `endless` | Endless Summer | 3,000 / 7,000 / 14,000 m in one Endless run | `dist`, `mode` |
| `daily` | Daily Rider | 3 / 20 / 75 Daily Challenges played | `mode` |
| `medals` | Medal Shelf | 1 / 10 / 40 gold medals | medals |
| `lips` | Both Sides | both lips in one run, 1 / 20 / 100 runs | `lipLeft`, `lipRight` |
| `spin720` | Spin Doctor | 1 / 10 / 50 720s | `spins720` |
| `flips` | Flip Out | 5 / 50 / 250 backflips | `flips` |
| `hitless` | Flawless | a level without a hit: 1 level / all 6 / all 6 with three stars | `hitless` |

A dodge or a duck is counted by the sim only for a shark that was really aimed
at the rider and a duck that was timed (sim-spec 7.1), so neither can be
collected by parking on a wall or by holding CROUCH.

Stats page (Profile): runs, time played, distance, coins, gems, tricks by
type, best combo, loops, sharks dodged, perfect launches, top speed, per-level
bests, per-board distance, days surfed.

## 9. Leaderboards
```ts
interface Entry { pid: string; name: string; score: number; dist: number; seconds: number; coins: number;
  surfboard: string;      // board id the run was surfed on
  kit: string[];          // upgrade ids with a level above 0, for the kit icon
  revived: boolean; day: string; build: string; cpu?: boolean }
interface LeaderboardProvider { id: 'local' | 'shared';
  submit(boardKey: string, entry: Entry): Promise<{ rank: number }>;
  top(boardKey: string, n: number): Promise<Entry[]>;
  around(boardKey: string, pid: string, n: number): Promise<Entry[]>;
  forget(pid: string): Promise<void> }
```
- **Board keys and their courses.**
  - `level:<id>`: score, all time. The level's own course.
  - `endless`: score, all time. Each free Endless run uses a seed the game
    shell draws and stores in the replay, so runs on this board are on
    different courses of the same generator. That is normal for an endless
    runner and is said on the board ("any course").
  - `endless:<ISO week>`: score. **Everyone surfs the same course that week**:
    the Endless hub's "Weekly wave" uses `fnv1a32('week:' + isoWeek)`. Resets
    Monday 00:00 UTC.
  - `daily:<UTC date>`: distance, `STOCK` loadout, the Daily Challenge course.
- **`LocalProvider`** (always present; localStorage `surfrun.board.<key>`):
  the player's own ten best runs per board, plus **Rivals**: nine named game
  characters (Coach Kai, Mako, Pearl, Nalu, Tiki, Reef, Luna, Bolt, Shelly),
  always tagged "CPU" and never passed off as people. No score is invented or
  adjusted to the player. Where their numbers come from:
  - level boards and the all-time Endless board: real bot runs made at build
    time (`tools/rivals.ts` writes `meta/data/rivals.json`), each with its
    replay, so a rival's run can be watched;
  - daily and weekly boards: the course is new each day or week, so no run of
    it can exist at build time and the bots are not shipped in the game.
    These boards use a fixed table in `rivals.json`: each rival's distance
    and score on seven fixed practice seeds (real bot runs on the `STOCK`
    tuning), one per weekday, labelled "CPU, practice course". No replay is
    offered for them.
- **`SharedProvider`** (the hosted preview only; **off by default**). The
  whole provider is in `meta/src/leaderboard.ts` and is tested against a fake
  store. It needs one object from the game shell:
  ```ts
  interface SharedStore { get(key: string): Promise<Row | null>; put(key: string, row: Row): Promise<void>;
    list(prefix: string, limit: number): Promise<Row[]>;   // best first
    remove(key: string): Promise<void> }
  type Row = Entry & { exp: string }                       // ISO date after which the row is dropped
  ```
  Key `<boardKey>/<pid>`: one row per player per board, replaced only by a
  better run. Limits: a row under 300 bytes, `top` at most 50, one `submit`
  per finished run. The shell passes a store when the hosting page offers its
  shared database and `null` otherwise (then, or on any error, Ranks shows
  "This device" and uses Local). The adapter from the host's database to
  these four calls is the only host-specific file.
- **Children's privacy.** This is a game for 9 to 14 year olds, and a
  persistent id with scores in a shared database is personal data collected
  from a child. So:
  - Online ranks are **Off** until switched on behind a **parent gate** in
    Settings ("Ask a grown-up": a two-digit multiplication to solve). The
    game never asks the child for consent and never nags about it.
  - What is sent: a generated surf name (adjective + sea animal + two digits,
    for example "Sunny Otter 27", re-rollable from fixed word lists), a
    random id, and the `Entry` fields. No typed text, no accounts, no
    contacts, no location, **no replays** (a replay embeds the full tuning
    and is not uploaded until the data it carries has been reviewed).
  - Retention: daily rows expire after 7 days, weekly rows after 5 weeks,
    all-time rows 180 days after they were last improved (`exp`).
  - **"Delete my scores"** in Settings calls `forget(pid)`, which removes
    every row of that id, and then makes a new id.
  - CPU rivals are the default social layer and need none of this.
  The owner should have this reviewed before the shared board is switched on
  anywhere outside the preview.
- **Fairness.** Upgrades and boards are allowed on level and Endless boards
  and shown as a small kit icon (`kit`, `surfboard`); revived runs are
  marked; the Daily Challenge is the equal-kit board. The shared provider
  rejects impossible rows: `score > dist + 10 * coins + 400 * seconds`, or
  `dist > 80 * seconds`. Second wave (after the privacy review): the top ten
  carry their replay and the client re-simulates them in idle time.

## 10. Settling a run
`settleRun(save, summary, now, days): { save, report }` is one pure function.
- **Which runs pay.** `summary.mode` `level`, `endless` and `daily` pay.
  `custom` (an editor level) pays nothing at all: no coins, stars, XP,
  missions, achievements or board entry, so a one-chunk level full of coins
  cannot fill the wallet. A replay being watched never reaches `settleRun`.
  `daily` pays coins and XP like Endless, never a revive, and its gems are
  ghost gems.
- In order: wallet coins (with Coin Value and 5 per ghost gem); new level gems
  (`gemMask` not yet in the save); stars; XP and level-ups; best score and
  distance; missions; Daily Challenge medal; achievements; stats.
- `report` lists every change for the results screen plus one `nextGoal`
  line, chosen in this order: an item now affordable; a star within 15%; a
  mission within 20%; a rival within 10%; the next trick unlock.

## 11. Save schema (`localStorage` key `surfrun.save`, version 2)
```ts
interface Save {
  v: 2; coins: number; gems: number; xp: number; runs: number;
  best: Record<string, { score: number; dist: number; done: boolean; stars: number /* bits 1 flag, 2 trophy, 4 gems */; gemMask: number }>;
  boards: string[]; board: string; grab: number;
  cosmetics: { owned: string[]; deck: string; wake: string; shorts: string };
  upgrades: Record<string, number>; headStartOn: boolean;
  daily: { day: string; maxDay: string;        // local days
           missions: { id: string; goal: number; have: number; done: boolean; carried: boolean }[]; swapped: boolean; bonusPaid: boolean;
           giftStep: number; giftDay: string; reviveDay: string; freeRevivesUsed: number;   // local days
           challenge: { utcDay: string; best: number; medal: number } };
  month: { id: string; points: number; claimed: number };
  achievements: Record<string, number>;      // tier reached, 0 to 3
  stats: Record<string, number>;
  profile: { pid: string; name: string };
  seen: string[];                             // one-time hints and prompts already shown
  legacy?: { best: Record<string, { score: number; dist: number }> };
  settings: { music: number; sfx: number; haptics: boolean; shake: boolean; flashes: boolean; reduceMotion: boolean;
    control: 'touch' | 'tilt'; touchAnalog: boolean; sens: number; tiltRange: number; tiltDead: number; tiltInvert: boolean;
    holdAssist: boolean; buttons: 'left' | 'right'; buttonSize: number;
    quality: 'auto' | 'high' | 'medium' | 'low'; fps: boolean;
    online: 'off' | 'on'; tester: string; unlockAll: boolean };
}
```
`migrate(raw: string | null): { save: Save; backup?: { key: string; raw: string }; ask?: 'newer' }`
is pure and total; it writes nothing. `web/src/app/store.ts` writes the
backup key and the new save (a store test covers that).
- **No `v` (today's save `{ coins, xp, best, settings: { volume, sens, unlockAll } }`):**
  keep `coins` at face value (prices have risen, so an old wallet buys less;
  old wallets are small and nothing is taken away); for each `best[id]` whose
  id is one of the six levels or `endless` keep `done` (it becomes the Flag
  star) and `dist`, set `score` 0 (the scoring scale changed, so the first new
  run sets a best) and move the old score to `legacy.best`; other ids (for
  example `custom` from editor runs) are dropped; `settings.volume` becomes
  both `music` and `sfx`; `sens` and `unlockAll` carry over; `boards` and
  `board` are accepted if an older save still has them and the ids exist,
  else `['longboard']`. XP: `xp = max(xp, 4000 x (oldLevel - 1)^2)` with
  `oldLevel = 1 + floor(sqrt(xp / 1500))`, so nobody drops a level or loses a
  trick. `backup = { key: 'surfrun.save.v1', raw }`.
- `legacy.best` is shown on the level card as "Old best 1,240" until the
  level has a new best, then removed.
- **`v` 2:** every missing field takes its default by explicit merge (the old
  `persist()` dropped unknown fields); unknown fields are preserved.
- **`v` above 2** (a save from a newer build): the save is not touched.
  `migrate` returns defaults, `backup = { key: 'surfrun.save.bad', raw }` and
  `ask: 'newer'`; the store shows "This save is from a newer version" with
  Keep it (play without saving) or Start fresh, and overwrites only on the
  second.
- **Corrupt text:** defaults, and the raw string under `surfrun.save.bad`.
- Tests: empty, today's shape, the older shape with boards, a `custom` best,
  garbage, `v` 3, and a round trip of a full version 2 save.

Other keys: `surfrun.replay` (last run), `surfrun.board.<key>` (local
boards), `surfrun.events` (beta log), `surfrun.custom`, `surfrun.tuning`,
`surfrun.view`. Settings has "Export save" and "Import save" (a text file),
because a child's progress in localStorage is easy to lose.

## 12. Beta events (`web/src/track.ts`)
Kept: `session_start`, `session_end`, `run_start`, `run_end` (same fields plus
`mode`; `cause` takes the new causes; `chunk` ids are unchanged), `run_quit`,
`purchase { item, price, wallet }`. New: `upgrade`, `mission_done`,
`daily_claim`, `medal`, `star`, `levelup`, `revive { free }`,
`control { mode }`, `save_newer`. `tools/beta-report.mjs` reads them; it
reports runs before the first new board both as bought and as affordable,
against the gate of 2 to 5 runs (section 4).

## 13. The economy test
`meta/test/economy.test.ts` simulates the three profiles of section 2 day by
day with fixed summaries, using exactly the fixtures of section 4, and
asserts: first board at run 2 for the Regular and run 5 for the Beginner
with the section 4 sources (gate 2 to 5), and, with the missions really
dealt, within 2 runs for the Regular and 6 for the Beginner (1 to 6, see
section 4); the whole catalogue in 30 to 50 Regular play days; one
5,000-coin item affordable by Regular day 7; the wallet never negative; gems
earned in six weeks at least the gem price of every cosmetic; no reward table
random; `custom` runs pay nothing; a clock set back pays nothing; the payment
provider is `NullPayments`.

## 14. Real-money layer (Phase 8, not built)
The target for `docs/ROADMAP.md` Phase 8. Every number is a starting value
for remote config (Phase 9). The economy test gains a payer and an ad watcher
and must still show that a non-payer can earn every item that is not limited.

### 14.1 Gem packs
| Pack | Gems | Price *(target, USD)* |
| --- | --- | --- |
| Handful | 40 | 0.99 |
| Pouch | 220 | 4.99 |
| Chest | 480 | 9.99 |
| Treasure | 1,300 | 24.99 |

- Sold through the platform's purchase API (CrazyGames where offered),
  Stripe Checkout or Xsolla on our own site. No paid store on Poki (current
  Poki rules; confirm at submission).
- Gems never turn into coins. Bought gems and earned gems are one balance.
  Every change goes through `grant()` and, for signed-in players, the server
  gem ledger.
- The first purchase is a one-time starter pack (gems plus an exclusive deck).
  No other discounts with timers.

### 14.2 Super-premium items (gems)
Every category of the hero's gear gets premium items, all view-only except
boards:
- **Outfits:** shorts, plus new slots that keep the drawn look: rash guards,
  wristbands, necklaces, sunglasses.
- **Boards:** distinct, fun handling inside the stat ranges of
  `sim/data/boards.json`. A test asserts every gem board is beaten by some
  earned board on at least one of turn, land and pop.
- Wake trails, trick effects, emotes and celebrations, music packs, biome
  skins.
- Animated and seasonal limited items (sold for one season; no countdown in
  the game).
Price band: 15 to 120 gems. The launch catalogue's earned gem items (section
3.2) stay as they are.

### 14.3 "More fun" extras (gems)
- **Endless practice:** unlimited continues, no leaderboard score.
- **Photo and replay camera.**
- **Mission rerolls** beyond the free one (`swapMission`): 3 gems each.
- **Early access** to a new level, free for everyone one season later.
Never for gems: revives in ranked modes, upgrades, coins, or anything that
changes a Daily Challenge or leaderboard run.

### 14.4 Rewarded ads (`meta/data/ads.json`)
| Placement | Reward | Cap |
| --- | --- | --- |
| Results | double the run's coins | 1 per results screen |
| Wipeout | one continue (not in ranked modes) | 1 per run |
| Daily chest | fixed, shown reward (coins and 1 gem) | 1 per day |
Daily cap: 10 rewarded ads. **Remove-ads bundle** (one purchase): rewarded
bonuses granted without the video, 150 gems and an exclusive deck.

### 14.5 Surf Pass (per season, about 6 weeks)
- 30 tiers of fixed rewards for season points earned by playing (missions,
  distance, stars).
- Free track: coins, a few gems, a deck. Premium track: 600 gems or one
  purchase *(target 4.99)*. Cosmetics, coins and gems back (less than its
  price). No power items.
- It replaces the free season track of Phase 7 and the monthly set rewards
  where they overlap.

### 14.6 Protection
Parent gate on every purchase for players under the age threshold. Monthly
spending limit (default 20 USD, changeable behind the gate). Purchase history
in Settings. Restore purchases. Refunds remove what they granted. No paid
random rewards, ever.

