# Campaign Gameplay Pattern Rules

## Design invariant: surf freely

Surf Run is not a fixed-lane runner. The rider must retain continuous lateral movement across the full rideable wave face, including the ability to carve from the trough/floor up the wall and back down. Do not quantize positions into lanes, snap the rider to rails, or replace free steering with lane-change commands.

Obstacle layouts must be authored in continuous `x` coordinates (`-1` left lip, `0` centre, `+1` right lip). A pattern may suggest a line, but it must not require a lane. The player should be able to choose a different line through the same pattern using steering, wave height, jumping, ducking, or a combination.

## Reusable pattern families

1. **Open-face carve** — one or two offset hazards leave broad, continuous space on the opposite face. Coin trails can arc across the open face and invite a smooth carve.
2. **Alternating shoulder** — hazards alternate between left and right shoulders with enough longitudinal lead for the rider to change direction naturally. Avoid rapid zig-zags that demand impossible lateral acceleration.
3. **High/low choice** — pair a hazard with a clearly readable upper/lower route. Use air-only rewards only where a jump arc can reach them; keep the low route viable where intended.
4. **Jump set piece** — a ramp/vent precedes a deliberate obstacle group. Preserve enough lead-in to read and reach the launch, and enough landing/recovery space after it. Airborne coin arcs should follow the actual launch window.
5. **Moving-threat read** — surfers, jetskis, jellyfish and drifting ice should have a visible alternate route; avoid stacking a second unavoidable threat on their crossing.
6. **Reward line** — coins trace a coherent, optional surfing line. Never place an ordinary ground pickup at the exact same `s/x` as a hard hazard; move it onto a nearby safe carve line or make its airborne requirement explicit and reachable.
7. **Recovery pocket** — after a dense or high-commitment pattern, leave a calmer section so the player can regain a line before the next decision.

## Authoring and fairness checks

- Think in continuous wave-face space, not three columns. Keep meaningful choices across the full width, including the wall/shoulder.
- Evaluate the complete hazard envelope, not just item centres: rock/coral/ice/surfer/jetski collision half-width is `hitHalfWidth`; pickups use `pickHalfWidth`. Moving threats must be checked over time.
- Judge spacing in seconds as well as authored metres. At the faster campaign speeds, the same distance gives less reaction time. Do not set a universal metre gap without checking the compiled speed and steering response.
- Do not assume a ramp makes a pattern fair merely because it is nearby. Check ramp reach, launch timing, jump height at the hazard, air steering, landing, and the next obstacle.
- A full-width or near-full-width obstacle band is reserved for an intentional, readable set piece with a verified jump/air route or another clearly viable surf-face route. Do not use it as routine filler.
- Coins and power-ups must not bait the player into a guaranteed hit. Preserve total reward counts when relocating rewards unless a separate economy change is explicitly approved.
- Preserve authored biome identity, campaign ordering, pearl IDs, tube spans, and the existing course progression. Keep deterministic simulation and replay behavior intact.

## Audit-first workflow

For each biome, record chunk hazard density, same-position clusters, close hazard pairs, reward/hazard overlaps, power-up lead-in and recovery, and compiled speed. Classify dense groups as intentional set pieces or candidates for revision before changing them. Revise the clearest unfair cases first; do not mass-randomize, normalize, or flatten the authored courses.

## Stage 1–2 acceptance

- Free-flow lateral movement and high/low wave riding remain unchanged.
- No fixed-lane logic or steering physics changes are introduced by pattern work.
- No ordinary reward remains directly embedded in a same-position hard hazard.
- Coin/power-up totals, pearl IDs, chunk lengths, tube definitions, and biome order remain stable unless explicitly documented.
- All six campaign levels compile; stock-loadout clean-bot completion, pearl collection, tube checks, deterministic replay, typecheck, and full test suite pass.
- Review the resulting courses at normal play speed on both keyboard and touch before expanding the remodel.
