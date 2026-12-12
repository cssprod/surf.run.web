# Surf Run: Android release plan (Unity 6, Phases 5 to 8)

Everything needed to take the web build to a shipped, earning Android app.
It continues the "Surf Run: Concept to Release Plan" after the Phase 4
handoff. Companion documents, all shipped in `handoff/`:

| Document | What it decides |
| --- | --- |
| `handoff/sim-spec.md` | The rules; the C# port copies them |
| `handoff/unity-android.md` | Unity project structure, code map, Android settings, CI |
| `docs/economy.md` (v2) | Ads, purchases, currencies, Surf Pass |
| `docs/ART_DIRECTION.md` | Look, device tiers, art passes |
| `handoff/asset-list.md` | Every asset and sound to make |

## 1. Goals and success measures

| Measure | Soft-launch gate | Launch target |
| --- | --- | --- |
| Day-1 retention | 35% | 40%+ |
| Day-7 retention | 12% | 15%+ |
| Day-30 retention | 4% | 6%+ |
| Average session | 6 min | 8 min |
| Crash-free users | 99.5% | 99.7% |
| ANR rate (Play vitals "bad behaviour" threshold is 0.47%) | under 0.3% | under 0.2% |
| Frame rate, worst chunk of every biome, min-spec phone | 60 fps Low tier | 60 fps all tiers |
| Install size (base AAB download) | under 150 MB | under 150 MB |
| ARPDAU (net) | $0.015 | $0.022+ |
| Store rating | 4.3 | 4.5+ |

Retention comes before revenue: a runner with 40% D1 and a fair economy earns
more over a year than one that squeezes the first week.

## 2. What must be true before and during the port

Open from Phases 1 to 3 (they need people, see `CLAUDE.md` Status):
- Phase 1 carving-feel gate and Phase 2 tutorial gate.
- Beta rounds 1 and 2 (`docs/beta-plan.md`) and the tuning freeze.

**Recommendation:** do not wait. Run the web beta now and start Phase 5 in
parallel. The handoff formats, rules and tests are final; only numbers and
layouts will change, and the sync process (section 9) re-imports them in
minutes. Freeze before Phase 6 content production, not before Phase 5.

Web-side prerequisites to finish in this repo before Unity needs them:
1. **Revive rule** for the rewarded continue: done. `revive()` in `sim/`,
   tuning keys `reviveGap`, `reviveGraceSec`, `revivesPerRun`, optional
   `revives` list in replays (version stays 2), `sim-spec.md` section 6b,
   golden replay `revive-rock`.
2. **Daily challenge seed**: Endless already builds from a seed; document the
   date-to-seed function in `sim-spec.md` section 9 so web and Unity agree.
3. **Trick-chain balance risk** in `handoff/beta-findings.md` (the 60,000
   point Sunset Cove bot): settle it in beta round 2 so leaderboards are not
   broken on day one.

## 3. Team, time and budget (solo developer plus contractors)

| Role | Who | When |
| --- | --- | --- |
| Producer, Unity engineering, economy, release | You | Throughout |
| Technical artist (water shader, tiers) | Contractor, part time | Phases 5 to 6 |
| 3D art: surfer, boards, hazards, props | Contracted art (decision 3) | Phase 6 |
| Animation | Contractor | Phase 6 |
| Music (6 biome tracks + menu) and sound | Contractor or licensed library | Phase 6 |
| UI design (UI Toolkit theme) | Contractor | Phase 6 |
| Play testers | Web beta testers, then Play closed track | Phases 5 to 7 |

| Phase | Length (solo + contractors) | Ends with |
| --- | --- | --- |
| 5. Port and vertical slice | 8 to 10 weeks | Golden replays pass on a phone; Sunset Cove grey-box plus water look dev at 60 fps |
| 6. Content, art, economy, services | 14 to 18 weeks | Content-complete, all services live in a test build |
| 7. Store and soft launch | 6 to 8 weeks | KPI gates in section 1 met in soft-launch markets |
| 8. Global launch and live-ops | ongoing | Season cadence running |

Rough out-of-pocket budget for a lean launch: art and animation $15k to
$40k, audio $2k to $6k, UI $3k to $8k, devices $600 to $1,200 (section 8),
Play developer account $25, soft-launch user acquisition $2k to $5k. Unity
Personal is free below its revenue threshold; check the current Unity 6
licence terms before launch.

## 4. Phase 5: port and vertical slice

Order matters: rules first, view last (as `handoff/README.md` says).

### 5.1 Repository and project (week 1)
- New private repo `surf.run.unity`. Git LFS for binaries; Unity
  `.gitignore` and `.gitattributes` (Smart Merge for YAML scenes and
  prefabs). Details in `handoff/unity-android.md` section 1.
- Unity 6 LTS (latest patch), Universal Render Pipeline, Android build
  support with the bundled SDK, NDK and OpenJDK.
- Copy `handoff/` into `Assets/SurfRun/Handoff/` with the sync script
  (section 9) that checks every hash in `MANIFEST.json`.
- CI from day one (GameCI on GitHub Actions): Edit Mode tests on every push,
  an Android AAB build nightly.

### 5.2 Simulation port (weeks 1 to 4)
- `SurfRun.Sim`: a plain C# assembly with **no UnityEngine reference**
  (`noEngineReferences: true`), `double` everywhere, a port of
  `sim/src/index.ts` and `sim/src/replay.ts` following `sim-spec.md`.
- Deterministic maths: `Math.Cos` on IL2CPP/ARM64 is not guaranteed to match
  V8 bit for bit. Port V8's fdlibm `cos` (`ieee754::cos`) to C# as
  `SimMath.Cos` and use it everywhere `step` needs a cosine. Same for the
  `mulberry32` generator, which uses 32-bit unsigned arithmetic
  (`unchecked`, `uint`).
- Porting traps listed in `sim-spec.md` section 11: `floor(x + 0.5)` instead
  of `Math.Round`, stable `OrderBy`, truncated `%`, no Burst fast-math.
- JSON importers (`com.unity.nuget.newtonsoft-json`) reading `data/`,
  `levels/` and `replays/` into plain C# objects; an editor importer turns
  them into ScriptableObjects for designers to browse (read-only).
- **Parity tests:** every file in `replays/index.json` runs in the Unity
  Test Framework. Start with `sunset-cove-idle`, then `sunset-cove-clear`,
  then the rest; use the 300-tick checkpoints to find the first divergence.
- **Run the same tests on a real ARM64 phone** (Test Runner "Run on
  Android", IL2CPP). This is the gate: Editor-only passing is not enough.

### 5.3 Game loop, input, grey-box view (weeks 4 to 7)
- Fixed-tick driver: accumulate real time, call `step()` at exactly 60 Hz
  (cap 5 ticks per frame), render interpolated between the last two states.
  The view never writes to sim state.
- Touch input with the Input System: drag anywhere for carve (sensitivity
  setting), tap or hold for stall, swipe left/right in the air for spin,
  three grab buttons; all quantized with `Quantize()` before `step`.
  Record every run with the `Recorder` port so bug reports carry replays.
- Grey-box Sunset Cove and Coral Shallows matching the web build: pooled
  item views, camera rig per `ART_DIRECTION.md` section 9, HUD from
  `asset-list.md`.
- Haptics on launch, land, pickup and wipeout (off switch in settings).

### 5.4 Look development and performance gate (weeks 6 to 10)
- Art passes 0 to 2 (`ART_DIRECTION.md` section 13): reference, blockout,
  the wave master shader on Sunset Cove.
- Tier benchmark on first launch; Low, Mid, High settings per section 12.
- **Gate:** golden replays pass on device, Sunset Cove Low tier holds 60 fps
  for 10 minutes on the minimum-spec phone without thermal throttling, and
  3 to 5 web beta testers prefer the phone build to the web build.

## 5. Phase 6: content, art, economy, services

### 6.1 Content and art
- All 5 campaign biomes and Endless; Lava Tubes built but held for season 1.
- Art passes 3 to 8; audio from `asset-list.md` (thunder, per-biome music,
  surf loop, pickups); every row in the asset list gets an owner.
- Tutorial: Sunset Cove first run teaches carve, stall, launch, one grab;
  no menu before the first wave (players are surfing within 10 seconds of
  first launch).

### 6.2 Progression and retention features
Proven in the genre, none of them pay-gated:
- Board shop (coins) and trick book (player level), as on the web.
- Daily login gift (7-day streak, day 7 gives Shells; a missed day does not
  reset to zero, it steps back one day).
- Daily challenge: one Endless seed per day, same for everyone, with a
  leaderboard.
- Missions: three at a time ("collect 50 sand dollars in Coral Shallows"),
  feeding Surf Pass XP.
- Achievements and leaderboards through Play Games Services.
- Local notifications only for things the player opted into (daily
  challenge ready, streak about to step back), at most one a day.

### 6.3 Economy (per `docs/economy.md` v2)
- Coins, Shells, cosmetics shop, Surf Pass, Surf Club, starter pack.
- Ads: one mediation SDK. Recommended: **Google AdMob with mediation**
  (bidding with AppLovin, Unity Ads, Meta, Liftoff); alternative Unity
  LevelPlay. Rewarded format only. Google User Messaging Platform for consent
  (EEA, UK, Switzerland, US states).
- IAP: Unity IAP (Google Play Billing Library current version).
  Validate receipts on a server (Unity Cloud Code or a small Firebase
  function calling the Play Developer API) before granting Shells;
  acknowledge every purchase within 3 days or Google refunds it.
- Ads and IAP sit behind interfaces (`IAds`, `IStore`) so tests and the
  Editor use fakes and nothing in `SurfRun.Sim` knows they exist.

### 6.4 Backend services (keep it small)
| Need | Choice | Why |
| --- | --- | --- |
| Sign-in | Play Games Services v2 (automatic) | No login screen, works with cloud save |
| Cloud save | Unity Cloud Save, keyed to the Play Games player | Restores coins, Shells, cosmetics across devices |
| Remote config and A/B tests | Firebase Remote Config | Economy keys in `economy.md`, free |
| Analytics | Firebase Analytics | Web event names plus economy events |
| Crashes and ANRs | Firebase Crashlytics + Play vitals | Required for the crash-free target |
| Purchase validation | Unity Cloud Code or Firebase Functions | Stops fake receipts granting Shells |
| Leaderboards | Play Games Services | Free, native UI; reject scores whose replay fails server re-simulation later if cheating appears |

The save file is versioned JSON (schema in `unity-android.md` section 6);
purchases are restored from Play on reinstall, not trusted from the save.

### 6.5 Accessibility and settings
Reduced flash (lightning), screen shake off, 30 fps battery mode, left- and
right-handed layouts, carve sensitivity, colour-blind safe hazard rims
(`ART_DIRECTION.md` section 8), subtitles for any voice, volume per bus.

**Gate:** content-complete build, every service live against test
accounts, 2 weeks of closed testing with 50+ testers, no crash or ANR
cluster above 0.1%.

## 6. Phase 7: Play Store and soft launch

### 7.1 Play Console checklist
- Developer account (organisation account if you have a business; personal
  accounts must run a 12-tester, 14-day closed test before production
  access, so start that test at the beginning of Phase 7).
- App signing by Google Play; upload key kept outside the repo and in a
  password manager, backed up.
- Android App Bundle, IL2CPP, ARM64 (plus ARMv7 only if the device data
  asks for it), target API level at Google Play's current requirement for
  new apps and updates (check the Play Console policy page at build time;
  plan for one Unity patch upgrade a year to keep up).
- Play Asset Delivery for biome art beyond the first two (install-time
  base under 150 MB, fast-follow packs for the rest).
- Content rating questionnaire (IARC): aim for Everyone / PEGI 3.
- Target audience: **13 and over**. If under-13s are selected the Families
  policy applies and ad networks are restricted. The store art and copy must
  not target young children.
- Data safety form matching the SDKs actually shipped (advertising ID,
  analytics, crash logs, purchase history).
- Privacy policy URL (hosted page), account and data deletion request link.
- Ads declaration "contains ads", in-app purchase disclosure.
- Store listing: icon, feature graphic, 6 to 8 phone screenshots and a
  30-second trailer captured in engine (art pass 10), short and long
  description, localised into the soft-launch languages.

### 7.2 Testing tracks
Internal (team, every nightly) → closed (beta testers, Play pre-launch
report on device lab) → open testing (optional, store page visible) →
production.

### 7.3 Soft launch
- 2 to 3 English-speaking or tier-2 markets with cheap installs (for example
  Philippines, Canada, Australia or New Zealand), 4 to 6 weeks.
- Small paid user acquisition ($2k to $5k) to get honest retention numbers.
- Weekly review of section 1 measures; tune economy only through remote
  config and gameplay only through the web `tuning.json` pipeline.
- A/B tests: double-coins button placement, starter pack timing, Surf Pass
  price. The interstitial experiment only under the rules in
  `economy.md`.
- **Gate to global:** D1, D7 and crash-free at or above section 1 for two
  consecutive weeks.

## 7. Phase 8: global launch and live-ops

- Global launch with a pre-registration campaign (Play pre-registration,
  reward: a launch board skin).
- Season cadence (about 6 weeks): season 1 is Lava Tubes plus its Surf
  Pass; later seasons add a biome or level pack, 6 to 8 cosmetics and new
  weekly challenges. Content is authored in the web level editor and flows
  through `npm run handoff`.
- Weekly Endless seed event with its own leaderboard.
- Monthly review of retention cohorts, ad fill and eCPM, payer conversion,
  refund rate; one change at a time, each as an A/B test.
- Keep the web build as the design and tuning tool, and as a free demo on
  web portals that links to the Play Store.

## 8. Test devices
| Tier | Example class | Use |
| --- | --- | --- |
| Minimum spec | 3 to 4 GB RAM, Mali-G52 / Adreno 610 class, Android 10+ | Low tier and the 60 fps gate |
| Mid | 6 GB RAM, Adreno 7xx / Mali-G6xx class | Mid tier |
| High | Current flagship | High tier, capture |

Use the Play pre-launch report and Firebase Test Lab for wider coverage. Set
the minimum spec from Play Console device catalogue data in soft launch.

## 9. Keeping web and Unity in step
1. Change gameplay only in this web repo (`tuning.json`, `boards.json`,
   `tricks.json`, `levels/`), with tests, as `CLAUDE.md` requires.
2. `npm run handoff` (`-- --frozen` after the freeze) and commit.
3. In the Unity repo, run the sync script: copy `handoff/`, verify every
   hash in `MANIFEST.json`, re-import, run the parity tests in CI.
4. A Unity pull request that changes rules without a matching handoff
   change is rejected.

Cosmetics, Shells prices, Surf Pass contents and ad caps are tuned in the
web economy preview (`econ/economy.json`) and arrive as
`handoff/data/economy.json`; remote config overrides them live. They never
touch a run. Store prices and the SDKs live only in the Unity repo.

## 10. Risks

| Risk | Effect | Response |
| --- | --- | --- |
| Floating-point drift on ARM64/IL2CPP | Replays and leaderboards diverge | fdlibm `cos` port, on-device parity tests in CI |
| Realistic water too slow on min-spec | Missed 60 fps | Cut list in `ART_DIRECTION.md` section 14; raise min spec at the Phase 5 gate |
| Ad SDK size and ANRs | Install size, Play vitals | One mediation SDK, initialise after the first frame, only adapters that earn |
| Policy rejection (Families, data safety) | Launch delay | 13+ audience, data safety from the real SDK list, pre-launch report |
| Low retention | No revenue regardless of model | Soft-launch gate, iterate tutorial and first-session content before UA |
| Tuning not frozen when content production starts | Rework | Freeze before Phase 6; numbers only change through the pipeline |
| Trick-chain exploit | Broken leaderboards | Settle in beta round 2; server-side replay checks later |
| Solo developer burnout | Slip | Contract art early, cut Lava Tubes and the Surf Pass to post-launch before cutting quality |

## 11. Launch checklist (short)
- [ ] All golden replays pass on device in CI
- [ ] 60 fps on every tier in the worst chunk of every biome for 10 minutes
- [ ] Crash-free 99.5%+, ANR under 0.3% in closed testing
- [ ] Consent flow tested in EEA and US; Data safety matches SDKs
- [ ] All IAP products tested with licence testers; restore purchases works
- [ ] Surf Club removes every ad prompt and auto-grants rewards
- [ ] Cloud save restores a wiped device
- [ ] Remote config defaults shipped in the build (works offline)
- [ ] Accessibility settings work; reduced flash covers lightning
- [ ] Store listing, rating, target audience, privacy policy live
- [ ] `handoff/MANIFEST.json` status is FROZEN and matches the build
