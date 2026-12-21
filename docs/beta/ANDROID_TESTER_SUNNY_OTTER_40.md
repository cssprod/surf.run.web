# Android Beta Telemetry Review — Sunny Otter 40

Exported: 2026-12-21 14:49:25 UTC  
Reported build: 2026-12-21 14:43  
Device: Android 10, Chrome 158  
Viewport samples: 320×581, 320×525, 399×656

This is one tester's export. Treat it as a useful qualitative signal, not a statistically reliable difficulty or retention result.

## What happened

- Ten session starts are present; nine have matching session-end records. The final session is still open in the export.
- The first six short sessions ended without starting a run (durations: 14, 1, 2, 3, 1 and 9 seconds). This may reflect reloads, setup or exploratory navigation; the event stream does not distinguish those explanations.
- The first recorded campaign run was Sunset Cove on the Longboard. It completed on the first attempt in 85 seconds: 5,465 score, 44 coins, one star, and the player advanced to level 2.
- Coral Shallows produced an early failure at Coral Warm after 9 seconds and 193 distance, followed by a 58-second attempt reaching Coral Closeout before a shark ended the run. The player then completed Coral Shallows in 80 seconds, scoring 19,539 with 41 coins and a 12-count combo, earning three stars and advancing to level 3.
- The tester claimed the 100-coin daily reward and bought the Blue Wave shorts for 300 coins. The wallet remained positive after the purchase.
- An Endless run was started and manually quit after about 12.7 seconds at distance 375 in tube-0. The export does not record a failure cause; do not classify this as an Endless difficulty death.
- A further Coral Shallows run was started after the second completion, but the export ends before its result.

## Positive signals

1. The authored campaign flow works on a small Android viewport: the tester completed Sunset Cove and Coral Shallows, earned stars, levelled up, and continued.
2. The early Coral difficulty produced a learnable retry pattern rather than a hard progression wall: one early collision, one near-finish shark collision, then a successful completion.
3. The daily claim, earned currency, cosmetic purchase, and return to campaign all functioned in this session.
4. The recorded 80–85 second campaign clears are a reasonable early-session level duration. This sample does not justify stretching levels to target a 20-minute session; longer engagement should come from consecutive levels, missions, mastery and optional modes.

## Risks and follow-up

### 1. Investigate zero-run short sessions before changing the home screen
Six short sessions ended without a run. The home screen already has a prominent campaign Play/Continue action, but the current telemetry cannot tell whether testers saw the home screen, encountered a loading issue, refreshed, or simply inspected menus. Do not redesign the home screen on this evidence alone.

For the next beta build, consider recording a small, privacy-safe funnel:
- app_ready / home_shown;
- first_home_action with action category (play, levels, today, shop, settings);
- run_start;
- first_input during a run;
- run_end or run_quit.

Use aggregate event counts only; do not collect typed content, precise location, or additional device identifiers.

### 2. Improve touch onboarding and validate at 320px
This tester used touch and spent time at 320px wide. Run a guided first-play check at 320×525 and 320×581:
- Can a new player identify the steering area and the POWER / jump control?
- Is the first carve prompt visible long enough to read without covering the route?
- Does the player understand that steering is relative to the initial touch point?
- Can they see and operate pause and bottom controls without browser chrome or safe-area clipping?

The tester's eventual successful campaign clears show that the control scheme is usable for at least this player, but do not prove first-time discoverability.

### 3. Keep the early Coral route under observation
The first two Coral attempts ended at Coral Warm and Coral Closeout (coral, then shark); the third completed. This is not enough evidence to nerf either section. Collect more first-attempt results and wipeout causes before adjusting obstacle spacing or shark telegraphing.

### 4. Preserve economy pacing
The tester claimed 100 coins and purchased a 300-coin cosmetic after earning campaign coins. This is a healthy signal that the earned-only cosmetic economy is understandable. It does not yet tell us whether the first new board arrives at the intended 2–5 run window; the purchase was clothing, not a board.

### 5. Treat combo 12 as a telemetry definition check
The export reports `combo: 12` on a run with a 12-count combo. Confirm whether this field is combo chain count, multiplier tier, or another sim counter before using it for scoring-balance conclusions. Do not compare it directly to the HUD's displayed multiplier without confirming the schema.

## Next test batch

- Repeat first-play tests on 320px Android with a fresh save, recording whether the player sees the home screen and makes a first input.
- Collect at least 20 first-attempt outcomes per priority early campaign level before tuning difficulty; the current sample is one tester.
- Separate manual quits from collisions in Endless analysis.
- Add funnel events only if the current event stream cannot answer the onboarding question; keep tracking local/export-only and privacy-minimal.
- Compare the next tester exports using the existing `tools/beta-report.mjs` rather than drawing retention conclusions from one tester.

## Build attribution caveat

The export reports build `2026-12-21T14:43`. Attribute outcomes only to that build. Any later feedback-only or audit commits must be validated on their own deployed build before their effects are evaluated.
