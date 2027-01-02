# Notes on the world

What the code of `src/world/`, `test/world/` and the TypeScript tools in `tools/world/` cannot say by itself: reasons, units, traps and measured numbers. The Python scripts that build and bake the map are in [world-build.md](world-build.md).

Lengths are metres, times are seconds and angles are radians unless a line says otherwise. Y is up, -Z is the sea side (north) and +X is east. The floor of the building is y 0.

Many numbers here exist because of flashing light: more than three flashes in one second are a danger to people with photosensitive epilepsy (WCAG 2.3.1). Whoever changes a light runs `node tools/flashes.ts` afterwards, see [tools.md](tools.md).

## age.ts

How long the night has been. The sea goes and comes, but what it does to the house stays: each tide leaves it wetter, darker and more broken than the one before.

- `Age.now` is 0 before the first tide and 1 from the tenth on. It never goes back in a run.
- `ageOf` is what a tide is to the first. A trace or a leak that comes with a tide comes at this.
- `TAKES` is the seconds the house takes from one age to the next. It happens while the current fails and everybody looks at the windows.

## air.ts

Moonlight and lamp light that shows in the damp, and mist that lies on the floor and thickens with the tide.

- **`cones`.** The cones under the lamps, in one mesh. A side seen flat on is bright and one seen along its edge is not, which makes the whole look round and soft. `tube` goes from one ring of points to another.
- `CLEAR` is how far into the room the light in the air begins: from the inner face of the wall at a low window, from the middle of the wall at a high one. The wall ends 0.2 m from its middle, and the planks on a window lie on it.
- `AIR_DEPTH`: the nearest 6 % of the depth is reserved for the hands and held tools by `src/weapons/screen.ts`. A little room is left for depth rounding.
- `SLOTS`: planks go on from the edges to the middle. The order is `SLOT` in `src/stations/boards.ts`, which this part may not read. Each covers `COVERS` of its sixth of the window.
- **`inGaps`.** How strong the light in the gaps is, for each part of them. An eye gets used to the dark: the fewer gaps, the more it sees in each. But every plank takes light away from the whole. In each gap it is 3.2 with no plank and 10 with six. For the window as a whole that comes to 3.2 and 1.8, and in between it goes straight from one to the other.
- **`shafts`.** Moonlight through each window the moon looks into: a slanted box from the opening down to the floor. What is added is the length of the look through it, so it has no edges. At the low windows it comes in between the planks, and whoever stands outside takes a part of it away.
  - The box begins before the planks, so that there is lit air on their near side as well.
  - A low window is measured on the inner face of the wall, where the planks hang. The light has come down through the wall by then, and the lintel keeps the uppermost part dark.
  - The lighthouse comes in through the mouth of the slip and the high windows beside it, flatter than the moon.
  - `gaps` has for each shaft how much of it the lintel keeps dark (0: no low window), how many planks there are, where somebody stands in the light, and how much of it that body takes.
  - In `frame`, the nearer somebody is to the window, the more of the light is behind them. Two metres away they are too low to be in it.
  - Only the far faces of the box are drawn, so a shaft is there even when its near side is behind the eye. For the windows on the other wall the slanted box is turned inside out, so there x runs the other way.
  - `lit` is how much light there is between the lower edge of the window and a height. Between two heights it is the difference: exact, and so without noise or steps.
  - The shader adds up the whole length at once, so it counts only where the far side of the box can be seen. A wall or a body halfway along the look hides all of it, even when the eye stands inside.
  - `thin`: the dust gets thin towards the sides, or a shaft would end in a line. It is the mean of 1.25 (1 - x⁴) along the look, across and up. With the 1.25 a shaft holds as much dust as an even one. A look from side to side keeps its brightness, one along the middle gets up to 1.56 times as much.
- **`mist`.** Soft puffs that always face the eye, lit by the probes. Each keeps to its own bit of floor. Behind each window hangs a bright bank of it, so that whoever comes up to the boards stands out black against it. Where the boilers leak, steam goes up one puff after the other, lit by the fires. Its rows hold 10 plus how dense it is, how high it goes and how wide it gets.
  - For an eye outside, the banks are only blobs before the windows, so they are not drawn.
  - A puff is gone where it touches the floor, or the floor would cut it off in a line.
- **`frost`.** Frost hangs in the air of the cold store and sinks: specks that catch the light and let go of it again, each slowly. They fill a box of 9 m round the eye that goes on for ever: whoever walks through them does not take them along.

## card.ts

Pictures that live on the graphics card and nowhere else. A picture is a megabyte as a file and up to eighty when it is unpacked, so one after the other is unpacked, sent and thrown away. The packed file stays: when the card was lost, `fill()` does the same once more.

- **`line`.** One job at a time, in the order they came. A file that fails does not hold up the next one.
- `Card` is the part of a renderer that sends.
- **`picture`.** One picture for one texture. `like` says what kind of texture it is, before it is sent. `width` is how wide it is on the card, when that is not as wide as the file. It is turned over while it is unpacked, because WebGL leaves an `ImageBitmap` as it is.
- `mine` and `turn`: when the graphics card goes a second time, a newer round is at it and the older one stops.
- **`layers`.** Cuts the three atlases of a set into two array textures: colour with occlusion, and slope with roughness and metal. `fine` is how wide a layer of the second one is. Each texture gets its room on the card at once and its layers one by one. The first row of a texture is the bottom one. The slopes across lie under those along.
- **`send`.** Every layer goes through the same few bytes. three.js takes the bytes of a texture that the card has never seen straight from memory. So each layer gets a new texture around the same bytes, and that one never gets a place on the card. A later three.js might give it one: for that case it is disposed of.

## coast.ts

Live water under the two outside shots. The shore is fixed, so where a wave can break is worked out only once.

- `feet` holds the feet of the old jetty in `tools/world/building/outside.py` and the pier and the outlying ledges in `tools/world/opening.py`: metres in the water, from their centres.
- **`offshore`.** Distance to where the surf breaks. It leaves a clear channel between the arms of the slipway.
- **`coast`.** One indexed surface. The waves are on a 40 cm grid around the cameras, and the last row is stretched out to the horizon. The height comes from the waves, so the unused y holds the distance to the shore.
- `SWELL` has the wave number in radians per metre. Deep water dispersion gives the longer swells a head start on the chop. The same lift and normal move the buoy in the direct view and in the mirror.

## collide.ts

What stops people and shots. There are two static meshes, each with a bounding volume tree: one for shots, as drawn, and one for people. In the second one furniture and railings also block above themselves, so that everything a person can stand on is a floor of `layout.ts`.

- `STEP_UP` is what a foot climbs without a jump. Lower things never stop anybody.
- **`triangles`.** The triangles of one solid, wound so that they face out.
- **`lifted`.** A tall solid goes up to the roof, so that nobody lands on it from the gantry either. Where a deck runs above, it only goes to head height.
- **`outsideTriangles`.** The rock around the building, as a coarse grid with a hole where the building stands.
- **`ray`.** For a shut door the normal is that of the side the ray came in by. The sea is flat and moves up and down, so it is not in the mesh.
- `result` is one object for all calls: read it before the next `move`.
- **`shove`.** Moves the capsule out along `way`: sideways for walls, straight down for a ceiling.
- **`shoveDoors`.** When the middle of the body is inside the door, it goes out by the nearer face.
- **`overlap`.** How far a standing capsule would be inside something, 0 when there is room.
- **`move`.** In a corner too tight for the body it stays where there was room. The chain across the slip lets the drowned in, but nobody out.
- **`isSea`.** Is there sea, and not floor, at this place.

## eye.ts

Where the eye is, and the air it looks through. Whoever walks into a room gets used to its air. A camera that jumps to another place, at the end of a tide or at the start of a run, has to find it there at once.

- `density` is without what fx lays on top.
- **`jumped`.** Whether the camera has jumped since `place()` was last called: more than 2 m, or more than 0.7 m and into another room. Nobody walks as far from one picture to the next, not even through a door. It knows rooms and no walls: a short move behind a wall of the same room is no jump.
- **`place`.** `cut`: nothing fades. `drawing`: a picture is on its way, and fx has lent the fog for it. What a fog tide adds to it stays.

## marks.ts

The quads that lie on the floor, for `feet.ts` and `wet.ts`: one instanced square with two attributes for each mark, `place` and `form`, of four numbers each. What the numbers of `form` mean is each user's own. They are written one mark at a time.

## feet.ts

The dark under whoever stands on the floor. The live lamps throw a shadow, but the light that comes from all sides is baked and knows nothing of the body. Without this a body hangs a hand above the ground, and on low quality, where one lamp at most throws shadows, it always does.

- `SLOTS`: a tide has 90 of them at most and ends with the last, so no two that are there together share a slot. `MOST`: there are 40 bodies in all, 24 of them up at most (`src/zombies/tuning.ts`), so nobody goes without.
- `FALL` is the seconds from standing to lying.
- `place` is where, and how dark. `form` is the way the body looks, how long and how wide the mark is from edge to edge, and how much the floor falls towards the sea. The edge is soft: 0.7 of the length is at least half as dark as the middle.
- The blending multiplies what is there by this.

## glow.ts

Coloured lamps: the red lamp of the tide, the amber bulb in the cold, the fires, the harbour lights. What they do to the building is baked, and those that turn or swing are a set of their own (`shade.ts`). Here they light what moves, the gun, the hands and the drowned, with an edge, a highlight and a shadow.

What stands between a lamp and a point comes from a picture of distances all round the lamp, six squares in a row of one sheet. It is drawn when the map is there. Those that can see a door are drawn again when it has opened or shut, a square with each picture, so a lamp costs no shadow map while the game runs.

- `GLOWS` is how many there can be. The shader looks at each of them for each point, and most are too far away after one line.
- `SIDE` is the points along the side of a square. `NEAR` is how near to a lamp something can stand and still count: less than that is its own cage.
- `SWING` is how far from the place its squares were drawn from a lamp may be: a lantern swings.
- `gFree(i, v)` is how much of lamp i gets to a point that is v away from it, past the building: 0 to 1, soft over about two points of the sheet. `gFrom` is the one place the squares of a lamp were drawn from.
- `gShine(i, p, to)` is the light of lamp i at p, without what stands between. It ends softly at its reach and at the sides of its beam. `to` is the way to the lamp.
- `glowLights` goes behind the live lights of three.js, for what moves. What the room throws back of these lamps is in the probes.
- **`Glowing`.** `frame` hands the lamps to the shaders, before each picture. `draw` draws up to n squares that are old. `show` puts up what this camera can see from its lamp and gives back what takes it away again. Its far plane is where the light ends, all round. `renew`: something has moved in this box, or anywhere, so every square that can have it in it is old. It says how many are old now. `dispose` releases the shadow sheet render target and depth shader.
- **`turn`** looks from lamp i to its side k. Beyond its reach a lamp gives no light, so nobody asks what stands there.

## glows.ts

Which coloured lamps there are, and what each of them does to what moves and to the air: one strong colour in every room, against a cold night. Where the moving ones stand, how strong they are and where they point is said once, in `layout.ts` and `signals.ts`. The bake and this list both read it there.

- `frame` lets them turn, swing and flicker. It runs before each picture, after the signals.
- `lamp` takes its strength in watts, like the lamps of the bake.
- `CALM` is what is left of a lamp with the setting `fewerFlashes`: its strength, and how far its colour goes towards grey. A gun that jumps in strong light is a flash as well, and in saturated red even more so. Whoever changes a lamp measures with `node tools/flashes.ts --fewer --at shutter,quay`. The building has its own values, in `signals.ts`.
- **`createGlowList`.** `power` is that of the lamps of each zone. `shared` is what `signals.ts` keeps up to date.
- The reach of a lamp is also how far the air takes its colour. Further than this, the red would lie over the shafts of the moon and the amber over the cold.
- The tide lamp has a beam that turns and a glow to all sides, as `wLive` in `shade.ts` has it. The lanterns hang under a cap, so they shine down. `at` of a lantern is its flame when it hangs still: the nail is `LANTERN` above it. When it swings, its light goes with the flame.
- The amber bulb and the fires stand still, and the probes have all of their light. What comes here on top is the edge and the highlight.

## index.ts

`layout.ts` says where everything is. This file puts it together behind the contract.

- `waiting` holds what asked for light before there was any. After the look is there, each of them is lit once more, for what has been hung on it since.
- The ways take half a second and need no file, so they are worked out while the files of all parts are on their way.
- A whole tide comes in or runs out in 14 s.

## lamps.ts

Lamps that flicker, and the few of them that are live. Everything on the wall is baked. `shade.ts` says what a live lamp still does.

- **`Lamps`.** `flash` is 0 to 1, lightning over the sea. `sky` is the same with the clouds, which close in the course of the night: under 0 the sky gives less than at the start. The light of the sky is 1 + 5 times this. `cut` of `frame`: the eye has jumped to another place, so nothing fades and every shadow map is new. `renew` has every shadow map drawn anew with the next picture.
- `dice` is a number that belongs to a moment, the same in every replay.
- Everything here that goes bright and dark fills the view. So each of these does it twice in a second at most, and they keep out of each other's way, see `step`. With `calm`, for the setting `fewerFlashes`, they swell and fade instead.
- **`lightning`.** 0 to 1: a flash, and an echo that rolls away.
- **`current`.** 0 to 1, the current when a tide comes in: it fails, catches once, fails again and comes back.
- **`stutter`.** A lamp with a loose wire, for one slot of `STUTTER` seconds: it drops out twice. `seed` says when.
- `FIRST_STROKE`: while the opening shot plays, `ctx.now` is below 0 and nobody takes a step. One stroke of lightning then shows the cannery over the water, this many seconds before the run. That is in the first way of the camera, and over before the camera is at the windows. `node tools/flashes.ts --only opening` measures it.
- `TIRED` is what an old night leaves of the light of a lamp, by red, green and blue: a filament that gets too little current is weak and red.
- `CLOUDS` is what the clouds take from the light of the sky by then, a good quarter of it. Without them the eye, which opens in the dark, makes the slip brighter with every tide. With the kick of an aimed gun its dark skids then flash more than three times a second.
- **`createLamps`.** `power` is the light of each zone by red, green and blue, 1 as it was baked. `age` is how long the night has been.
- `grade`: low quality has one live lamp and no live moon. What they would add there comes from the probes.
- `told` is the last stroke that was sent on the bus. A stroke is told as soon as it is drawn, once for each stretch of nine seconds, which has one at most. The opening shot is the stretch before 0.
- **`step`.** Lightning comes twice a minute at slack water, oftener at high tide and late in the night, and not while the current fails. No lamp stutters around a flash or while the current fails. Otherwise one stutters now and then, oftener when the tide is in. Fire does not need current.
- **`frame`.** One shadow map is drawn per frame, in turns: nobody sees a shadow that is a sixtieth of a second late. The lamps nearest to the eye are the live ones. How strong a lamp is goes into the intensity, and how red it is into the colour. The shadow map of the moon walks with the player in whole texels, so that edges stand still. After a cut the matrices are updated here, because the picture is being drawn already.

## layout.ts and layout/

The cannery as plain data. Collision, navigation, the drawn level, the tests and the Blender build all read it, so what you see, what stops you and where they walk can never disagree. There is no three.js in here: it runs anywhere. [MAP.md](../MAP.md) describes the map for the other parts.

`layout.ts` is the one door to it. It names what the other parts use, and they import it from there. The files in `layout/` import each other and never `layout.ts`.

The names and the values of its exports are also what `tools/world/export-layout.ts` hands to the Blender build and what `tools/world/stamp.ts` sums up. Both take them from `tools/world/values.ts`. An export more or less, or a number changed, makes another stamp, and then the pictures of the rooms have to be taken again. `values.ts` adds `FACE`, `APRON` and `EYE`, which no other part of the game uses: they are in the stamp, and `tools/world/building/ground.py` reads `APRON` from the JSON.

### layout/building.ts

- `FACE` is the yaw that looks to that side: N is -Z, E is +X.
- `DECK` is the floor of the gantry. `APRON` is the ground around the building, and `SEABED` the bed of the sea.
- `SHORE` is how far from the wall the ground stays level, and where it has come down to the sea bed. The drowned rise there.
- `BUILDING` has the outer faces of the walls.
- `SLIP` is a ramp from the dock floor into the sea. The living stop at `boom`, a floating chain, and the drowned come up under it.
- The `rects` of `ZONES` reach to the middle of the walls, so that a doorway belongs to one of its two zones.
- `outsideGround` is the height of the ground outside the walls: a narrow apron, then a slope of rock into the sea.

### layout/places.ts

Places the other parts build on. Their ids never change.

- `OUT` and `IN` are how far from the wall the drowned rise from the sea, and where they land in the room.
- For a door, `at` is the middle of the opening on the floor. The opening runs along `axis`, and `yaw` looks into the first zone of `joins`.
- `HIGH` are glazed windows high in the walls, for the moon. `wall` is the middle of the wall, and `at` the middle of the window along it.
- For a wall weapon, `at` is on the floor at the face of the wall. The weapon hangs above it, at about 1.5 m.
- `LOCKER` and `CRADLE` are the room a tin locker and a crane cradle take on the floor: width along the wall, depth and height. `at` is the middle of it.

### layout/floors.ts

- A `Floor` is a walkable rectangle. `y` is the height at the low-coordinate end, and `y1` at the high end along the axis `up`.
- After the floors of the rooms come those under the doors, then the gantry in the boiler house, through the wall, and the landing in the slipway.
- `floorAt` is the highest floor under a point that is not above y, and null outside.

### layout/shapes.ts

- `Blocks`: `solid` is as drawn. `tall` also blocks above itself, so that nobody can stand on it. `none` is for shots only. `only` is for people only, never for shots, and never drawn.
- `corners` are eight: the bottom four, then the top four, both counter-clockwise from (-x, -z), seen from below to above. A `tube` is an upright or lying cylinder.
- `ramp` is a slab under a sloping floor. `depth` is how thick it is, or it goes down to `to`.
- `rail` is a handrail from a to b, the feet of the posts. Shots pass between the bars. People do not pass, not even with a jump: the unseen part that stops them goes from the feet of the posts to over their heads.

### layout/shell.ts

- `wall` is a wall with holes. `axis` is the way it runs, and `face` its low-coordinate side. A low window gets a pane that only stops people, so that nobody climbs out.
- `SHELL` goes round: the sea side, the west, the land side, the east, the walls inside, the roofs, and the ground slabs with the slip cut out of them. The last two are the arms of the breakwater beside the slip, outside.

### layout/gantry.ts

Nobody walks under the stairs: corrugated sheet closes that place, and an unseen wedge stops people there. The last two rails are those beside the slip.

### layout/furniture.ts

What fills the rooms. The boxes here are what stops people and shots, and the drawn thing stands inside its box.

- `table` is one that shots can pass under: a top and what is below it.
- The cold store has rows of hanging fish on racks, with one long look from the west window through the middle. The boiler house has two boilers with their fire doors to the south, and the gantry runs over them.
- `bench` is where the shift changed: 0.35 m of seat at the wall and the row of their boots before it, which is in the box so that nobody walks through them. On the slipway there is a boat on its cradle, and the winch above the slip.
- `alongTheWalls` is what stands at the walls: cases, buckets, boxes, pots for lobsters. `tools/world/litter.py` fills each box with what belongs to the room. The pipes and rods that lean in three of them stand higher than their box. A shot meets them up there, and nobody walks into that.
- `roomForStations` leaves room for what the stations draw.
- The order of `SOLIDS` is shell, gantry, furniture, and the order of the calls in here counts as well: both are in the stamp.

### layout/lights.ts

- `MOON` is the way the light of the moon travels. `MOON_LIGHT` and `SKY_LIGHT` are the strength of the moon and the sky in the bake. `SKY_TURN` puts the bright gap in the clouds where the moon is.
- The colour of a `Lamp` is linear, and `power` is how strong the bake makes it, in watts in Blender. `kind` is what hangs there, and a `fire` burns on when the current fails. `dir` is the way it shines and `cone` how wide, as the full angle.
- There is one strong colour for each room against a cold night: work lamps in the packing hall, blue-green in the cold store with one amber bulb at its door, the fires in the boiler house, and on the slip a storm with the two lights of the harbour. What stands around is muted, so that the colour is theirs.
- `FIRES` is where the fires of the boilers burn, in z.
- `slipway-outside` hangs over the arm of the slip, for whoever comes home by sea.
- `SIGNALS` are the lamps that move. Each is baked alone, as it reaches every point past walls and tables, into one channel of `light-live.webp`. `signals.ts` says where it points right now, and `shade.ts` multiplies the two. `field` is 0 red, 1 green or 2 blue. Two may share a channel when a wall is between them. `power` is the watts of a bulb that shines all round, but for the lighthouse, which is as far as the moon.
- The tide lamp is over the dock shutter. Whoever comes home has red to the left and green to the right.
- `LANTERN` is how much chain the lanterns of the harbour hang on.

### layout/views.ts

- `VIEWS` is where the pictures all round were taken that shiny things show (`rooms.ts`): three in each zone, one in the nook of the boiler house and one out at sea. The zones come in the order packing, cold, boiler, slipway, and that is the order of the layers in the files. After a change here, or a new bake, run `node tools/world/rooms.ts`.
- `VIEW_BOXES` are the boxes a picture is set right to: x, y and z from, then to. The lid is at the height of the lamps and not at the ceiling, because the lamps are what one sees in a table, and over them it is dark.
- `SHOTS` are ways for the camera at the start of a run, to be shown in this order: in from the sea, along the lit windows, and down to where the player's eyes are. The last one ends there, with the same look, so that nothing jumps when the player takes over. They are short: a camera that rushes past glittering water and lit tables makes them flash. At 2, 1.5 and 1.5 s they keep to three flashes a second.

### layout/signs.ts

- For each sign: the middle of it, where it looks, how wide it is (half as high), and its cell in `signs.webp` (`tools/world/signs.py`). `tall`: only so much of the height of the cell, from its middle. `left`: how much of the paint is left at its left and right end.
- Cell 13 is on the gable, for whoever comes by sea.
- Cell 14 is the shoal on the wall of the packing hall, between the lower and the upper windows. Someone thought it would cheer the place up. The last one, cell 15, is no cod. It hangs before the beam of the last window hides the wall, and from where the shift begins it is behind a jacket. None of them is behind a post of the roof.

## leaks.ts

Where the roof has given up: a string of water that falls into the puddle under it, one more every tide or two. It is picture only, and one walks through it.

- `LEAKS`: each falls into the middle of a hollow, where `shade.ts` has the rings of a puddle. x and z are the middle of a cell of 1.4 m, beside the ways and not on them. `tide` is the one that opens it.
- In the geometry x goes across, y from the roof (0) to the floor (1), and z says what it is: the string, the rings on the water or the spray over it.
- The string: what left the roof at one time falls together (`left`). At the top it is one thread, and on the way down it tears into drops.
- There are three rings at a time, and they run out one after the other. The spray is what jumps up where the water lands.
- The blending only adds, because water only ever catches light.
- It is one draw call, and none before the first leak opens or where no room in the picture has one.

## life.ts

What moves in the cannery when nobody does: hooks on chains in the draught, drops from the roof, the lines the tides leave on the slip, and now and then somebody in oilskins who goes past a window. None of it can be touched and none of it changes the game. Everything hangs on `ctx.now` and on where the eye is, never on chance, so that a run looks the same twice.

- **`Life`.** `creep` is how much higher the sea stands than at its lowest. It rests a little higher after each tide. That is only to look at, and no more than the way to the chain on the slip. `gust` is how hard the draught blows right now. `passing` is who goes past which window, for the tests. `show` comes right before a picture: only what hangs in a room that is in it.
- `LOW` is under the water at its lowest, so there is no line yet.
- **`gust`.** How much more than ever things swing, 0 in still air. A gust goes through the house every 17 seconds or so, and a hard one comes when a tide starts.
- `CHAINS` are zone, x, where they are made fast, z and length. They hang from what is there and end over everybody's head. `HOOK` is x and y under the last link.
- **`chains`.** A chain is two crossed ribbons that the shader cuts into links, and a hook is a bent rod. It is one mesh: `only` puts together the triangles of the rooms that are in the picture, and nothing of the others. In `SWING` each swings in its own time, the long ones slowly, and the lower end a little behind the upper. In `LINK` an oval ring one way and an edge the other way take turns down the chain. Far away it thickens to a line, because a line that is thinner than a point would flicker.
- `CELL` and `BEAT`: the rings in the puddles of `shade.ts` keep to these, so a drop lands where and when its ring begins.
- **`drips`.** Where it drips. In a room that is every hollow of the floor with a ring of its own, thinned out. At the mouth of the slip it runs off the lintel. `layer` is which scan lies on the floor and `wet` how wet the map says it is. Both belong to the formula of the puddles in `shade.ts`.
  - The drop that is on its way belongs to the next beat, the ring to the one that has just been.
  - `near` is how near the drop itself comes. The place where it lands is 1.65 m under the eye, however close the drop goes by.
  - A streak is thinner than a pixel. Without the bounds in the shader its edge runs far past 1 and turns the drop inside out.
- **`strand`.** The slip under the highest water so far is black and slick, and at the height of each of the last four tides lies a line of weed and froth. The weed lies along the line in dark ribbons, and a little froth dries at its upper edge. The older the line, the less there is of it.
- `OUTSIDE` is how far from the inner face of the wall somebody walks. The boards hang at 0, the wall ends at 0.4, and the mist behind begins at 2.6.
- **`gait`.** How far along the way somebody is, 0 to 1, after `t` seconds. One leg is stiff: a lurch and a wait, and in the middle a stop and a look in.
- **`somebody`.** A flat shape that turns to the eye, black against the mist: a sou'wester, a long oilskin, arms that hang too low and a boathook that drags behind.
  - `wGait` is the step, the look in, which way it goes, and how much of the figure there is.
  - The near leg swings, the far one is stiff and is pulled after. The coat is shoulders, back and a hem that swings. The arms reach below the knee, and the one at the back drags the boathook.
  - The head hangs, and the brim of the hat is long at the back. When the figure looks in, the brim is even on both sides, and the figure straightens up.
- `shared.wGust`: the fish in the cold store hang in the same draught, see `shade.ts`.
- `marks.x` belongs to the tide that comes now and grows with it, however high the ones before stood. Late tides all rise as high, so each leaves its line a few centimetres elsewhere.
- **`taken`.** Whether one of the drowned is near this window, on either side of it: then nobody else goes past.
- **`choose`.** The window that the eye looks at, if it is one of this room, near enough and free. `middle` is where the look through the middle of the window meets the way outside. The yaw of a window looks into the room, so its opposite leads out of it.
- **`show`.** While somebody goes past and the slip is in view too, four draw calls are enough, so the drops of that room stay away.

## look.ts

The drawn cannery: it loads what `tools/world/` made and puts it in the scene. Nothing here decides where anything is. `layout.ts` does.

- **`MeshInfo`.** `short`: two bytes for each index and not four. `low` and `wide`: where the texture coordinates begin, and how far they go in the 65,535 steps of the file.
- **`packed.ts`.** `unpackRooms` turns the file for phones back into the layout of `cannery.bin`, with the same header, so `look.ts` reads both alike. `toSteps` is there for the tool and the test.
- **`Thin`.** `rooms-thin.bin`, by `tools/world/thin.ts`: for each room the lists of triangles that are left of it, where each begins and how many it has.
- **`Look`.** `building` is for the tests and the page of this part. `open` opens the sea and every room all round, for pictures that no eye of the game takes: `tools/world/rooms.ts` needs that. `dispose` releases the textures and the reflection targets when the page closes.
- The kinds in which there is each room, as `LEVELS` in `tools/world/thin.ts` has them, are whole, with surfaces that moved by a centimetre at most, and by four. `FAR` is how far away an opening is from which on what lies behind it is thinned: a centimetre is less than a point of the picture there.
- **`signs`.** Enamel plates and paint, all in one mesh.
- **`createLook`.** `shared` is what our shaders have in common. It comes in empty, and whoever has it already finds it full when this is done. The files come side by side and are unpacked one by one (`line`).
- The bake stores the lamp volume right after the moon volume. Both share one sampler, so that the station boards, including the textures for batching, fit in 16 texture units.
- `painted` gets a `catch` because it is waited for later.
- `all`: core shows all there is in one picture, so that nothing has to go to the graphics card in a run. It leaves nothing out that is not in front of the camera, and then no room is taken away here either.
- From outside one sees no floor, so there is no picture in the puddles.
- `lit` holds whose light follows the power of which zone. What falls on the walls outside comes for the most part from the slipway.
- `pieces`: every room is six lists of triangles one after another (two on a phone, which loads no thinned ones), over the same corners: whole, thinned for where it is far away, and thinned for the puddles, each once in order along x and once along z. Every picture takes the shorter piece of the kind that it needs. All of it is one buffer, so a change of kind costs nothing.
- `outside` and `above` are double-sided, because the walls are hollow. Through a hairline between two pieces one sees the back of the outer one, and not the sky.
- Glass is drawn after the mist, which hangs outside.
- `live` is what is not in the two pictures of the opening, or is painted in them.
- **`settle`.** Sends the pictures of the rooms to the graphics card and lets go of our own copy. `scene.environment` is set here and not at the first picture, or every plain material gets its shader built twice.
- **`fit`.** Takes the order in which less of a room is left for this part of the picture, and no more of it than that.
- **`through`.** Whether one can look through a door: at the net always, and at the others from the moment they are paid for. Stations begins to open them then, and says so with `setDoor` only when somebody fits through. From behind, a shut door stands at the far end of its opening, and the threshold before it belongs to the other room.
- **`around`.** What stands around a coloured lamp: as far as this side of it sees, and no further than its light goes. The leaf of a door is there only while it is shut.
- **`move`.** Moves the leaf of a door. In the squares of the lamps it is either in its place, shut, or not there at all: never on its way, nor where it goes. So they look anew when it leaves that place and when it is back in it, and only those that see the opening. It is the same box by which `sight` decides what is seen behind it.
- All that goes by where the eye is, and not by the time, is done in one place: the air, the lamps that are live, the sky, what shines back. `cutTo`: the shadow maps are of the place before the cut, until the eye has had its picture.
- **`show`.** Just before a picture, or the picture in the puddles, is drawn, it takes away what cannot be in it. It says whether the shadows have to be drawn for it. The mirror leaves out what `life` and `leaks` show. Stations draws the doors that move. The leaves here are for our own page and for the pictures of what shines back. The shadow maps are drawn once more for the eye after the puddles have used them up, and without what the puddles leave out.

## mirror.ts

The wet floors mirror the room at the same resolution as the camera.

- `HEAVY`: what is not the building and has more triangles than this in one piece costs more than its picture in a puddle is worth.
- **`mirrored`.** Puts `out` where `eye` is seen from in a floor at height 0, and cuts away all that lies under that floor. The picture it takes is turned left to right, or every triangle would show its back. `at` leads from a point of the world to its place there. The near plane becomes the floor (Eric Lengyel, Oblique View Frustum Depth Projection and Clipping).
- **`looksDown`.** Whether any of the floor can be in the picture: the lowest line of sight has to go down. It takes the four corners, x and y of the picture through the projection and then the height of that direction in the world.
- **`alike`.** Makes `target` of the same kind as the one the picture itself is drawn into: samples, type and depth. On Metal they are part of what is built for every material. With others the first look at a wet floor builds all of them once more, in the middle of a run.
- **`createMirror`.** `shows` has the names of what stands in the scene beside the building and is worth a second drawing. What holds a lamp stays too: one lamp less would build every shader again. `before` is told each camera just before its picture, first that of the puddles and then the eye. It says whether the shadows are of another place, after a cut: then the puddles need them drawn before the eye does. `all`: this is the picture that sends all there is to the graphics card, before anybody plays, and the mirror is in it wherever the eye looks.
- three.js hands a scene the target it is drawn into. The types only know what a mesh gets, so `Hook` says it.
- **`reflect`.** While the picture is drawn into, nobody may look at it, so `picture` is empty meanwhile. Drawing shadows and matrices is for the picture itself to do.

## nav.ts

Ways through the cannery: a grid of floor points on every level, linked where a body can walk, cut where a door is shut. The way to one target is a distance field over the whole map, kept while the target stays near, so 24 drowned after one player cost one search and not 24.

- `BODY` is the room a way has around its middle, and `SLIM` what a person needs at the least. `NEAR`: what a point costs that has a wall within 0.75 m, against 1 elsewhere, so that a way does not scrape along corners.
- The ground under a flight of stairs gets no points.
- Links go eight ways and do not cut corners. Points nobody can get to, like the hollow inside of a big crate, are no points.
- `around` holds points round a place, in the order of the grid; `search` sorts them by nearness for its second, wider try. It is kept and not made anew.
- **`slips`.** Can a slim body walk from here to that point in a line? It asks the walls and the shut doors and not the grid, because a gap has no points.
- **`search`.** A person is slimmer than a way is wide, and gets into gaps that have no point, like the one behind the cradle of a crane. From there the nearest point may be behind a wall, or too far off. Then the nearest that one can walk to in a line is the one that counts.
- `last`: everyone asks for the way to the same player, so the last place that was looked for is kept, and the same place asked for again costs nothing. Another place or a door that moves makes it search again.
- **`build`.** `ring` has buckets of a quarter cell. An entry is skipped when a shorter way was found since. At the step in front of a shut door a way may start, but none leads on.
- **`straight`.** Can a body walk this line: every step of it is on a point of the grid, without a jump in height or a shut door.
- **`path`.** Goes down the field from a to the target and then pulls it straight, as far along the trail as can be walked in a line: long strides first, then small ones.
- **`changed`** is for after a door opened or shut. `points` has every point, for tests and the debug view.

## night.ts

What an eye outside sees of the life in the cannery: light behind the boards and the panes, the glow it leaves in the wet air, and the smoke of the two stacks. It is two draw calls, and none at all for an eye inside, because nobody inside can see any of it.

- `GLOW` is the light of each room as one sees it from far away.
- `STACKS` are the tops of the stacks, as in `above` of `tools/world/building/outside.py`.
- `LIT` is every opening one can look into from outside: the middle of its outer face, the way out, half its width and height, and its room.
- **`light`.** Three times the same square: behind the boards, as a glow on the wall, and as what falls out onto the ground.
  - From near one looks into the room itself, through what hangs in its air. From far away its windows are all that is left of it, so they get brighter with the distance. The mouth of the slip stands open and has no such square.
  - What falls out between the planks lies in stripes over wet ground.
  - Behind the boards the light is not even: things stand in the room, and most of it comes from above.
- **`smoke`.** The wind blows the way it does in the rain. It takes the smoke along, and pulls it apart. The fire under it still lights the first of it.

## plates.ts

The two outside pictures of the opening: the cannery from the sea, and the walk along its windows. `tools/world/opening.py` paints them, with stones, lamps and wet walls that no game could draw. Each is two pictures with holes, what is close by and all the rest, and a net that knows how far away their points are. So the camera can move a little in front of them. The sky, the sea and what the sea gives back are live.

They are on the graphics card only while the opening can come: their room there is as much as that of a third of the building.

- **`Plates`.** `show` comes before a picture is drawn. It is true when the picture is one of these and nothing else of the world but smoke and rain belongs into it. `all`: this is the picture that builds every shader. `fill` sends them to the graphics card once more, after it was lost. `dispose` drops plate textures and the reflection target on teardown.
- `NEAR`: the camera has to be this close to the way of a shot, or the picture would not fit what it sees.
- `WIDE` and its neighbours: the picture in the water goes further than the eye sees, because a wave that leans to the eye shows the sky high above. They say where it begins and ends, as three.js counts a picture, from -1 to 1.
- `GAIN` is how bright each is shown. The eye of fx gets used to the dark and would make a bright night of it.
- `SMALL`: at low quality the pictures have so much less of a side.
- **`shotAt`.** Which shot of the layout the eye is in, or an empty name.
- **`below`.** Puts `out` where the eye is seen from in water at this height. What it takes stands on its head, as it does in the water.
- `NOWHERE` is the depth of what is as far away as anything can be.
- `light` in the shader: the files hold light as film does, in stops.
- `skyAt` draws the moon with its seas, as much of it as the cloud lets through.
- `dome` clears whatever of the world was drawn before, and its depth as well.
- `begun`: the run has begun, and nobody sees the pictures again before the menu.
- `reflect`: the moon itself glitters on the crests, so the gain is 1 there.
- The water of the opening:
  - `slope` is how steep the water is. What is too far away to be seen as a wave only makes the picture in it longer.
  - A moored buoy sheds rings. Its red lamp breaks up in them, just like the moon. The small red lens is narrower than what one point of the rough mirror takes in, so its light is worked out by itself (`beacon`).
  - `most`: the picture in the water does not know that a lamp stands before this water and cannot be seen in it. All of the lamps are nearer than forty metres, so from 38 m on the water mirrors nothing brighter than 0.5.
  - A wave shows what stands higher, and never what is under the water.
  - Wind tears the foam off breaking crests. On the rocks the last wash recedes as the next one rolls in. Where the look is almost along the water, a single pixel can span a metre, so the foam is read from sharper pictures (the bias of -1.6) and smaller eddies stay visible.
  - Over all of it lies wet air, which takes it towards the sky with the distance.
  - Waves close by cover each other and the feet of the rocks. From 42 to 62 m the depth goes to `NOWHERE`, which leaves the horizon to the mist in the far picture.
- The two nets of a shot:
  - `pBuoy`: in the near net of the sea there is clear water between the jetty and the buoy. So all of the buoy, right of 0.8, moves as one rigid body.
  - The lamps hang in the wind and burn oil: what is warm breathes a little, never faster than somebody asleep.
  - A file ends at 4, a lamp does not, and that shows in the water. So with `pUpside` the brightest places are made brighter.
  - Mist hides nothing that is drawn behind it later on, so it is as far away as the sky. `pBack`: what is close by stands closer still, or the two nets would cut into each other.

## rooms.ts

What shines shows the room it stands in. `tools/world/rooms.ts` has stood at each of `VIEWS` (`layout.ts`) and taken a picture all round, first sharp and then five times blurred for rougher and rougher surfaces. Here they become one texture, and a formula that finds the right place in it.

A picture is an octahedron laid flat: up is in the middle, down in the four corners, x to the right and z down. It goes on over its edge for half a texel of the smallest level, so that the card can blend across it. The light is stored as its fourth root, 1 being `REACH`.

- `INNER` is how much of the width is the octahedron itself. `roughAt` is how rough a surface is for which a level was made.
- `COLUMNS` is where the levels from the second on lie beside each other in `rooms-soft.webp`, in columns with one picture under the other.
- **`createRooms`.** The file as one texture, and how to fill it again when the graphics card was lost. It begins with the second level (the third on phones) and takes a quarter of what it would with the first. Nothing in it is compressed. A `CompressedArrayTexture` is the one array texture that takes levels made by hand: a `DataArrayTexture` uploads the first alone (`WebGLTextures.js` in three 0.180). With RGBA this one goes the plain way, through `texSubImage3D`.
- `wEdge` is how far it is from p along r to the side of the box it goes to. Who stands outside of the box, on a gantry or in a doorway, makes it larger.
- `wFires`: whoever stands before the boilers has their fires for a wall, as wide and as high as the boilers are. x and y are where the look goes past there.
- `wBehind`: the third picture of the boiler house was taken behind the boilers and knows nothing of the fires.
- `wPicture`: what is close to the surface is sharp in it. `roughAt` counts from a level of 1024 that nobody keeps, so the shader takes one level less.
- `wShine` is what a surface at p shows of the room, looking along r. `off` is where to stand to be in the room and not in its wall. Of the three pictures of a zone the nearest counts the most and the farthest nothing, so that none comes or goes at once. Where all three are equally far there is nothing to share out, and the first one is as good as the others.
- **`plain`** is for a material that nobody has given to `world.light`: the picture of each zone, small and in the form three.js wants. It cuts `wFold` out of `ROOMS`, from its first line to the line of `wEdge`, so the two have to stay neighbours.

## sea.ts

The storm outside: the sky, the sea that rises, and the rain.

- `FAR` is how much air there is in front of the sky. At the thickest of a fog tide one sees 16 m.
- `haze`: the haze of an ordinary tide is in the photograph already. What a fog tide lays on top of it hides the sky like all else, the most at the horizon: as much as `FAR` metres of it would, and a third of that straight up. Without a fog tide it is nothing.
- `wPart` is the part of the picture in which the outside can be. In the puddles one looks under the foot of a wall, and there must be no sky.
- The grid of the sea is fine near the walls, where it breaks, and coarse further out. Each corner knows how high the ground is under it.
- `wSkyAt` puts the moon itself behind thin cloud.
- The shader of the sea:
  - The cosine for `f` is held between 0 and 1. Rounding takes it above 1, and `pow` would give what is not a number.
  - The moonlight on the crests is broken up. Indoors it is only where the moon looks in through the mouth of the slip (`gate`).
  - Foam is where the water is shallow, and torn off the crests at high tide. It gets darker the further it comes in under the roof.
  - Alpha is how far the look goes through black water.
- **`slip`.** The sea comes in and up the ramp, and ends behind the edge of the quay and not before it.
- Rain falls only out of doors: streaks in a box that goes with the eye, and none where the building stands. Both ends of a streak are placed by its head.

## shade.ts

How the cannery is lit. The light is baked in Blender (`tools/world/build.py`) in three sets. `a` is the moon and the sky, `b` is every lamp and fire that stands still, and `live` are those that turn, swing or pass by (`signals.ts`), one of them in each colour. `b` is multiplied by the power of its zone, so that the light on the walls dips with the lamp that makes it, and `live` by where its lamps point right now.

Whatever moves takes the same light from probes, one box of them for each zone, so that none leaks through a wall.

Our own live lights are the ones that cast shadows: a few spots, put on the lamps nearest to the player, and the moon. The bake already holds their light. So on the building they only take light away, where something that moves stands in it, and add a highlight. On things that move, their part of the probe light is swapped for the real thing, with an edge and a shadow. Lights without a shadow map (a muzzle flash) are not ours and do what they always do.

- `LIVE` has the lamps that move, for every shader: `signals.ts` says where they point, and the bake how much of each gets to a place. `SHINES` is what shines, for the shader of a pixel.
  - `wLive(p)` is how much of the full light of each lamp goes to p right now. In the packing hall red is the tide lamp, on the slip it is the red lantern of the harbour. The cap of a lantern keeps its light down, and the edge of the cap swings over the walls.
  - `wCalm` is for the setting `fewerFlashes`: what is left of the lamps on the quay, and how pale all of them are. `wBeam` is the way the light of the lighthouse goes.
  - `wToLamp` is the way from p to a lamp, and in w the most that can get here from it, with nothing between.
- `wProbe`: the texture is four equal slabs along z. The place is held to the middles of the probes first, so a look never mixes two slabs.
- `wLight` is the irradiance on a face that looks along n. `wAll` is all of it, for what has no sides: mist and drops.
- `wGlance` is the way a rough surface looks: less and less like a mirror, and more straight ahead.
- **`lights`.** The chunk of three.js that adds up the live lights, with ours singled out. `own` is what happens with one of ours, and `point` what the surface does with the light of the shots and the flare.
  - The shadow map is only looked at where the lamp has something to give: 16 texels for each lamp are most of what a pixel costs.
  - Most of the time the points are off, and then not even their distance is worked out.
  - Where a light does not get to, three.js works out a highlight all the same. The `if (directLight.visible)` stops that.
- `MOVING` is for everything that is not the building. Of what the probes have of the lamps that move, two thirds come straight from them. For those `glow.ts` draws the real thing, with an edge and a shadow. The lighthouse is too far away for that.
  - Close to the wall outside it is almost night: what comes, comes from the sea. Whoever stands at a window is black against the mist, with an edge of light.
  - `seen` in `W_OWN` is how much of the lamp gets here past the building: what the probes see from its side, against what it would give with nothing between.
- **`grain`.** Smooth noise to tile: 64 cells of 8 texels, four of them that have nothing to do with each other. A look into it costs a tenth of making it.
- **`lightMaterial`.** Gives a material that three.js lights the light of the cannery. It keeps an `onBeforeCompile` that is already there. `shared` may still be empty: the files of the map can come after those of a gun. The place among the changes of the shader is taken at once all the same, because another part puts its own on top. A shader that has `wProbes` already is a copy of a material that was here before.
- **`lightAll`.** The same for all that hangs under `root`. `again`: it has been drawn before the light was there.
- **`glassMaterial`.** The panes of the high windows and the splinters in the low ones. The tint of the vertices says what is a broken edge (red), which gathers the light of the sky and is brighter than what is behind it, and what is dirty (green). `building/windows.py` writes both from 0 to 2 and `build.py` stores the half of every tint, so here 1 is all of it.
- **`buildingMaterial`.** The building: layers of an array texture, light from the map or from the vertices, water, frost and dirt. Its light is a `centroid` varying. At the edge of a thin triangle the light would otherwise be guessed from outside of it, and its cube is a white dot.
- What the surfaces of the building are made of, in the order of the shader:
  - `wLayer` is the number of the surface in `tools/world/surfaces.json`. `wKind` is the same, and -1 for the things that were scanned whole.
  - `wSpot` is the place for the noise. On what is round it goes by all three axes, so round a boiler there is no line where the side ends and the top begins.
  - What has no pattern of its own must not get one from its tile. On high quality such a surface is cut from another place of the tile from patch to patch, and the seams follow what is painted there.
  - `wBare`: where the enamel is off there is steel, or rust.
  - The tiles of the floor are grey under their dirt: the brown comes from the lamps.
  - Rust runs down from each seam of enamel and painted plates: every plate is as high as a sheet was wide, 1.05 m.
  - Tread plate has rust in the hollows and is bare where the boots go.
  - `wDirt` climbs up from the floor and runs down from above.
  - `wSteel`: the tables, trays and legs of the packing hall are steel (`STEEL` in `tools/world/building/materials.py`), told by how smooth it is. It is bright where it was wiped, with fine scratches, and dull where the filth sits.
  - `wSea`: in 1961 the sea stood in here, as high in every room. It left its mud below, and a hem of salt where it stopped and where it rested on its way out. Only flat walls have that, and not the strips of a round tank. In the cold store frost has covered the mud, and a coat there is as brown.
  - Water: everything damp is darker and smoother, and in the hollows of a floor it stands. Each tide leaves more of it: the hollows run into each other, first on the side of the sea, and the foot of the walls soaks it up (`wDamp`). It runs off a grating.
  - `wSheet`: between the puddles lies a film in which one still knows a window and a lamp. On the slip the sea leaves its silt.
  - `wFilm` and `wRun`: the storm finds its way in. Here and there water runs down the walls, a dark film with threads in it that wander a little, and drops that slide down them. It comes from the sea, so the boilers and the wall opposite the fires are dry. The edge of the film moves by 0.21 at most, so most of the walls need no look at it.
  - `wTip`: small waves run down the film, and in them the lamps above are to be seen.
  - `wIce`: frost grows from the corners, in fine needles, and is thickest where the surface is rough. Corners are the top and the foot of a wall, and rough is where the picture of the surface is dark.
  - `wGloss`, for glaze and paint: smooth where hands and water have been, dull where it is dirty, and gone where the rust came through.
- How the building is lit, and what is done to its normal:
  - The roof leaks. Under every second cell of 1.4 m, or so, a drop falls now and then, and its ring runs out over the water. Only high quality draws the ring.
  - The ripples of `wake.ts` bend the highlights and the picture in the puddle with the same normal. A wave is about a quarter of a metre long, and it fades before the eye can no longer resolve it.
  - The film on a wall fills the joints between the bricks. With their edges in it, it glitters, and jumps from edge to edge with every kick of a gun.
  - Relief that is finer than a pixel becomes roughness, or it would glitter.
  - `wA` and `wB`: the light at the corners is stored as bytes, 0 to 1, and is held to that. On a sliver that the floor of the mirror cuts it was measured at 48, and the cube of that burns streaks into the puddles.
  - On high quality the probes say which way the light comes from, so that the relief shows in it.
  - `wC`: of the lamps that move, how much gets here is baked, and `wLive` says how much of it goes this way right now. A second loop puts their light in what is wet or smooth.
  - `W_NEEDS`: a wall that is turned away from a lamp gets nothing from it, even where the ridges of its relief just look around the corner: they would glitter.
  - Water that runs down a wall is a thousand small mirrors. With every shot they light up, and with every kick each of them is in another place: more flashes than anybody should get. So of the highlight of a shot up to 85 % is taken off there.
  - `shine` is what the surface shows of the room. In a dark corner there is less of it. The factor for `wGloss` is on this alone and not on the lights that are live: a shot must not flash more for it.
  - A thin film mirrors the open fires, and they are many times brighter than the wall under it: it looked like brass, with no brick behind it. So `shine` is held down there. The threads keep their shine.
  - On high quality the floor shows what stands on it: sharp where water stands, soft where it is only damp. A film of water lies on all of a wet floor, too thin to be a puddle, and makes it shine more.
  - The back of the outer walls, seen through a hairline, is black.

## sight.ts

Which rooms can be in a picture. One looks from room to room through a doorway and out of the building through a window. So what lies behind an opening is drawn only if that opening is in view, and then no more of it than the opening shows. The same holds for an eye outside, in a shot from the sea: it looks in through the windows on its side of the building. Only such an eye sees what is `above`: the roofs, the gables and the stacks, which no look from inside can meet.

- `Opening.face` is for a look in from outside: the axis across the wall, where its outer face stands on it, and which way is out.
- `LOOSE`: frames stand a little before the wall, and an eye that sways must not come before its room.
- `DEEP` has the same openings, and the image of each in the floor. A look into a puddle comes through an image on its way down to the floor, or through the opening itself on its way up from there.
- **`distance`.** How far a point is from a box, and 0 inside it.
- **`Sight`.** A room that is not in `parts` is not in the picture. `near` is how far away the nearest opening is through which one sees each of them, and 0 for the room one is in. In `look`, `puddle` means the camera is the one of the mirror in the floor, and `most` is how many metres it sees, all round. `range` gives the piece of the list, first and past the last corner, that holds every slice in this part of the picture.
- In `look` the ramp goes on out in the sea. An eye inside a wall gets every room whole, and the outside and what is above.
- **`Slice`.** A slice of a mesh: where its corners stand in the list, how many they are, and the room they take. `THICK` is how thick one is.
- **`slice`.** Puts the triangles of a mesh in order along x (0) or z (2), in `index` itself, so that what is in view is one piece of the list and one draw call.

## signals.ts

The lamps that move: the red one over the dock shutter that turns while a tide runs, the two lanterns of the harbour that swing over the slip, and the beam of a lighthouse that passes now and then. What reaches a point from each of them is baked (`SIGNALS` in `layout.ts`). Here is where they point, and what one sees of the lamps themselves.

Everything hangs on `ctx.now`, and nothing here goes on or off at once: a turn takes 4 s, and the beam of the lighthouse needs more than a second for any one place and comes every 12.4 s.

- `TURN` is a turn of the tide lamp, `ROUND` the time from one beam of the lighthouse to the next, and `PASS` how long one is on its way through the slipway.
- `REST` and `ASIDE` are what the tide lamp gives to all sides: while it does not turn, and beside its beam while it does.
- `CALM` is for the building with the setting `fewerFlashes`: what the red lamp gives to all sides while a tide runs, what is left of the two on the quay, and how far their colour goes towards grey.
- **`beam`.** How much of the full light of the tide lamp a place gets, by the cosine of its angle to the beam: exp((cosine - 1) * 6). It is the same formula as in `wLive` of `shade.ts`.
- **`signalUniforms`.** What `shade.ts` needs of them. They are there before anything is drawn.
- **`turned`.** A lathe round the y axis: radius and height of each ring, and how much it glows.
- A lantern is a cap, a glass between two rings and the chain it hangs on. Its middle is the flame. The tide lamp stands on a bracket of the wall: a foot and a dome of red glass.
- **`frame`.** In slack water the tide lamp only glows, so that one finds the door. It is brightest for whoever it looks at. The beam of the lighthouse comes in from the right and goes out to the left. Outside of that it lights the sea somewhere else.

## traces.ts

What the people of 1961 left on the walls and the floors, hands in the frost, bare feet, a count in chalk, and what those who come tonight add to it with every tide. It is told by things: no words, no numbers, no blood.

It is one mesh for all rooms, written once. Each piece multiplies what is behind it by a factor (1: nothing), so it has the light of its wall, whatever that is.

- `SOAKED` are cells of the atlas that `wet.ts` uses.
- **`Trace`.** `at` is the middle, `out` the way from the wall and `up` where the top of the print points. The factor is by red, green and blue. `tide` is the one that leaves it, 0 for those of 1961.
- **`row`.** A row of numbers of its own: these prints are in the same place in every run and take nothing from `ctx.random()`.
- `ICE` and its neighbours: the factors go above 2. Every target the world is drawn into (the picture, the puddles, the reflections) has half floats, so half of 5.5 is written as it is and not cut off at 1. On walls this dark 2 is not to be seen. Their hands and feet were wet with the sea. In the cold it froze, elsewhere it dried to salt. Both are pale, and one sees them on a dark wall.
- **`traces`**, with `wall` for a wall along x: `out` is +1 or -1 along z, and `turn` 0 is fingers up.
  - The shift was in the cold store when the water came, and the freezer door opens from the other side. The higher, the fewer hands.
  - One of the canvases on the rack by the shutter hangs open and empty. The bare feet go from there to the one place at the bench without boots, and not back. None is where the shutter stands. At the end somebody sat down.
  - Over the empty place somebody counted, five to a bundle, and the last one is not finished. Seen from the room, x runs to the left.
  - At the windows to the sea, what came in took hold on this side, under the sill and beside the opening.
  - Tonight, with each tide, more hands have held on to the walls round the windows of all four rooms. In the two rooms where the floor does not drown, boots have come in. In `held`, a is along the wall, to the right of who looks at it. A print stops where something stands in the way, and the water in the boots does not last.
- **`atlas`.** How much of the print there is at each point, 0 to 255. It is worked out and not painted: the same bytes everywhere, and nothing to download.
  - `line` is a line with round ends that gets thinner, 1 inside and 0 outside. `blob` says how far outside a point is. `join` lets two shapes run into each other. `fat` is where the weight is.
  - `fingers` are little finger, ring, middle and first: three joints each, a little bent, and the tip is the widest part.
  - `once` works a shape out once for each point of a cell, to be read as often as it takes.
  - The cells are a whole hand, more fingers than palm, a hand in patches, one that slid down, bare feet, scratches of nails, a stroke of chalk, water that ran down, a rubber boot (the ball and the heel, with bars across, and a waist that hardly touches), a wet belly with wet sleeves dragged along (streaks with dry floor between them, the fewer the further out, and `wet.ts` lays one piece over the end of the other), and a soaked foot, in a rag or a boot or bare (a full shape that gets deeper towards the middle, so that it dries from the edge, with drops beside it).
  - `rim`: no print touches the one in the next cell, not in the small pictures either. The chalk and the run of water do without it.
- **`createTraces`.** `wAge` is how long the night has been, see `age.ts`. What a tide leaves fades in while the house gets older. The blending writes 2 times this times what is there: half of the factor is written, and so it can brighten too. The prints stand in the order of their tide, so that what has not happened yet is not drawn.

## wake.ts

The splashes in the air and the ripples on the floor start from the same contacts. Only the ripples need the per-pixel puddle mask of the floor.

- **`place`.** Keeps the heavy hits in a crowd. It replaces a fading crest before a new one, even during the few frames the new one takes to spread out from the foot.
- **`splash`.** For a body there are two places a little apart: two feet bracing, or one shoulder hitting just before the other.
- **`frame`.** Sends just the centre, the travelling radius and the amplitude as a signed slope. Time follows the simulation, including hit stop and the last kill.
- **`wSlope`.** Opposing crests cancel. The sum is held to a slope of 0.2, so a pile of bodies can never tip a reflection over.

## wet.ts

What the sea leaves behind those who come in: a wet sole for each step, a smear for one who crawls. They dry from the edge inwards. It is picture only. Nothing here is read by the simulation or takes from `ctx.random()`: what differs comes from the id and the number of the step.

- `MOST` is a ring of marks, enough for 24 who walk in at once. The first `FULL` steps are as wet as can be, and after `STEPS` the feet are dry: that is from the windows of the packing hall to the lamps over the tables.
- `DRY` is the seconds a mark lasts, and up to `LONGER` more. `SMEARS` is from one smear to the next, and `SAME` how far a foot has to go for a new mark, because some gaits set it down twice.
- `SLOTS`: a tide has 90 of them at most and ends with the last, so two that are there together never have ids 256 apart, and no two share a slot.
- **`createWet`.** `shared` is with the picture in the puddles, see `mirror.ts`. A film of water shows by what it mirrors.
- `place` is where, and which way the mark points (0: towards +Z). `form` is when it was made, how long it takes to dry, how dry it was from the start, and its cell in the pictures, below zero for a left one.
- `lastX` and `lastZ` are where the last mark of each foot is. One who crawls needs the first alone.
- The colour that is written is what the film mirrors, and alpha is how much of the floor is seen through it.
- In the shader of the marks:
  - A mark that is dry, or was never there, is thrown out of the picture.
  - On the ramp of the slip a mark is tilted with the floor. `vMirrors`: the picture in the puddles is that of a floor at height 0, so only marks there show it. Without the picture it is the floor itself that gets lighter.
  - `vTone` is how much light there is, held down where there is much of it. `vLamp` is where most of it comes from.
  - `stands` is softer than the edge of the film itself, or one sees the points of the picture.
  - Where the end of one smear lies under the start of the next, both together are as wet as one (`vAlong`).
  - `shine`: from above the film is only dark, along the floor it is a mirror.
  - `glint`: water stands up at its edge and in its drops. Some of that always faces the lamps, wherever one stands, and glints. On a floor as dark as the mark that is all one sees of it.
  - `edge` stays below 1/23, which is never a tenth of the brightest there is: from there on an edge that jumps with the view counts as a flash.
- **`wetAt`.** The number of the slot of one who may leave a mark here, or -1, and in `ground` how high the floor is. The feet are wet again where the sea reaches, and dry after `STEPS`. There is no mark outside or for a hand on the sill, and on a grating the water runs through.
- On a step, `side` is 1 for the left foot, and `k` is then `s * 2 + 1`. The mark is set from the ankle to the middle of the sole.
- **`step`.** One who crawls sets down no soles, so nothing tells of it and the smear is laid here. The floor is looked up once for each smear, and not in every step.
- **`frame`.** The buffers are 23 KB and are sent with the first picture, when there is a new mark, and once after a reset.

## Tests

- **`age.test.ts`.** The fires are never quite still. The lamps that move go with those of the bake.
- **`air.test.ts`.** `open` has every opening that the moon could shine through: its wall, and its lower corner. Back along the light one comes to the corner of one opening, and the upper edge of a shaft ends on the floor.
  - At 1440 x 900 the top face of a shaft passed through the gun at row 800 and was clipped away by row 850. That is where the ray of that test comes from: it is measured by distance along -Z of the camera.
  - In another test the eye is inside a shaft that ends one metre away. Somebody halfway through the beam must block it, but the far wall must still show it.
- **`card.test.ts`.** `Fake` is a picture that only knows how large it is and what is in the cell that one looks at. Every file has four cells in a row. There are two rows of them, and for the slopes twice as many: across under along, so cell i of the one is cell i + 8 of the other. Six layers of each are sent, and the small levels are made once, after the last. There are never more open at a time than the colour and the small one beside it. The slopes are turned over once: a second time would undo it.
- **`collide.test.ts`.** `inside` leaves the corners of the box of the tank free, because the tank is round. Of the random moves some are metres in one step.
- **`eye.test.ts`.** The walks go 5 m/s at 60 and at 10 pictures a second.
- **`glow.test.ts`.** The limits come from `tools/flashes.ts --fewer`. At full strength the shutter had 58 % of a view with more than three red flashes in a second, and the quay 46 % with bright ones. 25 % is the limit. The table says how much of its light each lamp had left when it was measured, and how much of that was red. Whoever raises one of these measures again. Another test runs the lines of the shader that choose a square and a place in it, as they stand there. Every point of an opening that the light of a lamp gets to has to be in a square that was drawn.
- **`lamps.test.ts`.** `changes` plays so many seconds at a height of the tide, with a new tide every 40 s, and gives back the most changes that the light of one room and of the sky make in any one second. A change is one that a pale wall could show: by an eighth of the full light. In the opening shot the camera is at the windows from -3 on.
- **`life.test.ts`.** What moves by itself is the same twice, costs next to nothing and never gets in the way. The figure outside is an arm's length and more from the outer face of the wall. The drowned in that test are on their way, just climbed in, and in the window. Cold store and slipway without the packing floor between them is one of the views in which both can be seen.
- **`light.test.ts`.** `shaderOf` gives what three.js would hand to a graphics card, as far as the changes of the parts go. `another` is like the gun in the hand: on top of what is there already, it opens the loop over the lights and changes it. What the second half of our change uses, the first half has to have made.
- **`layout.test.ts`.** `pushed` is how far a body is pushed when it stands still somewhere. The glazed windows let the moon in and nobody else, so they must not pass for one of the low ones.
- **`look.test.ts`.** The files of `tools/world/build.py` against `layout.ts`, so that nobody changes one and forgets the other. `built.ts` reads `cannery.bin` for it.
  - Netting, coal and sacks bulge more than their boxes do.
  - What stands free has a box between shin and eye, and what is lower one steps over. What hangs on a wall may stand out from it by a hand's breadth, for no body comes closer than that.
  - What lies on a table stays over it, and low enough to see who comes. A rag and a fish may hang over the edge by a hand's breadth. The clothes hang over the last table and nowhere else, clear of what lies there.
  - `lit` is how bright it is at a place, moon and lamps together, as the probes have it: the mean of all six ways. The lamps that move count at the least they give. What is left of them reaches a place in the last three numbers behind the two sets.
  - The darkest side of a door has 0.03. That is the dock shutter in slack water, when the red lamp over it only glows: one still reads what is on it. While a tide runs its beam comes by every four seconds. Two sides had 0.02 once, and nobody found them.
  - The cold store is measured at the height of the eye over the whole room. With 0.59 for the brightest tenth you saw every corner from every corner.
  - The looks for holes go from everywhere a body can stand, in every direction, with all doors shut. The back of a surface is not drawn, so what shows it first is a hole. Some things are open or made of many small parts: one looks into a tin, between the boards of a crate, at the end of a bolt. Seen one by one, none of those holes was wider than a hand. The wall behind a window, whose back is 0.4 m further, is not part of it. `above` is only drawn for an eye outside. A thin sheet has its front right behind its back.
  - For the ways of the camera, 1.65 is `eyeTall` in `src/player/tune.ts`, and the sea counts as high as a wave. What a look meets is the front of something, or the sea, or the sky.
  - The budget is measured as the map is sent: `vite.config.ts` packs what ends in `.bin`. The limit is the one in the table of [DESIGN.md](../DESIGN.md).
- **`mirror.test.ts`.** A picture that was not turned left to right would show the back of every triangle. The floor looks up its place in the picture, and there the camera below has drawn the thing. What holds a lamp stays in the picture. Only a change throws the old target away.
- **`nav.test.ts`.** For the ways from right in front of a shut door the body is pressed against it, the way a player stands who wants it open. No leg of a way goes through the door.
- **`night.test.ts`.** The mouth of the slip is the window that is open. An opening is free in the middle, and the wall is a little beside it. What falls out of a window lies on the flat ground before it, so that has to be wide enough.
- **`plates.test.ts`.** Whoever moves the camera in `layout.ts` paints anew with `tools/world/opening.py`. A net with loss would be a crumpled one. The picture in the water goes from -2.3 to 0.5 where the eye sees from -1 to 1. The picture that builds every shader has the plates in it, and the building as well. When the card comes back in the middle of a run, they are not wanted there.
- **`rooms.test.ts`.** The functions of the shader are made to run here from their own text, so that nobody has to keep a second one. One of them goes from p along r to the box: what a surface at p is shown. The measure is by how many degrees a thing is away from its place in a mirror, with each picture counting for as much as the shader takes of it.
  - The nook is a part of the boiler house with a box of its own, as in `wShine`. It has no window today. One that is put there is measured against its box. The slip is a gate to the sea and no window. A fire shines only on what is before it.
  - The lower half is folded out: where it ends, the picture goes on at the mirrored place of the same side. The outermost look falls on the middle of the outermost texel, even in the smallest level, so nothing has to be blended with what is not there.
  - `rooms.ts` gives its levels to a `CompressedArrayTexture` with RGBA, because a `DataArrayTexture` uploads only the first. If a new three no longer sends that the plain way, it shows here.
- **`sight.test.ts`.** In half of the pictures the doors are open, in the other half shut. What a look meets first has to belong to a room that would be drawn, in the part that would be.
  - `shut` is as in `look.ts`, with nothing paid for. `beyond` has the rooms one could ever see from here with the doors shut. With the doors open it was all four, so the test also counts how often it is fewer.
  - The last quarter of the pictures is from a camera on its own, from a hand above the floor to under the roof.
  - The look into a puddle goes on from a little before the floor: at the foot of a wall it would start behind it. `behind` counts the looks that a shut door stopped.
  - The eye outside goes round the outline, from an arm's length away to far out.
  - Putting triangles in order loses none and has none twice.
- **`signals.test.ts`.** What a place in the packing hall gets of the tide lamp is worked out as in `wLive` of `shade.ts`. Measured with `tools/flashes.ts --fewer` at the shutter and on the quay with four guns, 12 % of a view at most has more than three flashes in a second, and 6 % has red ones. 25 % is the limit. `things.json` has [what, x0, x1, z0, z1] and is written by `tools/world/build.py` with the map. Nothing is counted on the ramp of the slip, where the sea takes everything along, and nothing on the gantry.
- **`thin.test.ts`.** The numbers are in millimetres: half of all places, 90 and 99 of 100, and the furthest. Far away nothing moves by two centimetres. In a puddle thin rods, cords and papers are gone, so the furthest says nothing there.
- **`wake.test.ts`.** A borrowed point can be used again at once.
- **`wet.test.ts`.** One room, whoever is put into it, and the marks they leave. Yaw 0 looks to the sea, along -Z. Into the house is along +Z, so the left is +X. The toes point outwards, and the other foot is beside the first.

## Tools

- **`tools/world/export-layout.ts`** writes `src/world/layout.ts` as JSON for the Blender build: `node tools/world/export-layout.ts out.json`.
- **`tools/world/look.ts`** shows the whole game in a build, from given eyes and without the HUD: `node tools/world/look.ts ROOT OUT PORT QUALITY WxH "name:x,y,z,yaw,pitch;..." [open doors]`.
- **`tools/world/phone.ts`** builds the half-size textures and the Basis ETC1S KTX2 light maps that touch devices load. `node tools/world/phone.ts` needs ffmpeg on the `PATH`, and `ktx2-encoder` either installed or named in `KTX2_ENCODER`.
  - An exact area downscale by a power of two keeps every tile cell inside its own boundary, with no bleed across cells.
  - World atlases have 256 points per cell for surfaces and 128 for props, and the signs are half size. Station surfaces are 512 x 512.
  - Light maps are 1024 x 1024, linear, and flipped in Y: flipY does nothing on compressed textures, and this way they match the UV origin of three.js.
- **`tools/world/rooms.ts`** takes the pictures of the rooms that everything shiny shows, `public/world/rooms-soft.webp`, see `src/world/rooms.ts`: `node tools/world/rooms.ts [--out public/world] [--face 1024] [--quality 0.8]`. Run it after every bake and when `VIEWS` in `layout.ts` changes. It takes two minutes without a graphics card.
  - The pictures are stored with loss, unlike the light maps: without it they take many times as much. A wall is lit by the light maps. These are seen only in what shines, over its own colour.
  - A shader that does not build says so in the console and throws nothing, so the tool listens there.
- **`tools/world/shots.ts`** takes pictures of the map from the player's eye, drawn by the game itself, with what each one costs: `node tools/world/shots.ts [out folder] [--quality low] [--only name,name] [--tide 0..1] [--size 1440x900] [--open ""] [--dummy 4] [--built]`. A view is x, y of the eye, z, yaw and pitch.
- **`tools/world/stamp.ts`** tells which map the pictures of the rooms were taken of: a sum over all files right in `public/world/` but those whose names begin with `rooms` (the pictures of the rooms and `rooms-thin.bin`), and over the numbers of `layout.ts`. The painted pictures of the opening (`open-*`) and its ways for the camera (`SHOTS`) are left out, because no room shows any of them. What it does not know is a change of the shaders: whoever changes how a room looks there takes the pictures again.
- **`tools/world/phone-rooms.ts`** makes the rooms that phones load: `public/world/phone/cannery.bin`. Run it after every bake of the building, like `thin.ts`. It thins with the same measure (`thinned.ts`), but to 7 mm where the first level of `thin.ts` goes to 1 cm, and leaves doors, glass, what glows and every loose piece of up to 64 triangles whole. Without that last rule the writing in the open book on the packing table, the spectacles and the pencils went away: they are thinner than 7 mm. Places become 65,536 steps over the width of their mesh (under half a millimetre). Places, uv and light map corners are stored as the step from one corner to the next, low bytes apart from high bytes, because gzip makes half of them that way; the order of the corners stays as it was baked for the same reason. Packing those lists with meshopt was larger once gzip had been over them (6.2 MB against 4.5). Only the triangles use it.
- **`tools/world/thin.ts`** makes the rooms once more with far fewer triangles, for where nobody can tell: `public/world/rooms-thin.bin`, see `thin` in `src/world/look.ts`. Run `npm install --no-save meshoptimizer@0.22` (MIT, only for this) and then `node tools/world/thin.ts [--out public/world]` after every bake of the building. It takes a second or two.
  - It writes only lists of triangles. Their corners are some of those the room has, so the light, the pictures and the places are the same. What glows stays as it is: a lamp in a puddle is the first thing one sees there.
  - `LEVELS`: `far` is how far a surface may move, as meshoptimizer reckons it. `test/world/thin.test.ts` measures what comes of it. `loose` is whether whole things that are about as small as that may go.
  - `COUNTS` is what else is a loss, beside the place of a surface: so many metres does a whole step of each of these count, from 0 to 1 or by a length of 1. They are the way it faces, its tint, its three kinds of light, and where it lies in the maps of light and in its picture. The light counts so much because the corners hold its cube root. With less, a long pipe under the ceiling had the light of its brightest end all along.
  - `Prune` is what meshoptimizer calls the leaving out of small things.
  - In the head of `cannery.bin` a mesh says how much there is of it and where in the file each list of it begins. `wide` is how far uv reaches.
