# Surf Run — portal release plan

> Working baseline: `recovery/december-09-baseline`.
> All release work stays on this branch. No merges, cherry-picks, or imports
> from other branches.

## Release principles

- Preserve the existing Surf Run art direction, home screen, 3D scene, authored
  campaign, touch controls, trick system, shop, and progression.
- Keep the authored level campaign as the primary first-play experience.
  Endless, Daily Challenge, and Weekly Wave remain additional modes.
- Keep the deterministic simulation and `meta/` pure. Portal-specific code
  belongs in `web/src/platform/`.
- Portal services remain optional outside their host. Local preview, GitHub
  Pages, and offline play must remain playable without the portal SDK.
- No fake checkout, mock purchases, non-functional ad buttons, or pretend
  online leaderboards.

## Current branch audit

### Already implemented in the December 9 game

- Three.js surfing scene, water/biomes, surfer, obstacles, effects, audio,
  responsive HUD, loading screen, and Surf Run logo/menu art.
- Authored campaign levels and bonus content; separate Endless, Daily
  Challenge, and Weekly Wave modes.
- Touch/tilt/keyboard/gamepad input, tutorial prompts, pause/wipeout/results.
- Save migration and backup, local leaderboard with labelled CPU rivals,
  replay recording, shop/catalogue, boards, cosmetics, upgrades, XP, missions,
  daily gifts, achievements, and monthly sets.
- Deterministic simulation and meta-game tests.
- Null payment provider: no real-money checkout is shipped.
- Shared leaderboard adapter is deliberately null; Ranks remains local until
  a genuine provider is configured.

### Implemented in this release work

- Optional CrazyGames SDK loader and lifecycle adapter in
  `web/src/platform/crazygames.ts`.
- Gameplay start/stop events wired to run, pause, revive, wipeout, and results.
- CrazyGames Data module bridge in `web/src/platform/storage.ts`: migrates
  existing local keys only when the cloud key is absent, uses cloud progress
  when available, mirrors writes locally, and falls back safely if the module
  is unavailable or disabled.
- Save storage fallback snapshots readable keys before switching to memory
  after a quota/write failure; regression tests cover preservation.
- Dedicated `npm run build:portal` target, which builds only the player-facing
  game entry and excludes editor/lab pages.
- CI now checks both the full developer build and the portal-only build.
  GitHub Pages deployment uploads the portal-only artifact.

### Still outstanding

- Verify the new cloud adapter in CrazyGames QA Preview with the Data Module
  Progress Save option enabled; test guest play, sign-in sync, sign-out, and
  multiple devices. Do not require an account to play.
- Portal leaderboard integration. CrazyGames leaderboards are invite-only and
  currently support one global board per game; keep the existing local
  per-mode boards unless invited and a clear score policy is configured.
- Ad request flow, eligibility gates, pause/mute/error recovery, and placement
  testing. No ad controls should be shown until the host confirms availability.
- Optional identity display only if needed by an approved full-launch flow.
- Real device QA, portal QA preview, final metadata, and promotional covers.
- Payment flow. This remains blocked pending invitation, account setup,
  product configuration, and verified delivery.

## Service architecture

| Service | Current boundary | Release policy |
| --- | --- | --- |
| Local save | `KeyValueStore`, `Store` | Immediate local mirror and offline fallback; preserve migration and backup. |
| Cloud save | `createPortalKeyValueStore` | CrazyGames Data module after SDK init; local mirror remains recoverable. Enable Progress Save in submission settings. |
| Portal identity | CrazyGames User module not connected | Guests remain first-class. Do not require sign-in for campaign progress. |
| Leaderboards | `LeaderboardProvider`, `SharedStore` | Local mode boards remain active. Only connect the invited one-board CrazyGames feature after its scoring rules are configured. |
| Payments | `PaymentProvider`, `NullPayments` | Keep unavailable until CrazyGames approves IAP and supplies Xsolla setup. Verify ownership before granting. |
| Ads | Not connected | CrazyGames SDK only, after Full Launch approval. Never interrupt active surfing. |
| Analytics | Local beta event export | Minimize data collection; use portal analytics only where appropriate. |

## Monetization model

### Initial submission / Basic Launch

- Preserve the earned-only coin/gem economy and the complete in-game shop.
- No real-money checkout or paid currency.
- No rewarded-ad buttons or simulated offers. Basic Launch disables ads.
- Submit a polished, fully playable game first; use portal feedback to assess
  Full Launch readiness.

### Full Launch, if approved

- Revenue primarily through CrazyGames SDK advertising revenue share.
- Prefer midgame ads only at natural breaks after completed levels/runs, never
  during active surfing or menu navigation.
- Rewarded ads, if approved, must be optional, clearly explain the reward, and
  grant it only after SDK completion confirmation.
- Handle no-fill, cooldown, ad blocker, SDK failure, and close/error paths.
  Restore the exact prior audio state and resume cleanly.
- Do not sell score, skill, upgrades, revives, leaderboard advantages, or
  required progression.

### In-game purchases: conditional

CrazyGames documents IAP as invite-only. Do not show checkout or enable a
payment provider before invitation and the necessary Xsolla setup.

If approved, start with optional cosmetics only (board designs, wake trails,
shorts/outfits, celebration effects). Keep functional boards, upgrades, tricks,
and campaign access earnable. Only signed-in players may purchase. Never grant
items solely because the browser reports checkout success; reconcile trusted
provider ownership first.

## Implementation sequence

1. **Stability and regression protection — underway**
   - Save migration, corrupt/newer save protection, storage quota fallback,
     cloud/local bridge tests.
   - Verify failed online services never block run completion/results.
2. **Portal lifecycle and build — implemented, CI verification pending**
   - SDK initialization and gameplay lifecycle.
   - Player-only build output, excluding editor and lab tools.
   - Validate first playable frame, relative asset paths, and SDK-absent mode.
3. **Cloud save — adapter implemented, portal QA pending**
   - Enable Data Module Progress Save in the portal submission.
   - Test guest data, sign-in transfer, sign-out, cross-device restore, and
     unavailable/disabled module behaviour.
4. **Leaderboards — blocked on invitation/configuration**
   - Preserve local boards until invited.
   - Configure the single global board's score policy, limits, and moderation.
   - Do not expose client-trusted score claims as verified competitive results.
5. **Ads — blocked until Full Launch**
   - Add only after approval and test no-fill, cooldown, ad blocker,
     unavailable SDK, close/error, audio restoration, and reward confirmation.
6. **Release QA and submission**
   - Test Android touch, desktop keyboard/mouse, safe areas, orientation,
     audio resume, performance, and low-memory devices.
   - Complete CrazyGames QA Preview, metadata, controls, screenshots,
     thumbnail, and trailer/cover assets.

## Acceptance gates

- `npm run check` and `npm run build:portal` pass on the release commit.
- SDK absent, blocked, or rejected: game remains playable with local saves.
- Campaign remains the default Play path; authored progression is intact.
- No data loss on corrupt, old, newer, quota-limited, or offline saves.
- Portal Data module QA confirms guest and account progress continuity.
- No unverified score or purchase reward is trusted from the browser client.
- No ads during active surfing; all ad failure paths return cleanly to play.
- Portal artifact contains no editor/lab pages.
- Visual QA confirms Surf Run identity and current UI remain intact.

## Official CrazyGames references

- SDK introduction: https://docs.crazygames.com/sdk/intro/
- Game lifecycle: https://docs.crazygames.com/sdk/game/
- Data module: https://docs.crazygames.com/sdk/data/
- Leaderboards: https://docs.crazygames.com/sdk/leaderboards/
- Technical requirements: https://docs.crazygames.com/requirements/technical/
- Advertisement requirements: https://docs.crazygames.com/requirements/ads/
- In-game purchases: https://docs.crazygames.com/sdk/in-game-purchases/
