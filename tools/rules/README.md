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
| beginner | 200 | 5 | 6 | **6** | 7 | 8 | 9 | 14 | 2,490 | 10,320 | 12,660 |
| decent | 200 | 9 | 12 | **13** | 16 | 18 | 22 | 31 | 2,500 | 10,200 | 63,470 |
| good | 200 | 20 | 24 | **29** | 34 | 37 | 50 | 73 | 2,560 | 10,850 | 291,840 |
| never misses | 20 | 14 | 25 | **30** | 38 | 41 | 45 | 68 | 2,870 | 12,120 | 320,300 |
| only circles | 20 | 21 | 21 | **26** | 29 | 32 | 37 | 71 | 2,560 | 10,470 | 250,240 |
| holds a corner | 20 | 4 | 4 | **5** | 5 | 5 | 6 | 6 | 3,200 | 13,640 | 9,760 |
| only melee | 20 | 7 | 8 | **9** | 12 | 15 | 18 | 74 | 1,280 | 5,390 | 17,910 |
| only Second Wind | 20 | 11 | 12 | **13** | 14 | 16 | 19 | 104 | 2,890 | 4,680 | 21,900 |

79% of the runs of a beginner end on tides 4 to 7, 61% of the runs of a decent player end on tides 10 to 15, 87% of the runs of a very good one get past tide 20. No run got to tide 60.
<!-- /table -->

The overhaul of a gun at its tool board is counted in. As long as `src/weapons` has no `overhaul`, the game does not sell it, and a very good player ends on tide 20 in the median, a decent one on 12 and a beginner on 6.

The last five are ways of playing that somebody might find and stick to, with a tenth of the seeds. *Minutes* and the three columns of scrip are medians. Scrip by a tide is all earned until it starts, the 500 at the start with it, in the runs that got that far. A dash means that none did.

## Beside the real game

<!-- real -->
The pilot ended on tide **9** in the median, the middle half of them on 9 to 9 (16 runs), the simulated decent player on tide **13** in the median, the middle half of them on 11 to 14 (40 runs).

| Tide | Scrip until then: pilot | simulated | Seconds: pilot | simulated | Damage taken: pilot | simulated |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 500 | 500 | 56 | 56 | 0 | 0 |
| 2 | 1,220 | 1,360 | 73 | 73 | 0 | 0 |
| 3 | 2,620 | 2,470 | 99 | 88 | 0 | 0 |
| 4 | 4,670 | 4,340 | 160 | 97 | 0 | 0 |
| 5 | 7,550 | 6,610 | 97 | 102 | 0 | 0 |
| 6 | 10,890 | 9,640 | 122 | 120 | 34 | 34 |
| 7 | 15,110 | 13,000 | 127 | 138 | 68 | 34 |
| 8 | 20,090 | 17,930 | 182 | 170 | 170 | 102 |
| 9 | 27,350 | 23,820 | 209 | 189 | 306 | 238 |
<!-- /real -->

The left columns are `tools/pilot.mjs --honest` on seeds 1 to 16 of `main` at 855f64b, the right ones the decent player above on 40 seeds. All are medians of the runs that got to that tide.

- **Money, time and damage agree.** From tide 5 on the pilot has 12 to 16% more scrip. Tides last about as long, but for tide 4, which takes it a minute longer. Both are first hurt in most runs on tide 6, and the pilot a little more after that.
- **The pilot still ends about four tides earlier,** below the 10 to 15 meant for a decent player. Tide 9 stops it: nine of the twelve runs that got there ended there. It is the first with sprinters, at 4.3 to 5 m/s, and the pilot mostly shoots while it backs away, at 3.6. That fits, but it was not tried.
- **It also handles its guns badly.** It hits with 83% of its shots, but it goes on reloading the big gun with a loaded one on its back: nine of the sixteen runs ended like that. In a trial on 60ed2a6 where it took the loaded gun instead, eight seeds ended on tide 10.1 on average and not on 9.3.
- **What is left open:** whether people do better, or whether the real rooms are tighter than the ones here. Only people who play can tell, so no number of the rules was changed for the pilot.
- **What was tried:** a gentler crowd, 7 + 1.5 *n* up at once instead of 6 + 2 *n* (16 instead of 18 on tide 6, 20 instead of 24 on tide 9). On 0f364a6 the same sixteen seeds ended on tide 9.2 on average and not on 8.7, both with a median of 9. That is no more than chance (p = 0.45), so the number of the design stays.

## The first five tides, with both sets of motion

The game that people play uses motion that is not in this repository, and with it the pilot of 25 December (9db8c00) met its first deadly blow on tides 4 to 6 instead of 8 to 9. Most of that is how the pilot aims. It holds a fixed height for each gait, and with the uploaded motion a ray at that height met nobody in 536 of 758 looks at walkers, because their heads hang lower. A ray at the head itself met one in all 758.

So the runs below were made with a copy of the pilot that looks up where the head is, and with a beginner made from it: aims at the chest, is off by up to 0.05 instead of 0.014 radians, needs 0.6 seconds for everybody new, and pulls the trigger less than half as fast. Seeds 1 to 16, honest, on 327430a, before anything was changed, free / uploaded:

| | Alive after tide 5 | Median end | Damage on tides 1 to 5, mean |
| --- | ---: | ---: | --- |
| aims well | 14 / 15 of 16 | tide 9 / 8 | 0 0 2 19 12 / 0 0 2 28 7 |
| beginner | 15 / 15 of 16 | tide 8 / 7.5 | 0 0 0 23 21 / 0 0 0 23 5 |

- **The first five tides are as fair with one set as with the other**, so nothing was made gentler.
- **They were slow.** From the end of a tide to the next kill it took 21 to 29 seconds on tides 1 to 5, in the median of 16 runs: slack water, and then the way in. So slack water is shorter after the first tides, 7 seconds after tide 1 and 12 again from tide 6, and a run starts with windows that are only half nailed up, so that there is something to do at once.
- **With that, on the uploaded set:** the first kill on tides 2, 3 and 4 comes 4 and 5 seconds sooner and 1 later for the one who aims well, and 5, 3 and 4 sooner for the beginner. What is left is the way from the sea to the window. On tide 1 they nail 9 and 8 planks and not 1 and 6. Alive after tide 5 are now 16 of 16 who aim well and 14 of 16 beginners, 15 and 15 before the change (the table above). The median end is tide 7 for both, half a tide to a tide earlier, which with 16 runs can be chance.
- The copy of the pilot is not in the repository. The aim is part of `src/core/pilot.ts`, and the change was sent to those who own it.

## How far to trust it

- The numbers of the rules are still those of `docs/DESIGN.md`, but for the slack water after tides 1 to 5, see above.
- The guns were copied from `src/weapons/table.ts`, breath, healing and Second Wind from `src/player/tune.ts`, the drowned from `src/zombies/tuning.ts`, their blows from `public/zombies/clips.json`, and how they rise, walk up, stare, stagger and fall from `src/zombies/sim.ts`, all as on `main` at 855f64b (25 December 2026). When those parts change, copy it again and run it again. A walker takes as long from the water to the window as one measured in the browser: 14 seconds in the middle.
- Left out of the guns: spread and recoil. Whether a shot hits is decided by the skill of the simulated player and the distance, so a precise gun has no advantage over a wild one beyond its range. Left out of the drowned: they do not slow down in a turn, behind each other or before they stop, do not spread out to come abreast, never lose their legs, and all blows of one gait take the same time.
- How well a simulated player sees, aims and moves is a guess, and the guesses were set so that the three players land where they should with the numbers of the design. So the table does not prove that people will do as well. It shows what a change does to all of them, what they can afford and when, and that no way of playing goes on forever.
- The rooms are empty and flat. In the real ones there is less room to run, and more to hide behind. A little of that is in `bump`: how often a player who gives way runs into something.
