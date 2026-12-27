# Scratch tools for the drowned

Not for merging, and not cleaned up. They run in a checkout of the game. The paths in them (`S=...`) are those of a container that is gone: change them first.

- `lap.sh <checkout>` with `lap.test.ts`: how far 24 of them are in each other, in the player and in walls. The tables of pull request 612 come from it, with `SEC=30`. Needs `test/zombies/overlap.ts` from there.
- `lap.sh <checkout> who`: which of them overlap, and doing what. `lap.sh <checkout> out`: how fast the player gets out of a crowd.
- `sweep.sh "<sed expression>" ...`: the same for several values in `tuning.ts` at once.
- `crowdcost.ts`: time and memory of a step with 24 up.
- `edge.sh`, `edge2.sh`, `edge3.sh`: tests that look at the worst of a few falls, over many more falls.
- `eye2.sh <port> <name> <pictures> <columns> <width> <height>` with `crowd2_s.js` and `film3f.mjs`: the strips from the player's eye and, with `OPT="G.top=1; G.lamp=14;"`, from above.

- `runs/run.sh <checkout> <name> <runs> [beginner|decent]` with `make.py`: whole runs of the simulated players of `tools/rules/` against the real `src/zombies/sim.ts`. Says how many tides they last, how often they are struck. 60 decent runs take eight minutes on four cores. `SED='s/atOnce: 3/atOnce: 2/'` tries a change of `tuning.ts`, `FREE=1` takes the free clips. The player steps back from a window at which somebody pulls.
- `runs/feet_yield_droop.diff`: the last row of the table in issue 628.

Where the work stands: pull request 612 (crowd) was taken out of draft on 27 December. 630 (how the living move) on top of 612 is the branch head `work/living612`, a parent in the history of this branch ("The living drowned turn and stop with weight", on "The crowd goes by how far ..."): seven tests are red there. Issue 628 has the state of the feet of the dead, its first fix is commit `5376871`.
