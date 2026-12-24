# Tools for the rules

- `cannery.ts` is a cannery without pictures: four flat rooms, four doors, eleven ways in, and drowned that pull boards, climb, stare, chase and hit. It stands in for world, player, weapons and zombies behind `src/contract.ts`, so that `src/rules/` runs in node exactly as it does in the game. The tests in `test/rules/` use it.
- `player.ts` is a simulated player. It walks, shoots, runs away, and buys by pressing use in front of a thing, so rules can refuse it like anybody else.
- `simulate.ts` plays many runs side by side and prints what came of them.
- `compare.ts` puts core's pilot, which plays the built game with the same buttons as a person, beside the simulated decent player.

```bash
node tools/rules/simulate.ts --seeds 24            # a look, under a minute
node tools/rules/simulate.ts --seeds 200 --write   # the table below, about five minutes on four cores
node tools/rules/simulate.ts --only decent --runs  # one player, with what it bought and when
```

## What it says

Aim: a beginner dies on tides 4 to 7, a decent player on 10 to 15, a very good one past 20. By tide 3 there is money for a wall weapon and a door, by tide 6 for a tin or two pulls of the crane as well. Nothing wins forever: a run that gets to tide 60 would be reported as such.

<!-- table -->
| Player | Runs | 10% | 25% | Median tide | 75% | 90% | Best | Minutes | Scrip by tide 3 | Scrip by tide 6 | Scrip in the run |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| beginner | 200 | 5 | 5 | **6** | 7 | 8 | 9 | 11 | 2,770 | 10,360 | 11,490 |
| decent | 200 | 7 | 10 | **12** | 14 | 16 | 20 | 29 | 2,850 | 11,270 | 55,450 |
| good | 200 | 15 | 19 | **23** | 26 | 29 | 38 | 72 | 2,850 | 11,550 | 211,020 |
| never misses | 20 | 18 | 22 | **25** | 29 | 33 | 33 | 70 | 3,000 | 12,780 | 270,070 |
| only circles | 20 | 15 | 20 | **23** | 24 | 26 | 27 | 78 | 2,850 | 11,280 | 205,060 |
| holds a corner | 20 | 3 | 3 | **4** | 4 | 5 | 5 | 3 | 3,140 | 0 | 5,410 |
| only melee | 20 | 8 | 8 | **10** | 21 | 23 | 26 | 93 | 1,410 | 4,850 | 17,940 |
| only Second Wind | 20 | 12 | 14 | **16** | 19 | 20 | 21 | 135 | 2,730 | 4,020 | 42,330 |

79% of the runs of a beginner end on tides 4 to 7, 68% of the runs of a decent player end on tides 10 to 15, 67% of the runs of a very good one get past tide 20. No run got to tide 60.
<!-- /table -->

The last five are ways of playing that somebody might find and stick to, with a tenth of the seeds. *Minutes* and the three columns of scrip are medians. Scrip by a tide is all earned until it starts, the 500 at the start with it.

## Beside the real game

<!-- real -->
<!-- /real -->

The left columns are `tools/pilot.mjs --honest`, the right ones the decent player above on 40 seeds. All are medians of the runs that got to that tide. The pilot hits with about 85% of its shots, more than most people, but it moves worse: most of its runs end while it backs off through the long reload of the big gun with a loaded second one in its hand.

## How far to trust it

- The numbers of the rules are still those of `docs/DESIGN.md`. None had to change to get here.
- The guns were copied from `src/weapons/table.ts` at 2ebc5ff and the drowned from `src/zombies/tuning.ts` at 647ba6d (24 December 2026, the second before it landed). When those parts change their numbers, copy them again and run it again.
- How well a simulated player sees, aims and moves is a guess, and the guesses were set so that the three players land where they should with the numbers of the design. So the table does not prove that people will do as well. It shows what a change does to all of them, what they can afford and when, and that no way of playing goes on forever.
- The rooms are empty and flat. In the real ones there is less room to run, and more to hide behind.
