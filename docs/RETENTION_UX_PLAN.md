# Surf Run: Gameplay Feel and Retention Plan

## Product target

Design toward a healthy 20-minute average session, without padding levels, hiding exits, or interrupting active play. Twenty minutes is a target to measure, not a guaranteed outcome or a reason to make individual runs artificially long.

## Priorities

### 1. Make steering trustworthy
- Touch steering is a floating-thumb drag: direction follows movement from the initial touch point, never the absolute side of the screen.
- Recenter by lifting and touching again.
- Keep continuous wave-face movement. No lanes, snapping, or fixed rails.
- Keep steering response immediate for direction changes and tune analog ramp-up conservatively.
- Test on narrow and wide phones, both thumb orientations, and touch plus keyboard/gamepad.

### 2. Make every risk legible and rewarding
- Surface close-call points in the moment, with a distinct sound/visual response.
- Keep close-call scoring tied to actual collision envelopes; do not reward a near miss when invulnerable or when the player is already guaranteed to hit.
- Show trick name, clean landing, score, and combo multiplier together.
- Make trick input forgiving enough for thumbs while preserving a meaningful difference between a quick gesture and a deliberate 360/720.
- Avoid allowing one safe repeatable action to dominate the score economy.

### 3. Make courses read like surfing, not repeated obstacle grids
- Alternate shoulder threats and open-face routes; use ramps only when their launch, air rewards, hazard clearance, and landing have been simulation-checked.
- Place ordinary coin lines on a viable carve route, not directly through the collision envelope of repeated obstacles.
- Use air-only rewards only where the launch arc can reach them.
- Alternate dense set pieces with recovery pockets and visible reward opportunities.
- Preserve authored biome identity, campaign order, pearls, and total reward counts unless a change is explicitly documented.

### 4. Build a meaningful 20-minute session arc
- Keep a single level/run focused and readable; encourage a session through several distinct goals rather than stretching one course.
- Give each session a visible next step: next campaign level, daily challenge, weekly challenge, trick-book objective, or personal-best chase.
- Add rotating goals that reward different skills: clean landings, varied tricks, close calls, tube loops, pearl collection, and controlled carving.
- Make unlock progress concrete: show the next board/cosmetic and exactly what remains to earn it.
- Preserve earned-only progression until portal monetization eligibility and policies are verified.

### 5. Improve feedback and atmosphere
- Give each biome a clear visual/audio identity and a transition beat when the environment changes.
- Use brief score callouts, camera/spray emphasis, haptics, and sound layering for meaningful events only; avoid constant flashing or clutter.
- Keep the HUD readable on small screens and move tutorial prompts away from the rider's critical sightline.
- Make pause, resume, retry, next level, and results actions obvious and consistent.

## Measurement

Track these as product metrics rather than guessing from ad impressions:
- Median and average session duration, with distribution (not only the mean).
- Runs per session and levels completed per session.
- First-run completion, wipeout cause, retries, and level abandonment.
- Trick diversity, clean landing rate, close-call rate, and combo duration.
- Daily/weekly challenge starts and completions.
- Return rate by day and progression milestone.
- Ad opportunities, actual ad starts/completions, and whether an ad interrupted or ended a session.

## Guardrails

- Do not insert ads during active surfing, a trick, a close call, or a level transition.
- Use natural breaks such as results or a player-requested rewarded-ad action, subject to the portal SDK's actual rules and availability.
- Never make an ad necessary to complete a level or unlock the core campaign.
- Do not make obstacles unfair merely to force retries.
- Validate changes with the deterministic simulation, campaign bots, replay tests, and hands-on touch play before release.
