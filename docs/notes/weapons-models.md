# Notes on the Python scripts of the weapons

What the scripts in `tools/weapons` cannot say by themselves: how to run them, units, where dimensions come from, what was taken off a downloaded model, and traps. By file and function. The TypeScript tools are in [weapons.md](weapons.md).

How a gun is made step by step is in [tools/weapons/models/README.md](../../tools/weapons/models/README.md), what is in the file of the arms in [tools/weapons/hands/README.md](../../tools/weapons/hands/README.md), and what a gun file must be in the end in [docs/GUNS.md](../GUNS.md).

Everywhere, unless a note says otherwise: lengths are metres, the gun lies as in the game (the barrel along -z, y up, x to the right), and the origin is where the web of the right hand meets the grip.

## Three sets of scripts

- `models/`: the guns that are shipped. Each has a recipe of its own, and `shop.py`, `metal.py`, `engrave.py`, `emblems.py`, `finish.py` and `shade.py` are the workshop they share.
- `hands/`: both arms, `public/weapons/arms.glb`.
- `build.py`, `guns.py`, `kit.py` and `hand.py`: the first guns, the knife and the old hands. The guns are not shipped any more, but the hands are baked around their shapes, so they stay in `guns.py`.

`import bpy` comes first in every file that needs Blender, also where the name is never used: `mathutils` only comes with it.

## Running them

The guns, from the root of the repository. How to set up `.venv`, with the versions, is in [the README of the workshop](../../tools/weapons/models/README.md). The raw models are in the private repository of raw files (branch `raw-models`), and never go into `public/`.

```bash
.venv/bin/python -B tools/weapons/models/gullscare.py <raw> <out.glb>
.venv/bin/python -B tools/weapons/models/keelhauler.py <anything> <out.glb>
.venv/bin/python tools/weapons/models/emblems.py <picture.png> [name ...]
```

`keelhauler.py` needs no raw model, so its first argument can be anything. With an `.npz` instead of a `.glb` it writes the shape alone, for a quick look. `emblems.py` shows the emblems on worn steel.

The arms. `python3.13`, `bpy` 5.1.2:

```bash
git clone --depth 1 --single-branch -b raw-models https://github.com/marginsystems/drowned-shift-private-assets.git /tmp/raw-models
python3.13 -m venv /tmp/arms && /tmp/arms/bin/pip install bpy==5.1.2 scipy scikit-image pillow
/tmp/arms/bin/python tools/weapons/hands/build.py /tmp/raw-models /tmp/arms-work
```

The second folder keeps the leather it downloads and the slow steps: `sleeve.pkl` (the cloth, 3 minutes) and `grips.pkl` (the grips, 1 minute). Delete one of them after a change to `sleeve.py` or `grips.py`. Neither folder may lie in the repository: the raw model is not ours to pass on as it is.

The knife and the old hands:

```bash
python -m venv .venv && .venv/bin/pip install bpy
.venv/bin/python tools/weapons/build.py              # every gun, the knife and the hands
.venv/bin/python tools/weapons/build.py pump hands   # only these
.venv/bin/python tools/weapons/build.py joints       # only where the fingers bend, without a new bake
node tools/weapons/knife-hand.ts                     # after the hands or their joints: the one hand that is shipped
```

With `THREADS=1` several can run at once. The result is the same for the same version of Blender.

## models/shop.py

From a downloaded model (glTF, triangles, one texture sheet) to `public/weapons/<gun>.glb`. A recipe takes the parts apart, puts them on the axes of the game, wipes out every mark of the real maker, cuts our own emblem, wears the finish down and writes the file. The sheet keeps its layout. All work on it is done at 4096 dots with the place in space of every dot at hand, so wear follows the edges, and an emblem has the size it has in millimetres.

- `tone`: a colour such as `#40403e` as light (linear).
- `Mesh`: triangles with their own corners. `pos` and `nor` are (n, 3, 3), `uv` is (n, 3, 2) with v down, `part` is (n,), the number of the loose piece.
- `inside`: what a buffer or a picture of a `.gltf` holds: from a file beside it, from its own text, or from a piece of the buffer.
- `refuse`: `read` and `skins` take plain files: one `.bin` beside the `.gltf`, triangles, no compression, no skins, no morphs. Anything else is named here at once, instead of a gun that is wrong somewhere.
- `called`: a material need not have a name, and a mesh need not have a material. That one is called `''`.
- `read`: the name of the material and its mesh, in the space of the file. `by='node'` goes by the name of the node, for files that have their parts as nodes. The triangles of a mirrored part would face inwards, so they are turned.
- `skins`: the name of the material and its (base, normal, orm), ready for `Paint` or `relay`. A material without a picture gets a small even one. A file may turn each picture down with a factor, and without a picture the factor is all there is. The red channel is only shade if the file says so. Otherwise it may hold anything, and the shade may lie in a picture of its own.
- `loose`: numbers the pieces that do not touch, the largest first.
- `rounder`: an edge whose curve leaves it by more than `off` metres is split there, up to `times` times. The curve comes from the normals. Where two faces meet in a crease it runs along both of them, so that the mouth of a barrel turns into a circle. Flat stays flat.
- `Sheet`: where every dot of the sheet lies on the gun. `at`: which triangle, -1 for none. `pos`, `nor`: the place and the way it faces. `grain`: metres per dot along u and v.
  - `slopes`: a field of heights in metres as the two slopes of a normal map, y up. There is none across the border of a piece of the sheet: two pieces may touch there and lie far apart on the gun. The far border of the sheet is no neighbour.
  - `edges`: points along the outer edges that are sharper than so many degrees, one every half millimetre, and how sharp each is, 0 to 1. A border where the surface just ends is left out: on a model that is mostly a joint, and wear would draw a line around every part. `rims=True` takes those too.
- `near`: 1 on the points, 0 at `reach` metres from them.
- `noise`: soft chance in space, -1 to 1, without a seam anywhere. `size` is the size of the largest lumps in metres. `field` is the same on the whole sheet, made at half its size.
- `scratches`: hair scratches over the whole sheet, 0 to 1. `along` is the share that runs up and down or across.
- `islands`: the number of the island on the sheet for each triangle: what hangs together there and on the gun.
- `relay`: lays every island of several meshes out anew on one sheet: for models with several materials, and for those whose halves share a place.
  - `sources`: a list of (Mesh, pictures), with pictures as (base, normal, orm), or None for new pieces, whose uv is in metres or any even scale.
  - `weight(mesh)`: how large the island of each triangle gets: an array, 1 is usual, 2 is twice as sharp. By it the sheet goes to what is seen.
  - It returns the joined mesh, its `Sheet` and the `Paint`, all on the new sheet. Dots per millimetre are the same all over, but for the weight. `cell` is the grid for finding room, in dots.
  - A picture is smoothed first where the new place is smaller than the old one. A turned island has its slopes turned with it.
- `shaded`: the shade in the corners as a picture of N x N dots, 0 to 1, baked in Cycles by `shade.py`, for a model that came without it or that got new pieces: `paint.shade = shaded(mesh)`. Leave out what moves away in the game, or its shade is left behind on what stays. `reach`: from how far something still shades.
- `Paint`: the pictures while we work: light (linear), slopes of the normal, rough, metal, shade.
  - `wipe`: puts a clean piece of the same sheet over a mark, in dots of the 4096 sheet. The piece comes from (`from_x`, `from_y`).
  - `to`: mixes in another finish, `k` is how much of it, 0 to 1. `cut`: heights in metres go into the normals.
  - `pictures`: fills the gaps between the pieces, takes it down to its size and gives colour, normal and pack as bytes. What gets too small to see as a slope goes into the roughness, or a fine engraving glitters.
- `lathe`: turned around z. `points` are (z, radius) from one end to the other, along the outside. The faces look away from the axis if z falls, and at it if z rises, as in a bore. `rect` is x0, y0, x1, y1 on the sheet in shares of it: around goes along x, along goes along y.
- `write`: `nodes` are a name with (Mesh, the place of its origin), and `barrel/shell` for a part that hangs on another. `marks` are a name and a place. It goes through `pack.ts`. Corners that are the same to 5 micrometres, half a degree and an eighth of a dot are one point.

## models/metal.py

A small machine shop for the parts of a gun that are cut anew: rods and tubes, plates and blocks, milled into one another with real, soft edges. It is used like this:

```python
metal.AXIS = 0.026                                              # the height of the bore: what is round about it is unrolled on the sheet
o = join(rod(0.015, -0.2, 0), flat(outline, -0.01, 0.01), how='UNION')
o = join(o, rod(0.009, -0.3, 0.1))                              # takes the bore out
mesh = finished(o)                                              # soft edges, true normals, its place on the sheet in metres
```

- `loft`: a skin over rings of points, (rings, points around, 3), closed around. `out` is a point for each ring that lies inside, or None for the middle of the ring.
- `facing`: turns the triangles the way their normals look and leaves out those without a size. `outward` lets a skin look away from what `centre(pos)` gives.
- `sweep`: a rod along a line of points. `radius` is one number, one for each point, or a function of (far, angle).
- `bend`: a soft line through the points, n steps of equal length. `bent`: a line with round corners of radius r, as a rod is bent over a mandrel.
- `turned`: on the lathe around the axis of the gun. `points` are (z, radius), and it is an outside if z falls. `laid`: a piece turned around z, laid along `way`, x or y, through the origin.
- `chart`: lays a piece out flat, in metres: what is round about the axis is unrolled and open at the bottom, the rest is seen from the six sides.
- `solid`: a closed body from rings of points, the first and the last are its ends. `rod` is round and along the gun. `flat` is a plate with an outline of (z, y) from x0 to x1, `tall` a block with one of (x, z) from y0 to y1, `bar` a bar with one of (x, y) from z0 to z1.
- `oblong`: a rectangle with round corners, w and d are half its sides. `rounded`: an outline with its corners rounded, r is one radius or one for each.
- `finished`: takes the sharpness off the edges. What is flat stays flat up to its edges, and what was turned is truly round, however the cuts went through its faces.
- `skin`: the surface F(u, v) over two rows of numbers, both open.

`netmender.py` came first and has its own copies of most of these.

## models/engrave.py

The tools of an engraver: a plate of metal or wood as a field of heights, in millimetres, y up, the middle at (0, 0). What is cut into it has real depth, and the light of the game finds it there. Everything on the guns is drawn with these from numbers, so it is ours and can be made again.

- `curve`: a soft line through the points (Catmull-Rom), n steps of equal length.
- `Plate`: `high` is millimetres above the face, below 0 is cut away. `touch`, 0 to 1, is where the finish has gone first. `inside` is what belongs to the picture. `kind` is what it is made of, the number in `ink` while it was drawn: 0 is the plate itself, 1 an inlay.
- `text`: letters as a mask. `tall` is the height of a capital in mm, (x, y) the middle of the line, `gap` mm more between two letters.
- `sink`: takes the ground away inside the mask, and the wall leans over `wall` mm. `engrave`: cut with a pointed tool, deeper where the shape is wider, at most `deep`. `stroke`: one pull of the graver, which swells and thins out. `ends` is the share of the width at the beginning and at the end.
- `feather`: a rounded blade with a quill and barbs over what is there. `base` is how high its edge lies, `rise` how much higher at its tip. `lump`: a rounded body: a head, a breast, a beak. `rope`: two strands laid around each other along a line. `punch`: the ground beaten matt with a round punch.
- `proof`: how it looks on worn steel under a lamp from the upper left. For the drawing board only.

## models/emblems.py

What is cut into the guns. One idea for each, from a fish cannery on a tidal island.

- `wing`: `arm` is the front edge from the shoulder to the wrist, `trail` the back edge from the tip of the wing to the body. The long feathers fan out from the wrist, the others stand side by side along the arm.
- `fish`: a herring along a line, from the tail to the mouth, in brass: the company pays in tokens, and a token melts.
- `gull`: it dives away to the left with a herring in its beak, seen from above and a little from the side. The order matters: back and breast in one, feathers from the tail to the neck, neck and head, small feathers over the seam so that the neck grows out of the back, the lower half of the beak, the fish, and the upper half with its hook over it.
- `rack`: the pole that the herring dry on. One of them is gone, and its loop hangs empty.
- `frame`: the ground of a panel with cut corners and a rope around it. `gullscare`: what that gun is for. `bait`: one herring let into the top of the receiver, where the eye rests.

## models/finish.py

The finishes of the cannery's armoury. Every gun gets its steel, wood, brass, rust and dirt from here, so that they hang on one wall and look it. Masks are pictures of N x N dots, 0 to 1 or true and false. Lengths are metres, on a `Plate` they are millimetres. The order matters:

```python
b = Bench(sheet, paint)
b.wear(steel, mesh)                                 # first: where edges are worn
b.blued(steel, hands=..., rub=..., damp=...)        # then the steel
b.walnut(wood, mesh, (1, 2), grip=...)              # and the wood, with the numbers of its pieces
b.relief(plate, where, a, b)                        # an emblem, cut in, with brass for what was drawn with ink = 1
b.letters(plate, where, a, b)                       # engraved words
b.stencil(plate, where, a, b)                       # worn paint
pictures = b.pictures()
```

- Colours: `BLUE` is blued steel and `BROWN` where it has turned brown, `GREY` thin blueing, `BARE` bare steel, `BRASS` an inlay, `SILVER` polished relief, `PALE` wood without its oil, `GRIME` wood full of dirt.
- `Bench`: `broad`, `middle`, `small` and `speck` are soft chance of 6 cm, 14, 3.5 and 1.6 mm. `along` is streaks along the gun. `high` is what is cut or worn away, in metres. `inside` is where nothing reaches: neither sleeve nor rust nor paint.
- `wear`: finds the edges that a sleeve, a hand or a table reaches. `timber` is a Mesh of the wood: steel that lies against it stays dark. `holes` are (n, 4) places and radii that nothing gets into, such as the slots of screws. `rims` are pieces whose open border can be touched, see `Sheet.edges`.
- `blued`: blued steel that has stood in salt air. `hands`: carried here, thin and grey. `rub`: something slides here, bare in streaks. `damp`: more rust. `keep`: how much of the light and dark of the model's own picture stays. For parkerised or painted steel give another `base` and add to the roughness after. The wear is no soft cloud: it is thousands of small rubs, denser where more hands go.
- `white`: steel in the white: a bolt, a chamber, a bore. `soot`: burnt powder, `k` is how much.
- `walnut`: `grip` is dark and smooth from hands. `worn` is how pale the edges are, a number or a mask. `parts` are the numbers of the wooden pieces.
- `lay`: a plate on the gun. a, b are millimetres to the right and up from its middle, for every dot. It returns the height (m), the touch, what belongs to it, and what is brass.
- `relief`: the ground is dark and matt, what stands highest is polished by eighty years of sleeves, inlays are brass. `letters`: bright at the walls and dark at the bottom. `stencil`: by `plate.touch`, flaked off in places, and more of it stays the higher `left` is. `painted`: the same with a mask of your own. `carved`: cut into wood with a knife, or burnt in, dark with years of hands.
- `oiled`: the last step for all steel. By the light of one lamp an even grey looks like paint: the flat has to go dark and shine, and only what is rubbed bare may be bright. `dark` and `edge` are how much of the light of the flat and of a bare edge is left, `gloss` how much of the dullness. It takes half of a bright inlay away again, so recipes paint their silver at 1.7 to 1.9 times its light.

## models/shade.py

`python shade.py <in.npz> <out.npy>`: how much of the sky each dot of the sheet sees, baked with Cycles. `shop.shaded` calls it.

## What the recipes have in common

- `paint`, and `far_` in `netmender.py`: like `Paint.to`, but for the dots of `k` alone, with everything given for those. The sheet is large, and what is worked on is small.
- `weight`: how much of the sheet a piece gets. An island goes as a whole. What is turned away from the eye, and what lies inside, gets little.
- The shade is baked without the parts that move.
- Wear on edges comes and goes: here bare, there still blue, and corners go first. Paint goes from blunt edges too (`sharp=17`).
- What stands behind a sight has fine lines across it, so that no lamp shines in the eye.
- `grained`, `last`, `rest`: the last pass of the emery cloth, too fine to see for itself.
- `facing_to`: something made around z that looks along -z is turned until it looks along `way`, and put at `at`. `screw`: a slotted head. The slot is real, so it is dark by itself. Only the heads on the side that is seen (`seen`) get one.
- `timber`: walnut out of one tree: rings about an axis beside the piece, pores that run with the grain, and oil. `along` is the way of the grain. Every fibre begins somewhere else, or the lattice of the noise shows as bricks.
- `line_of`: letters that keep within `wide` mm, smaller if they have to be.
- Of a magazine only the top cartridge is a part: the game hides it when the magazine is empty.

## models/gullscare.py and models/yard.py

- `D`: the notes on where things lie on the sheet are for a picture of 1500 dots.
- `SCALE` keeps trigger, wrist and walnut fore-end in their original places. Nobody sees the inside of the receiver from close by, so it gets a third of its place on the sheet and a shell gets the rest.
- The brass bead sits on the new ferrule, at the centre of the original sight line. The head of the shell has a flat chart of its own for the stamp and the primer: unrolling a disc makes every scratch converge on its centre and squashes the letters at the edge.
- Wiped out: maker, town, model and calibre on the barrel and once more on its inside, the serial number, and the name on the butt plate.
- Drawn on it: the emblem on the left side, one more fish behind the matted rib where the eye rests, what it is booked under on the right, and by the cheek one little gull for each, counted with a gutting knife. The stamp on the heads is read from the breech when a shell has seated.

`yard.py` has the two barrels, the swinging fore-end, the standing breech and the top lever. Each assembly is a single mesh on the original atlas.

- It reads the numbers of `TWIN` out of `src/weapons/gullscare.ts` as text, the same ones that the animation and the muzzle use. So they have to stay literals there.
- `SILVER`: where the brushed metal of the primer lies on the sheet. `steel`: the three pairs of faces go onto clean strips of the original maps, away from the lettering. The yellow metal shares the sheet with the shell heads.
- `tubes`: the bore passes through separate chamfers at each end, and the brass rim sits in the wider counterbore at the back. `standing`: two narrow cheeks either side of the hinge leave the swinging lug free to turn, and two striker bushes face the primers in the closed gun. `block`: a separate brass crescent hugs the edge below each chamber, clear of its rim rebate.
- `twin`: shortens the old receiver in front of the trigger and lowers the tang beneath the top lever without shifting the grip or the guard. The old magazine well in the walnut is capped.

## models/tallyman.py

- `part`: one node of the file on our axes. In the file the barrel looks along x. `turned`: around x through (y, z).
- `SCALE` and `LONG`: a little larger than it was and with a longer grip, because the hands are made for that. A magazine is as long as its grip.
- The barrel and its sight stood 0.55 mm to the left in the model. One screw of the left grip makes room for the tag. The rounds are all the same, so they share one place on the sheet.
- `SIGHT`: a wider notch and a stronger post, both of the same height, which one can find in a dark hall. The dots are old bone.
- `TAG_AT`, `TAG_A`, `TAG_B`: y and z, half the length and the height of the brass tag, which follows the round of the grip.
- `film`: a soap film over the hole, only the rim of `v` counts. `clean`: like `wipe`, but the clean piece takes on the light and the shine of the place where it comes to lie, and the slopes run on through it. `along`: for half a word that lies across an edge: takes colour, dullness and slopes from (dx, dy) further along that edge.
- Wiped out: "Military Issue, Kal. 9mm" on the slide, the number of the frame, "9 ROUNDS, Kal. 9 mm" on the magazine and its shadow, the F of the safety, the numbers of the rear sight, half a word under an edge and where it begins round the corner, a crescent on a disc that was only in the slopes, and "9mm LUGER" on the cartridges.
- The slopes came as a JPEG, and on oiled steel its small squares show. What is nearly even gets even, what is an edge stays.
- `shaky`: no tool runs through steel like through butter: the rims get rough and the depth uneven.
- `fives`: one count in somebody's hand: four strokes and one across. `lean` is how the hand slants, `wild` how unsteady it is in mm, `passes` how often the tool went along, `rise` how much the fifth goes up, in shares of the height.
- `count`: the left side of the slide, from the muzzle back. Every hand has its own tool and time: a cold chisel and all day, a small three-cornered file in the left hand, a gutting knife in a hurry, and since the water came a nail. The last count is not full yet. Where the thumb cocks it, the one who has it now goes on counting.
- `scratched`: `age` 0 is today, bright, with a burr along the rims, and 1 is worn soft by eighty years of sleeves, with dirt in the bottom.

## models/netmender.py

- `AXIS`: the height of the barrel and the tube. `FRONT` and `REAR`: the sleeve that holds the barrel and the magazine. `FACE` and `FLOOR`: the left side of the housing, and the ground of the panel in it. `NET`: the radius of the face of the jacket, and the cords stand out of it. `ARC`: half a mesh, around. `AA` and `BB`: half a mesh in mm, around and along.
- `window`: a hole through the wall of the tube, seen along `angle` degrees above the right side. Its outline is (z, up).
- `net`: the jacket is a net cut out of steel tube, as (meshes, rows, around, 3). The skin looks up on the crown, over the shoulder down into the hole, and inside. At both ends the halves of the outermost meshes stay whole.
- `hold`: the oval of the grip `s` metres down from its top, as thick as `out` over its core. `pressed`: the outline of the magazine: round corners, and two long grooves pressed into each side.
- `cord`: rope of three strands in millimetres on a face, laid at `place`, a function of (right, up, out) in metres. What lies under the ground is left out. The knot in the panel is a sheet bend, the bight of the old mesh in steel and the new twine in brass.
- `meshes`: for every dot how far beside the middle of its cord and how far along it, in mm, and how far from the next knot, around and along. `strands`: the lay of a rope, -1 to 1 across it: 0 in the grooves between the strands, 1 on top of them. `small_knot`: the same knot, its ropes as heights seen from above in mm, kind 1 for the new twine. `lie`: heights in mm, whether there is something, and what is new.
- `MEND`: one mesh was torn and is done again in brass, on the upper left between the housing and the hand.
- `sleeve`: the net runs on over it, cut with a graver, and gets thin towards the rear. `tally`: one mesh for each, scratched into the magazine with a netting needle. `tarred`: no turn lies strand on strand with the one below it. `cork`: corks of a net against the shoulder, with pores longer than wide, and a band of paint around the middle one, by which every boat knew its own net.
- The magazine is phosphated, grey and dull, and the well has drawn its stripes on it.

## models/breakwater.py

- `AXIS`: the height of the bore. `BREECH`: the face of the chamber. `REAR`: the end of the receiver. `SEAM`: the height where the wood of the stock ends and the steel or the wooden handguard begins. `LATCH`: z and y of what the catch for the bolt turns around.
- `LINES`: from the nose to the butt, in mm: the place, the lower and the upper line, the height of the widest place, half the width. `square`: the upper half of the stock is boxy under the receiver and round behind it.
- `stock`: the skin of the stock at a place along the gun. `a` is the angle: 90 degrees is up, 0 is the right side. `over`: the handguard, v from 0 on the right to 1 on the left. It is let into the stock and has a groove for the eye along its top. `contour`: the whole outline of the wood as (x, y), a little further out.
- What lies under the receiver nobody sees, so it is taken away. Through the well of the magazine one looks up into the steel.
- `TIMBER`: the stock, with the cap at its front end, which is part of `nose-under`, and the two halves of the handguard.
- `SLOTS`: how far each screw is turned, the same in every run. The tang lies in the wrist behind the receiver and its screw holds it all together.
- `surf`: the left side of the stock, the muzzle to the left: a sea that rises, curls over and breaks on the wall with its light. Cut with the gouge, laid out with silver wire, the light in brass. `hook` is a claw of foam: it leaves the edge along the wave, turns down and in, and ends in a point. `crest`: on the ring of the receiver, for the eye of whoever carries it: the light over two waves.
- `tides`: the left side of the magazine: a staff as on the harbour wall, and beside it the marks of the highest tides, scratched with whatever was at hand. The top one took the whole shift. On the other side its number, through a stencil.
- `walnut`: a picture that goes through the whole block. The heart of the tree lies under the gun and runs down towards the butt, so that the grain follows the wrist. `carried`: sixty years of oil, hands and door frames: dry and pale towards the muzzle and at the butt, dark against steel, where oil creeps under it.
- `inlaid`: outside the drawing the wood keeps its grain, and under the wire it goes. `written`: "FAST" is said of a boat that is tied up, and of a bolt that is shut.

## models/longshoreman.py

- `LINES`: edges that wear: (points, how much, piece). Edges that were cut round have no sharp line left to find, so they are written down when they are cut. Inside the hammer there is none.
- `rounded`: a polygon (k, 2) with its corners rounded off, `r` is one radius or one for each. `dense`: a line with a point every `step` metres. `patch`: a net of points (m, n, 3) with its normals and its place on the sheet, as triangles that look the way of their normals.
- `slab`: a plate cut to an outline (a, b), its rim rounded by `r`, from `lo` to `hi` along `axis`. For axis 0 the outline is (z, y), for axis 2 it is (x, y). `holes`: outlines through the face at `hi`, with walls that go `wall` deep. `slots`: (from, to, half width) in points of the outline, left open in the rim. `cuts`: points where the rim starts a new piece on the sheet.
- `sweep`: a bar along a line (z, y) in the middle plane of the gun. `wide` and `thick` are half of it, a number or values along the line, `r` how round its edges are. Its seam lies on the lower side. `turned`: `lathe` with its place on the sheet in metres. `split`: cuts the triangles where they cross a plane, so that a piece can be parted there.
- `crest`: the upper or the lower line of the stock, or with `axis=0` how wide it is. `fitted`: where a point of the stock goes. The hand hangs lower than on the model, and where the stock meets the receiver the wood takes its shape and stands a hair above the steel. `far` is how far it lies from the middle, 1 on an even oval. `joint` is the plane of the joint, looking back.
- `between`: adds two points to the outline, on its upper or lower side, for the ends of a slot, and gives their numbers. `well`: the walls of a slot in the rim, from point a to point b, `deep` a way (z, y). `octagon`: half the width over the flats and the radius of its edges. The bore has six grooves that turn to the right.
- `laid`: three strands around each other along a line, `over` is how far a turn around a rod bends down at its ends, in mm. `hook`: `at` goes from the drawing, where the shank lies along x, to the plate, and `long` is how much smaller widths are. `MID`: z and y of the middle of the plate on the left side.
- `dockers`: the left side: the hook of the gang, as large as the steel allows. `small_hook`: the same one alone on the top of the receiver. `gate`: the right side: the loading gate, and behind it the hook hangs from its handle. `knife`: the gang of eight, each with a knife of their own. Two are crossed out.
- `piece`: 0 body, 1 lever, 2 hammer, 3 bolt, 4 shell, in the order in which the sheet was laid out.
- The receiver was hardened in colours, and what is left is straw, violet and blue in thin clouds. The checkering of the model is soft, so it is planed off and cut anew with sharp points. `rim_of`: how deep a place lies inside an outline in metres, less than nothing outside, and `skip` are edges that are none, where both halves meet. The outlines are seen from the side as (z, y), and on the fore-end they are laid around its belly. A diamond in it stays plain, where the model had its tang painted on.
- `fix`: a screw with its slot, `size` 1 is 7 mm wide.

## models/foghorn.py

- The barrel is a sounding line (`lead_line`): every one of its ten lands is a fathom, painted white, with a bar at five and ten, and between the numbers a scale of short strokes. One number is read from behind, one from either side. Two fins stand between the lands, and the heat has browned them.
- `forend`: its outline across the gun is a trough around the barrel.
- `HX`, `HY`, `HZ`: the ground that the horn lies on, its axis, and the mouth of its bell. Behind it the metal is beaten matt, with a swell cut into it that gets closer and flatter towards the horizon (`ground`). Around it are three rings of its sound, and a groove that salt water runs green out of.
- `SIGN`: half the width of the brass plate under the lid, its middle, half its length. `plaque`: what the keeper of the horn has to know.
- The rear sight is a ladder with a notch at 0.0765. The lid has the curved track that the bolt works, two claws that pull the belt, and their spring.
- `hoop`: a spring clip around a cartridge, open towards the angle `open_`.
- `coat`: sea green, eighty years of it. It chips in sharp flakes, and under it is red lead, and under that steel. What will be painted has steel under it that was never blued.
- `marks`: the number on the lid and the watch on the box, put on once with a brush through sheet brass. `stencilled`: where the paint below has gone, this has gone with it. `stamped`: an anchor and the year, and the number of the gun on every piece that was fitted to it.

## models/gaffer.py

- `TX`, `TY`, `TR`: the axis of the bottle of air and how thick it is. `WX`: the wheel of the valve. `CA`: y and z of the crank from the axle of the reel. `SIGN`: the angle of the middle of the brass sign on the breech, its middle along the gun, and how far out.
- `nut`: a hexagon with its corners turned off, on a washer. `stud` is the end of the bolt that looks out of it.
- `pieces`: something long is cut in pieces on the sheet, or one line of twine decides how sharp the whole gun is. `rope`: a line of three strands, which are cut into it later by the way along it and around it. `points` have to be close together, so that every dot of the sheet finds its place along the line.
- The breech is a piece of steam pipe. The rear one of the two straps is only a saddle, because the handle needs the other side.
- `MID`, `EZ`: how far up around the bottle the middle of the bowler lies, and where along it. `around` takes millimetres to the right, up and out of the field on the bottle to their place. `on_bottle` gives millimetres to the right and up from the middle of that field. Two gaff hooks are the moustache.
- The catch has two ways: tea and work.
- `forged`: a bar drawn out under the hammer, never quite round and never quite straight. `line` is (z, radius, how square it is). The iron has three barbs that are ground sharp, a shackle for the line, and a brass cup and a collar of leather that seal it in the barrel.
- Slivers where a hole was cut through a round tube are no edges, so they do not wear.
- `lined`: a double line in old gold around the hat, and which slip it belongs to. `returned`: along the iron on two sides, struck letter by letter. `twisted`: three strands laid to the right. `dial`: how much work is in the bottle. `engraved`: the two ways of the catch, the number of the gun, and a word for the new hand who has tried it the other way round.

## models/distress.py

- `AXIS`: the height of the bore. `around`: a section of the grip, as points in space. With the spur below the guard the barrel is let go, as on the pistol this one comes from.
- `badge`: the left side of the frame, the muzzle to the left: cells of enamel between walls of metal: night, sea, and a star that three in a boat have sent up. What each dot is made of lies in `p.cells`: 1 sky, 2 sea, 3 red, 4 silver, 5 bronze. `wire`: a thin wall of metal along a line, thinner towards its ends. The dots on the way up come closer together the slower the star gets. `proof` shows the badge in its colours.
- `at`: pictures of the size of a plate, looked up at a, c in millimetres from its middle. A plate is finer than the sheet, so it is smoothed first, or thin lines come out dotted.
- `BANDS`: where the brass rings of an overhauled one sit. Each takes the place of a white band.
- `painted`: red lead and white, as on everything that has to be found again. Under the red there is an older red, and under that the lead. `side`: millimetres along the tube and around it, for its left side (s = -1) or its right one.
- `told`: the name in the bare steel of the chamber, a word for whoever holds it for the first time, with an arrow that looks to the muzzle on both sides, and the call itself along the rib: three short, three long, three short, laid in with brass.
- `enamelled`: glass that was melted into the cells. In places it has gone, as deep as the glass was, with a pale rim where it broke. `called`: the right side: how often it was used, and how often somebody came. `behind`: what the one who holds it sees all the time.
- `teak`: checkered where the fingers lie, inside a cut line.
- `cartridge`: around the cap is stamped what it is, and what the storekeeper thought of it. The line lies on a circle of 10.6 mm, 66.6 mm round, and is 63 mm long: it closes with a gap between two words.

## models/keelhauler.py

The saw of the slip, made from nothing but numbers. The yard built it itself, out of a winch engine, to cut hulls and piles off the slip when they had to go. It burns what the cannery has: the tank is a tin of cod liver oil, strapped on. The holes that make its bar lighter are the bones of a herring, the cover of the starter is a scallop, the cord ends in a cork off a net, and both handles are bound with tarred twine.

- `BX`, `BY`: the middle plane and the middle line of the bar. `SPROCKET`, `NOSE`, `RIDE`: the wheels the chain runs round, and how far its rivets are from their middle. The numbers of the chain are the same as in `src/weapons/blades.ts`, and a test compares them.
- The right palm is at the origin. `PLATE`: the plate of the yard, in the pocket on the left.
- The three links are made at the origin: they run towards -z, and y is away from the bar. `run`: the place on the round of the chain, `s` metres from above the wheel: where (z, y), and how far it has turned over. `laid_on`: a link on its place, turned about x. `flip` has its teeth on the other side. `chained`: the whole chain, as far as it is seen.
- `label`: printed tin: a cream band with a cod on it. The angle is 0 on top and more towards the shooter, and the words are read from behind the saw.
- `coat`: the orange of the buoys, twenty summers old.

## models/kelpcutter.py

- The file has the blade along y and its broad side along z. `LONG` goes from the collar to the tip. The handle is slimmer than it was: the hands are made for 26 mm.
- `outline`: spine and edge at `u`, 0 at the collar and 1 at the tip. The spine drops in a soft line at the end, and the belly comes up to meet it. It is square in front of the collar and ground from there on.
- `forged`: black from the forge on its flat, ground by hand at the edge, brown where the salt sat. The grind is rough enough to take the light of a lamp from far to the side: polished it would be a black line in a dark room. The long cuts go with the swing.
- `kelp`: a strand along the back: a stem that swings, a blade to each side by turns, and a float at the foot of each. `handle`: the scan's own wood, darker where the palm lies, and its iron collar.

## hands/

The space of the hand (`source.py`): y from the wrist to the knuckles, z out of the back of the hand, x so that both make a right-handed system. For the right hand that is away from the thumb. The origin is the middle of the wrist. All of it is for the right hand, and the left one is its mirror image.

- `source.py`: the arm we start from is one of the two in the raw model, which has one hand on each side of z = 0 and is a metre long. `SCALE` makes the hand 19 cm from the wrist to the tip of the middle finger: a big man's. `WRIST` is where the wrist is in the model once it is scaled. `load`: corners, normals, texture places and faces. `weld`: the same corners without the cuts of the texture: which corner each one is, their places and the faces.
- `frame.py`: where the bones lie. The middles were measured in slices across the fingers. `JOINTS`: knuckle, middle joint, last joint, and a point in the middle of the tip. `Axis`: a soft curve through the joints of a finger, `s` runs along it from the first joint. `way` turns gently over at the joints, so that slices across the line never cross. `frame`: along, up (out of the nail) and to the side of the thumb of the right hand.
- `body.py`: the bare hand below the glove of the model, and the glove laid over it.
  - `EDGE`: where the leather ends: so far before the middle joint of a finger, or the last joint of the thumb. The nail of the thumb looks an eighth of a turn further round than those of the fingers.
  - `cast`: how far it is from each point to the skin, looking the given way. `bare`: the hand without plates, strap and glove, closed at the end of the forearm. Everything under the glove moves in by the thickness of the leather and is laid smooth with the skin around it. The sleeve goes, and the forearm below it is drawn on as it begins.
  - `whole`: only those of the chosen faces that hang together in a large piece: a brown thread in the glove is not skin. `lift`: how far each corner stands out from the middle of its neighbours. Rims stay where they are.
  - `finger`: the skin of a finger as a tube of rings (rings, around + 1, 3), closest at the joints, where they have to bend, with the seam along the side of the palm. The model gives the thickness. Joints, pads and creases, which it lacks, are added. The rings are a little smoother than the model, whose edges show here and there. A nail is flatter from side to side than the finger is round.
  - `beyond`: for each corner the finger whose line is nearest, how far along that line it lies, and how far from it. What is further from it than `NEAR` belongs to the web between two of them.
  - `glove`: the leather as one closed net of even squares that runs a little beyond the places where it will be cut open.
- `leather.py`: the glove as a glover would cut it: a back, a palm and a thumb set in, each laid flat for the texture, with the thickness of the leather at every rim.
  - `split`: cuts all faces along d = 0. Corners that lie almost on the line are moved onto it, so that no slivers are left. `middle`: how deep the side seam lies: along the middle of each finger and through the webs. `set_in`: how far a point lies inside the thumb of the glove: beyond a cut across its base, and on its side of the web.
  - `over`: how far each corner lies beyond the rim of its finger. The leather does not end in a dead straight line, and it ends higher towards the ring finger, or it would end in the web.
  - `tailor`: cuts the closed net into its three pieces. The thumb is slit open on the side of the palm, so that it can be laid flat. `open_slit`: the faces on one side of the slit get corners of their own. `flat`: lays a piece flat with as little stretching as it takes, in metres, near enough.
- `mesh.py`: normals, halving, smoothing over, cutting. `edges`: every edge once, and for each face which three are its own: between its corners 0-1, 1-2 and 2-0. `halve`: each face in four, `more` are other values of the corners, halved the same way. `stiff`: how strongly each corner is tied to its neighbours, by the angles of the faces between them. The function after it lays the smoothest skin over the free corners that still meets the others without an edge, and `keep` is how much of the old place they hold on to. `rim`: the loops in which a plane cuts the net.
- `sleeve.py`: a stiff coated cloth, pushed together over the forearm by Blender's cloth, so that its folds are real ones. The forearm is held level, back of the hand up.
  - `wide`: half the width of the sleeve as it was sewn, wide enough for a pullover under it. `arm`: what it lies on, the forearm in a woollen pullover, (across, through).
  - `fold`: the sleeve as rings of points, (ROWS, ROUND, 3), from the hem at the wrist to the elbow. It is built downwards, so that its faces look out: cloth only stops at the outside. It is sewn longer than the way from wrist to elbow. The elbow end is pushed towards the hand and turned a little. A few broad dents are there to start from.
- `arm.py`: puts one right arm together. The texture is `SIZE` points wide and high, and `ROOM` is where each part lies in it: left, top, width, height.
  - `tube`: a net of rings (rings, around + 1, 3) laid flat as a rectangle, `down` is how far down it each ring lies, 0 to 1. `smooth`: normals that do not show where the net was cut for the texture.
  - `skin`: what is under the leather keeps clear of it, and the last ring closes at the very tip. It also says how far each ring is from the edge of the leather and from the joints, in millimetres.
  - `fit`: turns a flat piece upright and moves it into its room, `way` points from the wrist to the fingers in the piece. In `glove` that is from the corners nearest the wrist to those nearest the fingers, and the thumb lies on its side. `hide`: from every open rim a narrow face inwards and a strip back under it. Outwards is away from the faces, tried on the middle of the piece's own faces at that corner.
  - `around`: rings around the forearm at heights `ys`, so far off the skin. The bare forearm ends a little below -0.080.
  - `sleeve`: a light net over the folded cloth, and what the texture needs to know of the folds it leaves out. Rings are closer together at the hand, where the eye sees them. The ends stay where they are along the arm, and the hem is turned in by two rings. The normals are those of the cloth itself, three times as fine, or small folds lose half their height.
  - `tint`: the colour every corner is multiplied with. Each arm has its own in `TINT`, so that the two never look like one hand in a mirror.
- `rig.py`: the skeleton, which corner follows which bone, and the hand in any pose. Every bone has y along the bone, z out of the back of the hand and x = y cross z, so a finger closes when it turns by a negative angle around its own x, in both hands. `PARTS` is what a pose is made of: there closing is positive, and angles are degrees. `FOREARM`: from the wrist to the elbow.
  - Next to each joint sits a helper `<bone>_half` that takes half of its turn. It carries the skin around the joint, and that is why a knuckle keeps its volume.
  - `quat`: x, y, z, w of a rotation. `half`: the same turn, half as far. `step`: hands `share` of the turn of a joint out to its parent, its helper and itself, as far as `part` of the corner belongs there. `WIDE` is how far to both sides of a joint the skin takes part in its turn.
  - `weights`: the wrist comes first: what is below it follows the forearm. The thumb takes the ball of the hand with it, the nearer its bone the more. Then the fingers share what is left, and in a web two of them pull at the same corner. `four`: the four strongest of each corner, in 255 parts that add up.
- `grips.py`: each grip is worked out against the shape it holds: the hand is laid on roughly, and then all its joints and its place are moved until the pads touch and nothing goes through anything. A held thing lies in the space of `hold`, which has the axes of a gun. A shape for the left hand is written down as the mirror shows it.
  - Shapes say how far a point, in mm, lies outside of each. `box`: round edges, `tilt` is how far its foot is swung back in degrees around x. `rod`: its ends are cut off straight and their edges a little round.
  - For the search every third corner is enough, the measuring takes them all. `THICK`: bones are round bars, so that fingers do not go through each other, and this is how thick they are at each joint, in mm. `LOW` and `HIGH`: how far each angle may go, in degrees, in the order of `rig.PARTS`.
  - `between`: the least distance of two lines from a to b and from c to d. `clash`: how deep bones lie in each other, for each pair that could meet. `lay`: where the fingers point and where the back of the hand looks, in the space of the thing, and which point of the hand (mm) lies on which point of the thing. `shift`: mm and degrees.
  - `Grip`: `touch` is which pads must lie on the shape, and how much each matters. `free`: how far hand and thing may move against each other. `near`: where on the thing the middle of a pad should come to lie (mm), and how much that matters. A grip can start from another one, with some angles as written all the same, or close around the grip of the other hand, whose bones are round bars seen in the mirror (`other`).
  - `solve`: it runs once more from where it got to, with the metal harder than before. `measure`: the gap of each pad that must touch, and how deep the deepest corner lies in the thing, in mm.
  - `table`: `stock` has the thumb along the near side, as one aims with a stock at the cheek: across the wrist of the stock it would stand in the picture.
- `paint.py`: every part is painted in its own room of the texture, from the place of each point in space, so that a stain runs on over a seam. Colours are sRGB from 0 to 1, heights and lengths are millimetres.
  - `noise`: grains of `size` millimetres, about -1 to 1, each round half as large. `Field`: for every point of the texture its place, its normal and the size of a point, measured where the part really is. `normal`: x to the right, y up, `tilt` is a slope there already is. `blur`: by so many millimetres. `under`: the colour of the model below each point.
  - `skin`: the model is blank in places. There, and where its own nail or its green glove was, the detail comes from the good skin beside it. The nail is laid out flat above the finger, so that it keeps its shape where the skin closes over the tip. `NAIL`: half the width of each nail seen from above, its length, and how far its edge lies before the tip.
  - `Hide`: a photographed piece of leather: its colour against its mean, its height and its roughness, by place in millimetres. Each piece of the glove is cut from its own part, clear of the edge of the photograph. The leather is from Poly Haven (CC0), and `build.py` downloads it.
  - `rim`: for every point how far it is from the cut edge of its piece, and how far along that edge its nearest point lies. `stitch`: a row `off` millimetres from a line: (thread 0 to 1, height of the thread, the dent around it). Three seams run down the back, as on every working glove. The left glove was cut once and sewn up by hand.
  - `oilskin`: `true` is the folded cloth as the simulation left it, normals and cavities by (row, around). Fish oil and soot are a haze that grows towards the hand, not patches.
- `export.py`: writes both arms, their bones and their grips into one file. `mirrored`: the x axis of a bone turns round as well, so the axes stay right-handed. `grips`: each grip as the turn of every bone against its parent, and the place of `hold`. `write`: `tint(part, side)` is the colour of each corner, 0 to 1.
- `glb.py`: writes a glTF file from numpy arrays, and nothing that was not put in. Corners are padded to four bytes, as the format asks for.
- `build.py`: `scans` gives a download its real name only when it is whole: a file cut off by the network must not stay for the next run. In `one`, a grip beside another hand does not start from a place moved at random: there is little room, and it would end on the wrong side of it. Grips that start from another one wait for it.

## build.py

- One tile of the glove and of the sleeve is `TILE` wide, in metres.
- `unwrap`: one sheet for a whole gun. Whoever holds the gun hardly ever sees what looks forward or down, so that gets less. The tighter layout leaves three dots between two pieces and a fifth more room for each. The guns without a story keep the sheet they have.
- `share_place`: what looks the same takes the place of the first of its kind. `away`: off the sheet, so that only the first is baked.
- `bake`: colour, normal, and occlusion with roughness and metalness. `slim`: a direction needs three bytes and not twelve, a sixth of the file (KHR_mesh_quantization, which three.js reads).
- `joints`: writes to each hand where it bends, for `src/weapons/fingers.ts`: the points that it was built from, in the space of its gun.
- `gun`: parts are not found by the name of the gun, because the pump and the lever are parts as well. A flare lies in the barrel and swings down with it.
- `noise`: without a seam: random waves of `low` to `high` periods across the tile, mean 0, spread 1. `tile`: the height is in metres. `glove_tile`: the shape has the large folds, here are the shallow ones between them, a fine pebbled grip and a thin film of water. No thin lines: they read as worms up close. `wrap`: each face takes the tile from the side it looks to.
- `hands`: the gun is there while the shade in the hands is worked out, then it goes. The hand that brings a round is never there together with the one it stands in for, so neither throws shade on the other. All of them stay in `tools/weapons/hands.glb`, and `knife-hand.ts` takes out the one that is shipped.

## guns.py

The first eight guns, the knife and the spear, and how each is held. All of it is made up: no real gun, maker or mark. Each function gives its moving parts by the names that `src/weapons/moves.ts` moves, and the marks `sight`, `muzzle` and `eject`.

- `wide`: flattens a round rod into a strip across the gun. `pistol_grip`: leans back 14 degrees, 31 mm wide. `notch`: its upper edge is on the line of sight. `post`: its flat back faces the eye, its top is on the line of sight. `round_`: the base at z and the point forward. `shot_shell`: for the pump or the flare gun, brass at z, wax-red forward.
- `right`: around a grip that starts at the web of the hand and leans back by 14 degrees and `lean` more, the first finger on the trigger. `under`: the left hand under something that is 2w wide: palm at (x, y, z), fingers up its right side, thumb up its left. `around`: the left hand over the right one, for a gun without anything to hold in front. `fist`: around the handle of the knife, which lies along z.
- `pinch`: the left hand with a round between the thumb and two fingers. The round lies along z, its middle at (x, y, z), 2r thick. The hand comes from the left, the thumb on top. `roll` turns it around the round: a quarter turn, and it comes from below.
- `lmg`: of the rounds in the belt the fourth is seen best, and the others show the same picture. `harpoon`: the last third of the dial is red, and that is where the needle stands.

## kit.py

Building blocks for the guns and the hands that hold them, run through `build.py`. Shapes are plain solids. The rounded edges, the wear, the grain and the grime are baked into textures.

- `v`: everything is written in the coordinates of the game and turned into Blender's once, here: (x, y, z) becomes (x, -z, y). `turn`: x stays, y becomes z, z becomes -y. `place`: turned as three.js does it (order XYZ) and then moved.
- `tell`: what has happened to the gun that is being built. It comes before the first solid of a gun. Empty means nothing in particular, and its materials are the plain ones. `rub` and `oil` are (from, to, radius): where hands and slings rub, where it is oiled. `seams` are (from, to): a weld. `marks` are (text, 'stamp' or 'stencil', middle, reading direction, up, height of a letter).
- `detail`: how much texture a solid gets for its size. `twins`: pieces of one shape share one place on the sheet, that of the first. `repeats`: the same within one solid: `many` times `each` faces, from face `first`. Number 0 stands for a face without a twin.
- `box`: `taper=(sx, sy)` scales its front face, the one towards the muzzle. `lathe`: the profile is [(z, radius), ...] from the back to the front, closed at both ends when the radius is 0, about the point (x, y, at). `tube`: a bar, or a barrel with a hole of radius `bore` in its front end. `plate`: a side view [(z, y), ...], `thick` is across the gun. `bar`: a cross-section [(x, y), ...] drawn out along the gun. `dome`: w wide, h high in all, `arch` is the height of the round part. `loft`: rings of (x, y, z, half width, half height, tilt), squarer the higher `power` is. `wire`: a bent rod, soft at the corners.
- `cut`: takes the shape of `tools` out of `ob`. `join`: keeps the material of each. `pivot`: moves the origin, which is what the part turns about in the game, without moving the shape.
- `glove`: a hand laid around whatever it holds: every joint is given as a point of the game. `fingers` are index, middle, ring and little, each [knuckle, joint, joint, tip], `thumb` is [base, joint, joint, tip], and `way` is where the forearm goes from the wrist. What the net has lost of the folds stays in the light on them: each corner looks the way the shape does there.
- `looking`: gives the corners of a hand their own directions. It has to be the last thing before the hand is written, because everything else throws them away. The hems and the sleeve keep what they had.
- `arm`: the rings of the sleeve are close together at the opening and far apart towards the elbow.
- `Nodes`: short words for a node tree, so that a material reads like a formula. `stretch`: coordinates of the game: across, up, along. `edge`: 1 where the surface turns sharply outwards or inwards, from how far a rounded normal leans away from the real one. `hollow`: only the part itself counts: a magazine must not stay black when it leaves the gun. `line`: how far away the line from a to b is, and how far along it. `near`: 1 along the lines of the story, with a ragged rim. `welds`: its height, and the burnt metal around it, laid on in drops, each a little over the one before. `done`: two more outputs for the bake: the colour, and occlusion, roughness and metalness packed as glTF wants them.
- Letters are made from strokes in a field 4 wide and 6 high: no font, so they are ours. `lettering`: a picture of a line of text, and how wide it is for a letter one high. A stencil has bridges.
- The heights of the materials from `old_paint` on, which are the same ones after sixty years by the sea, are in millimetres. Rust sits in corners and around the bare spots, and water has drawn it downwards.

## hand.py

A hand in a rubber work glove, as a function that says how far any point is from it, and the net that is laid over it. It needs nothing but numpy. Rubber shows what is under it only where it is stretched: over knuckles that bend. Everywhere else it gathers: in the crook of a finger, between two fingers and around the wrist. So each joint gets its crease or its knuckle by how far it is bent, and the pose of the hand alone makes the folds.

- `square`: a without its share along d. `blend`: both together, soft over the width k, which may differ from point to point. `bone`: a cone with round ends from a to b. `flat` is how high it is on the side of `up`, as a share, and `full` how much thicker it is in the middle.
- `Finger`: three bones through four points. `back` is which way the back of the hand looks, for a finger that is straight. A fold where the rubber is not filled is: at which bone, how far along, on which side, how deep, how wide, how slanted.
- `Glove`: the same `fingers`, `thumb` and `way` as `glove` in `kit.py`. The nail of the thumb looks away from the fingers, a quarter turn from theirs. Between two fingers there is a web at the root and only a line further out. The rubber folds over the wrist where the hand bends against the arm, but not on the back of a hand that is bent far over.
- `curve`: over 0 where it bulges, about 0.5 along a finger and 1 over a knuckle, and under 0 in a crease.
- `net`: surface nets on a grid that is only looked at near the surface.
