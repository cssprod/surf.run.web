# Economy design (v2, Android)

**Principle: fun first, fair always, never annoying, still a business.**

v2 revises decision 5 of the release plan for the Android release. v1
(rewarded ads only, one "remove ads" purchase, nothing else sold) was the
kindest model but leaves money on the table that the genre proves players are
happy to spend on looks. v2 keeps everything v1 promised players and adds only
optional, cosmetic spending. Decision 9 stands: rated for everyone, not
directed at children under 13.

The full release plan is `android-release-plan.md`. Numbers here are starting
points for soft launch; live values come from remote config (last section).

## What the genre shows
Top free runners earn most of their money from ads; in-app purchases are a
small share (roughly $0.6M to $5M a year for classic runners, up to about
$19M for gacha-driven ones, by third-party estimates). The classic runners
sell skins and currency; the higher earners add season passes, then gacha.
We take the proven, low-friction parts (opt-in rewarded ads, a no-ads
purchase, cosmetics, a starter pack, a season pass) and leave out the parts
that annoy or exploit (forced interstitials, banners, energy timers, loot
boxes, pay-to-win).

## Rules that never change
1. **Nothing sold changes a run.** Board stats (`boards.json`), power-ups,
   continues-for-money and trick unlocks are never for sale. A run's
   difficulty is the same for every player, so scores and replays compare.
2. **No forced ads at launch.** No banners. No interstitials. Every ad is a
   rewarded video the player chose to watch, with the reward shown first.
3. **No random paid rewards.** No loot boxes, gacha or paid spins. Every
   purchase says exactly what you get.
4. **No energy, lives or timers** that stop someone from playing.
5. **No dark patterns**: no fake countdowns, no pre-ticked boxes, no "are you
   sure you want to lose your reward?" guilt prompts, prices in local
   currency from the store.

## Currencies
| Currency | Earned by | Spent on | Sold? |
| --- | --- | --- | --- |
| Coins | Sand dollars (1), pearls (`pearlValue`), level rewards, Surf Pass | Boards with stats (`boards.json`) | **No** |
| Shells (premium) | Surf Pass tracks, achievements, first clear of each level, daily streak day 7 | Cosmetics only | Yes, in packs |

Coins stay the progression currency and are never sold, so the "first new
board in 3 to 5 runs" target (Phase 3 gate) is the same for payers and
non-payers. Shells are the cosmetic currency; non-payers earn enough to buy
one cosmetic every week or two, so the shop is never a locked window.

(Named "Shells" so they are not confused with the in-level pearl item.)

## Cosmetics (sold for Shells)
| Category | Examples | Launch count | Price range (Shells) |
| --- | --- | --- | --- |
| Board skins | woodgrain, retro stripe, biome themes | 12 | 150 to 600 |
| Wetsuits / outfits | spring suit, full suit, boardshorts | 8 | 200 to 800 |
| Wake trails | spray colour, glitter, bioluminescent | 5 | 300 to 700 |
| Landing celebrations | shaka, fist pump, wave to camera | 4 | 250 to 500 |

A board skin is a look applied to any owned board: it never changes stats.
Cosmetics must pass the readability rules of `ART_DIRECTION.md` section 8
(the surfer must still read against every biome).

## Rewarded ads (opt-in only)
| Placement | Reward | Cap |
| --- | --- | --- |
| Results: double coins | +100% of the run's coins | Once per results screen |
| Continue after wipeout | Revive once in that run | Once per run; the run is marked `continued` and does not count for leaderboards or personal-best records |
| Daily gift doubler | Double the daily login gift | Once per day |
| Shop: free Shells | 10 Shells | 3 per day |

Global cap: `adsRewardedDailyCap` (start 8). The button disappears when a
placement is capped; no "no ads available" error popups (hide the button when
no ad is loaded). First ad offer appears only after the player's 3rd run.

The continue needs a new sim rule (`revive`) before Unity can build it; see
the release plan, Phase 5 web prerequisites.

## In-app purchases (Google Play Billing via Unity IAP)
| Product id | Type | Price (USD tier) | Contents |
| --- | --- | --- | --- |
| `surfrun.club` | Non-consumable | $3.99 | **Surf Club**: no ad prompts ever; every rewarded bonus (double coins, continue, daily doubler) is granted automatically; a club board skin |
| `surfrun.starter` | Non-consumable, shown for 72 h after the 5th run, then always in the shop at full price | $1.99 | Exclusive "Founder" board skin + 500 Shells + 300 coins (coins here are a one-off gift, not a coin pack) |
| `surfrun.shells.s` | Consumable | $0.99 | 100 Shells |
| `surfrun.shells.m` | Consumable | $4.99 | 550 Shells (+10%) |
| `surfrun.shells.l` | Consumable | $9.99 | 1,200 Shells (+20%) |
| `surfrun.shells.xl` | Consumable | $19.99 | 2,600 Shells (+30%) |
| `surfrun.pass.s<N>` | Non-consumable per season | $4.99 | Premium track of Surf Pass season N |

The starter pack's coin gift is the only coin grant from money; it is capped
at one purchase per account and is smaller than one board, so rule 1 holds.

## Surf Pass (season, about 6 weeks)
- 30 tiers, filled by "Swell XP" from normal play (distance, tricks, clears)
  and weekly challenges ("land 10 Stalefish", "clear Hurricane Alley without
  a stun"). No paid tier skips at launch.
- Free track: coins, Shells (about 300 per season), 2 cosmetics.
- Premium track: 7 themed cosmetics, about 500 Shells, a season trail.
  A player who buys the pass and finishes it earns back more than half its
  price in Shells.
- Each season launches with new content (a level pack, Lava Tubes as season
  1, then new biomes) so the pass sells something new to play, not only to
  wear.

## Interstitial experiment (off by default)
Remote config `adsInterstitialEnabled = false` at launch. It may be turned on
only as a soft-launch A/B test, only if rewarded and IAP revenue miss target,
and only with all of: never for any payer; never before lifetime run 15; only
after a run that ended in a wipeout under 30 s (never after a finish or a
personal best); at least `adsInterstitialMinGapSec` (180) apart; skippable
after 5 s. It ships to everyone only if D1 and D7 retention in the test arm
are within 1 point of control.

## Revenue expectations (honest)
The top-10 figures come with tens of millions of installs and large
user-acquisition budgets. For an indie launch, plan with these ranges and
replace them with soft-launch data:

| Measure | Low | Expected | High |
| --- | --- | --- | --- |
| Rewarded views per DAU per day | 0.6 | 1.2 | 2.0 |
| Rewarded eCPM (blended, tier-1 + tier-2) | $8 | $12 | $20 |
| Ad ARPDAU | $0.005 | $0.014 | $0.040 |
| Payer conversion (lifetime) | 1% | 2% | 4% |
| IAP ARPDAU (before the store's cut) | $0.004 | $0.010 | $0.020 |
| **Total ARPDAU (after the store's 15% cut)** | **$0.008** | **$0.022** | **$0.057** |

Monthly net income is about `ARPDAU x DAU x 30`. At the expected $0.022:
1,000 DAU is about $660 a month, 10,000 DAU about $6,600, 50,000 DAU about
$33,000. Google Play takes 15% of the first $1M a year once enrolled in the
15% service-fee tier; enrol on day one. The levers that matter most are
retention (D1, D7, D30) and content cadence, not ad pressure.

## Remote config keys (Unity side)
`adsRewardedDailyCap`, `adsFirstOfferRun`, `adsShellsPerAd`,
`adsShellsAdDailyCap`, `adsInterstitialEnabled`, `adsInterstitialMinRun`,
`adsInterstitialMinGapSec`, `starterOfferRun`, `starterOfferHours`,
`passSeasonId`, `passTiers`, `shopRotation`. Prices of IAP products live in
the Play Console, never in config.

## Events (added to the web event names in `web/src/track.ts`)
`ad_offer` (placement), `ad_start`, `ad_reward`, `ad_fail` (reason),
`iap_view` (product), `iap_start`, `iap_success` (product, price, currency),
`iap_fail` (reason), `shells_earn` (source, amount), `shells_spend` (item,
amount), `cosmetic_equip` (item), `pass_tier` (season, tier, premium),
`run_continue` (level, tick).

## Web preview (try it before Android)
The web build plays the whole model with **simulated** ads and purchases, so
it can be judged and tuned before any SDK exists. Settings > "Economy
preview" turns it on or off (on by default).
- Catalog and rules: `econ/economy.json` (the numbers in this document) and
  `econ/src/economy.ts` (pure logic, tested in `econ/test/`). `npm run
  handoff` copies the catalog to `handoff/data/economy.json`, so this repo is
  the source of truth for economy numbers; Unity owns the ad and store SDKs.
- A fake ad is a 5-second card that names its reward and can always be
  closed; a fake purchase is a sheet that says no money is charged.
- The continue is the sim rule `revive()` (`handoff/sim-spec.md` section 6b);
  continued runs replay exactly and never set a best score.
- Settings tools for testing: "Simulate a new day" (daily gift, ad caps),
  "Give 1000 Shells", "Reset economy".
- Every economy event carries `preview: true`; `tools/beta-report.mjs`
  prints ad watch rates, continues, would-pay testers, favourite products and
  runs-to-first-board with and without doubled coins.
