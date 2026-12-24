# Tools for the rules

- `cannery.ts` is a cannery without pictures: four flat rooms, four doors, eleven ways in, and drowned that pull boards, climb, stare, chase and hit. It stands in for world, player, weapons and zombies behind `src/contract.ts`, so that `src/rules/` runs in node exactly as it does in the game. The tests in `test/rules/` use it.
- `player.ts` is a simulated player. It walks, shoots, runs away, and buys by pressing use in front of a thing, so rules can refuse it like anybody else.
- `simulate.ts` plays many runs side by side and prints what came of them.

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
| beginner | 200 | 5 | 6 | **6** | 7 | 8 | 9 | 13 | 2,510 | 10,150 | 11,890 |
| decent | 200 | 7 | 9 | **12** | 14 | 15 | 19 | 30 | 2,460 | 9,980 | 56,200 |
| good | 200 | 19 | 21 | **25** | 29 | 32 | 39 | 100 | 2,530 | 10,400 | 253,590 |
| never misses | 20 | 20 | 23 | **28** | 30 | 36 | 41 | 82 | 2,820 | 10,940 | 295,180 |
| only circles | 20 | 19 | 20 | **24** | 26 | 29 | 29 | 116 | 2,630 | 10,190 | 233,040 |
| holds a corner | 20 | 3 | 4 | **4** | 5 | 5 | 6 | 5 | 3,150 | 13,410 | 7,510 |
| only melee | 20 | 6 | 8 | **9** | 17 | 21 | 22 | 67 | 1,410 | 5,850 | 17,380 |
| only Second Wind | 20 | 12 | 14 | **14** | 16 | 17 | 20 | 129 | 2,830 | 4,920 | 32,740 |

82% of the runs of a beginner end on tides 4 to 7, 69% of the runs of a decent player end on tides 10 to 15, 84% of the runs of a very good one get past tide 20. No run got to tide 60.
<!-- /table -->

The last five are ways of playing that somebody might find and stick to, with a tenth of the seeds. *Minutes* and the three columns of scrip are medians. Scrip by a tide is all earned until it starts, the 500 at the start with it, in the runs that got that far. A dash means that none did.

## How far to trust it

- The numbers of the rules are still those of `docs/DESIGN.md`. None had to change to get here.
- The guns were copied from `src/weapons/table.ts` at 7bc00e0, breath, healing and Second Wind from `src/player/tune.ts`, the drowned from `src/zombies/tuning.ts` and how they rise, walk up, stare and stagger from `src/zombies/sim.ts` at 60ed2a6 (all on `main`, 24 December 2026). When those parts change, copy it again and run it again. A walker takes as long from the water to the window as one measured in the browser: 14 seconds in the middle.
- Left out of the guns: spread and recoil. Whether a shot hits is decided by the skill of the simulated player and the distance, so a precise gun has no advantage over a wild one beyond its range. Left out of the drowned: they do not slow down in a turn or behind each other, and all blows of one gait take the same time.
- How well a simulated player sees, aims and moves is a guess, and the guesses were set so that the three players land where they should with the numbers of the design. So the table does not prove that people will do as well. It shows what a change does to all of them, what they can afford and when, and that no way of playing goes on forever.
- The rooms are empty and flat. In the real ones there is less room to run, and more to hide behind. A little of that is in `bump`: how often a player who gives way runs into something.
