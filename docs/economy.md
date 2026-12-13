# Economy design (Phase 2 draft)

Follows decision 5 (free; rewarded ads only; one-time "remove ads" purchase;
coins are earned, never sold) and decision 9 (rated for everyone, not directed
at children under 13). Numbers here are starting points to tune in the Phase 3
beta; the live values are in `sim/data/tuning.json` and, from Phase 3,
`boards.json`.

## Currency
One soft currency: coins. There is no second currency and no coin packs.

| Source | Coins | Notes |
| --- | --- | --- |
| Sand dollar | 1 | Lines follow the ideal racing line |
| Pearl | 5 (`pearlValue`) | High lines near the lip only |
| Rewarded ad: double the run's coins | +100% of that run | Offered on the results screen, never forced |
| Rewarded ad: continue once after a wipeout | none | Not at launch (decided 13 Dec 2026): it changes a run's result, needs a new sim input and breaks fair replay comparison |

Current levels pay roughly 70 to 150 coins for a full clear (Sunset Cove about
100 placed, Coral Shallows about 150), less for a typical first run.

## Sinks (prices live in `sim/data/boards.json`)
| Item | Price target | Reasoning |
| --- | --- | --- |
| Shortboard | 350 | Plan gate: affordable within about 3 to 5 runs |
| Fish | 900 | A few sessions |
| Trick book unlocks | by player level, not coins | Keeps coins for boards |

No consumables are sold for coins: power-ups come only from the level, so a
run's difficulty is the same for every player and replays stay comparable.

## Ads and purchase
- Rewarded video only, always opt-in, at most one prompt per results screen.
- No interstitials and no banners.
- "Remove ads" one-time purchase: grants the rewarded bonuses without watching
  (coin doubling becomes automatic). It does not sell power. Decided 13 Dec
  2026:
  - The automatic doubling counts against the same daily cap as watched
    rewarded ads, so a payer gets exactly what a free player gets by watching
    every allowed ad.
  - It applies from the purchase on; runs played before it are not doubled.
- The daily cap on rewarded ads is counted per device, not per account (no
  sync rule needed); the remove-ads doubling follows the same per-device cap.
  The cap is `adDailyCap` in `sim/data/tuning.json`: **10** rewarded bonuses
  (watched ads plus automatic remove-ads doublings) per local calendar day
  (decided 13 Dec 2026: a typical day's play of 6 to 10 runs never meets it,
  so a payer is rarely capped, while coin farming is still stopped). Watched ads and automatic remove-ads
  doublings both count; once the day's count reaches it, no offer is shown
  and remove-ads runs are not doubled until the next day. It is an economy
  number: the sim never reads it, and a replay recorded without it gets 0
  (`replayTuning`). The web build shows no ads; the Unity build enforces it
  (`Offers`, device-only save fields).
- Clock changes (decided 13 Dec 2026): a clock set back one day keeps
  counting against the stored day; a clock set ahead and then corrected locks
  the cap for at most a day. Switching the date by two or more days refills
  the cap; that is accepted, because it only gives a cheater coins in their own
  single-player game, while the stricter rule (keep the latest day seen)
  would lock honest players out for days after a wrong clock or travel.
- A player who buys Remove ads on the results screen is not offered a video
  for that run (decided 13 Dec 2026): a payer is never asked to watch, and the
  next run is doubled automatically.
- Not child-directed: declare 13+ on Google Play and keep the listing art and
  copy non-child-directed; no age screen unless that declaration changes. The
  ad SDK is configured for a general audience. Store forms are Phase 6 work.
- SDKs (decided 13 Dec 2026, replacing the earlier LevelPlay / Unity Cloud
  Diagnostics choice): Google AdMob for the rewarded ad (no mediation at
  launch) with Google's User Messaging Platform (UMP) for ad consent; Unity
  Analytics (Unity Gaming Services) as the one analytics stack, collecting
  only after the player's consent where a consent message applies; no
  crash-reporting SDK at launch (Play Console's Android vitals on Android,
  App Store Connect / Xcode Organizer crash reports on iOS). Unity IAP sells
  Remove ads; Play Games Services and Apple GameKit keep cloud save and
  achievements. Built in the Unity repo (`docs/unity-android.md`, "Phase 6:
  store SDKs"); the daily cap `adDailyCap` (10) is unchanged.
- iOS (later port): no App Tracking Transparency prompt; non-personalised ads
  only.

## Later (decided 13 Dec 2026)
- Cosmetic-only purchases (board skins, trails, wetsuits at a fixed price,
  never stats) only after launch and only if retention holds.
- After launch: a monthly Endless remix with a fixed seed. No quarterly new
  biomes until retention is proven.
- Difficulty help, if testers need it, is a visible assist option, never
  hidden dynamic difficulty.
- Play Games Level Up: not enrolled at launch. The game still meets its
  cheap items (Play Games Services at startup, 10+ achievements, cloud save,
  Vulkan, 60 fps, Game Stats, Sidekick). Reward offers stay out because they
  grant coins or items outside play. Revisit about 3 months after launch.

## What the web build does
The web build has no ads and no purchases. It tracks coins earned per run and
the wallet total so beta data can check the "first board in 3 to 5 runs" target.

## Checked by
Two tests play a new player from an empty save until the shortboard (the
cheapest paid board) is affordable, for three player models (skilled liner
bot, trickster bot, a "weaker" liner that drifts at random) and three modes
(no ads, always watches the doubling video, Remove ads):

- `sim/test/economy.test.ts` here, using the web sim, `tools/bots.ts` and the
  banking in `sim/src/progression.ts` (shared with `web/src/main.ts`). A
  tuning, board or level change that moves the numbers fails it first.
- `dotnet/SurfRun.Sim.Tests/EconomyTests.cs` in the Unity repo
  (`surf_run_android`, table in its `docs/economy-sim.md`), through its real
  `GameFlow`. The web test pins the same table, so the two ports agree.

Both assert the gate: the skilled player without ads affords the first board
in 3 to 5 runs (today: run 4). A new player's very first run is never offered
or doubled, so with every later run doubled it takes 3 runs.

Open questions for the owner (the tests report them; nothing is re-tuned):
1. Does the 3 to 5 runs target count doubled coins? With every doubling the
   skilled player gets there in 3 runs, at the low end of the target.
2. Should the target also hold for players who are not skilled liners? Without
   ads the trickster needs 6 runs and the weaker player 8 (5 with doubling).

## Cloud save (Unity build)
The Unity build syncs progress through Play Games Saved Games on Android and
Game Center saved games on iOS (rules in
`docs/unity-android.md` of `cssprod/surf_run_android`, "Cloud save and
achievements"). Coins are counted per device as earned counters and summed
across devices; spending comes from the boards owned, so a board bought on two
devices is charged once. If two offline devices spend the same coins on
different boards, both purchases stand and a negative wallet is forgiven to 0:
the only coin source outside play and ads. Achievements grant no coins or
items. The store stays the authority for the remove-ads purchase (Restore
Purchases on both stores); the save also carries it, merged by union, so it
holds offline and reaches the player's other devices at once. A refunded
purchase is not revoked (decided 13 Dec 2026): the price is small and
wrongly revoking a paying player costs more than refund abuse. Revisit if
Play Console or App Store refund rates are notable.
