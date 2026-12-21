# HTML5 portal release

This project keeps one game and one simulation. Portal builds remove development-only tools while leaving the game, art direction, level content and core controls unchanged.

## Build commands

- `npm ci` — install the lockfile-pinned dependencies.
- `npm run check` — typecheck, run the full test suite and build the developer version (includes the level editor).
- `npm run check:portal` — typecheck, run tests and build the clean portal version.
- `npm run build:portal` — create the clean portal build in `dist/`.

The portal build contains the player entry point only. It excludes the level editor page, beta export/import controls, tuning controls, unlock-all testing option and the automated-playtest window hook.

## CrazyGames integration

The browser entry point loads CrazyGames HTML5 SDK v3. The adapter is optional at runtime, so the same source remains playable outside CrazyGames.

- SDK initialization is awaited before the menu is shown.
- Gameplay start/stop events are sent on run start, pause, resume, wipeout offer and run end.
- The SDK audio-mute preference overrides the in-game volume setting.
- Midgame ads are requested only at natural run endings; gameplay controls remain locked until the SDK reports completion or an error.
- Rewarded continue is available only when the SDK initialized and `VITE_CRAZYGAMES_ADS=true` was set at build time.
- The reward is granted only from `adFinished`. An `adError` never grants a continue.
- Keep `VITE_CRAZYGAMES_ADS` disabled for Basic Launch. Enable it only after CrazyGames confirms Full Launch and ad monetization is active.

The workflow intentionally does not configure paid purchases. Gem packs and the starter pack are not presented as purchasable in portal builds. Do not activate payments until a portal has approved the game and its specific payment flow has been implemented and tested.

## Submission checklist

Before uploading:

1. Run `npm ci` and `npm run check:portal`.
2. Upload the contents of `dist/`, not the source repository.
3. Confirm the uploaded game starts inside the portal's preview/iframe.
4. Test keyboard and touch controls, pause/resume, visibility changes, audio mute, progression persistence and replay export.
5. Test rewarded ads only in the portal's approved ad-enabled environment. Verify both successful completion and ad-unavailable paths.
6. Supply original game screenshots, a cover image, trailer, description and controls from the actual build.
7. Check the portal's current file-size, privacy, monetization and technical requirements before submission.

Portal approval, ad fill, payment eligibility and revenue are controlled by each platform and cannot be guaranteed by the build.
