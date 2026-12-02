# Gameplay director handoff

Integration branch: `codex/gameplay-expedition`. Use `git log -1` on that branch for the exact integrated commit. The static site is playable from its checked-out source with `npm start`. Production uses main. The baseline includes the local first-person hiking and Polylepis commits through 45fde6b.

## Current work

Latest accepted review: **15 · Return to an independent outing**. High confidence in browser reload and independent saves. The game has one Free Explore position per browser and origin. Long-term return from a changed terrain dataset still depends on safe-pose validation.

Consult [the review history](./REVIEW.md) for the implementations, evidence and confidence. The player, lab and documentation ship together on this branch.
