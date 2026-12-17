# Archive

Material the current game does not use, kept for the record. Nothing here is
built, imported or tested. Delete freely once nobody needs it.

| Path | What | Why archived |
| --- | --- | --- |
| `rider-creator/rider-creator.patch` | Rider look customization (hair, skin, eyes, stance, height, build) on the boy surfer: `meta/src/look.ts`, a Rider screen with a 3D preview, gem-priced premium looks, tests | Shelved by the owner: one hero for now, and every option must match the original's quality. Apply with `git apply` on top of commit 896fe2e to revisit. |
| `art/surfer-*.webp` | The owner's painted 2D surfer sheets (back, front, side) | The 3D code-built surfer (`web/src/scene/surfer.ts`) replaced the sprites. Still the reference for his look. |
| `docs/ART_DIRECTION-realistic.md` | The realistic art direction written for the Unity build | Superseded by the cartoon look; Unity port shelved. Its WebGL successor is `docs/ROADMAP.md` Phase 6. |
| `playtest-out/sticks/` | Screenshots from an earlier Sticks play-test | Generated output; `playtest-out/` is now git-ignored. |
| `tasks.md` | Milestones M1 to M6 of the previous plan | Folded into `docs/ROADMAP.md` (M4 → Phase 6, M5 → Phase 7, M6 → Phase 8). |

The original barrel-surfing build (before the remodel) is not here: it lives
on the repository's default branch `ccr-3170c544-hdjc9c` and older branches.
`levels/legacy/` stays in place because `npm run levels` still builds the
current levels from it.
