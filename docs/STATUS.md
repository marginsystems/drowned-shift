# Where the game stands

Measured on 25 December 2026 at commit `9db8c00`, by the agent that wrote this page, unless a line names another commit or somebody else. The runs, tables and pictures below were made in a container that draws in software, so they do not say how fast the game is on a graphics card. The one number from a real card is an old one, and is under "What nobody has tried".

**Nobody has measured the finished rooms on a real graphics card yet.** If you have one, this is the most useful thing you can do for the game:

```sh
npm run build && npm run frames
```

It opens a window, takes a few minutes and prints two tables. Put them here, with the name of the card.

## What was played

`npm run check:game` opens the built game in a browser and plays it: start, walk, shoot, clear tide 1, buy a gun from the wall, open a door, take a tin, use the crane, die, start again. It also takes the graphics away and gives them back, plays the same seed twice, and runs the game in a sandboxed frame. All 33 steps pass. CI does the same for every pull request.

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
| From the click on the link to the menu, on a line held to 50 Mbit ¹ | 15 s | Missed here: 37 to 40 s in three runs on 25 December 2026. Without drawing 14.0 to 14.6 s. It depends on the container: a version that took 23 to 27 s in the morning took 37 and 38 s later that day. The shaders are built on the processor here, which a graphics card does not do. Not measured on one |
| Work of the game itself with 24 of them up, without drawing ¹ | | 1.2 to 1.5 ms for a step, nearly all of it for the drowned, and 0.9 to 1.1 ms for a frame, both for all parts together |
| Draw calls and triangles on low, with 24 of them up | | 87 calls and 0.48 million triangles in the packing hall, 94 and 0.70 million on the slipway |
| The heaviest frame on high, with 24 of them up and every door open: triangles in all passes, in the largest piece, and pictures on the graphics card | 0.9 million, 160,000 and 750 MB at most (plus 250,000 after a door opens), `npm run check:game` holds it (`tools/limits.ts`) | 0.79 million, 151,000 and 715 MB on 31 December 2026 (up from 668 MB on 27 December 2026 after the opening shots and new weapons landed on `main`), and up to 213,000 triangles more in each of the 42 frames after a door has opened, when the coloured lamps look anew at how far their light goes. The first public version had 2.08 million, 260,000 and 1,346 MB |
| Shaders that are still built during play | none | none, `npm run check:game` holds it |
| Memory over twelve new starts and then eleven minutes of play ¹ | does not grow | Meshes, textures and shaders stay the same in number. The JavaScript heap creeps: 19.8 MB after the third start, 20.5 MB after the twelfth, 21.2 MB at the end |
| Flashes in any second, over a quarter of the worst 10 degrees of the view | 3 at most, the limit in WCAG 2.3.1 | The light: 3 at most. In normal play the view and the gun jump with every shot, and their edges go over it, on purpose: see [Flashes](#flashes) |

¹ From scripts that are not in the repository, run on the built game: one loads it over a line that the browser holds to 50 Mbit, one times each part's `step` and `frame` with 24 of the drowned up, one starts twelve runs and plays on and reads the heap after a collection each time, and one puts the player at one place after the other. Draw calls come from `npm run frames -- --software`.

## Flashes

**Since 26 December 2026 there are two ways to play.** The numbers further down are older.

- **Normal play** has the full recoil. The view and the gun jump with every shot, and the edges that jump with them are over the limit below. Only light is held to it: measure with `--light`. A burst keeps one small light on beside the gun. It goes on from dark twice a second at most, but it flutters: with each shot it is back in full after it has sunk by 13 %. That is a flash only on what is nearly white, and those points are counted. With them and the flame, the most that flashes more than three times a second is 22 % of a window, next to the boiler. The game warns of flashing lights when it starts.
Only the guns that somebody can see have fine maps on the graphics card (`pictures.ts`): the one in the hands 2048², the one in the other slot 1024², those on the boards and in the crane by how near one is, the rest 256². Guns, arms and knife take at most 170 MB there, and 24 MB more with a gun that the new arms do not hold yet. For the moment of a swap the gun that goes down is whole as well, 48 MB more. Before, it was 608 MB, and nearly as much again in main memory.

- **With "Fewer flashes"** everything counts, edges that jump as well, and nothing may be over the limit anywhere: measure with `--fewer --size 768x480`, where small patches count for more than at 512 × 320. So a shot moves neither the gun, nor a part of it, nor the view there, for all eight guns, plain or overhauled (`kick` in `src/weapons/rig.ts`, `shoot` in `src/weapons/index.ts`, `stroke` in `src/weapons/moves.ts`). How much a gun may jump depends on what is behind it, and nobody measures every room. What answers the shot is its sound, the small flash at the muzzle, the smoke, the case and, on a gamepad, the rumble. Shots light neither the room nor the gun, except for the flare, which burns at 0.4 of its light and does not flicker. While a flare flies or burns, the gun also stays pulled in or not, as it was (`tuck` in `rig.ts`): one that burst on the railing of the slipway pushed the player past the post, and the gun swung across the fire into the sights. No gun has a gloss, and every gun goes down out of the picture for its reload. Measured on 27 December 2026 at 768 × 480, share of a window with more than three flashes in a second: at the railing of the slipway the Gullscare with three overhauls 1 % (before: 41 %) and the Longshoreman 4 % (before: 25 %), and the Longshoreman at the boiler 0 % (before: 22 %). The other guns and places: see the pull request of the release.

WCAG 2.3.1 allows three flashes in any second. A flash is a point that gets brighter by 0.1 and dark again, or the other way round, and it counts when a quarter of a window of 10 degrees does so. Saturated red has a stricter rule of its own. `npm run build && node tools/flashes.ts` plays what flashes in the built game and counts both, in a quarter of an hour without a graphics card. All numbers are from 25 December 2026, on high, and at 256 × 160 where nothing else is said.

**The light** keeps to the limit. These are the flashes in the worst second. The rows for explosions and guns were measured in all four rooms at 768 × 480 and with `--light`, so with the view held still and no gun in the picture. Lightning, the current and the lamps were measured at 256 × 160. Next to the boiler the guns were at up to 6 for a few hours on 25 December, after that room had become darker: the same light counts for more where it is dark ([issue 329](https://github.com/marginsystems/drowned-shift/issues/329)). So this has to be measured again whenever a room gets darker.

| | Packing hall | Cold store | Boiler house | Slipway |
| --- | --- | --- | --- | --- |
| Lightning | 2 | 0 | 0 | 2 |
| The current fails when a tide comes in | 0 | 1 | 0 | 0 |
| A lamp stutters | 0 | 2 | none did in four minutes | 0 |
| An explosion a few metres away | 1, and 1 of red | 1, and 1 of red | 2, and 2 of red | 1, and 1 of red |
| Sidearm, carbine and lmg, from the hip and aimed | 0 | 0 | 1 and 2 | 0 and 1 |
| Smg, from the hip and aimed | 0 | 0 | 2 | 0 and 1 |
| Pump gun, from the hip and aimed | 2 | 2 | 3, and 2 of red | 0 and 1 |

**What moves was over it next to the boiler** on 25 December, with less recoil than normal play has now. Each shot throws up the view and the gun in the hand, and their bright edges get light and dark as well. Since the kick got steadier ([issue 304](https://github.com/marginsystems/drowned-shift/issues/304)) all five guns are within the limit in the other places at 256 × 160, from the hip and aimed. Close to the boiler the lmg and the carbine have 4 there when aimed, each over 26 % of the window where 25 % is the limit. At 768 × 480, where small patches of rust do not run into the dark ones beside them, the lmg has 5 from the hip and 4 aimed, the sidearm 4 from the hip and the carbine 4 aimed, each over 26 to 28 %. The sidearm aimed has 3 and the smg aimed 2 ([issue 305](https://github.com/marginsystems/drowned-shift/issues/305)). The other places were not measured with the kick at that size.

**With the setting for fewer flashes** lightning is a glow, the current fades, no lamp stutters, and shots and explosions do not light the room: 0 for storm and current in the packing hall, the cold store and the slipway, and 1 for an explosion, over a third of the window and not over all of it. A flare burns quietly, and there is no glare on the gun.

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

- **Nobody can say that the game is safe for people with photosensitive epilepsy.** In normal play the picture jumps with every shot and is over the limit for flashes, see [Flashes](#flashes). What keeps to it was measured in some places only. The game warns of flashing lights while it loads and in the menu ([issue 233](https://github.com/marginsystems/drowned-shift/issues/233)).
- **The balance is only calculated.** A simulated decent player gets to tide 13 in the median of 40 runs. The pilot, when it may die (`npm run pilot -- --honest`), gets to tide 9 in the median of 16 in the real game, where the first sprinters come. Both are from an earlier commit, `855f64b`, and not from the table above ([the comparison](../tools/rules/README.md)). Nobody knows yet where a person ends.
- **The slipway with all 24 in it is the heaviest place**: 139 draw calls and 1.17 million triangles on high. If a picture comes late anywhere, look there first.
- There are six different drowned. When 24 are up, each of them is there about four times.
- **Loading is long on a slow processor**: 37 to 40 seconds in this container, most of it for shaders. The loading screen says what it is doing.
- On a phone held upright the menu asks to turn it. One can play upright as well, but then the first hints cover part of the health and of the counter.

## Where it came from

Every file that was not made here has a row in [ASSETS.md](../ASSETS.md) with its source and licence. A clone runs with free clips only. The game that Margin Systems uploads also has motion clips from a private repository, which may be used in a game but not passed on as files.
