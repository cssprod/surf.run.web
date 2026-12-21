---
name: game-economy-progression-design
description: Model Surf Run currency, shop prices, unlock pacing, cosmetic value, reward sources, and progression fairness.
---

# Game Economy & Progression Design

## Scope
Coins/currency, reward rates, shop prices, character/cosmetic unlocks, trick books, objectives, progression gates, and long-term value.

## Workflow
1. Inventory all earn/spend sources, prices, unlock conditions, save fields, and UI representations.
2. Build a transparent economy model using actual game values; label assumptions.
3. Simulate player archetypes and session lengths to estimate time-to-first-reward, time-to-unlock, and currency balance.
4. Check for inflation, dead currency, dominant farming strategies, pay-to-win pressure, and unreachable content.
5. Keep gameplay power separate from cosmetic monetization unless the existing design explicitly and fairly supports otherwise.
6. Ensure prices, rewards, and unlock requirements are visible and consistent across UI and save data.
7. Test persistence, migration, corrupted saves, and offline behavior.

## Principles
- Rewards should feel earned and understandable.
- Cosmetic value comes from expression and collection, not gameplay advantage.
- Avoid punitive grind, misleading prices, or opaque odds.
- Do not introduce paid currency, purchases, or paid services without explicit user approval.
- Preserve the existing progression design; do not invent a new economy as a shortcut.

## Acceptance
Economy arithmetic reconciles; unlock paths are achievable and legible; no duplication/exploit or save regression; all changes have test coverage.
