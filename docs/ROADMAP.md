# Surf Run: web release roadmap

The web game is the product. This plan takes it from the built remodel to a
launched, earning game: first on web portals (CrazyGames, then Poki), then on
our own site as an installable PWA (and itch.io).

It replaces the Unity milestones of the original "Concept to Release Plan"
and folds in the M4 to M6 milestones of the old `tasks.md` (`tasks.md`). Every phase names the files it touches and ends on a
numeric exit gate. Numbers marked *(target)* are starting values to confirm
with data.

**Owner decisions this plan is built on**
- Unity port dropped. `handoff/`, `tools/handoff-gen.ts` and
  `sim/test/golden.test.ts` stay: the golden replays still guard determinism,
  which ranked replays (Phase 9) depend on.
- Launch order: CrazyGames, then Poki, then our own site (PWA) and itch.io.
- One hero for now: the boy drawn from the owner's art
  (`web/src/scene/surfer.ts`). Players customize his gear (boards, decks,
  wakes, shorts), not his body. The rider creator is shelved
  (`archive/rider-creator/`), and returns only if every option matches the
  original's quality.
- Monetization is "pay to have more fun", never "pay to win". Coins are earned
  and never sold. Gems are earned (all current sources stay) and also sold.
  Gems buy super-premium items. Plus rewarded ads, a remove-ads bundle and a
  seasonal Surf Pass.
- Audience: rated for everyone. `docs/economy.md` was written for 9 to 14 year
  olds, so every paid or ad feature goes behind the age screen and the parent
  gate of Phase 9 (see Risks).

---

## Where we are (Phases 0 to 4, built)

| Phase | State |
| --- | --- |
| 0 to 3 | Built: deterministic sim (`sim/`), format 2 levels (`levels/`), the cartoon view (`web/src/scene/`), three touch schemes (`web/src/input/`), the meta-game (`meta/`: save v2 and migrate, shop, stars, XP, missions, daily gift, Daily Challenge, Weekly Wave, achievements, monthly set, leaderboards with CPU rivals), screens in `web/src/app/screens/`, beta tracking (`web/src/track.ts`, `tools/beta-report.mjs`). Endless is the main run (old M1 to M3 done). |
| 4 | Handoff package, **shelved**. `handoff/` is kept and still regenerates (`npm run handoff`); its golden replays run in every `npm run check`. |

Still open from Phases 1 to 3, because they need people: the play-test gates,
both beta rounds and the tuning freeze. They move into Phase 10.

Baseline today: production build 2.5 MB on disk (`dist/`), 630 tests, a screen
crawler at four sizes (`tools/playtest/crawl.mjs`).

---

## Phase 5: Release foundation

**Goal:** one build that runs correctly on every target platform, with the
plumbing that portals check before they accept a game.

- **Platform adapter** `web/src/platform/`: `index.ts` (the interface and the
  pick by URL or build flag), `none.ts` (dev, tests), `crazygames.ts`,
  `poki.ts`, `site.ts`. One interface covers:
  - ads: `rewarded(placement)` and `interstitialAllowed()`. The game calls no
    interstitials of its own, and portals that require breaks get them only
    at natural pauses (results).
  - purchases: wraps the existing `PaymentProvider` in `meta/src/payments.ts`.
    `NullPayments` stays the default.
  - login, and save (portal cloud data where offered, else localStorage
    through `web/src/app/store.ts`).
  - analytics: forwards `track()` events from `web/src/track.ts`.
  - lifecycle: `gameplayStart()` / `gameplayStop()` from `web/src/app/run.ts`
    (run start, pause, wipeout, results), `loadingProgress()` and
    `loadingDone()` from `web/src/app/screens/loading.ts`, and a
    "happy moment" call on a new best.
- **Save versioning:** `meta/src/save.ts` already migrates v1 to v2 with
  backups. Add a `v3` step only when cloud save lands (Phase 9), and a
  conflict rule: the higher of `xp`, then the later write. Fuzz cases go in
  `meta/test/save-fuzz.test.ts`.
- **Screens:** already split into `web/src/app/screens/`. Keep `main.ts` boot
  only. Rule: new screens register with `web/src/app/router.ts`.
- **First playable under 5 MB:** code-split the editor and the labs out of the
  game bundle (already separate entries), lazy-load biome backdrops
  (`web/src/scene/backdrop-*.ts`) and later-level art, and serve WebP or AVIF
  only.
- **Phones:** orientation handling (portrait first; landscape supported) with
  a rotate hint on very short screens, safe areas, and the pause on
  `visibilitychange` checked on iOS Safari and Android Chrome.
- **Settings** (`web/src/app/screens/settings.ts`, `meta/src/types.ts`
  `Settings`): quality and reduce motion already exist. Add **colour-blind
  hazards**: a shape or pattern cue on every hazard in `web/src/scene/props*.ts`,
  never colour alone, plus a high-contrast HUD option.
- **Error reporting:** `web/src/platform/errors.ts` catches `error` and
  `unhandledrejection` and sends a stack, build id and device class through
  the adapter. It never sends personal data. Rate-limit it to 5 per session.

**Exit gate**
- Transferred size before the first playable frame ≤ 3 MB, total ≤ 5 MB *(target)*.
- Time to the home screen ≤ 5 s on a mid-range Android phone over throttled 4G (Lighthouse "Slow 4G") *(target)*.
- `crawl.mjs` at four sizes: 0 issues. The CrazyGames QA tool: 0 SDK errors, with gameplay start and stop paired on every run.
- Portrait and landscape on iOS Safari, Android Chrome and desktop: no layout break in 20 screenshots.
- 0 uncaught errors over a 30-minute bot session (`tools/playtest/touch-run.mjs`).

---

## Phase 6: Graphics, audio and feel

**Goal:** the owner's painted reference, alive on WebGL, without losing frame rate.

The art direction is `docs/ART_DIRECTION.md` (the cartoon look). The old
realistic plan for Unity (lower half of that document) is superseded. What it wanted is retargeted here to
WebGL and the cartoon style:

- **Wave shader** (`web/src/scene/water.ts`, `tube.ts`): Fresnel rim,
  sunlit lip, a foam ball with scrolling normals, and two scrolling normal
  maps. Detail levels follow `quality.ts` tiers.
- **Spray particles** (`spray.ts`, `wake.ts`): pooled, capped per tier
  (`SCENE_TUNING.sprayLimit`), colours from the equipped wake.
- **Biome skies and fog** (`sky.ts`, `backdrop-*.ts`, `themes.ts`): a sky
  gradient, distance fog and one animated horizon element per biome.
- **Hero and boards as glTF:** the boy and the six boards as glTF with Draco
  meshes and KTX2 textures, keeping the current rig contract in
  `surfer.ts` (pose, IK, `setLoadout`). Ship them only if they beat the
  code-built model on the owner's eye test.
- **Post-processing:** tone mapping on every tier, and bloom on Medium and
  High only. Auto-detect starts from `quality.ts`'s frame-time governor.
- **Feel** (old M4): power-up rings around the rider (`surfer.ts` pose
  flags, `doubleT` too), a new-best gate in Endless, speed lines near top
  speed (`camera.ts`), camera kick and haptics on feats (`fx.ts`,
  `haptics.ts`), hit-stop on big landings, trick pop-ups, and the order
  wipeout → Save me → results (`screens/wipeout.ts`, `results.ts`, `run.ts`).
- **Music** (`web/src/audio.ts`): layered loops per biome, with layers that
  rise with speed and combo, and stingers on feats. Volume sliders exist.
- **UI design system:** `web/src/ui.ts` and `web/ui.css` are the kit. Write
  `docs/ui-kit.md` (tokens, components, motion rules), and make every screen
  use only the kit.

**Exit gate**
- 60 fps median and 1% lows ≥ 45 fps on High on a mid desktop; ≥ 30 fps median on Low on a 2019 mid-range Android *(target)*.
- Auto-detect picks a tier that holds its target on 3 reference devices.
- Owner sign-off on 10 fixed screenshots (one per biome plus the menus), compared with the painted reference.
- `sticks-run.mjs` passes. Crawl: 0 issues. Size budget of Phase 5 still met.

---

## Phase 7: Onboarding and gamification

**Goal:** a new player understands the game in a minute and has a reason to come back tomorrow.

Already built in `meta/`: stars per level (`stars.ts`), daily missions
(`missions.ts`), the daily gift card (`daily.ts`), achievements
(`achievements.ts`), the Daily Challenge and Weekly Wave with fixed seeds,
leaderboards with CPU rivals (`leaderboard.ts`), XP and titles (`xp.ts`), and
monthly sets (`monthly.ts`). New or changed:

- **60-second tutorial:** the first run (Sunset Cove) teaches steer, jump,
  one trick and the foam, with prompts from `web/src/app/prompts.ts`. Skip
  is offered after the first tip.
- **First board in session one:** tune the coin rate or the first-run reward
  so the Shortboard is affordable by about the 4th run (`meta/data/economy.json`).
- **Retention** (old M5): mission sets that raise a permanent multiplier, the
  free track of the season (it becomes the Surf Pass free track in Phase 8),
  and a daily streak shown on Today (`screens/today.ts`). Missing a day never
  loses anything already earned.
- **Weekly missions** next to the daily three.
- **Daily Endless seed with a leaderboard:** `dailySeed` exists. Show the
  rank on results and Ranks (`screens/ranks.ts`).
- **Ghost races:** race your best run, or a rival's, from its replay
  (`sim/src/replay.ts`). The ghost is drawn as a translucent surfer in
  `scene/`.
- **Shareable runs:** a results card (image plus seed and score) and a link
  that opens the same seed.
- **Rider profile card:** name, title, level, best Endless, the equipped
  board and gear.
- Run the career bots (`tools/career.ts`, `sim/test/career.test.ts`) after
  every change, and regenerate `docs/career.txt`.

**Exit gate (from beta data, `tools/beta-report.mjs`)**
- ≥ 90% of new players finish the tutorial; median time to the first steer ≤ 10 s.
- ≥ 70% buy or claim a board in session one *(target)*.
- D1 retention ≥ 35% in the closed beta; median session ≥ 8 min.
- The career report shows no dead week: something new to earn on each of the first 30 days.

---

## Phase 8: Monetization and economy v2

**Goal:** revenue from players who want more fun, with nothing that makes a
paying player win. The full rules are in `docs/economy.md` sections 1 and 14.

- **Currencies:** coins are earned only. Gems are earned (every current
  source stays: level gems, stars, ladder, gift, missions, medals) and sold
  in packs. Gems never turn into coins, and nothing turns into gems except a
  purchase or the listed free sources (Surf Pass and achievements included).
- **Selling gems:** through the adapter: the portal's purchase API on
  CrazyGames (where offered), and on our own site Stripe Checkout or Xsolla.
  Poki gets no paid gem store (current Poki rules; confirm at submission):
  there `purchases.available()` is false and the game earns from ads.
- **Super-premium items for gems, in every category of the one hero's gear:**
  - **Outfits:** shorts, plus new view-only slots that keep the drawn look:
    rash guards, wristbands, necklaces, sunglasses.
  - **Boards:** each with a distinct fun handling, kept inside the current
    stat ranges of `sim/data/boards.json` (turn, land, pop), so none is
    strictly better than an earned board. A test proves every paid board is
    beaten by some earned board on at least one stat.
  - Wake trails, trick effects, emotes and celebrations, music packs, and
    biome skins (view only).
  - Animated and seasonal limited items. "Limited" means sold for one season,
    with no countdown pressure inside the game.
- **"More fun" gem extras:**
  - Unlimited continues in an **Endless practice** mode, which posts no
    leaderboard score.
  - A photo and replay camera mode.
  - Mission rerolls (`swapMission` exists; extra rerolls cost gems).
  - Early access to new levels, free for everyone one season later.
- **Fairness rules:** ranked replays record the board (`Entry.surfboard`
  exists). The Daily Challenge always uses one fixed board (`dailyKit`). Paid
  revives (`revivePrice`) are off in ranked modes.
- **Ads:** rewarded only, always opt-in. Placements: double coins on results,
  one continue per run, and a daily chest with a fixed, shown reward.
  `meta/data/ads.json` holds caps: at most 1 offer per results screen and
  10 rewarded ads a day *(target)*. Interstitials only where a portal
  requires them, at results, never during a run.
- **Remove-ads bundle:** one purchase. Rewarded bonuses are granted without
  the video, plus a gem pack and an exclusive deck.
- **Surf Pass** (per season, about 6 weeks): a free track and a premium
  track of fixed rewards for season points. Premium costs gems or one
  purchase. It holds no power items, only cosmetics, gems back (less than its
  price) and coins.
- **Player protection:** prices shown in local money before every purchase;
  no paid loot boxes or random paid rewards; a monthly spending limit
  (default low, adjustable behind the parent gate); a purchase history
  screen; the parent gate on every purchase for players under the age
  threshold.
- **Code:** `meta/data/store.json` (products, gem packs, pass), `ads.json`,
  `grant()` in `meta/src/` (the one way rewards enter a save, used by
  purchases, ads, the pass and gifts), and a `PaymentProvider` per platform
  in `web/src/platform/`. Tests run against `NullPayments` and a fake store.
  The economy test (`meta/test/economy.test.ts`) gains a payer and an ad
  watcher, and must show a non-payer can still earn every non-limited item.

**Exit gate**
- Economy test green for non-payer, ad watcher and payer; no item is power-only for payers.
- Purchase, refund and restore pass on each platform's sandbox, with 0 double grants over 1,000 scripted purchases.
- In the soft launch (Phase 10): rewarded opt-in ≥ 20% of DAU, payer conversion ≥ 1.5% *(target)*, no drop in D1 against the closed beta.

---

## Phase 9: Backend and live services

**Goal:** progress that follows the player, leaderboards nobody can fake, and
the legal pages portals and stores require.

- **Optional accounts:** portal login where offered (CrazyGames, Poki). On our
  own site, email magic link or Google. Playing never requires an account.
- **Cloud save:** the save blob with its version. The conflict rule is from
  Phase 5. The local save stays the source until the upload succeeds.
- **Verified leaderboards:** the client sends the replay (seed, board,
  inputs); the server re-simulates it with the same `sim/` code (Node) and
  accepts only the score it computes. The golden replays guard the sim from
  drift. A score whose replay diverges is rejected.
- **Purchases:** server-side receipt check per provider, and an append-only
  **gem ledger** (every grant and spend with its reason). The save's gem
  count is derived from the ledger for signed-in players.
- **Remote config:** prices, ad caps, pass content and feature flags, read at
  boot with the bundled values as the fallback.
- **Legal and consent:** privacy policy and terms pages, a consent banner on
  our own site (portals run their own), an age screen with a neutral
  date-of-birth question at first launch, the parent gate, and child-directed
  ad settings for players under the threshold.

**Exit gate**
- A hacked client score is rejected in 100% of 50 tamper tests; honest replays are accepted in 100% of the golden set.
- Cloud save round-trips across two devices with 0 lost items over 200 scripted sessions.
- Ledger and save agree for 100% of test accounts after 10,000 random grants and spends.
- Privacy, terms and the age flow are reviewed by the owner's counsel before the first paid feature goes live.

---

## Phase 10: Beta, soft launch and launch

**Goal:** prove the numbers on real players, then ship everywhere.

- **Closed beta:** the procedure in `docs/beta-plan.md` and the report from
  `tools/beta-report.mjs` (rounds 1 and 2, then the tuning freeze). The frozen
  files are the launch tuning.
- **CrazyGames:** basic launch (their soft-launch tier) to full launch when the gates below hold.
- **Poki:** submit after CrazyGames full launch, with the ad-only build.
- **Own site and itch.io:** the PWA (manifest, service worker, offline
  play, install prompt after the 3rd session) and an itch.io page.
- **Store assets:** icon, cover art per portal size, a 30-second trailer and
  6 screenshots per orientation, all from the real game.

**Exit gate**
- Closed beta tuning-freeze gate met (`docs/beta-plan.md`).
- CrazyGames basic launch: average playtime ≥ 8 min and D1 ≥ 30% over 14 days *(target, check against the portal's current bar)*, then full launch.
- Portal rating ≥ 9/10 (Poki) or ≥ 4.5/5 equivalents. Crash-free sessions ≥ 99.5%.

---

## Phase 11: Marketing and growth

- **Landing page** on our own site: fast (Lighthouse ≥ 90), SEO title and
  description, `VideoGame` JSON-LD, Open Graph cards, and the play button
  first.
- **Short clips:** 10 to 20-second vertical clips of tricks, tube loops,
  near misses and the board and gear sets, cut from replays with the photo
  and replay camera.
- **Community:** a Discord server and a subreddit presence, with weekly
  seed challenges posted there.
- **Press kit** (fact sheet, logo, art, clips) and a creator programme
  (codes for a cosmetic deck).
- **Review prompts** only after happy moments (a new best, a level
  finished), never after a wipeout, and at most once per 14 days.
- **Referral:** a cosmetic reward for both players. Never gems for installs.

**Exit gate:** ≥ 25% of own-site players arrive from organic search or
shares by month 3; clip view-to-play rate ≥ 2% *(target)*.

---

## Phase 12: Live ops

- **Monthly seasons:** a new monthly set (`meta/data/month.json`), a Surf Pass,
  and one new or remixed level.
- **Weekly events and tournaments:** the Weekly Wave seed with verified
  leaderboards and cosmetic prizes.
- **Community levels** from the level editor (`web/src/editor.ts`): submit,
  check with the lint and bots (`tools/level-lint.ts`, `tools/bots.ts`
  must finish it), curate, and feature.
- **A/B tests** through remote config, one variable at a time, run until the
  sample size is reached.
- **KPI dashboard:** from the analytics adapter. Columns as in the KPI table.

**Exit gate (each season):** D30 ≥ 5%, and season pass attach ≥ 3% of MAU *(target)*.

---

## KPI targets

| KPI | Target | Source |
| --- | --- | --- |
| D1 retention | ≥ 35% | portal stats, track.ts |
| D7 retention | ≥ 12% | portal stats, track.ts |
| Median session | ≥ 8 min | track.ts `session_end` |
| Payer conversion | ≥ 1.5% of MAU (own site and CrazyGames) | gem ledger |
| ARPDAU | ≥ $0.02 blended *(target)* | ads + ledger |
| Rewarded opt-in | ≥ 20% of DAU | ads adapter |
| Rating | ≥ 4.5 / 5; Poki ≥ 9 / 10 | portals |
| Crash-free sessions | ≥ 99.5% | errors.ts |
| First playable size | ≤ 3 MB transferred | build report |

---

## Risks and cuts

| Risk | Answer |
| --- | --- |
| Young audience: ads and purchases near children draw store, portal and legal problems | Age screen, parent gate, child-directed ad settings, spending limits, no random paid rewards. Counsel review before paid features. If in doubt, ship ads-only first. |
| Paid boards seen as pay-to-win | Stats stay inside earned ranges, and a test enforces it. Ranked and Daily use a fixed or recorded board. |
| Phones too slow for the Phase 6 effects | Tiers with auto-detect. Bloom and particles are the first cut. |
| A sim change breaks replays and leaderboards | Golden replays in every check. Bump the leaderboard season on any rule change. |
| Portal rules change (SDK, purchases) | All portal code behind `web/src/platform/`, one file per portal. |
| Too much scope | Cut in this order: Monthly trophy, ghost races, photo mode, biome skins, the community level pipeline, glTF models (keep code-built). |

---

## First 6 weeks (ordered backlog)

Done: 1 (platform adapter, `none` and `crazygames`, lifecycle and loading wired, checked by `tools/playtest/portal-run.mjs`), 2 (`platform/errors.ts`; `tools/size-report.mjs` in `npm run check`: 1.9 MB first playable and total today), 3 (Settings > Screen: hazard signs and a high-contrast HUD).


1. `web/src/platform/` interface with `none.ts` and `crazygames.ts`; gameplay start and stop wired in `run.ts`; loading progress in `screens/loading.ts`.
2. Error reporting (`platform/errors.ts`) and the size report in `npm run check`, failing above 5 MB.
3. Colour-blind hazard cues and the high-contrast HUD option.
4. Orientation and safe-area pass on iOS Safari and Android Chrome; crawl 0 issues.
5. Phase 6 feel items (old M4): power-up rings, new-best gate, speed lines, feat kick and haptics, wipeout → Save me → results.
6. Tutorial rewrite for the first run, and the first-board-in-session-one tuning (career bots and economy test green).
7. Retention items (old M5): mission-set multiplier, free season track, daily streak.
8. `meta/data/store.json`, `ads.json` and `grant()` with tests against `NullPayments` and a fake store (old M6). No paid UI yet.
9. Rewarded ads through the CrazyGames adapter: double coins and continue, with caps.
10. Closed beta round 1 (`docs/beta-plan.md`), then the report and fixes.
11. Wave shader and spray upgrades on High and Medium; frame-rate gate on 3 devices.
12. CrazyGames basic-launch submission package (build, icon, cover, trailer, screenshots).
