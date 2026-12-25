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

There are two sets of motion for the drowned: the free one that is in a clone, and the one that Margin Systems uploads its game with. With both, all three seeds went through ten tides without an error, and nothing hung. Before the first run the pilot walks to places all over the map, and with both it reached all of them.

| Motion | Seed | Ten tides took | First blow that would have ended it | More such blows |
| --- | --- | --- | --- | --- |
| free | 1 | 22 min 5 s | none | 0 |
| free | 2 | 20 min 9 s | tide 9 | 8 |
| free | 3 | 21 min 6 s | tide 6 | 1 |
| uploaded | 1 | 24 min 25 s | tide 7 | 8 |
| uploaded | 2 | 23 min 26 s | tide 10 | 1 |
| uploaded | 3 | 25 min 47 s | tide 6 | 17 |

On 25 December 2026, at `1880a92`. The uploaded motion used to be much harder for the pilot, up to 33 min 48 s and 39 such blows, because it aimed at a fixed height and shot over heads that hang lower. Now it aims at the head where it is, and the drowned keep the same pace with both sets ([issue 210](https://github.com/marginsystems/drowned-shift/issues/210)). Damage over the three runs: 4,456 with the free one and 5,834 with the uploaded one. In the three runs before these, when the pilot could still shoot at a wall with one of them behind it, it was the other way round: 7,723 and 5,485. So three runs each are too few to say that one is harder.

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
| Flashes in any second, over a quarter of the worst 10 degrees of the view | 3 at most, the limit in WCAG 2.3.1 | Missed: up to 6 from the light of a gun next to the boiler, and up to 7 from the view and the gun that jump at each shot, see [Flashes](#flashes) |

¹ From scripts that are not in the repository, run on the built game: one loads it over a line that the browser holds to 50 Mbit, one times each part's `step` and `frame` with 24 of the drowned up, one starts twelve runs and plays on and reads the heap after a collection each time, and one puts the player at one place after the other. Draw calls come from `npm run frames -- --software`.

## Flashes

WCAG 2.3.1 allows three flashes in any second. A flash is a point that gets brighter by 0.1 and dark again, or the other way round, and it counts when a quarter of a window of 10 degrees does so. Saturated red has a stricter rule of its own. `npm run build && node tools/flashes.mjs` plays what flashes in the built game and counts both, in a quarter of an hour without a graphics card. All numbers are from 25 December 2026, on high at 256 × 160.

**The light** keeps to the limit at that size of the picture, and next to the boiler it does not in a larger one, see below. These are the flashes in the worst second, and with `--light`, so with the view held still and no gun in the picture, for the guns:

| | Packing hall | Cold store | Boiler house | Slipway |
| --- | --- | --- | --- | --- |
| Lightning | 2 | 0 | 0 | 2 |
| The current fails when a tide comes in | 0 | 1 | 0 | 0 |
| A lamp stutters | 0 | 2 | none did in four minutes | 0 |
| An explosion a few metres away | 1, and 1 of red | 1, and 1 of red | 1, and 1 of red | 1, and 1 of red |
| Sidearm, carbine and lmg, from the hip and aimed | 0 | 0 | 1 to 3, and 0 to 2 of red | 0 |
| Smg, from the hip and aimed | 0 | 0 | 2 and 3, and 1 of red | 0 |
| Pump gun, from the hip and aimed | 2 | 2 | 3, and 2 of red | 0 and 1 |

**Close to the boiler the light of the guns is still over it.** At 768 × 480, which is nearer to what a player sees, small patches of rust no longer run into the dark ones beside them: the carbine aimed has 6, and 5 of red, the lmg aimed 4 and 4 of red, and the sidearm 5 of red. The smg keeps to 3. The other rooms were not measured at that size.

**What moves is over it.** Each shot throws up the view and the gun in the hand, and their bright edges get light and dark as well. In the packing hall the sidearm has 6 that way, as fast as it goes, and the lmg 4, both from the view. Close to the boiler the gun in the hand does it even with the view held still: 5 for the lmg from the hip and 7 aimed, 5 for the carbine aimed, 4 for the sidearm. This came with the change of the guns on 25 December and is being put right ([issue 305](https://github.com/marginsystems/drowned-shift/issues/305)). Until then a lower camera shake in the settings helps in the packing hall.

**With the setting for fewer flashes** lightning is a glow, the current fades, no lamp stutters, and shots and explosions do not light the room: 0 for storm and current in the packing hall, the cold store and the slipway, and 1 for an explosion, over a third of the window and not over all of it. The light of the flare launcher and the glare on the gun do not follow it yet.

## What was looked at

Pictures on high, most of them at 1440 × 900, taken over the evening and so not all at this commit: all four rooms, empty and with twenty of the drowned in them, every gun, the crane, tins, doors and boards, both special tides, being hit, dying, and all screens of the menu. The screens also at the size of a phone, with real touch events: it starts, both thumbs work, and every button is at least 44 pixels high.

## What nobody has tried

- **Frames a second on a real graphics card**, see above. The last number from one, 14.8 ms on an M2 at 2880 × 1800 on high, is from the grey boxes of the first evening, before there were rooms, and was not measured by the agent that wrote this page.
- A laptop with integrated graphics on low, which is the goal in [the design](DESIGN.md#performance).
- A gamepad and a phone in the hand. Both had made-up input only.
- Safari and Firefox.
- How much memory it takes on a graphics card.
- How several things that flash add up: a burst under lightning, or two explosions in a second.
- **The sound.** It is made in the browser and its levels were measured, but no one has listened to it.
- A whole run by a person.

## What is still weak

- **Nobody can say that the game is safe for people with photosensitive epilepsy.** The guns are over the limit for flashes in two rooms because the picture jumps and, next to the boiler, because of their light, see [Flashes](#flashes), and what keeps to it was measured in a few places only. The game warns of flashing lights while it loads and in the menu ([issue 233](https://github.com/marginsystems/drowned-shift/issues/233)).
- **The balance is only calculated.** A simulated decent player gets to tide 13 in the median of 40 runs. The pilot, when it may die (`npm run pilot -- --honest`), gets to tide 9 in the median of 16 in the real game, where the first sprinters come. Both are from an earlier commit, `855f64b`, and not from the table above ([the comparison](../tools/rules/README.md)). Nobody knows yet where a person ends.
- **The slipway with all 24 in it is the heaviest place**: 139 draw calls and 1.17 million triangles on high. If a picture comes late anywhere, look there first.
- There are six different drowned. When 24 are up, each of them is there about four times.
- **Loading is long on a slow processor**: twenty seconds and more in this container, most of it for shaders. The loading screen says what it is doing.
- On a phone held upright the menu asks to turn it. One can play upright as well, but then the first hints cover part of the health and of the counter.

## Where it came from

Every file that was not made here has a row in [ASSETS.md](../ASSETS.md) with its source and licence. A clone runs with free clips only. The game that Margin Systems uploads also has motion clips from a private repository, which may be used in a game but not passed on as files.
