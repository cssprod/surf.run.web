---
name: game-animation-vfx-audio
description: Design and integrate trick, landing, water, environmental, UI, and audio feedback that makes Surf Run feel responsive and rewarding.
---

# Game Animation, VFX & Audio Design

## Scope
Character animation states, trick readability, clean/rough landing transitions, water spray, particles, environment effects, UI feedback, sound cues, music transitions, and optional haptics.

## Workflow
1. Inventory existing art, animation, sound, and event hooks. Reuse existing assets before proposing replacements.
2. Define feedback events from authoritative gameplay outcomes: trick started/completed, combo tier, landing quality, collision, power-up, objective, and unlock.
3. Separate gameplay state from presentation effects; cosmetic effects must never change collision or scoring.
4. Give each event a readable visual/audio signature with sensible duration and priority.
5. Layer feedback: anticipation, action, impact, recovery. Keep the strongest cue for the most meaningful event.
6. Pool transient effects and cap particle/audio concurrency for mobile performance.
7. Check visual clutter, contrast, color-only communication, sound overlap, and reduced-motion behavior.
8. Validate timing against the actual simulation event, not a guessed animation frame.

## Standards
- Clean landings and well-executed combos deserve satisfying but brief, non-obstructive rewards.
- Do not obscure hazards, collectibles, or control feedback.
- Audio must have mute/volume controls where the existing product supports settings.
- Use only owned, licensed, public-domain, or newly created assets; track provenance.
- Do not add paid assets or services without explicit approval.

## Acceptance
Feedback is synchronized, distinct, performant, accessible, and never changes gameplay outcomes; existing art direction is preserved.
