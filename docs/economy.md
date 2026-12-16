# Economy design (Phase 2 draft)

> **Amended (decision 5 revised):** two currencies. Coins are earned in runs and
> can also be bought with gems; gems are bought in packs (and 1 per km is earned
> in endless). Waves (biomes) and boards unlock with either currency: the coin
> price takes many runs, the gem price unlocks at once. Endless is the main mode;
> the authored levels are Challenges. All prices: `sim/data/catalog.json`.
> The web build simulates purchases. The sections below are the original draft.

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
| Rewarded ad: continue once after a wipeout | none | One per run; Phase 3 decides whether it ships |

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
  (coin doubling becomes automatic). It does not sell power.
- Not child-directed: no behavioural ad targeting assumptions are made here;
  the ad SDK is configured for a general audience with a neutral age screen if
  the stores require one. Store forms are Phase 6 work.

## What the web build does
The web build has no ads and no purchases. It tracks coins earned per run and
the wallet total so beta data can check the "first board in 3 to 5 runs" target.
