# Notes on the Blender build of the map

What the Python scripts in `tools/world/` cannot say by themselves: how to run them, reasons, units, traps and measured numbers. The TypeScript tools of that folder are in [world.md](world.md), and [MAP.md](../MAP.md) describes the map.

Coordinates are the game's: metres, Y up, -Z out to sea. A yaw of 0 looks to -Z. `B` in `build.py` and `opening.py` turns the game's axes into Blender's. None of this runs in CI.

## build.py

Builds the cannery and bakes its light. `pip install bpy pillow numpy`, then

```sh
node tools/world/export-layout.ts layout.json
python tools/world/build.py layout.json SCANS public/world [--size 2048] [--samples 256] [--view out.png@x,y,z,yaw,pitch ...]
```

`SCANS` is the folder that `textures.py` uses. With `--view` it renders pictures instead of baking. `--keep` names a folder for the raw light, and `--reuse` tries the encoding again from there.

### Scans and patches

- **`load_prop`.** A scan as triangles: joined, thinned out, standing on y = 0. What hangs keeps its own origin.
  - It has the same smooth look with fewer triangles: a quarter of them go where the surface is flat.
  - Blender's axes are turned back to the game's. The front of a scan looks along +Z there, so a turn of half a circle makes it look along -Z.
- **`gather`.** Every patch and every placed scan as `{zone: [parts]}` of plain arrays. Points that no triangle uses, because they were cut out of the ground, go.

### The scene for Cycles

- **`material`.** `use_nodes` is still needed before Blender 6.
- **`lights`.** Three sets: the moon with the sky, everything that burns or needs current, and the lamps that move. Of those each has a colour of its own, red, green or blue, so that one bake holds three pictures that know nothing of each other: what is red bounces off as red and never becomes green.
  - The sea hides the lower half of the sky. Keep the border of the light 64 rows below the horizon, as it was from the start.
  - A bulb in a cage shines every way, and a shade lets some light past.
- **`LOCKERS`.** How high each locker of a row is, from its own left to its right. The numbers are those of `ROW` and `BOX` in `src/stations`.
- **`CRANES`.** What `place` in `src/stations/crane.ts` finds out about the room of each crane: how far the rail goes to the left and to the right of the place, how high it hangs, where its hangers end, and how deep and how high the casing is that the hoist drives into at the left end. 0 deep: a wall is right behind it.
- **`wall_behind`.** How far before a place the wall behind it is, x metres to its side: as `wallAt` of `src/stations` finds it, from one metre in front of the place backwards.
- **`guests`.** The lockers with the tins and what stays of the crane in each of its three places belong to `src/stations`, and the game draws them. Here they only stand in the light, so that the floor and the wall are dark where they stand. The light maps see them, the probes do not: those light the lockers themselves, and one inside a locker would make it black.
  - `put` goes from the space of a place, where +z is to the one who stands before it, into the world. `way` is where it faces, and its own right is (way z, -way x).
  - For each crane there are the joist, a curtain of rubber at each end with its frame and the dark behind it, the hatch with the plate over it, and the two trestles that the crate is set down on.
  - What hangs overhead lets a part of the light through. At full strength it turns whole pieces of wall almost black, the eye in `src/fx` opens for that by up to 4 %, and then every shot is brighter too: that is more flash than the limit has to spare.

### The bake

- **`denoise`.** Blender's own denoiser over a light map. The gaps between the islands are filled first, so that no black creeps in. A glowing picture stands in front of a flat camera, one sample for each texel: this way the denoiser of Cycles does it, without a graphics card.
- **`at_home`.** The denoiser knows no borders: a dark wall outside got the glow of whatever lay beside it in the map. No texel keeps more than twice what the bake found round it on its own island, and the gap round an island takes its edge.
- **`receivers`.** A tiny white square at each point, that nothing else sees. One texel for each.

### The files

- **`grids`.** One box of probes for each zone, so that no light goes through a wall between two.
- **`pack_probes`.** `light` is `{set: (points, 6, 3)}`. It makes a texture of the widest box by the deepest, with the boxes above one another. A second half holds y and z of the slope.
  - A probe inside a wall or a boiler sees nothing: it takes what its neighbours see.
  - The values go out to the edges of the texture, so that filtering never reads past the box.
- **`main`.** It makes the folder of `--keep` at once, and not after a quarter of an hour of baking. The centres of the probes come in the order y, z, x. What lies about goes into `things.json`, for the test.
- **`within`.** From 0 to 1. What is too bright keeps its colour.
- **`write`.** The maps are WebP without loss: with loss it keeps colour at half the size, and on dark walls that shows as red and green patches. The cube root spends the steps on the dark.
  - In the map of the lamps that move, whatever is under 8 of 255 becomes 0. That is a ten thousandth of the light: nobody sees it, and it was a sixth of the file.
  - Of the lamps that move only the mean is needed, for where they are is known. It fits into what the second halves of the two others leave free.
  - The uv of a mesh go in 65,535 steps from the first to the last: less than a texel each. Most rooms need no more than 16 bits for an index, and that saves a megabyte.

## mesh.py

Patches: grids of points that carry a surface, a tint and their own room in the light map. Everything in the cannery is made of them.

- **`GRAIN`.** The boards of these surfaces run along v in the scan, not along u.
- **`Mat`.** A layer of the surface array, tinted. `wet` and `frost` are 0 to 1. `glow` is light it gives off, and it follows the lamps.
- **`at`.** Everything added inside is turned by the yaw and then moved.
- **`own`.** Chance of its own for one thing, so that all that is built after it stays where it was. `instead` is how many numbers the older form of the thing drew.
- **`grid`.** The one primitive. `p` has (m, n, 3) points, the face looks along (d/di) x (d/dj), and `uv` is in metres. Where a grid closes to a point, it takes the normal of the neighbours.
- **`rect`.** A flat rectangle from the corner `o` along u and v. It looks along u x v. The texture goes by the place, so that neighbours line up.
- **`box`.** `faces` has a small letter for the low side and a capital for the high side. `along` is the way the boards run, `x`, `y` or `z`, since the grain runs along v.
- **`block`.** A box whose edges are broken, `r` wide. The light rolls over them: nothing one can walk up to ends in a line. `corner` is the point on the face `on`, next to the corner `s`.
- **`stud`.** The head of a rivet or a bolt: five corners and a point, shaded as if it were round.
- **`beam`.** A bar from a to b, w wide and h high. u runs along the bar and v across it: u x v has to be n, and f x e = n. Wood is sawn along its grain.
- **`tube`.** A pipe through the points. `r` may differ at each of them, and two rings in one place make a step. d x (around) looks inwards for this frame, so the grid is turned over.
- **`turned`.** `profile` has (radius, height) pairs from the bottom up, turned round the axis.
- **`lump`.** A sack, a stone, a heap.
- **`pack`.** Shelves in the light map, tall ones first. It sets `lm` of a patch to (x, y, w, h, turned) in texels, and the patch covers exactly that.
- **`triangles`.** Two for every cell, looking along (d/di) x (d/dj).

## cannery.py and building/

The cannery, drawn round what `src/world/layout.ts` says is solid. Every room is a function. Furniture stands inside its box in the layout.

- `cannery.py` has `build`, which calls the rooms one after the other. It also hands on the materials and the things that `litter.py`, `shift.py` and `opening.py` take from it.
- **The order of the calls counts.** All rooms draw from one chain of random numbers, `b.rng`. Whoever draws one number more or less moves everything that is built afterwards. What is added later takes numbers of its own.
- `building/` has no `__init__.py`. The folder of the scripts is on the path of Python, for `build.py` and `opening.py` put it there, and that is enough.
- A name that is replaced from outside has to be replaced in the file that uses it. `opening.py` does that with `NIGHT`, `ground` and `wreck` of `building/outside.py`.

### building/materials.py

- `FLOOR`, `WALL`, `CEILING`, `THING` and `FAR` are texels a metre in the light map.
- The scans are yellow with age. The tints take that out again, so that the colour of a room is that of its lamps.
- `NIGHT` is the walls outside: black with rain, so that the light in the windows counts.
- `TOP` is of the tables. Right under a lamp paler steel flashes with every kick of a gun: see `tools/flashes.ts`.
- `ENAMEL`: the shader tints the coat alone. Where it is chipped off, there is steel and rust.
- `CAST` is for the wheels of the winch.

### building/walls.py

- `holes` is what is cut out of the wall that runs along `axis` with its middle at `mid`: (a0, a1, y0, y1, kind).
- `face` is one side of a wall. `bands` are (y0, y1, mat) from the floor up. Cells above one another are joined where nothing is between them.
- `reveal` is the inside of a hole between the depths `n0` and `n1` across the wall.
- `trim` is a strip along a wall that stops at the holes.

### building/windows.py

- `CLEAR`: in the room `glass` the tint says something else. Red is a broken edge that catches the light, and green is dirt. Both go from 0 to 2: `build.py` stores the half, and the shader of the glass reads that as 0 to 1.
- `splinter` is the outline of a splinter that still sits in its frame, from one end of the side in the frame to the other: `r` to both sides of the middle, `l` long. `broken` is a corner somewhere along a side, a little out or in.
- `meet` says whether two outlines in one plane lie over each other. Two that stand side by side on one edge do not. When no sides cross and one is in the other, all of it is. The two ends are on the frame, where both begin, so they do not count.
- `shard` is a splinter of glass from its outline. Like the panes it is see-through and not in the bake. Its broken sides have a bright rim, and it is dirty where the putty was.
  - The rim runs along the inside of the broken sides, 4 to 8 mm wide at the corners, and fades to the inside and to the frame. Each side has its own slant, so one is bright and the next is not. The side in the frame has none.
  - Its triangles go out from the middle, because a corner may go in.
- `window` is a steel frame that has lost its glass, and a stone sill. `inner` is +1 when the room is on the high side of the wall. What is left of the glazing bars is bent where they came through.
  - One sees through the shards along the edge, so none may lie over another. Each gets smaller until there is room for it.
  - The shards have numbers of their own, because `b.rng` places everything that comes after the windows.
- In `high_window` some panes are gone. They are a mesh of their own, and not in the bake. One number is drawn and not used: it was a tint, before the glass read it, and so everything after it keeps its place.

### building/ground.py

- `noise` is smooth value noise.
- `ground` is even under the windows, where they climb. Under the walls it dives, or it would lie in the floor of the rooms.

### building/floors.py

- `floor` is a floor in one piece. Where a stain lies its grid is fine enough to carry it. `stains` are x0, x1, z0, z1, the step, and how much darker or paler the floor is at a place.
- `trail` is the way from the slip to the dock shutter.
- `worn` is what years, coal and salt water did to the floor of a room. It is worn pale where they went to and fro, and nobody has scrubbed along the wall since. In the cold store it is along the gutter and under the rack of the shift. In the boiler house it is coal that they trod in, and ash before the doors of the fires. On the slipway something came up the slip and went in at the shutter, and it was not clean.

### building/shell.py

- `shell` has the walls, floors and roofs of the four rooms. In the packing hall a rail goes along the top of the tiles. The slip has sides, down to its floor.
- `doors`: each has a steel frame round it, painted where the forklifts hit it. The slats of a shutter are each a shallow bow. The net of the gate is rope, knotted on the bias: x = p + t + s and y = s, or down for a `sgn` of -1, cut to the frame.

### building/things.py

What the rooms share.

- `crate` is a slatted fish box. The fish lie along it, or they would stick out.
- `stack` fills the box of a prop in the layout with fish boxes, untidily.
- `COD` is a cod from the tail to the snout: how far along, half as wide, half as deep. The step at 0.75 is the edge of the gill cover.
- `a_fish` is a gutted cod that hangs by its tail at the origin, or lies along -Y. Its head is down and its back is to +Z. `plain`: one of many in a crate. `part`: `body` or `head`, when somebody has cut it. `dim`: how pale it still is.
  - The seam of the grid runs along the belly. The gill cover is a flap: it reaches back on the sides and lies flat on the neck and under the throat. The lips of the cut along the belly hang open, and it is dark inside.
  - It is pale below and olive on the back, with spots, a pale line along the side and a shadow under the gill cover. The mouth is dark, and the cut shows flesh, and dark where the bone and the belly are. The eyes have gone white.
  - `fin` has both sides of a thin sheet between two lines of (x, y, z), with an edge torn by the ice. The head is down, so the fins hang towards it. The tail is gathered where the hook goes through.
- `cabinet` is a sheet metal cabinet on a wall: a body, a door that stands proud of it, two hinges, a handle and a roof that throws the water off.
- `prop` is a scan, put where `build.py` can find it.
- `dial` is a round face that looks to +Z.
- `tin` is a tin for fish. `label` is the colour of the paper round it. With `inside` it is open, and this is what one sees in it.

### building/packing.py

- The dead line is a rail over the tables with hooks, hung from the roof.
- Two stretches of `b.rng` are skipped. The 1,475 numbers once placed the things on the tables, and the 30 the five coats over them, whose three tubes each took two numbers for their place on the scan. `shift.py` puts all that there now, with chance of its own, and nothing else in the house moves for it.
- Between the rows there are drains. On the walls are water, current, and what people left.
- `table` has a lip, and its sheet is rolled round a rod along the edge.
- `conveyor`: the belt goes round a drum at each end, and there are a motor and a chain case.
- `clock` is where the shift clocks on: a clock, and the rack of cards. Most of them are still in the wrong half.
- `aprons` are oilskins: narrow at the hook, then shoulders, and folds that open towards the hem. They look away from the wall, to -Z.

### building/cold.py

- `ODD` is the rack with one that is no fish: the middle of it, and where it begins. `SHIFT` is the rack with no fish at all.
- The cold comes out of the coolers, and pipes go along the edges of the ceiling. There are blocks of ice in the corner.
- `shroud` is one among the fish that is none: as long as a man, sewn into canvas, and it hangs by the feet. `empty`: somebody cut it open, from the inside or not. `arm`: one has come out, and its fingers nearly reach the floor.
  - Its outline goes from the feet down to the crown: how far, half as wide, half as deep, and how far the front stands out.
  - The cloth gathers where it is tied, and sinks in between the legs. The arms are crossed, and the mouth was open.
  - It is frozen stiff, and the only pale thing on the racks, with what ran down and dried brown. An empty one ends in rags, and one sees into it.

### building/gantry.py

- `gantry`: old sheets fill the room under the stairs.
- `steps`: the walked slope runs through the middle of each tread.
- `rails` are the handrails: the boxes of the layout, drawn as tubes.

### building/boiler.py

- The trusses stand between the chimneys, and never in front of a window. Steam goes up from the domes into one main. There are tools on a board over the bench, one of them across the others, and a desk of gauges between the boilers, on the wall behind.
- `sack` is a hundredweight of coal: broad where it stands, tied at the neck, and one feels the lumps through the cloth. `low` is how far it has sunk into itself. It is dark with coal dust, and it stands on a wet floor. In its mouth one sees the coal.
- `a_boiler` has plates, each lapped over the next and riveted. Below the middle there is brick. The front is a plate with the fire behind it and a flange round it, with the fire door open and the ash door below. The mouth is 0.75 wide, and its middle is at y = 0.95. On top are the dome and the chimney.
- `tank` has three plates to a course, and no seam over a seam. The hole where a man climbs in to scrape it is shut with a plate and eight bolts, and the tap is below.

### building/slipway.py

- Rails and sleepers go down the slip, and it has an iron edge. The chain across it says: this far and no further. Its links are each turned a quarter from the last, and there are old floats on it. The mouth has a lintel, posts, and what grows on them.
- `haul` is the last net they brought up, still on the hoist in the mouth of the slip. There is somebody in it: knees to the chest, the back to the sea, and one arm that found a way out. Weed hangs from it.
- `winch` has turns of wire on its drum, and a big wheel with its pinion.
- `boat` is a clinker skiff that will not go to sea again. Its bow looks out over the slip mouth, and its numbers go from bow to stern.
  - It has eight planks to a side, each lapped over the one below, with a line of copper nails along the lap. The outside faces out, the inside faces in. Behind is the transom.
  - Four numbers are skipped for two battens that stood here. The cradle it stands on comes last.
- `nets` is a trawl, thrown on a heap: folds that run down from the top, the mesh of the last one spread over it both ways, the headline with its floats, and rope. In `at`, u goes from the top (0) down to the hem (1), and t goes round about, 0 to 1, from wall to wall.

### building/outside.py

- `outside`: the slip runs on between two arms of stone, and piles once held a jetty. One sees the wreck from the cold store and the boiler house too.
- `above` is what only an eye outside sees, in a shot from the sea: the roofs, the gables and the stacks. It is a room of its own, that nobody inside ever draws.
  - The numbers at its start are the eaves, and where the low part ends: at x = `west` before z = `mid`, at x = `cross` behind it.
  - `gable` is a piece of brick wall under a roof line: from the height `base` up to the line.
  - Saw teeth stand over the hall and the cold store: each goes up from the west and falls away in a wall of dirty panes. There is a wall in the step between the low roofs and the high ones, a gable over the slipway and the boiler house, and a flat roof beside it. Boards go along the edge of the roof.
  - Two iron stacks stand where the flues of the boilers come through, and wires hold them. Cowls on the ridge turn in the wind, and a tank stands on legs. Pipes bring the rain down, away from every window.
- `wreck` is the last boat that came back, on her side on the rocks: a dead hull, a wheelhouse, a mast with what is left of its wires, and a plank that came loose.

### building/lamps.py

The tide lamp turns in the game. Here is what it stands on: a plate at the wall, two arms, and a pipe with its cable. Its base goes back to the face of the wall.

### building/left.py

What the shift of 1961 left. It has chance of its own, so that nothing else in the house moves for it.

- `boot` is a sea boot of rubber. It looks to -Z.
- There are tins, packed and never shipped, and the ones that were still on the belt under the windows. `near` says how high they stand round each, with the wall behind the last row, and a tin that nobody can see is not built.
- The insulation of the cold store comes in sheets: a batten on every joint, and frost along it. A gutter goes down the middle aisle, with what ran into it.
- The bench is opposite the fires, with its seat at the wall. The boots stand before it, dry since 1961, and inside its box on purpose: whatever stands on the floor has to stop people. One place in the row is empty. There are a cap, a towel, and what they had with them to eat.
- There is coal that fell, and there are two oars and a hook for boats, on brackets.
- `trough` is where they washed: a trough of enamel under the pipes on the west wall, a tap for each. Its rim is rolled over, with round corners, and it is fed by the two pipes that come down from the main.
- `lantern` is a storm lantern, cold. It hangs by its bow from 0.33 m above y.
- `barrow` is an iron barrow, half full, and the shovel still in it. It stands along z, the wheel to the bunker's far end.
- `drying` is a net hung up to dry along the west wall of the slipway, from the rail under the roof down to the heap on the floor. In `at`, s goes along the wall and t down. The strings go two ways across, so that the holes are diamonds.

## litter.py

What lies about, hangs down and leans at the walls: at any place where a player stands there are at least five things of different sizes within three metres.

What lies on the floor is flat and stops nobody. What stands there stands in a box of the layout (its `look` is `things`). It has chance of its own, so that nothing else in the house moves for it.

- `OIL` is oilskin. `HIGH` is how far over the floor a flat thing lies, so that nothing flickers.
- **Flat on the floor.** Each is put at x, z on the height y of the floor. `flat` is a sheet that is seen from above, whichever way it was built. `paper` is pages of the books, tally sheets and labels, a few at a time. `rope` is a length of it, dropped: some turns, and the end that ran off. `slats` is a fish box that somebody stepped on. `net` is a piece of net with three corks on its line. `tins` are flattened tins and lids. `head` is heads of fish that missed the tub.
- **Standing, in a box of the layout.** `label` is paper on the long side of a box: a band of colour and what is written under it. `case` is a case for tins: boards, battens at the ends, the label of the house. `pot` is for lobsters: slats below, hoops over them, and net round it, the strings one way and the other. `pile` fills a box of the layout with what belongs to the room, and shots go by the box of the layout.
- **At the walls and overhead.** `peg` is a coil of rope on a peg of the wall, and its yaw is the way the wall looks, as in the game. `bundle` is cables from a to e, each sagging as it likes. `loose` is a cable that came down: it hangs, and its copper sticks out. `block` is a pulley on its rope, with a hook. `floats` is a bunch of floats in what is left of a net.
- **Who gets what.** `free` says whether there is bare floor at a place. The slip is not: the sea takes what lies there. `scatter` puts glass and weed under every window, for that is where they come in, then pegs with rope, notices, and what hangs from the roof. On the floor it goes on until there are enough different things round every place where somebody can stand. On the gantry and its landings things lie at the rails.

## shift.py

The packing hall as the shift left it: what lies on the four tables, and what hangs over the last of them. Each table is one step of the work, and each place on it was somebody's.

Along a table u runs from 0 to its length, east, and v from the middle to the south. Nothing here is rolled by chance, but for how crooked it lies.

- `HIGHEST` is how high a thing may be over a table, so that one sees who comes behind it. `test/world/look.test.ts` holds the build to it.
- **Small things, each at the origin.** `scan` is a scan on this table, and scans are not turned and moved with the rest. `stain` is what ran out and dried, or was spilled: flat, and at its edge it is the steel of the table again. `sheet` is paper with a hand of writing on it, and a corner that has come up in the damp. `book` is the foreman's, open at the night it stops. `scale` shows what lies in its pan, and nobody wrote it down. `empty` is a tin that nobody filled: one looks down into it. `slab` is a side of cod. `press` closes the tins, and one is still in it. `rag` was wiped with, and left over the edge of the table. `cod` lies on its side, with its tail at (x, z). With a yaw of 0 its head is in the east.
- **`cutting`.** The near table on the left. Everybody stood here with a knife. Who stood at the end had just taken the head off. Opposite, somebody had finished, wiped, and stuck the knife where it belongs. One has a side of it done, and three more on the tray. One left in the middle of a fish, and took nothing along.
- **`packing`.** The near one on the right. From here the rows are full up to where it stopped. Beside them are the next tin and the one that fell. The scale has its face to whoever comes in, and to the lamp.
- **`salting`.** The far one on the left.
- **`closing`.** The far one on the right, under the coats. Here sat the foreman, with loose sheets, blown about since. What was ready to go is a wall of tins that somebody has taken from. There is bread for the middle of the night, in its tin.
- **`below`.** On the shelf under a table, where nobody tidied up.
- **`clothes`.** Five hooks over the last table, from the west. From across the room they stand there.

## cloth.py

How oiled cloth falls: points with links between them, let go on a hook until they hang still. It needs only numpy, and the same numbers give the same folds every time.

- **`sheet`.** `p` is (m, n, 3) as it was worn or cut, and it gives back the number of each point. `closed`: the last column is sewn to the first. `skip`: (m, n) of cells that are cut out. `side`: -1 stays before the hook, +1 behind it. `stiff`: how much a hand's breadth of it wants to stay flat, a number or one for each row. A thread is there when one of the cells beside it is.
- **`pin`.** Holds each point of `a` to the points of another sheet that lie next to it.
- **`fall`.** `hooks` are the points that hold it, and `where` is at which place each of them ends up.
  - The links are in groups where no point comes twice, so that a whole group moves at once.
  - Nothing gets further from its hook, which is the nearest one along the cloth, than the cloth between them is long. Points in a hole belong to nothing.
- **`_out`.** A sleeve hangs beside the body and not in it. The body is taken for an oval at each height.
- **`rows`.** `shape` has rows of numbers, the first of them how far down. They are spread evenly along the cloth, `gap` apart.
- **`round_the_body`.** From (down, half as wide, half as deep) to points. Column 0 and the last meet in front, at -Z, and it goes round by +X.
- **`along`.** A tube round a path, for a sleeve or a leg.

## coats.py

What the night shift took off: five things of oiled cloth on five hooks. `cloth.py` lets them fall. This says how each is cut, how it was hung up, and what years of work did to it.

- **`piece`** gives a `Piece` for a number, in the order of the hooks, from the west. Those under the lamp are the dark ones. Its `parts` are a list of (points, normals, colour, how far it swings, cells that are cut out, what it is) in metres round the hook, which is at the origin. Everything opens to -Z. The normals look along (d/dj) x (d/di), and the other way for what is `inside`.
- **`cloud`.** Noise without a seam, in space: stains and dirt.
- **`colour`.** Dirt from the hem up, stains, and pale where the folds have rubbed the oil off.
- **`cloth`.** `inside` is the cells that are seen from within as well, because one can look into them: a row of cells or all of them.
- **`strip`.** A band of cloth that is sewn on, along a line of the sheet `p`. `i` and `j` say where, in rows and columns.
- **`lump`.** A clasp, a buckle, a knot: a small box on the cloth.
- **`coat`.** One may have a tear up from the hem. There are two layers on the shoulders. Down the front are the flap over the clasps, and the edge. One clasp is gone. Then come a yoke across the back and the shoulders, side seams, and pockets with a flap.
- **`trousers`.** Bib and braces. The legs stand a little open, as they do when a coat of oil has gone hard. The braces go from the corners of the bib over the hook to the back.
- **`apron`.** Black rubber, by the loop that goes round the neck.

## opening.py

Paints the two outside pictures of the opening: the cannery from the sea, and the walk along its windows. The building is the one of `cannery.py`. What stands round it is only in these pictures: scans at a size no game could draw, real lamps, wet surfaces and haze, lit by Cycles.

`pip install bpy pillow numpy fonttools brotli`, then

```sh
node tools/world/export-layout.ts layout.json
python tools/world/opening.py layout.json SCANS public/world [--only sea|windows|sky] [--width 3840] [--samples 128] [--again]
python tools/world/opening.py layout.json SCANS out --look out/sea.jpg@sea:0.5 [--width 960] [--samples 32]
```

`SCANS` is the folder that `build.py` uses. What is missing there is fetched from Poly Haven (CC0). With `--look` it paints a whole picture as a trial, with a sea of its own. With `--again` it only makes the files anew, from what was painted last.

A picture knows how far away each of its points is, so the game can move its camera a little in front of it (`src/world/plates.ts`). The water and the smoke are not in it: those are live.

### Scans and surfaces

- **`fetch_model`.** The Blender file of a scan with its pictures, as Poly Haven keeps it.
- **`model`.** A scan as a collection that can stand in many places without taking more room. `keep` says which of its objects, by a part of their names. What Cycles would cut finer by itself takes all the memory there is, so it goes one level deep at most.
- **`Tree`.** Shader nodes, written like a sum. `tint` is colour times colour, or colour times number.
- **`rained_on`.** Rain on a surface: darker, and with a thin film that shines. Where it runs together the relief drowns in it.
- **`surface`.** One layer of the building. Tint, wetness and roughness come with its points, as in the game. Outside there are a hundred years of rain: soot in large clouds, streaks under the gutters and sills, green from the sea at the foot.
- **`scanned`.** A small scan out of props, with its own three pictures.
- **`drenched`.** The scans from Poly Haven were dry on the day. It puts the same film of rain on every material of a collection.

### The building

- **`mesh`.** Triangles in the game's axes. Attributes are a number or a colour for each point.
- **`cannery`.** All of it, with its rooms: through the windows one sees what is really there. The ground and the wreck are left out, because both are built anew, finer, for these pictures.
- **`glass`.** Panes nobody has washed since the war: half of the light goes through, the dirt takes the rest and glows with it.

### The shore

- **`put`.** A scan, its origin at a place of the game, turned as the game turns: 0 looks to -Z.
- **`PATH`.** Along the wall, from x to x and as far out as z: the second shot goes there, and so did they who worked here.
- **`bed`.** How high the ground is: the shore of the game, with the stones that its own ground is too coarse for, and trodden flat along the path.
- **`shore`.** The path, two centimetres from point to point, with the stones of the scan raised from it, and the water that stands between them.

### Light and sky

- **`bulb`.** What one sees of a lamp. Its light comes from a lamp of Blender's in the same place, which is a hundred times quicker to paint.
- **`rooms_lit`.** The lamps of the game in the rooms.
- **`heading`.** Clockwise from north, as one turns to the right.
- **`night`.** A panorama of a clouded evening as a clouded night: colder, deeper, and with a moon where the sun was. The middle column looks along the shot, and the light is linear. The sun stood at another height, so the whole dome is tipped, and only overhead it is drawn together.
- **`heaven`.** The sky as the light of the scene. `seen` is how bright it is for the eye itself. What it lights gets more, as film would.
- **`haze`.** Wet air over the sea. The lamps stand in it with a glow round them.

### The camera

- **`frame`.** Where the camera is at a share of its way, and its axes: ahead, right, up. In the game's space.
- **`camera`.** A camera that sees from x0 to x1 and from y0 to y1, as tangents from the axis of the shot.
- **`render`.** The picture as light: rows from the top, red, green, blue and how much hides the sky.
- **`shown`.** Light as the game shows it: the curve of `src/fx/tone.ts`, without the turns of colour.

### What stands there

- **`dressed`.** What the game leaves off the walls outside, because nobody ever sees it there: lamps on a bent pipe (where on the wall, and how far out), planks over the low windows, nailed on in a hurry, and a rail along the arm of the slip, up to the pier.
- **`sign`.** The name of the place, painted on the wall in plain full letters: two lines with room between them. `dots` is points of the picture for each metre. Beside each word are, in metres, a capital letter and the air between two.
- **`rocks`.** Broken stone round the foot of the walls, tipped there to hold the sea off, and a few ledges that were there before. `stone` turns a scan any way up: the same one is another stone each time. What is too small to hold anything off lies between them and on the path.
- **`things`.** What they left along the wall.
- **`scene`.** The pier goes out from the corner of the building, with a lamp at its end. Two lights need a reason.
  - What the three lamps over the name throw back from wet air and wet wall falls on the wall only, or it would hang in the mist as a slab of light.
  - The light of the windows stands behind the panes, and once more in front of them for the stones and the mist, since the dirty glass holds most of it back.
- **`water`.** For a trial. In the game the sea is live: there this one only throws light at the shore, and cuts off what lies under it.

### The pictures

- `MOON` is how high the moon is over the sea, in degrees. It is the same in both shots, since they share one picture of the sky.
- `SHOTS` says how far each picture goes across and up, as tangents from the middle. A window of 21:9 and a phone held upright both have to find something there.
- `QUALITY` is that of the files, 0 to 100. All of them together have 1.2 MB.
- The light in a picture is log2(1 + `FINE` * light), as a part of what it is for `MOST`.
- **`far_off`.** How far each point is from the camera, straight ahead. Glass counts as a wall.
- **`solid`.** What hides the sky by itself, without the mist: sharp, and not a guess from a few hundred rays that got lost in it.
- **`soft`.** v, as an even mean over r points each way that counts w of each.
- **`grid`.** One number for each corner of the net that the game stretches: where something ends in front of something else, the nearer of the two, so that the net tears behind the edge and not on it. Where there is nothing, it is what is next to it, a little way outwards. Beyond that is only mist, as far away as can be.
- **`paint`.** Two pictures of a shot, what is close by and all the rest, for the camera in the middle of its way. Beside each is how far away it is, and how it looks in a stroke of lightning: the same once more under a sky that is white all over and a stroke high on the left, without a lamp.
- **`pack`.** The files of a shot, from what was painted last. Each is cut to what is in it, and where only mist is up there it ends softly. Both nets are in one small picture, and both strokes in another, one over the other.
- **`paint_sky`.** It uses the same full 4K panorama and grade as the lights of Cycles. The shader draws the moon and turns the panorama with it for each shot.

## signs.py

Paints the signs on the walls: `python signs.py OUT`. It makes sixteen cells of 512 x 256: cell N is `SIGNS[N]`, and the last two are its `STENCILS`. The `SIGNS` of `src/world/layout.ts` say where each hangs, and name it by that number.

It needs pillow, numpy, fonttools and brotli. The lettering is set in the game's own fonts (`public/ui/fonts`, SIL OFL), as a picture.

- A cell is drawn three times as large.
- A sign has the colour of its plate, or `None` for paint straight on the wall, then the ink, the font and the lines (text, size as a part of the height). One of them has the name of the place, which nobody bears.
- `STENCILS`: two more are painted through a stencil and have no words, the shoal on the wall of the packing hall and the last one in it. Their outlines are in parts of the width, with y up from the middle: the first is paint, the others are left out of it, such as the gill, the line along the side and the hem of his coat. Then comes where the back ends and the pale belly begins.
- **`sign`.** Enamel chips off at the edges and round the screws, and rust runs from there. The colour goes on under what cannot be seen, so that there is no dark rim where the picture is filtered.
- **`round_`.** No corner is quite sharp in a stencil cut by hand.
- **`stencil`.** Two stencils, one for the back and one for what is pale below. The second never sat quite right. Round the eye the paint is still thick.

## textures.py

Packs the scans into the files the game loads: atlases of layers that the game cuts into array textures, and the sky. `python textures.py SCANS OUT [--only surfaces|props|sky]`.

`SCANS` holds one folder for each asset: from Poly Haven as `fetch_scan.py` of the skill threejs-photogrammetry makes them (`.claude/skills/threejs-photogrammetry/scripts/`), from ambientCG as `fetch_ambient.py` does.

- **`atlas`.** Four layers in a row, from the top.
- **`even`.** A surface without its large light and dark places, by which one sees that a tile repeats. It goes round the edges, as the tile does.
- **`slopes`.** Normals without their z, as grey: x of every layer in the upper half, y in the lower. WebP keeps colour at half the size only, and the relief would turn to blocks.
- **`glb_images`.** The colour, normal and metal-roughness images of the first material of a `.glb`.
- **`surfaces`.** The relief is half as wide as the colour: nobody sees it, and it takes a quarter on the graphics card.
- **`props`.** These scans carry no occlusion.
- **`radiance`.** A Radiance `.hdr` as float RGB. It reads the run-length form that Poly Haven writes.
- **`sky`.** A storm by day, graded to a storm by night. It is the full 4096 x 2048 from the 4K panorama. The lower half is never seen: it is sea. There is more depth between cloud and gap, then the colour of a night with a moon behind it.

## fetch_ambient.py

Fetches a material from ambientCG (CC0) in the form that `textures.py` reads: `Diffuse.jpg`, `nor_gl.jpg` and `arm.jpg` (occlusion, roughness, metal). `python fetch_ambient.py Metal037 SCANS/Metal037 [2K]`.
