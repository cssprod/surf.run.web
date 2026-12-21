# CrazyGames submission pack — Surf Run

Status: preparation draft. This file is a handoff for the CrazyGames Developer Portal; it is not evidence of portal approval or completed device QA.

## Submission identity

- **Game title:** Surf Run
- **Build type:** HTML5 / browser game
- **Suggested category:** Sports / Action (choose the closest available category in the portal)
- **Suggested tags:** surfing, sports, endless runner, skill, tricks
- **Target launch path:** Basic Launch first; Full Launch only after CrazyGames requests/completes its additional review.
- **Distribution:** non-exclusive submission. Do not accept a browser exclusivity term without reviewing its duration, scope and compensation first.

## Game description — portal draft

**Short description**

Ride the waves, chain tricks and push your distance in Surf Run — a fast, skill-based surfing runner.

**Full description**

Catch the wave and see how far you can ride. Carve across the face, build speed, launch into the air and link spins, flips and grabs to grow your combo. Keep your line clean, stay ahead of the foam and chase a new personal best.

Take on Endless surfing or tackle the authored Challenges. Earn rewards as you ride, unlock new boards and explore new surf locations. Each board has its own handling feel, so find the setup that suits your style and master the ride.

**Suggested one-line hook**

Carve. Launch. Trick. Repeat.

Editorial note: keep this copy only if the final portal build exposes Endless, Challenges, board unlocks and multiple surf locations as described. Trim any feature that is absent from the uploaded build.

## Controls — portal draft

### Keyboard

- **W / Up Arrow:** carve upward.
- **S / Down Arrow:** carve downward while riding; use **S** in the air for a backflip.
- **A / Left Arrow** and **D / Right Arrow:** spin left or right while airborne.
- **Space:** stall while riding.
- **J / K / L:** perform the three grab inputs while airborne.
- **Esc:** pause / resume.

### Touch / pointer

- **Drag up or down:** carve while riding.
- **Hold a finger still:** stall while riding.
- **Drag left or right in the air:** spin.
- **Drag down in the air:** backflip.
- **Use a second finger to grab:** the finger's screen position selects the grab.
- **Alternatively, hold still in the air:** the screen's left, middle or right third selects the grab.

The current pointer implementation also samples mouse drags. Confirm the portal's actual desktop input behavior during preview before listing mouse controls separately.

## Preview-testing checklist

Record the build version, date, browser/device, test result and any reproduction steps for each test. Do not mark a test passed until it has been performed in the CrazyGames preview.

### Upload and loading
- [ ] Upload the contents of the portal build's `dist/` folder, not the repository or source files.
- [ ] Confirm the game opens inside the CrazyGames preview iframe with no blank screen or console errors.
- [ ] Confirm the first playable state is reached quickly; target the portal's 20-second external-load guidance.
- [ ] Check the required initial-download and total-size limits against the actual uploaded archive.
- [ ] Test at 907×510 and 821×462 iframe sizes; also inspect 1366×768 fullscreen.
- [ ] Confirm all assets load from relative paths and there are no missing fonts, textures or audio files.

### Gameplay and controls
- [ ] New player can start playing immediately or with no more than one clear action.
- [ ] Keyboard carve, stall, spins, backflip and all three grabs work as described.
- [ ] Touch drag, hold, aerial spin/flip and second-finger grab work on a real touchscreen.
- [ ] Controls remain responsive after pause/resume, focus loss and returning to the tab.
- [ ] Physics and scoring remain consistent at different refresh rates.
- [ ] Endless, Challenges, board selection, unlocks, missions and run-end/retry flow work.
- [ ] No softlocks, impossible objectives, stuck overlays or unresponsive buttons.
- [ ] Check that game text is readable at devicePixelRatio 1 and on smaller screens.
- [ ] Confirm there is no custom fullscreen button and no external game cross-promotion.

### Save data and reliability
- [ ] Coins, gems, unlocked content, selected board, settings and best scores persist after reload.
- [ ] Existing save data restores safely; malformed or old data does not break startup.
- [ ] Test fresh profile and returning profile.
- [ ] Test browser back/forward, tab switching, window blur and device orientation changes.
- [ ] Check audio starts only after an allowed user gesture where required and resumes correctly after interruptions.
- [ ] Verify mute state and in-game volume behavior.

### CrazyGames SDK and Basic Launch
- [ ] Confirm SDK initialization succeeds in CrazyGames preview.
- [ ] Confirm loading-stop and gameplay-start events are sent at the correct state transitions.
- [ ] Confirm gameplay-stop/start events are sent on pause, resume and run transitions.
- [ ] Confirm SDK audio mute preference is respected.
- [ ] Confirm the game remains fully playable when ads are unavailable or disabled.
- [ ] Confirm there are no rewarded-ad buttons that appear active but do nothing during Basic Launch.
- [ ] Keep `VITE_CRAZYGAMES_ADS` disabled for Basic Launch.
- [ ] Only after written Full Launch / monetization approval, test midgame and rewarded ad success, error/unfilled, close and timeout paths in the approved environment. Confirm gameplay is paused and controls are locked while an ad request is pending.

### Final sanity
- [ ] Complete several full runs on desktop and mobile without a crash.
- [ ] Check that no development editor, tuning panel, beta tools or test hooks are exposed.
- [ ] Confirm no simulated purchase or fake checkout is present.
- [ ] Capture the exact build uploaded and keep its checksum/version with the test record.

## Promotional asset production brief — preserve current art direction

No new art direction is proposed. Use the existing Surf Run character, boards, waves, environments, typography and color language from the game. Assets should be captured or composed from the actual release build and existing owned source artwork. Do not substitute generic surfing stock art, generated characters, unrelated scenery or a redesigned logo.

### Required covers
- [ ] **Landscape:** 1920×1080 (16:9).
- [ ] **Portrait:** 800×1200 (2:3).
- [ ] **Square:** 800×800 (1:1).

Keep the three covers visually consistent and crop/recompose the same approved visual idea for each aspect ratio. Use the existing surfer/board and recognizable wave setting as the focus. Keep the game title “Surf Run” as the only text on the cover. No borders, badges, store logos, platform icons, “Play Now” or other promotional copy. Avoid a raw gameplay screenshot as the final cover; use the existing game art assets to create a clean composition without changing their style.

### Required preview videos
- [ ] **Landscape video:** 1920×1080, 16:9.
- [ ] **Portrait video:** 1080×1620, 2:3.
- [ ] Each video no longer than 15–20 seconds and no larger than 50 MB.
- [ ] No sound, black bars, default mouse cursor, logo fade-in/out, “Play Now” text or social/store icons.
- [ ] Use the corresponding static cover as the opening frame.
- [ ] Show real gameplay only: a clean ride, carving, a jump, a readable trick/combo and a second environment/board if footage is available.
- [ ] Do not speed up footage or show features that are not in the submitted build.

### Free production workflow
1. Capture high-quality stills and short clips directly from the release build at the target aspect ratios.
2. Prefer existing in-game art assets for cover composition; keep original colors, character proportions, board designs, surf environments and title treatment intact.
3. Use a free editor already available to the developer (for example, built-in screenshot/recording tools and an open-source video editor). Do not purchase software or commission artwork.
4. Export the two silent preview videos and three cover sizes; inspect each at thumbnail scale for legibility and cropping.
5. Keep original source captures and editable working files alongside final exports.

## Known submission gates / not yet verified

- CrazyGames Developer Portal account and game entry must be created by the developer.
- The portal preview must be run on actual desktop and touch devices.
- Actual upload-size measurements and browser compatibility must be checked against the uploaded build.
- Cover images and preview videos must be created from the real game assets; this repository handoff does not claim those files have been produced.
- Do not turn on ad monetization during Basic Launch.
- No paid purchases are enabled in the portal build.
- CrazyGames decides QA acceptance, Basic Launch, Full Launch, monetization and distribution. None is guaranteed by this preparation work.

## Official references

- CrazyGames submission FAQ and preview process: https://docs.crazygames.com/faq/
- Gameplay requirements: https://docs.crazygames.com/requirements/gameplay/
- Technical requirements: https://docs.crazygames.com/requirements/technical/
- Advertisement requirements: https://docs.crazygames.com/requirements/ads/
- Cover and preview-video requirements: https://docs.crazygames.com/requirements/game-covers/
