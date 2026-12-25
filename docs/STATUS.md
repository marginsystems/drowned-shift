# Where the game stands

Measured on 25 December 2026 at commit `9db8c00`, by the agent that wrote this page, unless a line names another commit or somebody else. The runs, tables and pictures below were made in a container that draws in software, so they do not say how fast the game is on a graphics card. The one number from a real card is an old one, and is under "What nobody has tried".

**Nobody has measured the finished rooms on a real graphics card yet.** If you have one, this is the most useful thing you can do for the game:

```sh
npm run build && npm run frames
```

It opens a window, takes a few minutes and prints two tables. Put them here, with the name of the card.

## What was played

`npm run check` opens the built game in a browser and plays it: start, walk, shoot, clear tide 1, buy a gun from the wall, open a door, take a tin, use the crane, die, start again. It also takes the graphics away and gives them back, plays the same seed twice, and runs the game in a sandboxed frame. All 24 steps pass. CI does the same for every pull request.

`npm run pilot -- --tides 10 --seeds 1,2,3 --wall 1500` lets a player made of code play ten tides. A blow that would end the run is called off and counted, so that every run gets to the end.

There are two sets of motion for the drowned: the free one that is in a clone, and the one that Margin Systems uploads its game with. With both, all three seeds went through ten tides without an error, and nothing hung. Before the first run the pilot walks to 26 places on the map, and it reached all of them.

| Motion | Seed | Ten tides took | First blow that would have ended it | More such blows |
| --- | --- | --- | --- | --- |
| free | 1 | 21 min 37 s | tide 9 | 5 |
| free | 2 | 21 min 48 s | none | 0 |
| free | 3 | 22 min 24 s | tide 8 | 11 |
| uploaded | 1 | 30 min 46 s | tide 5 | 39 |
| uploaded | 2 | 32 min 24 s | tide 4 | 20 |
| uploaded | 3 | 33 min 48 s | tide 6 | 22 |

`npm run monkey` presses everything at random, pauses, starts again and changes the settings in the middle of it all, and looks after each half second whether everything is still in its bounds. Three seeds of ten minutes, and two of a quarter of an hour with `--late`, in which it got to tide 6: nothing wrong.

**Is there a place where nobody can get to you?** There was one until late on the last night, behind the crane in the cold store ([issue 227](https://github.com/marginsystems/drowned-shift/issues/227)). After the fix the player stood still at 547 places all over the map, at least one for each metre of the narrow ones, and was hit at each within 45 seconds, with the free motion, twelve of them up and all doors open. ¹

The pilot aims well, but it runs away badly and does not lead them in a circle as a person does. So this shows that a run can be played to the end. It does not show that the balance is right.

## What was measured

| What | Goal | Measured |
| --- | --- | --- |
| Size of the build, all files in `dist` | 60 MB at most | 37.1 MB as Margin Systems uploads it, 36.7 MB from a clone |
| From the click on the link to the menu, on a line held to 50 Mbit ¹ | 15 s | Missed here: 23 to 27 s in four runs. Without the shaders 12 and 14 s. The shaders are built on the processor here, which a graphics card does not do. Not measured on one |
| Work of the game itself with 24 of them up, without drawing ¹ | | 1.2 to 1.5 ms for a step, nearly all of it for the drowned, and 0.9 to 1.1 ms for a frame, both for all parts together |
| Draw calls and triangles on low, with 24 of them up | | 87 calls and 0.48 million triangles in the packing hall, 94 and 0.70 million on the slipway |
| Shaders that are still built during play | none | none, `npm run check` holds it |
| Memory over twelve new starts and then eleven minutes of play ¹ | does not grow | Meshes, textures and shaders stay the same in number. The JavaScript heap creeps: 19.8 MB after the third start, 20.5 MB after the twelfth, 21.2 MB at the end |
| Flash of a shot, for the guns that can shoot more than three times a second: how much of the worst 10 degrees of the view gets brighter by 0.1 and dark again ¹ | 25 % at most, the limit in WCAG 2.3.1 | 18 % at most, see [Flashes](#flashes) |

¹ From scripts that are not in the repository, run on the built game: one loads it over a line that the browser holds to 50 Mbit, one times each part's `step` and `frame` with 24 of the drowned up, one starts twelve runs and plays on and reads the heap after a collection each time, one takes five pictures in a row around a shot at 1440 × 900, for four guns in four places, marks each point that rises by 0.1 in relative luminance and falls by 0.1 again with its darker state under 0.8, and looks for the window of 341 × 256 points (what WCAG gives for 10 degrees) with the most of them, and one puts the player at one place after the other. Draw calls come from `npm run frames -- --software`.

## Flashes

The fast guns were far over the limit until the last night ([issue 231](https://github.com/marginsystems/drowned-shift/issues/231)). Now they light the room less and have a smaller flash. How much of the worst window goes up and down again around one shot, in percent, where 25 is the limit:

| Place | Netmender (smg) | Tallyman (sidearm) | Foghorn (lmg) | Breakwater (carbine) |
| --- | --- | --- | --- | --- |
| Cold store, next to the fish | 80 → 4 | 84 → 16 | 79 → under 17 * | 76 → under 14 * |
| Boiler house, next to a boiler | 74 → 15 | 69 → 18 | 54 → 11 | 74 → 17 |
| Packing hall | 45 → 5 | 57 → 9 | 40 → 6 | 43 → 5 |
| Slipway | 33 → 4 | 44 → 12 | 24 → under 9 * | 17 → under 11 * |

Before at 1440 × 900 and after at 720 × 450 with a window of half the size, one or two shots each, from the hip, on high. * Measured with a flash that was stronger than the one the game has now, not again after that.

## What was looked at

Pictures on high, most of them at 1440 × 900, taken over the evening and so not all at this commit: all four rooms, empty and with twenty of the drowned in them, every gun, the crane, tins, doors and boards, both special tides, being hit, dying, and all screens of the menu. The screens also at the size of a phone, with real touch events: it starts, both thumbs work, and every button is at least 44 pixels high.

## What nobody has tried

- **Frames a second on a real graphics card**, see above. The last number from one, 14.8 ms on an M2 at 2880 × 1800 on high, is from the grey boxes of the first evening, before there were rooms, and was not measured by the agent that wrote this page.
- A laptop with integrated graphics on low, which is the goal in [the design](DESIGN.md#performance).
- A gamepad and a phone in the hand. Both had made-up input only.
- Safari and Firefox.
- How much memory it takes on a graphics card.
- Whether the storm and the lamps that fail keep to the limit for flashes. Only shots were measured.
- **The sound.** It is made in the browser and its levels were measured, but no one has listened to it.
- A whole run by a person.

## What is still weak

- **Nobody can say yet that the game is safe for people with photosensitive epilepsy.** Single shots keep to the limit where they were measured, see [Flashes](#flashes). The storm, the lamps that fail, explosions and long bursts were not measured. The game warns of flashing lights while it loads and in the menu ([issue 233](https://github.com/marginsystems/drowned-shift/issues/233)), and has no setting for fewer of them.
- **The balance is only calculated.** A simulated decent player gets to tide 13 in the median of 40 runs. The pilot, when it may die (`npm run pilot -- --honest`), gets to tide 9 in the median of 16 in the real game, where the first sprinters come. Both are from an earlier commit, `855f64b`, and not from the table above ([the comparison](../tools/rules/README.md)). Nobody knows yet where a person ends.
- **With the uploaded motion the pilot dies earlier.** The rules are the same, only the motion of the drowned differs. Over the three runs above it took 12,467 damage with it and 5,686 with the free one, and needed 48 % more time. The agent that made the drowned looked into it with 64 runs, also at an earlier commit, `4952e1b`: about half of that is the pilot, which aims at a fixed height and shoots over heads that hang lower. About one tide of it looks real, and nobody knows why yet ([issue 210](https://github.com/marginsystems/drowned-shift/issues/210)).
- **The slipway with all 24 in it is the heaviest place**: 139 draw calls and 1.17 million triangles on high. If a picture comes late anywhere, look there first.
- There are six different drowned. When 24 are up, each of them is there about four times.
- **Loading is long on a slow processor**: twenty seconds and more in this container, most of it for shaders. The loading screen says what it is doing.
- On a phone held upright the menu asks to turn it. One can play upright as well, but then the first hints cover part of the health and of the counter.

## Where it came from

Every file that was not made here has a row in [ASSETS.md](../ASSETS.md) with its source and licence. A clone runs with free clips only. The game that Margin Systems uploads also has motion clips from a private repository, which may be used in a game but not passed on as files.
