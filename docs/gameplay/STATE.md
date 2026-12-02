# Gameplay director handoff

Integration branch: `codex/gameplay-expedition`. Use `git log -1` on that branch for the exact integrated commit. The static site is playable from its checked-out source with `npm start`. Production uses main. The baseline includes the local first-person hiking and Polylepis commits through 45fde6b.

## Current work

Baseline captured. Sol 6.2 assignments cover terrain-aware hiking, airborne dynamics, handoff and site validation, character animation, chase cameras, and field observation/controller navigation. The director owns input arbitration, guided journey compatibility, lab hookup, publication and independent integrated replay.

Review history and evidence are in [REVIEW.md](./REVIEW.md). Physical controller ergonomics and long sessions on lower-power hardware require direct testing.
