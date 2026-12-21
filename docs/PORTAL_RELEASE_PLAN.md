# Surf Run — portal release plan

> Working baseline: `recovery/december-09-baseline`.
> This plan is implemented against this branch only. Do not merge, cherry-pick,
> or transplant work from other branches as part of this release track.

## Release principles

- Preserve the existing Surf Run art direction, home screen, 3D scene, authored
  campaign, touch controls, trick system, shop, and progression.
- Keep the authored level campaign as the primary first-play experience.
  Endless, Daily Challenge, and Weekly Wave remain additional modes; do not
  make Endless the default or replace the campaign.
- Keep the deterministic simulation and `meta/` pure. Portal-specific code
  belongs in `web/src/platform/` and adapters supplied to the existing
  interfaces.
- Every platform feature is optional outside its host. GitHub Pages, local
  preview, and offline play must remain playable without a portal SDK.
- No fake checkout, mock purchases, non-functional ad buttons, or pretend
  online leaderboards.

## Current branch audit

### Already implemented

- Three.js surfing scene, water/biomes, surfer, obstacles, effects, audio,
  responsive HUD, loading screen, and the Surf Run logo/menu art.
- Authored campaign levels and bonus content; separate Endless, Daily
  Challenge, and Weekly Wave modes.
- Touch/tilt/keyboard/gamepad input, tutorial prompts, pause/wipeout/results.
- Local save migration and backup, local leaderboard with labelled CPU rivals,
  replay recording, shop/catalogue, boards, cosmetics, upgrades, XP, missions,
  daily gifts, achievements, and monthly sets.
- Deterministic simulation and meta-game tests.
- Null payment provider: no real-money checkout is shipped.
- Shared leaderboard adapter is currently a deliberate `null`; Ranks is local
  to the device until a real provider is connected.

### Platform work now started on this branch

- Optional CrazyGames HTML5 SDK loader/adapter in
  `web/src/platform/crazygames.ts`.
- SDK initialization is non-blocking for non-portal play.
- Gameplay start/stop lifecycle events are wired to run, pause, revive,
  wipeout, and results transitions.
- Browser save fallback now snapshots readable storage before switching to
  memory after a quota/write failure; a regression test covers the case.

### Not yet complete

- Cloud save/account identity adapter.
- Portal leaderboard adapter and server-side score validation.
- Ad request flow, eligibility gates, pause/mute/error recovery, and placement
  testing. No ad controls should be shown until the host confirms the ad is
  actually available.
- Portal release-only build output (game entry separated from editor/lab tools).
- Real device QA, portal QA preview, final metadata, and promotional covers.
- Payment flow. This is intentionally blocked pending platform eligibility,
  invitation, account setup, product configuration, and verified delivery.

## Service architecture

Keep these boundaries independent of the simulation:

| Service | Existing seam | Release implementation |
| --- | --- | --- |
| Local save | `KeyValueStore`, `Store` | Keep as immediate offline fallback; preserve migration/backup. |
| Portal identity | Not yet connected | Optional CrazyGames User module; guests must still play. Never require sign-in for campaign progress. |
| Cloud save | `KeyValueStore` boundary / save serialization | CrazyGames Data module adapter; merge only after schema/version validation. Local save remains authoritative when offline. |
| Leaderboards | `LeaderboardProvider`, `SharedStore` | Portal-backed provider or verified server endpoint. Do not submit untrusted scores directly to a public writable store. Keep CPU rivals clearly labelled and local fallback available. |
| Payments | `PaymentProvider`, `NullPayments` | Remain unavailable until the portal approves IAP and grants required Xsolla setup. Verify inventory/order ownership before granting. |
| Ads | Not yet connected | CrazyGames SDK only. No third-party ad network. Ads must never pause or interrupt active surfing unexpectedly. |
| Analytics | Local beta event export | Keep local beta exports; use portal analytics events where available. Do not collect unnecessary personal data. |

## Monetization model

### Initial submission / Basic Launch

- Preserve the existing earned-only coin/gem economy and complete in-game shop.
- Do not add real-money checkout or paid currency.
- Do not show rewarded-ad buttons or simulated ad offers. CrazyGames Basic
  Launch disables ads; non-working ad flows can cause rejection.
- Submit a polished, fully playable game first and use the portal's initial
  performance/retention feedback to decide whether to proceed to Full Launch.

### Full Launch, if approved

- Revenue primarily through CrazyGames SDK advertising and its revenue-share
  model.
- Prefer a low-interruption placement strategy: a midgame ad only at a natural
  break after a completed level/run, never during active surfing or on menu
  navigation. Rewarded ads, if later approved and tested, must be optional,
  clearly describe the reward, and grant it only after the SDK confirms
  completion. All ad failures/cooldowns must return the player to the game.
- Keep gameplay paused while an ad is actually shown and mute game audio only
  during playback; always restore the prior state on completion or error.
- Do not sell score, skill, upgrades, revives, leaderboard advantages, or
  required progression.

### In-game purchases: conditional, not assumed

CrazyGames currently documents IAP as invite-only. Do not build a checkout
screen or enable a payment provider until the game is invited and the portal
supplies the necessary Xsolla project setup/credentials.

If approved, limit the first offer set to optional cosmetics (board designs,
wake trails, shorts/outfits, celebration effects). Keep all functional boards,
upgrades, tricks, and campaign access earnable through play. Only signed-in
players should see purchases. A successful client checkout event alone must
not grant a valuable item: reconcile the order/inventory with the trusted
provider before crediting it. Keep the shop fully usable with IAP unavailable.

## Implementation sequence

1. **Stability and regression protection**
   - Finish storage, save migration, and replay fallback tests.
   - Run `npm run check` after each change.
   - Verify that failed online services never block run completion/results.
2. **Portal lifecycle and settings**
   - Complete SDK init, gameplay start/stop, portal mute setting, load timing,
     and safe failure handling.
   - Confirm no SDK dependency on GitHub Pages/local preview.
3. **Cloud identity and save**
   - Add optional account identity and Data module persistence.
   - Version cloud payloads; reject stale/invalid data safely; never overwrite a
     newer local save without an explicit recovery path.
4. **Leaderboards**
   - Connect only a provider with appropriate validation/rate limits.
   - Preserve mode-specific board rules, fixed Daily kit, anti-cheat plausibility
     checks, and local/CPU fallback.
5. **Ads**
   - Add a narrow ad interface with explicit capability checks.
   - Test no-fill, cooldown, ad blocker, SDK unavailable, close/error, and
     audio restoration. Do not ship inert buttons.
6. **Release build and QA**
   - Build a dedicated portal artifact containing only the player-facing game.
   - Check bundle size, relative asset paths, first playable frame, 4GB-class
     Chromebook performance, Android touch controls, desktop keyboard/mouse,
     safe areas, orientation, and audio resume.
   - Use CrazyGames QA Preview and submit the required game description,
     controls, screenshots, thumbnail, and trailer/cover assets.

## Acceptance gates

- `npm run check` passes on the release commit.
- No runtime errors when the SDK is absent, blocked, or rejects initialization.
- Campaign remains the default Play path; all authored levels remain available
  through normal progression.
- No data loss on corrupt saves, old saves, newer saves, quota errors, or
  offline use.
- No online score or purchase reward is trusted solely because the browser
  client claims it succeeded.
- No ads during active surfing; every ad error/cooldown returns cleanly to play.
- Portal build contains no developer editor/lab pages.
- Visual QA confirms the current Surf Run identity is preserved.

## Official CrazyGames references

- SDK introduction: https://docs.crazygames.com/sdk/intro/
- Game lifecycle and gameplay start/stop: https://docs.crazygames.com/sdk/game/
- Technical and full-launch requirements: https://docs.crazygames.com/requirements/technical/
- Advertisement requirements: https://docs.crazygames.com/requirements/ads/
- In-game purchases and invite-only/Xsolla requirements:
  https://docs.crazygames.com/sdk/in-game-purchases/
