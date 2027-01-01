# Tools for the rules

- `cannery.ts` is a cannery without pictures: four flat rooms, four doors, eleven ways in, and drowned that pull boards, climb, stare, chase and hit. It stands in for world, player, weapons and zombies behind `src/contract.ts`, so that `src/rules/` runs in node exactly as it does in the game. The tests in `test/rules/` use it. Its parts are in `cannery/`: the map and the world, the player, the guns, the drowned.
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

| Player           | Runs | 10% | 25% | Median tide | 75% | 90% | Best | Minutes | Scrip by tide 3 | Scrip by tide 6 | Scrip in the run |
| ---------------- | ---: | --: | --: | ----------: | --: | --: | ---: | ------: | --------------: | --------------: | ---------------: |
| beginner         |  200 |   5 |   5 |       **6** |   7 |   8 |   10 |      13 |           2,500 |          10,260 |           11,860 |
| decent           |  200 |   9 |  12 |      **14** |  15 |  18 |   21 |      33 |           2,500 |          10,360 |           60,860 |
| good             |  200 |  19 |  23 |      **30** |  34 |  38 |   43 |      77 |           2,560 |          10,830 |          294,980 |
| never misses     |   20 |  25 |  27 |      **30** |  36 |  44 |   47 |      66 |           2,900 |          10,860 |          325,370 |
| only circles     |   20 |  14 |  20 |      **25** |  26 |  34 |   34 |      67 |           2,650 |          10,260 |          214,710 |
| holds a corner   |   20 |   3 |   4 |       **4** |   5 |   5 |    6 |       5 |           3,180 |          13,510 |            7,440 |
| only melee       |   20 |   5 |   8 |       **8** |  10 |  12 |   13 |      68 |           1,280 |           4,780 |            9,700 |
| only Second Wind |   20 |  11 |  12 |      **14** |  15 |  17 |   19 |     152 |           3,030 |           5,310 |           29,170 |

80% of the runs of a beginner end on tides 4 to 7, 69% of the runs of a decent player end on tides 10 to 15, 84% of the runs of a very good one get past tide 20. No run got to tide 60.
<!-- /table -->

The overhaul of a gun at its tool board is counted in. As long as `src/weapons` has no `overhaul`, the game does not sell it, and a very good player ends on tide 20 in the median, a decent one on 12 and a beginner on 6.

The last five are ways of playing that somebody might find and stick to, with a tenth of the seeds. _Minutes_ and the three columns of scrip are medians. Scrip by a tide is all earned until it starts, the 500 at the start with it, in the runs that got that far. A dash means that none did.

## Beside the real game

<!-- real -->

The pilot ended on tide **9** in the median, the middle half of them on 9 to 9 (16 runs), the simulated decent player on tide **13** in the median, the middle half of them on 11 to 14 (40 runs).

| Tide | Scrip until then: pilot | simulated | Seconds: pilot | simulated | Damage taken: pilot | simulated |
| ---: | ----------------------: | --------: | -------------: | --------: | ------------------: | --------: |
|    1 |                     500 |       500 |             56 |        56 |                   0 |         0 |
|    2 |                   1,220 |     1,360 |             73 |        73 |                   0 |         0 |
|    3 |                   2,620 |     2,470 |             99 |        88 |                   0 |         0 |
|    4 |                   4,670 |     4,340 |            160 |        97 |                   0 |         0 |
|    5 |                   7,550 |     6,610 |             97 |       102 |                   0 |         0 |
|    6 |                  10,890 |     9,640 |            122 |       120 |                  34 |        34 |
|    7 |                  15,110 |    13,000 |            127 |       138 |                  68 |        34 |
|    8 |                  20,090 |    17,930 |            182 |       170 |                 170 |       102 |
|    9 |                  27,350 |    23,820 |            209 |       189 |                 306 |       238 |

<!-- /real -->

The left columns are `tools/pilot.ts --honest` on seeds 1 to 16 of `main` at 855f64b, the right ones the decent player above on 40 seeds. All are medians of the runs that got to that tide.

- **Money, time and damage agree.** From tide 5 on the pilot has 12 to 16% more scrip. Tides last about as long, but for tide 4, which takes it a minute longer. Both are first hurt in most runs on tide 6, and the pilot a little more after that.
- **The pilot still ends about four tides earlier,** below the 10 to 15 meant for a decent player. Tide 9 stops it: nine of the twelve runs that got there ended there. It is the first with sprinters, at 4.3 to 5 m/s, and the pilot mostly shoots while it backs away, at 3.6. That fits, but it was not tried.
- **It also handles its guns badly.** It hits with 83% of its shots, but it goes on reloading the big gun with a loaded one on its back: nine of the sixteen runs ended like that. In a trial on 60ed2a6 where it took the loaded gun instead, eight seeds ended on tide 10.1 on average and not on 9.3.
- **What is left open:** whether people do better, or whether the real rooms are tighter than the ones here. Only people who play can tell, so no number of the rules was changed for the pilot.
- **What was tried:** a gentler crowd, 7 + 1.5 _n_ up at once instead of 6 + 2 _n_ (16 instead of 18 on tide 6, 20 instead of 24 on tide 9). On 0f364a6 the same sixteen seeds ended on tide 9.2 on average and not on 8.7, both with a median of 9. That is no more than chance (p = 0.45), so the number of the design stays.

## The first five tides, with both sets of motion

The game that people play uses motion that is not in this repository, and with it the pilot of 25 December (9db8c00) met its first deadly blow on tides 4 to 6 instead of 8 to 9. Most of that is how the pilot aims. It holds a fixed height for each gait, and with the uploaded motion a ray at that height met nobody in 536 of 758 looks at walkers, because their heads hang lower. A ray at the head itself met one in all 758.

So the runs below were made with a copy of the pilot that looks up where the head is, and with a beginner made from it: aims at the chest, is off by up to 0.05 instead of 0.014 radians, needs 0.6 seconds for everybody new, and pulls the trigger less than half as fast. Seeds 1 to 16, honest, on 327430a, before anything was changed, free / uploaded:

|           | Alive after tide 5 |   Median end | Damage on tides 1 to 5, mean |
| --------- | -----------------: | -----------: | ---------------------------- |
| aims well |      14 / 15 of 16 |   tide 9 / 8 | 0 0 2 19 12 / 0 0 2 28 7     |
| beginner  |      15 / 15 of 16 | tide 8 / 7.5 | 0 0 0 23 21 / 0 0 0 23 5     |

- **The first five tides are as fair with one set as with the other**, so nothing was made gentler.
- **They were slow.** From the end of a tide to the next kill it took 21 to 29 seconds on tides 1 to 5, in the median of 16 runs: slack water, and then the way in. So slack water is shorter after the first tides, 7 seconds after tide 1 and 12 again from tide 6, and a run starts with windows that are only half nailed up, so that there is something to do at once.
- **With that, on the uploaded set:** the first kill on tides 2, 3 and 4 comes 4 and 5 seconds sooner and 1 later for the one who aims well, and 5, 3 and 4 sooner for the beginner. What is left is the way from the sea to the window. On tide 1 they nail 9 and 8 planks and not 1 and 6. Alive after tide 5 are now 16 of 16 who aim well and 14 of 16 beginners, 15 and 15 before the change (the table above). The median end is tide 7 for both, half a tide to a tide earlier, which with 16 runs can be chance.
- The copy of the pilot is not in the repository. The aim is part of `src/core/pilot.ts`, and the change was sent to those who own it.

## The curve over ten tides

What a tide costs the honest pilot in the built game, in health, and how long the last one of it lives alone. Before is ba20e1e with combos, 48 runs, after is 2751a25 with this change, the same 48 seeds, 24 with each set of motion:

| Tide                                  |   1 |   2 |   3 |   4 |   5 |   6 |   7 |   8 |   9 |  10 |
| ------------------------------------- | --: | --: | --: | --: | --: | --: | --: | --: | --: | --: |
| Damage before, mean                   |   0 |   0 |   3 |   4 |  10 |  62 | 112 | 240 | 460 | 519 |
| Damage after                          |   0 |   0 |   3 |   8 |  25 |  86 | 122 | 236 | 377 | 547 |
| Runs with a wound before, %           |   0 |   0 |   8 |  10 |  17 |  60 |  79 |  95 | 100 | 100 |
| Runs with a wound after, %            |   0 |   0 |   8 |  15 |  31 |  76 |  85 |  97 |  97 | 100 |
| Most inside at once before, mean      |   0 |   3 |   9 |   9 |  12 |  15 |  18 |  21 |  24 |  24 |
| Most inside after                     |   0 |   3 |   9 |  12 |  14 |  16 |  18 |  21 |  24 |  24 |
| Last one alone before, median seconds |   4 |   4 |   2 |   3 |   2 |   2 |   2 |   2 |   1 |   3 |
| Last one alone after                  |   4 |   4 |  10 |  12 |   5 |   8 |   5 |   9 |   9 |   8 |

- **It was flat from the first door to the first wound**, minute 2 to 7.5, and the last few of every tide ran, so nobody could leave one alive. Now the second half of tides 4 and 5 comes in one go, and the last one of an ordinary tide always walks.
- **The crest is felt by number first, and it costs some blood.** 12 and not 9 are inside at once on tide 4. The pilot loses 8 and 25 health on tides 4 and 5 and not 4 and 10, most of its runs nothing at all. The simulated decent player is hurt on 13 and 26% of these tides and not on 7 and 13%.
- **Tide 6 has no crest and costs 86 and not 62.** In the first 16 runs it was 119 and not 45, in the 32 after them there was no difference, so most of that was chance. From tide 7 on nothing points one way.
- **Runs end where they did:** the pilot on tide 9 in the median before and after (mean 9.0 and 8.8), the three simulated players on 6, 13 and 29. The mean of the decent one fell from 13.4 to 12.5 over 200 seeds. Over 3000 it is 13.2 without the crest and the straggler and 12.9 with them, so a third of that was real and the rest was luck. It loses a little more on every tide from 4 to 9 (3, 9, 26, 43, 111, 212 before and 6, 10, 31, 49, 116, 232 after, 400 runs), hardly any of it to the last one, and it buys in another order in the calm: it is at the second place of the crane on tide 8 and not 11, and has the big gun on 11 and not 10.
- **Tried and dropped:** a crest in which everybody runs. It ended one pilot run on tide 3, with three blows in 1.5 seconds.
- **The last one can be led around.** In the built game it followed a player who kept away from it for 150 seconds and 109 metres, always at a walk. The pilot never does that. It shoots the last one as soon as it sees it.

## Dull and unfair stretches, tides 1 to 12

What was looked for on 25 December: time in which nobody can be seen, time without a find on the dead or a moment, purchases that come late, and blows that nobody could see coming. 40 honest runs of the pilot (seeds 1 to 20 with each set of motion), 16 with deaths called off so that they get to tide 12 (seeds 1 to 8 with each), 20 with a beginner's hand, and 100 of each simulated player, on de82019.

**What was wrong: the finds.** Each of the dead had the same small chance, two in a tide on average, whatever its length. So one tide in ten had none, and the longer a tide got, the rarer they were by the minute. Now they are counted out, half to one and a half shares apart, and from tide 7 on there are more, four from tide 12. The longest time in a tide without a find or a moment, in seconds, and the finds in it, the same seeds before and after:

| Tide | Median: before | after | Worst tenth: before | after | Finds: before | after | Tides without any: before | after |
| ---: | -------------: | ----: | ------------------: | ----: | ------------: | ----: | ------------------------: | ----: |
|    3 |             58 |    49 |                  95 |    73 |           1.8 |   2.1 |                       10% |     0 |
|    4 |             49 |    40 |                 133 |    83 |           1.4 |   1.9 |                       10% |     0 |
|    5 |             44 |    43 |                  56 |    61 |           1.7 |   2.2 |                        6% |     0 |
|    6 |             56 |    46 |                  90 |    74 |           1.9 |   2.0 |                        6% |     0 |
|    7 |             67 |    54 |                 109 |    75 |           1.9 |   2.4 |                       13% |     0 |
|    8 |             84 |    66 |                 130 |    95 |           1.6 |   2.8 |                       23% |     0 |
|  9 * |             90 |    90 |                 170 |   170 |           1.7 |   3.2 |                       12% |     0 |
| 10 * |            107 |    96 |                 180 |   136 |           2.4 |   3.3 |                        6% |     0 |
| 11 * |            114 |    99 |                 212 |   139 |           1.7 |   3.7 |                        6% |     0 |
| 12 * |            158 |   136 |                 375 |   380 |           1.9 |   4.1 |                        6% |     0 |

Tides 3 to 8 are the honest runs, those with a star the runs with deaths called off, 16 of each. Tide 9 did not get better, and neither did the worst tenth of tide 12. More finds alone, still left to chance, were tried first: twice as many, and the gaps stayed about as long. Runs end where they did: the pilot on tide 9 in the median (mean 8.7 before, 8.6 after), the beginner on 6.2 and 6.2, the decent one on 12.9 and 13.2 (1500 seeds each), the very good one on 28.5 and 28.2 (200).

**What else was wrong: somebody who fell out of the world.** In one of the 76 runs of the pilot the last one of tide 5 went through the floor beside the slip and fell for 300 seconds, until the sea took it back. It moved, so it did not count as hanging. Now whoever is 8 m below the floor is taken back at once. Why it fell is for `src/zombies`.

**What was good and stayed:**

- **Time without anybody in sight.** Between two tides it is 19 seconds in the median: slack water, and 7 to 12 seconds until the first one comes into view. Inside a tide the longest is 3 to 8 seconds in the median of the honest runs, and up to a minute when the last one walks in from the far side. In 58 of the 61 of those that lasted 20 seconds or more, the pilot bought something meanwhile, so it is the breath it was meant to be.
- **What a run can buy.** The first gun from the wall before tide 1, the second in minute 1, a door in minute 2, the big gun in minute 4, a tin in minute 7.5 and the crane in minute 9, all in the median. The money for a door is there on tide 1, for the crane and the first tin on tide 2, so what comes when is a choice.
- **What kills.** 42% of the blows that hit the pilot came from somebody who had not been in its view for a second or more. But half of those had been within 10 m for more than 6 seconds and in the open for more than 10, so whoever looks round sees them. From the first of the last blows to the end it takes 2.2 seconds in the median. In 7 of 40 deaths none of these blows came from somebody in view.

## Two guns that nobody sells rounds for

Sidearm, harpoon and flare hang on no wall. Whoever holds two of them and has shot them empty had only the knife, until a Full Crate happened to fall. Now the next one down has one (`FIND.low`): one a tide, and another if it was not taken before it went away. It is one of the finds of its tide: 8 s apart from the others, and not more of them than there may be.

1000 runs of the beginner and the decent player and 200 of the very good one, before → after:

|                                                                          |  Beginner |      Decent |   Very good |
| ------------------------------------------------------------------------ | --------: | ----------: | ----------: |
| Runs that end with only harpoon and flare, on tide                       | 7.5 → 8.8 |  9.7 → 12.8 | 12.6 → 17.8 |
| All others end on tide                                                   | 6.1 → 6.2 | 13.6 → 13.6 | 29.1 → 29.1 |
| Time with only those two that is spent without a round                   |  70 → 50% |    89 → 69% |    96 → 89% |
| Tides survived without rounds from start to end and without a Full Crate |     0 → 0 |      71 → 0 |      22 → 0 |

So the two are no better a choice than before: they keep up for a few tides and are still dry most of the time. Over all runs the beginner ends where it did and the decent player a third of a tide later (1500 each: 6.17 → 6.21, 13.23 → 13.60), all of it from the runs that were stuck.

A person has one more way out that the simulated player never thinks of: 98% of the decent ones could pay for a gun from the wall in that moment, and would give one of the two up for it. That is why these shares are more than people will see.

## How far to trust it

- The numbers of the rules are still those of `docs/DESIGN.md`, but for the slack water after tides 1 to 5, see above.
- The guns were copied from `src/weapons/table.ts`, breath, healing and Second Wind from `src/player/tune.ts`, the drowned from `src/zombies/tuning.ts`, their blows from `public/zombies/clips.json`, and how they rise, walk up, stare, stagger and fall from `src/zombies/sim.ts`, all as on `main` at 855f64b (25 December 2026). When those parts change, copy it again and run it again. A walker takes as long from the water to the window as one measured in the browser: 14 seconds in the middle.
- Left out of the guns: spread and recoil. Whether a shot hits is decided by the skill of the simulated player and the distance, so a precise gun has no advantage over a wild one beyond its range. Left out of the drowned: they do not slow down in a turn, behind each other or before they stop, do not spread out to come abreast, never lose their legs, and all blows of one gait take the same time.
- How well a simulated player sees, aims and moves is a guess, and the guesses were set so that the three players land where they should with the numbers of the design. So the table does not prove that people will do as well. It shows what a change does to all of them, what they can afford and when, and that no way of playing goes on forever.
- The rooms are empty and flat. In the real ones there is less room to run, and more to hide behind. A little of that is in `bump`: how often a player who gives way runs into something.
