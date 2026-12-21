---
name: monetization-responsible-ads
description: Integrate and evaluate portal monetization while protecting active gameplay, player trust, and review quality.
---

# Monetization Engineering & Responsible Ads

## Scope
Portal SDK integration, ad lifecycle, ad placement policy, consent/platform requirements, revenue measurement, and ad-related QA.

## Non-negotiable player-experience rules
- Never interrupt active gameplay with an unexpected ad.
- Never place ads over controls, hazards, HUD-critical information, or an active run.
- Prefer natural transitions such as an explicit results/menu boundary, subject to the portal's current rules.
- Respect SDK callbacks and pause/resume state; never resume gameplay underneath an ad.
- Avoid excessive frequency, misleading close controls, or reward claims that are not delivered.
- Ads must not corrupt saves, progression, scoring, or run state.

## Workflow
1. Confirm the target portal and read its current official SDK and submission documentation.
2. Inspect the existing portal adapter and feature flags before changing integration.
3. Keep portal-specific code isolated from core simulation and local development.
4. Define a lifecycle state machine: request, ready, showing, completed/closed, failed, timeout.
5. Handle unavailable SDK, blocked network, ad failure, and repeated callbacks safely.
6. Test placement, frequency, pause/resume, audio, focus, and gameplay restoration.
7. Measure revenue only with approved platform reporting; do not invent RPM or revenue forecasts.
8. Recheck policy changes before each submission.

## Project guardrails
No new paid services, third-party ad networks, or spending without explicit approval. Preserve existing portal configuration. Any change to ads or monetization must be isolated, documented, and tested.

## Acceptance
No mid-run interruption; graceful no-ad fallback; correct pause/resume; no duplicate ads; portal policy reviewed against current official docs; ad experience manually verified.
