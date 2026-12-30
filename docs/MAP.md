# The map

Everything here comes from [src/world/layout.ts](../src/world/layout.ts). **Ids never change.** Places may still move by a few decimetres: read them from `ctx.world`, do not copy numbers.

Metres, Y up, floor at `y = 0`, the gantry at `y = 3.2`. North is `-Z`, the sea side. The building is 45.2 by 35.2 m. Walk around in it with `npm run dev` and `/dev/world.html` (WASD, mouse, 1 to 4 open the doors, T brings the tide, N shows the ways, G what is solid).

```text
        sea (north, -Z)
   p1        p2        p3             slip       w3
 +--[]--------[]--------[]--+--------|======|----[]--+
 | PACKING FLOOR            | sealegs|      | dock   |
 |  conveyor    scales      | pump   | slip |  boat  [] w1
 | lever  tables   tables   |        |      |        | lmg
 |        tables   tables   = dock-shutter           [] w2
 |            start         |     winch              |
 | crates      secondwind   | landing, stairs  crane |
 +-=freezer----smg----------+--#net-gate-------------+
 | COLD STORE    crane |iron- | gantry (upstairs)   carbine
 |  fish  fish  fish   |belly |======================|
[] c1  rows of racks   | coal | boiler   boiler tank |
 |                     = boiler-shutter       stairs |
 +----quickhands--[]---+----[]---------------[]------+
                  c2        b1               b2
```

## Zones

| Id | Label | Ceiling |
| --- | --- | --- |
| `packing` | Packing floor | 5.6 |
| `cold` | Cold store | 3.4 |
| `boiler` | Boiler house | 7.5, gantry at 3.2 |
| `slipway` | Slipway | 7.5, landing at 3.2 |

Each room has one thing that frightens, and one light that rules it. Keep it at one of each: a second light in a room, like the amber bulb of the cold store, is small or comes and goes, and marks a place. The slip alone is ruled from outside, by the storm, and its harbour lights mark the two sides of the ramp. The night is cold and the things are muted, so that all colour comes from the lamps.

| Zone | What one sees | The strongest light |
| --- | --- | --- |
| `packing` | the clothes of the shift on the hooks over the north-east table, and the shoal on the wall behind them, of which the last is no cod | warm work lamps low over the tables, against the shafts of the moon. While a tide runs, the red tide lamp over the dock shutter turns once in four seconds |
| `cold` | the rack by the shutter with no fish on it: the shift, sewn into canvas, one of them empty and one with an arm out. A single one far back among the fish is the hint | cold blue-green tubes, and one amber bulb at the shutter behind the rack |
| `slipway` | the net in the mouth of the slip, with somebody in it | the storm outside, a green and a red harbour light that swing over the slip, and the beam of the lighthouse, which comes by every twelve seconds |
| `boiler` | the bench opposite the fires, with eight pairs of boots before it, one place empty and nobody to wear them | the fires, deep orange, and the steam they light. Above it is black |

None of those that hang is in `ray` or `move`: they are over a table, inside a rack and above the boom, where nobody walks.

**The sea stood 1.4 m deep in here in 1961.** Every wall says so at the same height: mud below, a hem of salt where the water stopped, two fainter ones where it rested on its way out. It is in the shader ([src/world/shade.ts](../src/world/shade.ts)), so it needs no bake, and it leaves out what is round or hangs. The rest of that night is told by things too: tins that were packed and never shipped, open ones still on the belt, the wet trail from the slip to the dock shutter.

**The four tables of the packing hall are four steps of the work**, and it stopped in all of them at once: cutting (south-west), filling the tins (south-east), salting (north-west), closing and labels (north-east, under the clothes). What lies there was put down by somebody: a knife that stands in its board, gloves, tins that are full as far as the row was done, the foreman's book, a cup that fell over. [tools/world/shift.py](../tools/world/shift.py) says where. Nothing on a table is higher than 0.45 m or stands out over its edge into the way, but for a rag and a fish's tail. The clothes hang by a small cloth simulation ([cloth.py](../tools/world/cloth.py), [coats.py](../tools/world/coats.py)) that runs once, before the bake, and gives the same folds each time.

**What they left** is in [src/world/traces.ts](../src/world/traces.ts), as prints on the walls and the floor. The shift was in the cold store when the water came, and the freezer door opens from the other side: hands round it, the higher the fewer, and the last two under the ceiling. The empty canvas on the rack by the boiler shutter hangs open, and bare feet go from it through the shutter to the one place at the bench without boots, and not back. Over that place somebody counted in chalk and stopped in the middle of a bundle. At the windows of the packing floor hands in mud took hold from outside. No words, no numbers and no blood: keep it so. Nothing of it can be hit or heard. It is one mesh and one draw call, written once, and no file: the prints are worked out from numbers when the game starts. Each of them multiplies the wall behind it by a factor, so it has the light of its wall and needs none of its own.

The way round: packing, `freezer-door`, cold store, `boiler-shutter`, boiler house, up the east stairs, over the gantry, `net-gate`, landing, down the stairs, slipway, `dock-shutter`, packing.

## Doors

`position` is the middle of the opening on the floor, in the middle of the wall. `yaw` looks into the first zone. All start closed.

| Id | Joins | Cost | Opening w × h | Runs along |
| --- | --- | --- | --- | --- |
| `freezer-door` | packing, cold | 750 | 2.2 × 2.4 | X |
| `dock-shutter` | packing, slipway | 1000 | 2.8 × 2.8 | Z |
| `boiler-shutter` | cold, boiler | 1250 | 2.4 × 2.6 | Z |
| `net-gate` (upstairs) | boiler, slipway | 1500 | 1.8 × 2.3 | X |

Walls are 0.4 thick. A closed door is a 0.3 thick block in `ray`, `move` and `path` until `setDoor(id, true)`. `reset()` closes them all. `dock-shutter` is a roller gate with a motor ([src/stations/machine.ts](../src/stations/machine.ts)): the way is free 3.2 s after paying, when two metres are, and it stands still after 4.8 s. The others are free within 1.8 s.

## Windows

1.6 wide, sill 1.0, top 2.4. `position` is on the floor at the inner face of the wall, so boards go on that face. `outside` lies 7.9 m out on the sea bed (`y = -3.2`, under water even at low tide); the ground rises from there to the height of the floor inside, level for the last 1.6 m to the wall, so the drowned come up out of the sea and walk straight to the window. `inside` is 1.2 m into the room.

`window-packing-1`, `-2`, `-3` (north) · `window-cold-1` (west), `-2` (south) · `window-boiler-1`, `-2` (south) · `window-slipway-1`, `-2` (east), `-3` (north)

The hole is open for shots. In `move` it is shut both ways: whoever climbs through is moved by its own part, not by `world.move`.

**`slip`** is the last entry of `windows`, with `open: true` and `sill: 0`: never boarded. The ramp is 7 m wide and runs from the dock floor (`z = -5`) into the sea. `path(slip.outside, player)` works, so the drowned simply walk. A floating chain at `z = -11` stops the player on the way out and nobody on the way in.

High above them, and above the mouth of the slip, are **glazed windows** that never open: `ray` meets them as `'glass'`. They only let the moon in.

## Things to use

`position` is on the floor. For wall weapons it is at the face of the wall and the weapon hangs above it at about 1.5 m. For tins and crane spots it is the middle of the footprint. The world keeps that footprint free and solid for people, never for shots. Whatever stands there, stations draws.

| Id | What | Zone | Footprint w × d × h |
| --- | --- | --- | --- |
| `wall-lever`, `wall-pump`, `wall-machete` | wall weapon | packing | |
| `wall-cleaver` | Dock Cleaver, 300 scrip on the wall behind the start, opposite the cutting table | packing | |
| `wall-smg` | wall weapon | cold | |
| `wall-carbine` | wall weapon | boiler | |
| `wall-lmg`, `wall-saw` | wall weapon | slipway | |
| `tin-secondwind` | tin locker | packing | 0.95 × 0.55 × 1.95 |
| `tin-quickhands` | tin locker | cold | same |
| `tin-ironbelly` | tin locker | boiler, the nook behind the cold store | same |
| `tin-sealegs` | tin locker | slipway, the end of the west dock | same |
| `crane-dock` (first) | crane spot | slipway | 1.9 × 1.2 × 0.5 |
| `crane-cold` | crane spot | cold, only 3.4 m of height | same |
| `crane-boiler` | crane spot | boiler | same |

## How it behaves

- **Everything you can stand on is on a way.** Tables, crates, boilers and railings also block above themselves in `move`, so nobody reaches a place where the drowned cannot follow. There is no drop: the gantry has railings.
- **`move`** climbs steps up to 0.36 m, follows stairs and ramps without leaving the ground, and takes any speed without tunnelling. Gravity is yours: pass it in `delta`. A `delta.y` above 0 lets go of the floor. It returns one shared object: read it before the next call.
- **`ground`** is `'water'` where the sea stands over the floor.
- **`ray`** also meets the sea, as `'water'`. A shot passes under tables and between the bars of a railing.
- **`path`** gives `[]` when a shut door is in the way, and from `outside` of the ten boarded windows: that ground is not on the ways, the line from there to the window is straight and free. The ramp of `slip` is on the ways, down to its `outside`.
- **`setTide(0..1)`** moves the sea from `-1.2` to `-0.15`: at the height of a tide it stands 20 cm deep at the walls and most of the slip is under water.

## How it looks, and how to change it

`layout.ts` holds the shapes and the lamps. [tools/world/cannery.py](../tools/world/cannery.py) builds the finished walls, roofs and furniture around the same numbers, and [tools/world/build.py](../tools/world/build.py) lights them in Blender (Cycles) and writes `public/world/`. A test compares the two, so **after a change to `layout.ts` bake again**:

```bash
pip install bpy pillow numpy
node --experimental-strip-types tools/world/export-layout.mjs layout.json
# one folder for each scan in tools/world/surfaces.json, fetched with .claude/skills/threejs-photogrammetry/scripts/fetch_scan.py
# or, those of ambientCG, with tools/world/fetch_ambient.py
python tools/world/textures.py scans public/world
python tools/world/signs.py public/world   # also needs fonttools and brotli
python tools/world/build.py layout.json scans public/world --size 2048 --samples 96
python tools/world/opening.py layout.json scans public/world   # only for the two outside pictures of the opening, more than an hour
node tools/world/thin.mjs    # npm install --no-save meshoptimizer@0.22 first
node tools/world/rooms.mjs   # last, since it takes pictures of what the others made
```

- **What stands in the way has a box.** Between shin and eye nothing is drawn where no box of `layout.ts` stops anybody, but for what hangs close to a wall and the few old things a test names. Stains, coal dust and worn paths are in the colour of the floor (`worn` in `cannery.py`), so that blood and the marks of shots lie on them as on any floor.
- **Three sets of light.** `light-moon.webp` is the moon and the sky, `light-lamps.webp` is every lamp and fire. The game multiplies the second one by the power of each zone, so the light on the walls dips with its lamp. Small things carry the same three sets in their vertices. Both are stored as a cube root and without loss: a picture with loss put red and green patches on dark walls.
- **The third set is for the lamps that move** (`SIGNALS` in `layout.ts`, [src/world/signals.ts](../src/world/signals.ts)): the tide lamp, the two harbour lights and the lighthouse. `light-live.webp` and the probes hold how much of each reaches a place, bounced light included: red is the tide lamp in the packing hall and the red harbour light on the slip, green the green one, blue the lighthouse. The game multiplies them by where the lamp points at the moment (`wLive` in `shade.ts`). So they fall on everything that went through `ctx.world.light`, the gun and the drowned too, without a light of three.js. None of them flashes: they turn, swing or pass, and nothing goes from dark to full in less than a third of a second. With "fewer flashes" they glow and stand still.
- **What lies about** is made by [tools/world/litter.py](../tools/world/litter.py): nets, ropes, buckets, hooks, crates with labels, puddles, cables, papers, broken glass and more. What lies on the floor is lower than 20 cm and stops nobody. What stands there has a box in `layout.ts`. The bake writes where all of it is to `tools/world/things.json`, and a test holds that at every place on the ground floor at least five different things are within three metres. The ramp of the slip is left out: the sea takes everything along there.
- **The lockers with the tins and the salvage crane are in the bake, but not in the files.** `guests` in `build.py` puts plain boxes where `src/stations` will draw them, so that the floor and the wall are dark there. The sizes of the lockers are those of `ROW` and `BOX` in `src/stations`. Of the crane it is what stays in each of its three places: rail, hangers, curtains, casing, hatch and trestles, with the numbers of `place` in `src/stations/crane.ts`, and in `CRANES` what `place` finds out about each room. When any of those, `PERKS` or `CRATES` change, bake again. What hangs overhead lets a part of the light through: a piece of wall that turns almost black opens the eye in `src/fx` for the whole picture, and then every shot flashes more. So measure the flashes after a bake that makes something darker, too. The probes are baked without them, since they light the lockers and the crane themselves.
- **`ctx.world.light(root)`** gives your materials the light of the place they are in: probes every 0.8 m, one box for each zone, which look six ways. Call it once for each new object. It works on every `MeshStandardMaterial` and `MeshPhysicalMaterial`, skinned and instanced ones too. It also brings **the reflections of the room**, see the next point. Do not add lights of your own for the room, and do not set `envMap`: whoever went through `light` needs neither.
- **What shines shows the room it is in** ([src/world/rooms.ts](../src/world/rooms.ts)): wet floors, steel, glazed tiles, paint, tins, panes, and the guns, hands and drowned that went through `light`. There are 14 pictures all round, three in each zone, one in the nook of the boiler house and one out at sea; their places are `VIEWS` in `layout.ts`. They are taken of the finished map in this game's own renderer, twice, so that the second round has in it what the first one put on wet floors.
  - **Format.** Five octahedral squares for each place, 512 down to 32, each blurred for a rougher surface, side by side in `rooms-soft.webp`. There was a sharper one of 1024: nobody could see it at 1920 x 1080, and it took 56 MB. The pixels are the fourth root of the light, 1 is 48. On the graphics card it is one array texture with a layer for each place, 19 MB. These pictures are stored with loss, unlike the light maps. A wall is lit by the light maps; these are seen only in what shines, over its own colour, and we have found no patches in dark floors or steel.
  - **In the right place.** A look goes from the surface to a box, and from there to where the picture was taken. `VIEW_BOXES` are those boxes. The lid is at the height of the lamps and not of the ceiling, since the lamps are what one sees in a floor; for who stands before the boilers their fires are the wall. The two nearest places are blended. `test/world/rooms.test.ts` runs the text of the shader and holds that at nine of ten points of the floor and of the tables every lamp and window is less than 5 degrees from where it should be.
  - Materials that never went through `light` get `scene.environment`: a small, plain picture of the same room.
  - **After every bake** run `node tools/world/rooms.mjs`, about two minutes. A test fails while the pictures are older than the map.
- **No picture stays unpacked** ([src/world/card.ts](../src/world/card.ts)). One file after the other is unpacked, sent to the graphics card and closed. The packed file is kept for the day the card is lost. So nobody may set `needsUpdate` on one of these textures later: there is nothing left to send. All of them together take 260 MB on the card on high quality, half of it the colours of the surfaces. Slopes, roughness and metal are half as wide as the colour.
- **Shadows.** The building never casts one while the game runs, that is baked. Whatever moves should have `castShadow` and `receiveShadow`: the two lamps nearest to the player and the moon are live and take their own light out of the bake where something stands in it. Low quality has one live lamp and no live moon.
- A light **without** a shadow map (a muzzle flash, an explosion) shines on everything as usual.
- **What moves by itself** is in [src/world/life.ts](../src/world/life.ts): somebody in oilskins who goes past outside the window one looks at, about once a minute; drops that fall where the rings in the puddles begin; chains that swing in the gusts; and the line of weed each tide leaves on the slip. It is picture only: nothing in it can be hit, heard or walked into. The water between tides rests up to 17 cm higher as the night goes on, always below the ground at the boom, and the collider does not know of it. At most 4 draw calls and 6,000 triangles, which `test/world/life.test.ts` holds.
- **The floor is a mirror** on high quality ([src/world/mirror.ts](../src/world/mirror.ts)). At the start of each picture what stands above height 0 is drawn once more from below, at the resolution of the camera, and the wet floor shows it: sharp in a puddle, soft where it is only damp. In it are the building, the sea, the stations and the drowned. It leaves out what is called otherwise in the scene, and single meshes of more than 5,000 triangles that are not the building. Its target has the samples, the type and the depth of the one the picture itself goes into, and it is in the picture behind the loading screen that sends all there is, with every room open: on Metal the first look at a wet floor would build every material anew otherwise. The ramp of the slip and the gantry have no mirror.
- **The light in the air knows the planks** ([src/world/air.ts](../src/world/air.ts)). At the five low windows the moon looks into (the three of the packing floor, `window-cold-1`, `window-slipway-3`) it comes in between the planks that `ctx.rules.boards` has, and whoever stands outside takes his part of it away. Each plank more makes the whole darker, and what is left in the gaps brighter. The order in which the planks go on is written there a second time, after `src/stations/boards.ts`: change both. The high panes are glass and have none.
- **Water runs down the walls** in some places ([src/world/shade.ts](../src/world/shade.ts)): not in the cold store, where it is ice, and not from the boilers on (z 5.5 to 8.5 is where it ends), so that nothing glitters behind the drowned in the light of the fires.
- **Every stroke of lightning is told** with `'lightning'`, once, when it is drawn first: from `step()` in a run and from `frame()` in the opening shot. The thunder follows it. A new kind of stroke in [src/world/lamps.ts](../src/world/lamps.ts) has to tell of itself as well.
- **The house gets worse with every tide** ([src/world/age.ts](../src/world/age.ts)). One number, 0 at the first tide and 1 from the tenth on, moves in the ten seconds after `tide:start`, never goes back in a run, and is 0 after `reset()`. From it come: puddles that run into each other and walls that soak up water at the foot; more water down the walls and silt on the slip; clouds that take a good quarter of the light of the sky; six strings of water through the roof, from tide 3 on ([src/world/leaks.ts](../src/world/leaks.ts)); lamps that lose a third of their light and turn red, stutter more and leave more of it to the lightning, but not the fires of the boiler house; and more hands round the windows of all four rooms and boots that lead away from them. Nothing of it is solid or in the way, and it costs one draw call. Whoever measures light or flashes should do it at tide 10 too: emit `tide:start` with it and let 10 s go by.
- **Whoever stands on the floor darkens it** ([src/world/feet.ts](../src/world/feet.ts)): one draw call for all of the drowned, from `ctx.zombies.list`, on both qualities. The baked light knows nothing of them, so without it they hang above the ground. Under one who falls it goes over from the shape of one who stands to that of one who lies within half a second of the game.
- **Whoever comes in from the sea leaves wet marks** ([src/world/wet.ts](../src/world/wet.ts)): a sole for each `zombie:step` on a floor, a smear every 0.42 m for one who crawls. The first 16 are fully wet, after 30 the feet are dry, and the sea on the slip makes them wet again. A mark dries from its edge in 20 to 40 s. It is a film of water: seen from above it darkens the floor, along the floor it mirrors what the puddles mirror, and its raised edge glints in the light that the room has there. That edge is what one reads on the dark tiles of the packing hall and in the cold store, and it stays under a tenth of full brightness, wide and dull and not thin and bright. From a tenth on, every edge counts as a flash when the view jumps with a shot, and there can be a hundred of them in the picture. One draw call, a ring of 720 marks, nothing on gratings.
- **Only what can be seen is drawn** ([src/world/sight.ts](../src/world/sight.ts)). A room is in the picture only if one can look into it from here, through doorways and out of windows, and then no more of it than the opening shows. This happens twice for each picture, once for the mirror and once for the eye. A new opening in a wall has to be in `layout.ts`, or what is behind it stays black.
- **Each room is there three times**: whole, thinned for far away and thinned for the puddles (`rooms-thin.bin`, by [tools/world/thin.mjs](../tools/world/thin.mjs)). The thinned ones are only lists of triangles over the corners that the room has, so they have its light and its pictures. All lists of a room stand one after another in one buffer, each once in order along x and once along z, and a picture draws a piece of one of them. A room whose nearest opening is more than 8 m away is drawn from the first (99 of 100 places moved by 13 mm at most, none by 2 cm), and the mirror takes the second (half of all places moved by less than 1 cm, and thin rods, cords and papers are gone). What glows is whole in both, since a lamp is the first thing one sees in a puddle. The heaviest view with all doors open, without the drowned, went from 1,055,000 triangles to 602,000, and the mirror in it from 466,000 to 115,000.
  - **After every bake** run `node tools/world/thin.mjs` too, two seconds. A test fails while the lists are older than the building.
- **A door that opens or shuts has only those coloured lamps look anew that can see it** ([src/world/glow.ts](../src/world/glow.ts)). Each of them has six squares with the distances to what stands around it. Old are those of a lamp whose reach touches the opening, and of its six the ones that have it in view: 9 at most, for the dock shutter, and none for the boiler shutter. The leaf is in them only while the door is shut, so they are old when it leaves that place and when it is back. One is drawn with each frame, and it draws no more than what that side sees within the reach of its lamp. Measured on high: 213,763 triangles in the heaviest square, and 1.66 million for all squares of the dock shutter. It was the whole building for all 42 of them, 17 million.
- **The camera may leave the player's eyes** and cut to any place, inside and outside ([src/world/eye.ts](../src/world/eye.ts)). Everything goes by `ctx.camera` as it stands when the picture is drawn. If it is more than 2 m from where it was in the picture before, or more than 0.7 m and in another room, the fog, the live lamps, their shadows and the reflections of the new place are there at once; for somebody who walks they fade as before. From outside one sees a room only through its windows and the mouth of the slip.
- **Seen from outside**, in a shot from the sea, the cannery has its roofs, gables, stacks and gutters. They are the mesh `above`, which is in the picture only for an eye outside the building: nobody inside can see any of it, and a test holds that. The wreck and the shore are in `outside`, because one sees them through the windows. [src/world/night.ts](../src/world/night.ts) adds light behind the boards and panes, what of it falls on the wall and the ground, and the smoke: two draw calls, and none for an eye inside.
- **`world.shots`** are three ways for the camera at the start of a run, in this order: `sea`, over the water towards the building; `windows`, along the lit windows of the packing floor; `floor`, from before the coats back under the hooks to the player's eyes at `world.start`, with the same look, so that nothing jumps at the end. Played in 2, 1.5 and 1.5 s they keep to three flashes a second, with lightning at any moment of them. They are `SHOTS` in `layout.ts`. Half a metre round each of them is free, chains and lamps too, and a test holds that. Whatever is new on the packing floor has to keep out of the third. During `sea` one stroke of lightning shows the building ([src/world/lamps.ts](../src/world/lamps.ts), `FIRST_STROKE`): it starts 4.4 s before the run and is over 1.2 s later. Whoever moves it, or changes the times of the ways, runs `node tools/flashes.mjs --only opening`.
- **`sea` and `windows` are painted** by [tools/world/opening.py](../tools/world/opening.py), with stones, lamps, mist and wet walls that no game could draw, and shown by [src/world/plates.ts](../src/world/plates.ts). Each is two pictures with holes (`open-*-near.webp` and `-far.webp`), a net that says how far away each point is (`-net.webp`), and the same place in a stroke of lightning (`-stroke.webp`). So the camera can go a little way in front of them, less than three metres in `sea` and one in `windows`. The sky, the sea with its mirror image, the rain, the smoke and the lightning are live. They leave the graphics card when the run has begun. **After a change to these two ways, or to the outside of the building, paint again**: `python tools/world/opening.py layout.json scans public/world`. That takes more than an hour on eight cores; `--look out/sea.jpg@sea:0.5` paints one small picture to judge by. A test compares the ways.
- **The swell in the opening** runs across a 40 cm grid under both camera paths. [coast.ts](../src/world/coast.ts) gives the water, the buoy and its reflection the same wave heights and slopes. Foam gathers where the sea meets the ledges, jetty piles and slip walls. If those move in `opening.py` or `cannery.py`, move the contact points in `coast.ts` too. Keep the buoy alone in the rightmost fifth of `open-sea-near.webp` so the depth mesh there can rock as one piece. The water during play uses [sea.ts](../src/world/sea.ts) and follows the tide.
- Pictures from fixed places, drawn by the game, with what each costs: `node tools/world/shots.mjs shots --quality high`.
