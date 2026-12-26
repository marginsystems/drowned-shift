# Scratch tools for the drowned

Not for merging, and not cleaned up. They run in a checkout of the game. The paths in them (`S=...`) are those of a container that is gone: change them first.

- `lap.sh <checkout>` with `lap.test.ts`: how far 24 of them are in each other, in the player and in walls. The tables of pull request 612 come from it, with `SEC=30`. Needs `test/zombies/overlap.ts` from there.
- `lap.sh <checkout> who`: which of them overlap, and doing what. `lap.sh <checkout> out`: how fast the player gets out of a crowd.
- `sweep.sh "<sed expression>" ...`: the same for several values in `tuning.ts` at once.
- `crowdcost.ts`: time and memory of a step with 24 up.
- `edge.sh`, `edge2.sh`, `edge3.sh`: tests that look at the worst of a few falls, over many more falls.
- `eye2.sh <port> <name> <pictures> <columns> <width> <height>` with `crowd2_s.js` and `film3f.mjs`: the strips from the player's eye and, with `OPT="G.top=1; G.lamp=14;"`, from above.

Where the work stands: pull requests 612 (crowd) and 630 (how the living move), issue 628 (feet of the dead; its unfinished fix is commit `5376871`, a parent in the history of this branch).
