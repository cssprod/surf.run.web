# Five-Biome Gameplay Audit

Scope: Coral Shallows, Bioluminescent Night, Hurricane Alley, Arctic Fjord, and Lava Tubes on `recovery/december-09-baseline`.

This is a first-pass authored-layout audit, not a claim that every close formation is unfair. Dense groups can be intentional ramp set pieces. Preserve those sequences unless route-readability and recovery-space checks show a concrete problem.

## Findings and priorities

| Biome | Priority sections | What to validate in play |
| --- | --- | --- |
| Coral Shallows | Coral Garden, Coral Air, Coral Run | Keep authored ramp-to-air-reward sequences intact; verify the landing lane and the next hazard are readable with enough recovery distance. |
| Bioluminescent Night | Night Run, Night Reef, Night Swarm | Check the closely packed reward trail in Night Run and ensure dense formations remain legible against the dark palette. |
| Hurricane Alley | Storm Bolts, Storm Air | Verify gusts and moving hazards communicate their direction and do not create unavoidable lateral corrections. |
| Arctic Fjord | Arctic Berg, Arctic Air | Check route readability around bergs and air sequences; distinguish deliberate set pieces from clusters that leave no safe recovery route. |
| Lava Tubes | Lava Narrow, Lava Run | Check wall-hazard spacing and tube entry/exit recovery. Lava Run's repeated centre-rock / centre-coin bait has been corrected at source: its 13 legacy reward coins now use the intermediate left-shoulder route, while the legacy rocks and total reward count remain intact. |

## Existing automated guardrails

- `sim/test/patterns.test.ts` checks that ordinary ground rewards do not occupy exact hazard coordinates.
- The same suite pins the Lava Run correction: 13 legacy coins in the audited span remain present at the intermediate route coordinate, and the legacy rocks remain in their authored positions.
- Campaign generation, handoff, golden replay, full project checks, and portal build passed on the regenerated baseline before this feedback-only pass.

## Playtest acceptance criteria

For each priority section, test at normal and upgraded board handling, on keyboard and touch:

1. The intended route is visually identifiable before the commitment point.
2. A successful jump or dodge leaves enough distance to recover before the next meaningful hazard.
3. Reward placement encourages a deliberate route choice without requiring the player to collide with or thread an unreadable hazard overlap.
4. Gusts and moving hazards telegraph their influence before the player must react.
5. The section remains fair when approached from either side of the wave face where the authored layout permits it.

Do not flatten dense formations merely to reduce item density. Keep authored ramp set pieces and air-reward arcs when their landing and recovery paths are fair. Any geometry changes must be made in `levels/overrides.json`, followed by level regeneration, par/rival recalculation, handoff and golden replay regeneration, and the full verification gate. Never edit generated `levels/*.json` files directly.

## Trick and scoring balance watchlist

Current baseline values include a 100-point clean-landing bonus, a 0.5 repeated-label multiplier, and combo multipliers that rise to 5x. Because the repeat penalty is applied before the combo multiplier, repeated tricks can eventually outscore their first occurrence. Higher-level grab multipliers also scale with every held-grab tick.

These are balance risks to validate, not sufficient evidence to change constants. Test varied trick sequences against repeated single-trick loops at comparable airtime, board, unlock level, and combo. Compare score per airtime second, score per successful landing, and risk/reward—not only the maximum possible score. Keep the current constants until those comparisons identify a repeatable exploit or a clear progression imbalance.

## Landing and combo feedback

The web feedback layer now adds a distinct ascending synthesized cue and success haptic when the sim's landing label begins with `Clean `. Existing trick score/name toast and combo-level sound remain in place. This is intentionally feedback-only: deterministic simulation scoring and replay data are unchanged.


## Follow-up route review (automated evidence)

The recovery-branch campaign suite reports stock-loadout clean-bot completion and deterministic replay for all five biome levels: Coral Shallows, Bioluminescent Night, Hurricane Alley, Arctic Fjord, and Lava Tubes. The same suite checks pearl collection and the tube-loop requirements where present. The static level lint also evaluates floor clearance, hazard/reward proximity, leaping-threat lead time, launcher validity, ramp flight/reward reach, landing clearance, and tube duration against authored geometry and compiled speed.

No layout edit is justified by the current automated evidence. In particular, retain the authored ramp rows and dense set pieces rather than flattening them. The Lava Run shoulder reward correction remains in place. This closes the automated route-review pass only; mobile brightness/readability, gust telegraphing, touch recovery space, and real-player route choice still require normal-speed device playtests.
