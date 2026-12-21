# Economy design

The live economy is a two-currency progression system. Endless surfing is the
main mode; authored levels are Challenges. Live values are defined in
`sim/data/catalog.json` and board base prices in `sim/data/boards.json`.

## Currencies

- **Coins** are the soft currency. Players collect sand dollars and pearls in
  runs, and can receive coins from the daily reward calendar.
- **Gems** are the premium-style progression currency. Players earn one gem per
  kilometre surfed in Endless and can receive gems from the daily reward
  calendar.
- Players can exchange gems for coins. Gem and coin prices are available for
  board and biome unlocks; the coin route is the slower progression path.

Gems are not sold in the HTML5 portal build. The catalog retains gem-pack and
starter-pack values as design data for a future approved payment integration,
but no simulated purchase or fake checkout is exposed to players.

## Progression and sinks

- Boards have different handling characteristics; preserve the distinctions in
  `sim/data/boards.json` (Longboard is forgiving, Shortboard turns faster with
  tighter landings, Fish has a flat-speed bonus).
- Biomes unlock with either coins or gems. Unlocking a biome opens its authored
  Challenge and makes it available in Endless.
- Player level is earned through lifetime score and unlocks additional tricks.
- Completing mission sets raises the score multiplier.
- Daily rewards use a seven-day streak; missing a day restarts the calendar.

## Continues and advertising

- A wipeout can be followed by a continue purchased with gems. The gem cost
  increases with each continue used in that run.
- A CrazyGames rewarded continue is offered at most once per run, and only in a
  build with the CrazyGames SDK initialized and
  `VITE_CRAZYGAMES_ADS=true`.
- A continue is granted only after the SDK reports `adFinished`. An ad error
  grants nothing; the player can end the run instead.
- CrazyGames midgame ads are requested only at natural run endings. Gameplay
  pauses during ad handling and game audio is muted only while the ad is
  actually playing.
- Ads are requested only through the portal SDK. Keep ads disabled during
  CrazyGames Basic Launch; enable the build flag only after Full Launch and ad
  monetization are approved.

## Payment policy for portal builds

Paid gem packs and the starter pack are intentionally unavailable in the
player-facing web build. Do not enable paid products until the selected portal
has approved the game and its payment provider, product IDs, purchase
verification and restore/refund behavior have been implemented and tested.
The game must never grant paid currency from a local mock purchase.

## Tuning principle

Treat the catalog as a starting economy, not a promise that the prices are
balanced. Use real playtest data to adjust earnings, unlock pacing and continue
costs. Do not change the handling or simulation to compensate for economy
pacing without separate gameplay evidence.
