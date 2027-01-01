# Notes on the stations

Reasons, measured numbers and traps behind `src/stations`, `test/stations` and `tools/stations`, by file. Lengths are metres, times are seconds and angles are radians unless a line says otherwise.

The stations are everything in the world that a player uses. The rules decide and this part shows it: it reads `ctx.rules`, listens to the bus and never takes scrip or gives a weapon. What is on screen always follows from the rules. The events only add the movement.

Every station is built with its front to +z, its foot at y 0 and the wall behind it at z 0.

## balk.ts

Somebody wants a thing and cannot have it: too little scrip, or nothing more to get. It gives a little and falls back twice, on the two knocks of the sound, and what hangs on it swings on. Only the picture moves: what is shut stays shut.

- `BALK` holds the moments at which it falls back for the first and for the last time. `again` is the time before which no second try counts, the same as in the sound. `low` is the height of the second hop.
- The pendulum numbers say how fast the hanging thing swings and how soon it comes to rest. The swing runs from about -1 to 1.

## batch.ts

Every rigid piece of the part is drawn in a few draw calls, one for each place, so that what is behind a wall costs nothing. A piece stays an ordinary object in the scene graph: whoever moves it moves an object, and once per frame its place is copied into the batch.

- `Piece`: `ids` are its shapes in the order of `forms`. `form` is the one it has now and `measured` the one its group knows. `far` means it is drawn simpler now, from afar or because something else covers it. `lean` has those simpler shapes, or null where the shape itself is simple enough.
- `Loose` is a mesh of its own, because it bends or is drawn many times. Its `ball` is in its own space. The `ball` of a group is all that shows of it now, in the world.
- `add`: many pieces may share one shape. It only works before `seal`, which copies the shapes to the graphics card. They are not needed after that.
- `dim` multiplies the light of the piece's own lamp and what glows on it. It is 1 until somebody says otherwise.
- `seal`: `place` names the place for what hangs directly below the root. The whole is left out by its ball and each piece in it by its own, because pieces move.
- `sync`: the matrices below the root must be up to date.

## bits.ts

Splinters, chips and dust of wood, flakes of frost, drops of sea water and grit off old steel: one pool, one draw call.

- `heavy` is how much of its weight pulls a bit down. Dust hangs in the air and sinks. A rill is a piece of the string of water that runs off something wet.
- `burst` throws n pieces (at low quality half of them, rounded up) from `at` along `dir`, `spread` metres per second wide. `floor` is where they come to lie.
- Wood and grit have edges and water is as smooth as a ball. Both are the same stone with eight sides, lit in two ways. It must not be cut finer, or its sides lose corners and normals of their own. A drop is as large as a pea.
- Water is drawn out along its way, the faster the longer.

## boards.ts and boards/

The planks on the windows. `rules.boards` says how many hang there, and this part only decides how they come and go. A plank that should not hang is torn off, one that should is brought.

- `createBoards`: the event `board:break` only tells from which side a plank was pulled. `follow` works from the number in the rules alone.
- `step`: the order inside a window counts. First what the rules changed, then the plank in the player's hands, then the planks that come by themselves, then the one that pulls, and the zombies are told last.
- `gripOf` is for the zombies: where one of them holds a plank, as of the last step and in the world.

### boards/breaking.ts

- `tear`: off the wall with a crack, at the weakest place. `dir` is where it is pulled, in the world. Behind the last plank they push, so that one bursts into the room with whoever held it. Into the room a plank flies. Outwards it is pulled through the opening, one end first.
- `burstOpen`: the window is open. What was left on the wall comes down with the last plank, sea water comes in with them, and dirt falls out of the lintel.
- `lintel`: dirt out of the joint over the window.
- `spits`: from the crack it crumbles all the time. Every pull shakes the window, and the end that comes loose spits splinters. At the last plank the whole window gives: dirt from above with every pull, and one stump after the other lets go, the oldest first.
- `pull`: who lets go in the middle of a pull lets the plank sink back from where it is. Only then does the next pull start from the beginning.

### boards/layout.ts

- `SLOT`: from which height the next plank goes. The drowned open the middle first, and the lowest plank is the last to go.
- `end`: the last two come loose at opposite ends, so that one of them stands out towards you from wherever you look along the wall.
- `slope`: two planks on the same face of the jamb share a slope. Only the clearance that is left above the sawn edge goes into the offset and the tilt of each.
- `edge`: in a full window the fingers take the side on which there is more room between the planks.

### boards/loose.ts

- `LOOSE`: what has worked loose when so many planks are left. `much` goes by that number and `off` is how far one end comes off the wall. The next to go hangs from a single nail when two or one are left. `low` says how low it hangs and `out` how much of `off` its end stands out, for the last one and the last but one. The last one stands out furthest, because it is all that one sees from the side.
- `sag`: pulls can leave a set even at three and four planks. On the inner course that set has to stay within the 3 mm gap to the next layer, hence the 0.05. At three planks the tip moves 0.42 x 75 mm x 0.05 x 1.42, about 2.2 mm. The shake itself still uses the full impulse.
- `shake`: a pull can loosen old nails, never drive them back in. `loosenedAt` is the lowest number of planks during a pull since this plank was nailed on, so each keeps to its own nails, also when the player fills in the gaps. A new nail only seats its own plank.
- `swings`: what is loose swings to where it hangs now, and not in one leap.

### boards/motion.ts

- `draw`: what is drawn lies between the numbers of the last step and the ones of now. `undraw` puts the real ones back, after the hammer has been placed.
- `stump`: the nails give slowly. It leans, and then it drops.

### boards/nailing.ts

What the player nails up, and where. `linger` is how long the hammer still rests on a plank that is up, before it follows the next one.

- `lift`: into the hands, from the floor if the plank lies there, else from beside the player, or from below its place when it comes by itself, or the player is more than 4 m from that place or less than 0.3 m in front of the window. What still hung on the wall or lay on the floor goes into the new plank while that comes up.
- `byHand`: a plank in the hands that is not the next one is let go, because the player may turn from one window to the next without a pause.
- `drive`: for every blow that lands on the way the nails and the plank go in by a step, and dust and chips come off, from the second blow on dust also out of the joints of the wall along the whole plank.
- `place`: the hammer is in the right hand, so its nail is the lower one at the right end. It is the same one for every blow, and one sees it go in. `work.hold` is where the other hand holds the plank.

### boards/palm.ts

The shadow of the supporting hand on the wood.

- All windows share one material. Each half of a plank carries its number, so that a plank that crosses another never picks up the shadow.
- The hand is drawn through another lens than the world. The shader therefore centres the shadow on the grip in the world and scales its soft edge with the distance.

### boards/plank.ts

- `BOARDS` is tuned by eye, in seconds and metres. `blows` says at which part of the time the hammer lands. The last blow lands as the plank is up.
- `HELD`: a plank that is not nailed yet. How far its right end, its left end and its nails stand out and how askew it is. `left_` is how much of that remains after each blow.
- `STUMP`: what stays on the wall when a plank breaks, its length and for how long it hangs there.
- `SPLIT`: how hard a plank is pulled at when it begins to split, 0 to 1.
- `LAST`: the last plank. How much more it bows and cracks, how much more of a pull is one long heave, how much more its stump leans, and how fast it comes into the room in metres per second.
- `Body`: a piece of wood that may fall. Its place is that of its own middle.
- `Plank`: `body` is the larger piece, and the whole plank as long as it is whole. `stub` is the piece at the end that holds. `apart` means it goes its own way, and `left` is for how long it still hangs, below 0 it falls. `end` is the side that comes loose, 1 or -1, `crack` the place where it breaks and `middle` the middle of the stump, along the plank. `up` is 1 when the loose end goes up while it is pulled, and `edge` is the edge on which the fingers lie, 1 for the upper one.
- `Plank`, as it is worked on: `struck` counts the blows that have landed and `seat` how many of them the plank has followed. `strain` is how hard it is pulled at, 0 to 1, `work` for how long as a part of the time it takes, and `beat` how many pulls. Every plank has its own, so that none takes over what was done to another. `brink` is how far it is the last one that keeps them out. `gape` is how far the loose end stands off the wall and `hang` how far it hangs down.
- `parts` and `start`: the first point of the plank in the mesh, and where the points of the stump, of the rest and of the nails in each end stop.
- `MOVES` is what changes with every step and has to be drawn between two of them.
- `between`: a pull that begins anew is no way back through the last one, so a smaller `beat` is taken at once.

### boards/pose.ts

- `mount` is where the plank hangs, written by `hung` and read by everything after it in the same call. There is one for the whole part.
- `hung`: at home, but for what has worked loose and what the hammer has not driven in yet. It turns about the nail that still holds.
- `loose`: even a tilted plank rests on its nail until somebody shakes the frame.
- `strained`: the next plank to go, from where it hangs. One end holds and cracks. With every pull the other one comes further off the wall and higher or lower. The stump leans along a little, the rest turns about the crack, and the crack opens.
- `fall`: `home` is as near to the wall as it can be, and `low` how far the piece reaches below its middle the way it lies now. It lies down on the face that is nearest to the floor.

### boards/reach.ts

Where the hands of the drowned are.

- `PULL`: seconds from one pull to the next, and about how long whoever goes like this needs for a plank.
- `NEAR`: who stands so near to a window with a gap is what they reach for, and then no plank is pulled. Metres into the room, and to each side of the opening.
- `Grip`: where the fingers lie, in the space of the window. `on` is 0 away and 1 holding. `low` means they are those of one that crawls: its body does not reach up here, so its hands are drawn by the stations. Whoever stands brings their own.
- `puller`: the one that already works at the planks, or else the one nearest to the middle.
- `seize`: from one that stands to one that crawls it is not the same pair of hands. The old ones go back before the new ones come, or claws would be on the plank from one step to the next. Who crawls lies below the sill, and with two planks left nothing would hide that no body hangs on those arms, so it gets none.
- `seize`, `here`: nobody has seen those hands yet, so they come from here and not from where the last ones went.
- `seize`, `free`: through a wide gap they feel their way in with one arm. A single hand holds, and the other one comes for the last pulls. Which arm that is one cannot see from here, so the one that holds stays near the middle. One hand is a little quicker than the other.
- `tell`: the same for the zombies, of this step and in the world. It does not depend on what is drawn, so a run plays the same every time.

### boards/shape.ts

One plank along x, its front to +z, with chamfered edges, broken ends and four nails, in two pieces that fit into each other at its weakest place. Whole, one sees no seam.

- `TINT`: old fish boxes. Most are bare wood, some still carry the colour of the boat they came from.
- `RAW`: wood that has not seen the light yet, as many times brighter than the old face.
- `plankShape` gives where each part ends: the stump, its torn face, the rest, its torn face, the nails of both.
- The ring goes round the plank: its front from below to above, the upper edge, its back, the lower edge. A point is y, z, normal y, normal z, u and the column.
- `acrossFace`: every 45 degree bevel needs room on the scan. With the front bevel on a single texture coordinate its tangent frame was singular in grazing light.
- `front` and `back`: it breaks along the grain, with a few long teeth, many short ones, and askew. The stump is longer behind than in front, so that its raw wood looks into the room.
- `rag`: the ends were sawn, some of them askew, and have worn since.
- `PLAIN`: only the torn end has a point for each tooth. From there on a plank is a box with its bevels, and these are its points on the ring.
- `join` joins two rings, the left one first. Between two corners of the box the longer row goes to the nearest of the shorter one.
- `tear`: the torn face and the splinters that stand out of it. In a whole plank they are inside the other piece.
- `nailShape`: dark heads, and a bright shaft that one sees only as long as the nail is not in. One raised rim with a hard split of the normals keeps the underside off the wood.

### boards/window.ts

All planks of one window are one mesh that the processor bends, so that a plank can bulge, crack and tumble.

- `top`: the contract gives the sill. The top is where a ray up through the opening meets the lintel.
- `marks`: `timber` is the number of the plank across all windows, because all windows share one material. `holes` is the offset from the two nails on this piece, in the original plane of the wood, so that the stain follows the grain also when the plank bends and splits.
- The far mesh takes other corners of the same points.
- `write`, `tuck`: the torn faces lie a little inside the wood until it splits, or their edges would shine through the seam.
- `piece`: the turn is a matrix, once for all points. A bow runs from the place where it breaks to the loose end.

## build.ts

Shapes for everything a player uses. Parts are modelled in metres in code, because a door must fit the opening that the world gives it. One `Kit` gathers any number of shapes and turns them into one piece, whatever they are made of.

- `Mat`: `wet` is soaked wood, `bright` is tinplate and clean steel, `plain` has no texture (skin, cloth, rope).
- `Put`: `rot` is Euler angles in the order XYZ. `lit` makes a decal light itself instead of paint. `shade` multiplies the colour, for hollows that get little light. `plank` is the board of the wood texture, 0 to 8. `rust` is how much of the paint has rusted away, 0 to 1. `rough` is the roughness of `plain`, and for `rubber` how wrinkled it is: pips and ribs come with it, none up to 0.3 and all of them from 0.5 on.
- `Lamp` is no light of the scene. Its light is worked out in the material of what stands near it.
- `plankU`: the scanned wood has nine boards side by side. This gives the u range of one.
- A round thing may be off by one dot of the screen from a metre away, or less when it is held before the eye. That decides into how many parts a circle is cut.
- `box`: its 24 corners carry the normals of the faces, so the chamfer shades as a soft edge and catches the light. A wide bevel goes round all edges (44 triangles), a narrow one along the long edges (28), and one too narrow to be seen is left out (12). The corner ids are axis * 8 + octant. With a narrow bevel each end has eight corners, and the other four come last. The uvs are in metres, or along one board of the wood texture.
- `lathe` turns a profile of [radius, y] round the y axis. Two equal points in a row make a hard edge.
- `ribbon` is a leaf: a flat strip along points that lie on a surface which looks towards `out`, seen from both sides. Its middle stands a little off the surface and its edges curl.
- `plate` wants its outline anticlockwise.
- `Kit.far` is how the thing looks from afar where drawing small things together (`far.ts`) is not good enough.
- `lightBy` stores the way to the lamp for every point and its power in w. The way is exact between points too, and so is the light.
- `cloud` is smooth noise from -1 to 1. The gear of the lockers and `tools/stations/rubber.ts` share it.
- `thud` falls onto its stop at 1 and bounces twice, a little.
- `noise` and `jitter` give the same scatter for the same number, so that nothing here depends on `Math.random`.

## crane.ts and crane/

The salvage crane. An electric hoist runs on a rail over a hatch, and under the hatch is the sea. The rules say how far it is (the event `crate`). This part moves everything towards that, so it ends in the right place whatever order the events come in and however short a stage is.

Lengths are in the space of a crane spot: +z to the player, the hatch on the left, the cradle on the right.

- `step`: the order counts. Every drop and every bit of grit takes the next number of one counter, so another order would throw them elsewhere.
- `digits.ask`: while the crane is at work `asks` is -1, and the last price stays up, unlit, as on any price board. It is the one sign that does not follow `asks`. A pull costs the same before and after. The number goes when the crane does.

### crane/chain.ts

Links from the hoist to the hook, bowed a little so that the middle trails behind, the more the faster the load swings. Every second link is turned by a quarter.

### crane/crate.ts

- `crateBody`: its foot is at the origin. Two steel straps with rings hold the chains of the spreader. The weed came up with it.
- `crateLid`: its hinge is along its back edge, at the origin.

### crane/drowned.ts

Who else was in there. Modelled by `tools/stations/sculpt.py`, so that the rim of the crate is 0.2 above its origin.

- `grabs` and `reaches`: the hand comes over the rim before he does. It is the one that the hands at the windows are made of.

### crane/finds.ts

Everything that can turn over in the crate.

- `add`: a weapon without a model yet is left out, and tried again when the rules name it (`needs`).
- `broad` is NaN for a find without a model, because its width is not known. It goes to the shader of the water like that. With all model files there this never happens.
- `teaser`: a few finds come up and sink back, each slower than the one before. Then the one that stays.
- `offers`: great finds rise high out of the crate and turn, poor ones hang low and askew.
- `Under` is what lights a find: the glow of the crate from below, and nothing before that.

### crane/glow.ts

- `tint`: the light is warm for all until the lid is over. Then it takes the colour of what is in there, and for somebody drowned that of the sea.
- `wish`: what is worth more gets more of it.
- `glows`: the lamp and the light in the crate are never on together. One real light serves both, and it goes over only while both are dark.

### crane/hoist.ts

The steel that hangs on the rail or moves. `hoist` is a trolley with four wheels on the lower flange, the motor on one side, the gearbox and the brake on the other, the lamp on its bracket and the cable of the push buttons. `spreader` keeps the chains clear of the lid.

- `JACK`: the jacks of the lid. How far from the middle, how long, and how high their claws stand when they touch the lid.
- `jacks`: two in front of the cradle, each a rack of teeth with a claw that bends in under the lip of the lid. The origin is on the floor under the middle of the crate.

### crane/lamp.ts

Seen from the other end of the hall, in the fog too. While it waits the lamp breathes, so that one finds it. At work it burns steadily. For somebody too poor for a pull it does not breathe and is as red as embers.

### crane/light.ts

The one real light.

- `fromTheCrate`: from before and above on a find, so that it stands out from the wall. From low before the rim on somebody who sits up.
- `lends`: while the crane waits, a door or another station may borrow the light (`Loan`).

### crane/place.ts

Everything of a crane that stays at its spot.

- `CASE`: how far a casing at the end of the rail reaches, so that the hoist and a net go in altogether. Where no wall is right behind the left end, the hoist drives into a casing of sheet steel. In the open that one is short, so that nobody walks into it.
- `TALL`: the hoist leaves through the left curtain with whatever hangs on its hook. That one reaches down as far as a net does.
- `trestles`: the crate stands at a good height to look into.
- `hatchCover`: while the crane is somewhere else, a plate is bolted over the hatch.

### crane/price.ts

What a pull costs hangs on two rods from the rail, to the right of the cradle, out of the way of the crate and over everybody's head, so that one sees it across the hall. The number goes with the crane, the box stays.

- `SWAY` is how far the box swings for somebody who cannot pay, in radians.

### crane/pull.ts

The state of a pull: what the rules told, `now`, and `was` a step ago. `view` lies between the two and is what gets drawn.

- `Moving`: `way` runs from a closed hatch (0) to the cradle (1). `open` is the lid. `drive` is how far the hoist has driven off. `lamp`, `glow`, `swell` and `shaft` are the lamp, the light in the crate (a great find gets more than 1), the sea that glows and the shaft of light. `steady` is how calm the lamp burns, `rise` how far the last find has come up, `gush` how much runs over the rim, `run` how wet the find still is, `mist` how thick the mist is, `grab` how far a hand has come over the rim, `push` how far the curtain gives way and `lent` how far the light is lent.
- `tick` holds what this step has worked out: `up` the crate shall be up, `rests` it stands on the cradle, `teased` the lid is held while something knocks, `last` the find that stays is out, `passed` the share of the roll that is over.
- `GLOW`: the light in the crate, by what comes out of it. Before that is seen it is the same for all.
- `PUSHED`: what the hook gets from somebody who cannot pay, in radians a second.
- `hear`: an event may come without `seconds`. Then the times in `CRANE` hold.

### crane/rays.ts

The beams of `salvage.ts`, each as strong as the moment asks. Water and mist have no light of their own: they show as much as there is.

### crane/rig.ts

Puts the steel where the pull is.

- `CHAIN`: for somebody who cannot pay the hoist takes up so many metres of chain and lets go.
- `frame`: whatever knocks in the crate shakes all of it.
- `opens`: first the lid is levered up a hand's breadth, then it goes over. The jacks come up as the crate settles, follow the lid while it is levered, and sink away when it goes over. The curtain gives way to what drives through it, and falls back.

### crane/sea.ts

The sea under the floor: black, and it moves.

### crane/sling.ts

The find hangs in two loops on two lines from the spreader.

- `beltOf`: where a loop goes round a find, as the middle and the half height of what is there, and its half depth. Where the find is thin there may be no point at all. Then it is a loop as round a barrel.
- `sling`: nobody hangs a gun by the shaft of a harpoon. The loop goes inwards until it has something to hold.
- `Slings`: a line is a metre long until it is drawn. The lines run from the spreader to the loops wherever the find is on its way up.

### crane/travel.ts

- `rises`: fast enough for the stage it is in, and faster when the rules are already further. The net is hung on under water and hauled up when the crane moves. Without a move the empty hook comes up a little later. The jacks lever the lid up a hand's breadth. There it stays while something knocks, and only then does it go over.
- `drives`: the machine drives off when the hook is up, empty or with the net.
- `swings`: what hangs is a damped pendulum that the trolley drags about. It hangs still on the cradle, and in the hatch, whose sides guide it. It gives back where the hoist is on the rail.

### crane/water.ts

- `pours`: as the lid goes over a part of the water slops over the rim, and again when somebody sits up in it. Every find throws some up and then runs dry.
- `drops`: water runs off the crate and off the net. A great find throws it off as it comes up.
- `rusts`: rust trickles from the hangers of the rail while it works.

### crane/way.ts

- `CRANE`: `dip` is the first share of the way up, in which the hatch opens and the empty hook goes down into the water. `lift`, `roll`, `offer`, `down` and `move` are used while an event does not say how long its stage is. `carry` is how far under the hoist the hook carries a net. `haul`, `leave` and `enter` are the shares of the time of a move: up out of the water, away, and in at the new place. The lid is held at `lever` while something knocks. No light goes from dark to full, or back, in less than `fade` seconds.
- `crateWay` says where the crate is on its way. It hangs on the hook from `dip` on. `hookWay` is how high the hook hangs above the floor, and `high` is where it waits while the hatch is shut. `flap` is how far the flaps stand open, in radians: wide before the hook is down there, and until it is out again. All three are pure.
- `knock`: the jolt that a knock from inside gives the crate, `since` seconds after the opening began.

## doors.ts and doors/

A roller shutter with a chain, a sliding freezer door, a net gate on a winch and the gate with a motor (`gate.ts`). `rules.openDoors` says which are open. The way is cleared for everybody (`world.setDoor`) when a standing person fits under or past the door, never before, and a door closes only in `reset`, when a new run begins.

- `GIVES`: how far each kind gives way to somebody who cannot pay. Metres that it comes up, and for the freezer the seconds of its opening that the lever gets. `swings` is how far the boxes swing, in radians about the bend of their wire. Nobody can look under a door that gives: the opening has a sill as deep as the wall.
- `BEYOND`: what light comes out of each room when a door to it opens.
- `BURSTS`: seconds after paying at which frost breaks off the freezer door.
- `Door.from` is 1 when it was paid for from its front, -1 from behind. Whoever paid sees the light of the other room.
- `sideWithRoom`: the freezer door runs to the side that has room for it.
- `lining`: the opening is lined through the whole wall. While the door is shut the room in front of it need not be drawn, nor its half of the opening, and from behind one would see the sky there.
- The boxes with the price are seen from both sides, because the room behind may be reached another way first. The walls beside and above belong to the world and its own signs.
- `shines`: the light stands in the other room and gets as much of the opening as is free.

### doors/air.ts

The air before the door that opens: light that falls through the gap as a stack of thin sheets and a patch on the floor, dust that trickles from the head of the door, and what rolls out over the floor. It is one draw call, for one door at a time.

- `DUST` and the cold: what hangs in the air of a door, its colour, and how much of it there is.
- At low quality every second sheet of light is left out, and the others are twice as bright for it.
- `lit`: a lamp hangs 3 m behind the opening, 1.3 m high. A point has light when the line from it to the lamp goes through the gap, and `q` is where it does.
- The cold rolls out over the floor, thick at the bottom, and thins out.

### doors/freezer.ts

An insulated door on rollers, white under rust and rime. A hanger is a strap, a wheel and its axle.

- `front`: hoarfrost lies on it, and at the edges a thick crust. The icicles and most of the crust fall when the seal breaks. The `kind` of the frost tells the shader how many metres the sheet would be, for grains of the right size.
- `coldSide`: straps, a knob that opens it from within, and rime that grew in from the edges of the opening. It all stays.
- What falls drops straight down in the room, while the door slides on behind it. `lands` says when it hits the floor, and where.

### doors/link.ts

The short links of a hand chain, for the shutter and for the gate. `LINK.step` is the distance from one to the next in metres.

### doors/net.ts

A trawl net on a beam. The winch hauls the weighted foot rope up on two wires, and the net gathers under the drum.

- `createCloth`: gathered net hangs in folds that grow deeper as there is less height to hang in.
- The normals of the cloth are made anew while the door moves, and once when it is built, when it stands open and when it is shut again. At rest they stay as they are, though the net still moves a little.
- `createFloats`: cork floats, caught in the mesh. They ride on it.

### doors/plates.ts

The box of light that hangs on a door.

- `STRIKES`: seconds until it strikes the floor, and then its bulb is gone.
- `FACE`: how far the plate is in front of the plane of the wall, on the front and on the back of each kind of door. It hangs in the opening, so there is no wall round it. The one at the back only has to clear the door.
- `fallen`: it falls when it is paid for, lands on its edge and tips over. `s` seconds later, how high that edge is and how far it leans.

### doors/shutter.ts

Slats that roll up into a box over the opening. A channel on each side holds the ends of the slats.

- `createCurtain`: rows of points down the slats. Rows above the opening are wound onto the drum inside the box.
- `createHandChain`: it runs while the curtain does. From afar each link is a flat stone of the same width (`flatStone`).

### doors/travel.ts

What a door does at time t after it was bought. All of it is pure, so that the tests can ask when the way is clear.

- `DOORS`: seconds from paying until the door hits its stop, which is when one hears it do so. `head` is the height a standing person needs. `look` is how long nobody may go through however far it is: one looks first.
- `LEFT`: what of its opening a raised curtain or net still covers.
- `travel`: once a door has hit its stop it springs back by a finger's breadth. The shutter does so again and again, less each time, the freezer door and the net once. Shutter: the bolt gives and the curtain shudders in its rails, then it starts to roll, slowly, and gets faster all the way into its box. Gate: as far as its bar has come, as a share of what a shutter does. Freezer: the lever breaks the seal, then half a tonne of door gathers way and runs into its buffer. Net: a ratchet, so it goes up in pulls and hangs still between them, and the last one lets it drop into its hooks.
- `LAP` and `PAST`: the freezer door overlaps its opening by this much on each side, and slides on by a little more.
- `freeAt`: the whole width beside the freezer door, a standing person's height under the others. An opening that is lower than a person is free when the door is all the way up.
- `kindOf`: the world names its doors after what they are: `freezer-door`, `dock-shutter`, `net-gate`.
- `gap`: the part of the opening that is free, in metres, from x to x and from y to y. The freezer door runs to the side `side`.
- `shine`: how bright it shines out of the room behind, t seconds after paying. It comes up once and goes down once, and takes its time. After `CLEAR` seconds the air is clear again.
- `PACE`: light and dust take their time with the gate, because it does.

## far.ts

A simpler shape for a piece that is far away: what is smaller than a dot of the picture from there is drawn together.

- `FAR`: a piece gets simpler from 8 m on and is itself again under 7.5 m, so that nobody who stands at the border sees it flicker. From 8 m a dot of a picture with 900 lines is 14 mm wide.
- `WORTH`: a shape more costs memory, so a simpler one is only kept when it leaves out at least a quarter.
- `WAYS` are fourteen ways to look, along the axes and into the corners. `AGAINST` gives for any set of them those that look the other way than one of the set.
- `farther`: corners that an edge joins become one while all of them fit into a cell, the nearest first. Two sides that look away from each other never do, so a thin rod stays a rod, with fewer sides. It has no gaps, since a place goes to the same place for all that meet there. What is written on a sign keeps all of its points. It gives null when it saves too little.
- A group of corners goes to the point that is furthest out, so that outlines stay where they are. The way to the lamp has to be worked out anew from there.
- A triangle that has turned over or has no width is not seen anyway and is dropped.

## gate.ts and gate/

The roller gate that `machine.ts` works out, drawn: slats on their hinges, drum, chain, motor and brake. Every stiff part is one piece of the batch, so none of them costs a draw call of its own.

- `fits`: does this door have the size the gate was built for, and is there room above it on the side where the drum hangs?

### gate/frame.ts

What never moves. The cables run out of the top of the box, up the wall in a pipe, and in loose bends to the motor, the magnet of the brake and the limit switch.

### gate/leaf.ts

What a shot hits: the curtain and its bar are a thin slab from where it hangs now up to the roll, and the roll above it is a cylinder that grows as it winds.

- `createLeaf` is an offer, and not yet a fact: the world has no `World.leaf` so far (issue 589). Until it has, its ray knows only the closed door, which stops every shot until the way is free, also one that goes below the bar, and none after that, not even at what still hangs above two metres.

### gate/motion.ts

- `toothAt`: a roller lies between two teeth. The solids have a gap at +z, and what stands in for them a tooth.
- The curtain shakes in its guides while it runs, each slat a little later than the one below it. Before the bar lets go the whole curtain trembles with the motor that pulls at it.
- Slats are numbered from the foot, hinges from the drum.
- What lies under a whole turn of the roll one sees only from its ends, so those slats are left out.
- The stud of the bar lifts the lever of the limit switch and leaves it standing on the other side.
- The hand chain hangs still until the drum shakes the frame, and swings for a while when it stops.

### gate/parts.ts

When the file with the solids is missing, plain shapes of the same size stand in for them. `Parts.put` puts a solid into a kit, or what stands in for it.

- `LIMIT`: where the lever of the limit switch turns, and how long it is.
- `inBox`: a place that is measured from the control box.

### gate/signs.ts

What one hears and what falls.

- `heard` sends the event `door:machine` for each step of the machine that has just passed.
- `falls`: while the seal tears loose from left to right, water that stood behind it shoots through where it has just let go. Then the seal is off: the rest runs in along the whole width, and rust jumps off the bar. Water runs off the bar as it rises, in strings where it always has, less and less. Rust crumbles where the slats bend onto the roll.

### gate/slat.ts

- `CUTS`: how many points a side of the sheet, the small curl and the wide one take, less one. None of them is far from the curve: a slat is a finger thick, and there are 43.
- `section`: once round a slat. A sheet that bulges towards the wall, a wide curl at its foot and a small one at its head that lies in the curl of the next.
- `DENTS`: places where something once ran into the curtain: x, how high, how wide, and how deep it still is.
- `NEWER`: slats that somebody has put in since, from what there was. They show that the curtain moves, and that the roll turns.
- `runs`: where rust runs down a slat, from 0 to 1. `k` counts places 0.24 apart from its left end.
- `columns`: at which of those places slat i needs points, because a dent or rust would not be the same without.
- `sprayed`: letters sprayed through a stencil onto the shut gate, long ago, with the bridges of the stencil and what salt and rust have taken since.
- `letters`: the part of the words that lies on slat i, along its curl and its sheet. `side` 1 is the room, -1 the back, which is what one sees on the roll. It has its points where the slat has them, and so lies on it everywhere.
- `ROW`: what of the section is left from afar. The lip that catches the light and the dark groove under it are what makes a row, so they stay.
- `slat`: number i from the foot. Each has its own points, so that rust and dirt run on from one to the next. The foot stands in salt water at every tide, and the ends rub in the guides, and only there. The ends are seen on the roll from the side.

### gate/wheels.ts

- `HUB`: the wheels at the ends of the drum. They are wider than the roll ever gets, and clear the frame of the opening by a finger.
- `piece`: a piece of a flat ring round the x axis, from angle a to angle b.
- `cog`: a wheel with teeth, its axis along x. It stands in for the solid.

### gate/works.ts

What turns, hangs and swings.

- `DOOR`: how far round the door of the control box stands open.
- `barrel`: a wheel at each end keeps the curtain on the drum. Its rim is painted in turns, so that one sees from below how it turns.
- `chainLinks`: two kinds of links in turn, and the even ones carry the rollers.
- `handChain`: for when there is no current. Two strands of short pieces, which hang from the wheel and swing.
- `signals`: two lamps on the door of the box, red until it is paid for, green from then on.

## gear.ts

What stands on the lockers and hangs from them, so that each is known by its outline from the other end of a dark room: the end of a boiler, a pair of gloves, a pair of sea boots, a life ring. And the signs on their doors, cut to four shapes.

- `ROW` is the height of the three lockers of a row, from left to right. The middle one has the key, and 0 means none. Where the third locker of Sea Legs would stand there is a crate to sit on, with a wet line on it.
- The stoker's apron has its hook at the origin and hangs down in front of z 0. Its uv is in metres, and past 5 along u lies the binding round its edge. The leather is too stiff for pleats: it has a few broad bends that never repeat, a dent where it is folded at the waist and a hem that turns up at one corner. Where it touches the locker it lies flat on it.
- The gloves and the boots come from `tools/stations/rubber.ts` by way of `sculpt.bin`.
- `signShape` gives the outlines anticlockwise round the middle: a square, a hand, a wave, a ring. The thumb of the hand points left: it is the back of a left hand, or a right palm that says stop. `SIGN` is the side of the square that the picture on a sign fills.

## hands.ts

The player's hands at a window: one holds the plank and the other swings the hammer, while the weapons part has lowered the gun. They hang from the camera and reach for the place that `boards.ts` names. What is further away than an arm is only pointed at.

The hands of the drowned that crawl come round the edge of a plank from outside. Who stands at a window holds the plank with the hands of its own body, see `src/zombies`.

- `HAMMER.face` is the middle of the hammer's face, and `turn` is where the arm turns.
- `swing` is 0 on the nail and 1 all the way back.
- A drowned hand starts behind the plank, at least in the middle of the wall, and below its edge. It comes up over the edge and down onto the front. The sleeve ends where the hands of the drowned really are, so that it goes on from their own arm, and it always points outwards.
- There is one pair of them for each window, made with the map and hidden until somebody crawls there.
- **Trap.** Stations can be built before the arms have loaded. The bare hammer is kept apart from the sculpted glove, and the very same mesh is offered until the rig accepts it. The page with the stations alone, and a game whose arms failed to load, still have the sculpted pair.
- The reach of a hand never goes further to the side than a real hand would.

## index.ts

- The planks of a window bend and break, so they are a mesh of their own. They fall no further than the ball that their mesh was given, which `gather` takes for the place.
- **Nothing is built before the first reset, step, frame or call of `machine`.** The spots belong to the world and the models to the weapons, and all parts load at the same time.
- After `build` nothing new comes: all that is rigid has become one mesh of solids and one of decals for each place.
- `scene.onBeforeRender` asks for what can be seen at the last moment, when the camera is where it takes the picture from. It runs before the world does the same and draws its puddles.
- `frame` draws between the last two steps. Simulation time stands still in a pause, and so does everything here.

## kinds.ts

The number of a surface goes to every vertex, so that one mesh can be made of anything.

## lamps.ts

Every lamp at something that is for sale says the same: it burns while the player can pay there, and only glows when not. So one sees across the hall, without reading, what can be had. It goes by `rules.asks` and the scrip, and by nothing else.

- `FILAMENT`: seconds to get hot and to cool. From dark to bright and back takes more than one second. `rests` is how long it stays off once it was switched off, so that a lamp that is only half hot cannot flicker either, whatever the scrip does. It is always where it should be within a second.
- A filament with too little current is red.
- Rules that name no price leave every lamp burning.
- A new run begins with every lamp as it should be. The first step knows better than `reset`, which may have been called before the rules were ready.
- The lamp over a board is a pipe from its rosette, an enamel shade and a bulb that looks out below it, so that one sees from the front whether it burns. `at` is the middle of the bulb. The pipe leaves the wall 0.13 higher than that. The white enamel gets its light from the bulb and from nowhere else, so it is painted as light.
- `BEHIND` is the lamp behind a pane of milk glass. Its power is 0, since the light is in the glass and falls on nothing. `mid` is where the bulb is on this pane, and it is brighter there.
- `priceBox`: the foot is at the origin and the back at z 0. Without a cost the field stays empty for a number that can change. Nobody can read letters that are squeezed too far, so a name that is more than 1.3 times too wide loses words from its end: where a door leads matters more than what kind of door it is.
- `price` is a number made of panes side by side, so that it can always show what the rules ask. There is a pane for every digit in every place it can have, because the light behind them stays where it is. Less than 0 shows nothing.

## letters.ts

Lettering made for this game: every glyph is a few strokes of a flat brush on a grid of 4 x 6, so there is no font file. The same strokes paint a door sign, stamp a brass tag and print a tin.

- x runs from 0 to 4 and y from 0 at the foot to 6 at the top. A `c` at the start of a stroke rounds its corners.
- `hand` is how much the hand wavers, 0 to 1. `letters` puts the foot of the text on y, paints in the current `strokeStyle` and returns the width.

## lockers.ts

The staff canteen lockers. One of each row still has a key in it, and behind it is a tin.

- `CARD`: a digit is as high as 13 pixels from 1.9 m away in a window of 480 lines. Five cards fill the door up to the key, so they are narrow. `rail` is where they hang in the space of the door, and `lap` is how far every second one hangs in front of its neighbours.
- The light behind a door has a few strengths from shut to open. Part of it is left while one cannot pay. An open door shows the whole of the light, so there it needs less. Shut, the light says whether one can pay. Open, it is what one has paid for. A tube with too little current is dim and keeps its colour.
- For somebody who cannot pay, the key turns by a part of its way, the door jerks and the cards swing.
- What stands on a locker is lit from below by the tube on top, in the colour of the tin. The inside of the middle one is pale and lit by its own lamp, so that the light comes out through the louvres.
- The key goes round while use is held, so that the door can spring open in the very step in which it is paid for. The door goes too far and swings back a little.
- `asked` is -1 while the rules name no price. Then the hooks are empty.
- On the sign of the life ring the name runs round the ring, half above and half below.
- An enamel card hangs from its hole. A blank is no card at all, only its hook. The brush adds its own width to the height of a digit.
- `SPILL`: where the strip light hangs before the slots, the lowest and the highest slot, and how far the light is seen to reach. It lies on the floor in stripes, each further away and wider than the one before, and behind an open door in one wide pool. It goes only as far as the floor is flat and empty. On the picture, v runs from the far end to the locker.
- The hinge of a door is on the left at x - w / 2. Its leaf has real slots, so that the light inside shows through. Its lower part is one sheet, and somebody's boots have been at it.

## machine.ts and machine.json

The roller gate as numbers: what every part measures, how the wheels are geared, and how all of it moves when the motor is switched on. Nothing here is drawn. `tools/stations/gate.py` cuts the solids by the same numbers, and the tests ask them whether anything touches.

Units are metres, seconds, radians and kilograms. In the space of a station x points to the right of whoever stands in front of it, y up from the floor and z out of the wall, whose face is z 0. The curtain hangs at the wall side of the drum and is wound over its top towards the room.

- `RATIO` is how often the motor turns for one turn of the small sprocket (`box`) and of the drum (`all`).
- `HINGES` are counted from the one that is bolted to the tube. The last one carries the bar.
- `LAID` is where every hinge lies on the roll, in radians from the first. A slat is a straight chord between two of them, as long as its pitch. `radius` is the radius at which a hinge lies that is wound b radians from the first one.
- `taut` puts every hinge where it is when everything is pulled tight. The hinges on the roll come first, and it returns their number. On the straight piece between the roll and the guides each hinge is one pitch from the one before.
- `LOOSE`: below nothing, the height of the bar means that much of the curtain is loose. `SHUT` is how far the drum has turned when the gate is shut: the motor went on until the curtain stood on the floor.
- `Moment`: `drum` and `motor` are radians since it was shut. `lift` is what is free under the bar. `lag` is how much lower the right end of the bar is than the left one, while it tears loose from the floor and while a slat hangs in its guide. `slack` is the slack in the strand that pulls, and the other strand has the rest of `CHAIN.slack`. `brake` and `contact` are how far the brake has let go and the contactor pulled in, 0 to 1. `strain` is how hard the curtain pulls at the bar while that still sticks to the floor: at 1 it tears loose.
- `film` runs the whole opening once, with motor, chain, drum, curtain and bar as masses with springs between them. It is worked out once and only read after that. How far the bar hangs for each turn of the drum is a table, because asking the geometry at every step would take too long.
  - A motor of this kind pulls hardest a little below the speed of the current, and brakes above it.
  - The chain pulls only when it is tight, and then it is a stiff spring.
  - First the hinges open one after another and each slat adds its weight. Then the bar hangs on it. Pushed together as far as they go, the slats press against the roll.
  - Rust in the guides drags more in some places than in others. One slat hangs at the right, and the rust that holds it gives way bit by bit and then all at once.
  - The rubber has sucked itself to the wet floor. It lets go from the left end to the right one, as fast as the motor can tear, and the bar comes up with it.
  - The weight of the curtain can turn the motor back through the gears, but loses some of its force on the way.
  - Friction in the motor and its brake stops it, and holds it when nothing is strong enough to turn it.
- `STILL` is the time from paying until it hangs still. `OPEN` is how far it is open in the end.
- `hinges`: slats that nothing pulls at stand on each other, and those above them hang. What is still missing between the drum and the bar is in the roll. It draws tight like the spring of a clock when much hangs on it, and opens a little when the bar comes up faster than it winds.
- `DRIVE` is the drive seen from the side. The small sprocket hangs under the big one, just as far as the chain reaches.
- `roller` is where a roller of the chain is, u pitches from where it leaves the big sprocket on the side that pulls. Its way goes down the front, round the small wheel, up at the wall and round the big one. A loose strand bows out. It leaves both wheels along their tangents, and its rollers stay as far from each other as before.

## materials.ts

One material for the whole part, whatever a shape is made of, and one drawn sheet with every sign, tag and label on it.

- `HIGH` is the height of the sheet. It is no square any more since two more boards hang on the walls.
- `Sheet`: a sign is drawn when it is first asked for. A picture goes into the row whose height it wastes least, or starts a new one when that row is far too high and there is room for another. Pictures are measured on a sheet of `size` by `high`. A smaller `scale` keeps their places and draws them coarser. `draw` gets a clean area of w x h pixels with its origin at the top left.
- **Trap: `kind` is not `flat`.** The kind of a surface is the same at all corners of a triangle, so `flat` looks right. But Metal takes the value of the first corner and not of the last. A browser on a Mac then writes a new list of corners for every piece in every picture, and the memory of a small machine is gone in a second.
- `LUMPS`: a lump of noise in space with its slope, for things that no picture lies flat on. x is 0 to 1, and yzw is how fast it grows along each axis. The slope times how the place changes from pixel to pixel bends the normal, and that is right for every pixel by itself.
- `ridge` is the same noise as sharp ridges, 1 on top of one.
- `PIXEL` is how many metres of a surface a pixel shows.
- `GRAINS` is rime close by: grains of a few millimetres, each with a face of its own that glints for itself, and dark blue between them. `m` is the place in metres, `tilt` the way a face leans, `gap` 0 between the grains and 1 on them, `one` a number of its own for each. From afar the grains go and leave their mean. `px` has to be taken outside of any branch.
- `HOAR` is thin rime on a decal. The picture only says how much of it there is and the grains are made in the shader: where there is less, there are fewer of them.
- `WEED` is how rough weed is. Nothing else that is plain is so wet, and light goes through it as through ice. `THROUGH` is for what light goes through: what is turned away from the lamp still gets some, from above and from where it is seen.
- The shader of the surface goes by `kind`, see `kinds.ts`. In it, `grow` is how a relief in space rises along each axis.
  - 0 and 7, wood. 7 is soaked: darker, and it shines. A plank of a crate (`CRATE_PLANK`) gets the same scan once more at the scale of its fibres, with the broad colour taken off. The grain has to run along the plank, and to fade before it is as small as a pixel. Rain carries iron down from each nail, so the rust reaches further below a hole than above it, and the grain varies its width.
  - 1, paint. `vColor.a` is how much of it is rust. The colour of the tint goes on the paint only, and the rust takes no more than its brightness.
  - 9, rime: small crystals on large ones.
  - 10, thick rubber out of a mould: soft wrinkles, pips to grip with on palm and fingers, ribs over the hem. Its uv is where it lies in the glove, and `vColor.a` is how wrinkled it is. The pips stand in rows, about 6 mm apart, each row half a step on from the last.
  - 11, thick leather: a grain of small cells, long creases, scuffs, burns, and fat where hands were wiped. Past 5 along u lies its binding, with a seam in it.
  - 12, milk glass. With no light behind it it is grey, because most of what falls on it goes through.
  - 13, what the player wears, as near to the eye as the gun is. `vColor.a` of 1 is the rubber of the gloves, a fine pebbled grip under a film of water, and 0 is the oilskin of the sleeves.
- `DIMMED` takes the place of the colours of three.js. Each piece of the batch has a colour of its own (see `Batch.dim`), and that is not for its paint. It says how much its lamp gives and how much glows on it. A picture that is nothing but light gets thinner by it and not black.
- `lampLit` adds the light of a station's own lamp. The place of the lamp comes with every vertex, and where a shape has none the colour of the light is black. What hangs under a lamp but is not of this part gets one lamp for all of it, at `lampAt` in the world.
- `Look.fine` is false on a slow machine, where pictures are half as wide. `shapes` is empty and `solids` is null until `load` is done, and stays so when a file is missing. `dimmer` finds every piece that hangs on the given objects at that moment.
- `own`: the map and the normal map are there for what three.js prepares because of them, the uv and the tangent frame.
- A picture is turned over while it is unpacked, since WebGL leaves an `ImageBitmap` as it is. It is let go of as soon as it is on the graphics card, 4 MB each, and sent once more when the card was lost.

## meal.ts

What happens in front of the eyes once a tin is paid for: it leaps out of the locker into the hand, the lid peels back, it is eaten and thrown away, and what it does runs up the arm. The hands go with the camera, and so does the tin until it is thrown.

- `EAT` holds seconds after the rules have sold the tin: the door is open, the tin is in the hand, the lid moves, it is eaten, it is thrown, the veins run, and the gun may come up.
- `EMPTY` is how far an empty tin gets away from the player and how long it lies there. It goes when nobody looks, and after 60 s in any case.
- The cradle is the place of the tin in the hands over time: x, y, z before the eye, and how far it is tipped to the mouth and to the side.
- The lid comes off in two pulls.
- **The gun.** The rules let go of it in the same step in which they sell the tin, so the hands are asked for in every step.
- `toss` looks for a clear way over the floor, best to the left and ahead. The floor must be flat all the way, with no locker on it. Every tin needs room beside the place where it lands, and a round one lies with its top to that side.
- Round tins roll on their side, the flat one slides on its foot and the block comes to lie on its broad face. A flat tin rings like a coin before it lies still.
- `fallen` gives the same place for the same time, so nothing has to be kept.
- No steam and no breath begins after the meal is over.

## packed.ts

`sculpt.bin` and `gate.bin` have one layout: the length of a head as 32 bits, the head as JSON, and then for each shape its points (3 x int16), normals (3 x int8), colours (uint8, 4 for each point in `sculpt.bin` and 1 in `gate.bin`) and corners (uint16), each filled up to 4 bytes. `readShapes` and `readSolids` check the head before they use it. A file with a wrong one counts as missing, and the game does without it.

## pickups.ts

What the dead carried: small things in a drop of sea water that hangs in the air, sinks when its time runs out and bursts when somebody walks into it. What is in it then goes to the hands.

- `life` only counts when an event does not say seconds. For the last `end` seconds the drop sinks from `height` to `low`. A taken one is gone after `take`. It leans towards a player who comes near, from 2.6 m on, because it wants to be taken.
- **Flashing light.** At the end the light of a drop swells and fades, a little faster all the time, but never twice a second, and it never goes out. With `calm` it only fades.
- The thing in the drop hangs in the light round it, so its face is lit from the front wherever it is. The things are larger than life, to fill the drop. The bell has no clapper.
- State of a drop: `wet` is how much of its water is there, 0 to 1. `high` is over the floor. `size` is that of its glow, `near` how strong its light is on the floor, `spread` how far the puddle has run. `taken` is less than 0 while nobody took it.
- The drop is blended so that it can darken what is behind it, as water does at its edge, and add light too. It is clear in the middle and dark at the rim, with the light that came in at the top gathered low inside, as in a real one. What shines on it comes from behind and above, so that the glint is never in front of the thing.
- `edge` in its shader is held at 0 from below, because rounding can make it less.
- The air round it is one plane that turns to the eye, with the glow and the beads of water that rise out of the puddle. Two rings at a time run out through the mirror of the puddle, on a clock of their own.
- That plane stands on the puddle and leans with the drop, so that the beads go from the one to the other. Seen from right above, any way will do for its broad side.
- `away` in its shader is 0 close by and 1 from the other end of the hall. Then the light also stands over the drop, higher than the tables, and is hot in the middle, right behind the thing, whose shape stands before it.
- The water of the puddle is round at its shore, see `tilt`.
- Every place in the pool has materials of its own, because each fades for itself. The programs are shared. Each place has all four things in it from the start, so that a drop makes nothing new.
- From the other end of the hall a drop is drawn larger and its glow more so, or it would be four pixels among the lamps.
- The nearer it hangs to the floor, the stronger is its light there. The puddle runs out of it in its first second.

## place.ts

- `Station`: `step` runs with the simulation and `frame` draws the time t between two steps. Its `dt` is the simulation time since the last frame, 0 in a pause.
- `Loan`: the stations have one real light between them, on the crane. While the crane rests it lends the light to whoever asks. `dim` is 1 for as long as that is, and the rest says what the light shall be. It goes out before it is somewhere else.
- `facing` points out of the wall into the room. `along` points to the right of somebody who looks at the station, which is +x of the model.
- `wallAt` is the z of the wall in front of which a spot stands, measured where nothing hangs, since the spot may be in the middle of the wall.
- `clearance` is the distance to something solid from a point in the station's own space, or `max`.
- `eyes`: the camera knows best where the eyes are, with every nod of the head, but not while it is away for a shot from outside. Then nobody sees what the player has in their hands.

## rime.ts

A crust on the freezer door, as thick as a thumb at the edges. It breaks into plates when the seal goes, and most of them fall.

- `wants` is how much rime would sit at a place, 0 and less for none: x from the opening edge, y from the floor.
- `hoar` has the opening edge of the door on the left.
- `falling` is the time until the lowest corner of a plate meets the floor. It uses the second row of the rotation that `Object3D` makes of the same three angles.
- `crust`: the plates fit together without a seam. `lead` is the side of the opening edge, and `free` says where nothing can sit because something moves there. It breaks around seeds, along lines that wander. A plate with `loose = Infinity` stays on the door: the one at the back or low down, and a crumb.

## salvage.ts

What makes a pull of the crane worth watching: beams of light in the damp air, the net that carries somebody away, the weed on a poor find, and how good a find is.

- `grade`: great is what no wall sells. Poor is what a wall sells for less than the pull has cost.
- `TEASE` holds shares of the opening: the knocks from inside, when the lid goes over, when a hand comes over the rim if somebody drowned is in there, when the head follows (the sound knows that one too), when the first find comes up and when the last one does.
- `parade` says which of the finds before the last one is up and how far it is through its turn, -1 when none is. It returns the same object every time.
- `createBeams` is one mesh and one draw call for all beams, and a beam without power is not drawn. The crate is full of the sea and its light comes from below: `pool` is its face, `lid` what plays on the open lid, `gush` what runs over the rim as that goes over, `run` what runs off a find, `drip` what runs off the crate and `mist` what creeps over the rim. `turn` and `broad` belong to the find that the water runs off.
- A round beam is bright when it is seen flat on and not along its edge, so it looks full and soft.
- What rises out of the crate stands before its light and not in it, so of that beam only the far side is drawn.
- The seams between the planks of a shut crate glow evenly. A thread of water is beads that fall faster the further they are. The web of light under moving water has a bright line where two waves meet. What goes over the rim is a sheet that tears into strings as it falls.
- The normal of a thread of water says how far each edge is from its middle, because it turns its broad side to whoever looks.
- The mist is a skirt round the front and the sides that comes over the rim, falls and spreads over the floor. Round the rim runs a box with soft corners.
- `FULL` is how far the crate is full, as a share of its height. `OVER` is how far the lid goes over. `LEAN` is how far a find leans back to whoever looks down on it.
- `netOf`: the origin is where the net hangs on the hook. Somebody sits in it in an old sail with the head on the chest, and one arm hangs out. The origin of `weedOf` is the middle of the weapon.
- `sitUp`: who came up in the crate lies in it on the back. The body sits up (r from 0 to 0.55), turns to the room leaning back and lets an arm fall over the edge.

## sculpt.ts

Reads the round shapes that `tools/stations/sculpt.py` and `rubber.ts` make.

- Hands are right hands, but `palm`, `hold` and `hug` are left ones. `hold` goes round a tin and `hug` round the widest. Each lies along +z with its thumb to +y and its elbow behind it.
- `claw` and `reach` are bare left hands from outside: shut over an edge that runs along x at y 0, and still open. `forearm` goes on from the wrist of both, which is at `WRIST`, along -z.
- The uv of the rubber things on the lockers is where a point lies in them.

## sight.ts

Which places can be in the picture. From room to room one looks through a doorway, so what stands in the next room is drawn only while its door is open and in view, and then only what the doorway shows. Without this the crane is drawn behind every wall.

- A window on the picture is left, bottom, right, top, each from -1 to 1. Where an edge goes past the eye, what counts is the place at which it leaves the picture.
- `Place.zones` are the rooms that it can be seen from, or null when it moves about. `always` means it is wherever the player is.
- In the player's own room, what stands near to the picture is kept, because its shadow may lie in there. In a hundred places of the real map no shadow was missing without this margin either, and it costs 2 % of the triangles.
- Door frames stand a little before the wall, and an eye that sways must not come before its room.
- One can look through a net at any time, and through any other door from the moment it is paid for.
- A place counts down to its own image in the floor, because a puddle shows what is behind it as well.
- From the sea one looks in through the windows, and in a wall one is nowhere. Then all rooms are open. The same goes when somebody asks for all there is, see `everything.ts` in core.

## solids.ts

Reads the solids of the roller gate that `tools/stations/gate.py` makes.

- Every solid lies in the axes of the game with its origin at what it turns about or is bolted to. The angle of a wheel is 0 when the middle of a gap between two of its teeth is at +z, and that of the drum when the first hinge of the curtain is there.
- `places` has the origins that `machine.json` does not say. What sits in the control box is measured from the origin of the box.
- The fourth number of a colour means something else for each surface. The texture lies on a solid from the side that it faces most.

## tins.ts

The four odd tins. Each has a shape of its own, and everything on it fits that shape: label, lid, food, and how a hand holds it. What a tin costs is not here, because the cards on its locker ask the rules.

- `FORM`: `a` and `b` are half the width and the depth, `e` makes the outline round (2) or square (8), `h` is the height and `slim` the size of the top as a share of the foot. The foot is at the origin and the front looks along +z. `label` is where the paper sits. `curl` is how tight and how thick the lid rolls up. The flask is a ball with a neck, so it has a profile of its own.
- `around` walks the outline in even steps from the back over the left to the front, so that a label reads round it. The seam lies where the band is closed, so no face may run over it backwards. The name stands in front and once more behind.
- `lid`: `off` metres of it are torn loose, from the front to the back. What is loose rolls up on itself or on the key. At 0 it is shut, and at the end it hangs on by its last edge.
- `PAPER` is in pixels on the sheet: the band round the tin, and under it what is printed on the lid. The lid of the fish tin is painted, for it is all that one sees of it.
- The food sinks while it is eaten. Sprats lie side by side, heads and tails in turn, and the one eel is laid to and fro.
- `LIDS` is how many pictures of its lid a tin has. `edge` and `roll` say for each of them where the loose edge and the middle of the roll are. `hull` has points on the outside of the empty tin, to know how it lies.
- `HELD` has x to the right, y up and z towards the player, with the foot of the tin at the origin. A hand that goes round the tin is made wider or flatter to fit. One that lies flat carries it.

## tools.ts

What a cannery worker takes off the board in the morning. Each tool hangs from a nail at its origin and is about a foot long. `order` gives every board its own order from a number k of its own.

## twine.ts

The net of the gate, painted twine by twine: two strands laid round each other, tied in knots, with the relief of both. What is painted is a square piece that repeats, and it is seen through where the alpha is under `HOLE`.

- Later twines lie over earlier ones where they are higher. Each strand comes over the top as a slanted ridge, a few fibres stand off, and the knots sit a little beside where they should.
- The net was tarred once, is green under it and bleached by the sea. One mesh in each piece has been mended with orange.
- The knot is that of a net: a loop of one twine, and the other one round its neck and under itself.
- Colour runs a little way into the holes, or their edges would be black from afar.
- The smaller copies of the picture keep as much of it covered as the first one has. Without that, thin twine would be gone from ten metres.

## veins.ts

The veins of a glove: a tree of lines that lie on the modelled hand and run together towards the elbow. They are found on the shape itself, as the shortest ways over its skin, so they fit whatever hand `sculpt.py` makes.

- The hand has few points where it is smooth, too few for a vein to bend, so one more stands in the middle of every long side.
- Only the rubber counts: the last of the four colour numbers is 1 there and 0 on the sleeve.
- Ways over the far side and over rough ground count as longer. The next vein starts at the point in view that is furthest from all there are.
- The mesh makes the lines jagged. Every point goes to the middle of its neighbours a few times, and back onto the skin.
- The light is added to what is there, so that it looks as if it came through the rubber. It is drawn a little nearer to the eye than it is, so that no fold of the rubber cuts it.

## wall.ts

The tool boards where the workers signed out what hangs there now: a chalk outline, a brass tag and a small lamp, and around it the tools that nobody has taken. A gun that one carries is not on its board. There is its outline instead, and the tag has fallen open and says what its rounds cost.

- `WALL`: the weapon hangs a little below the eye, under it the tag and on both sides of that the tools. The clear stretch of tile between the time cards and the switch box is 1.275 m, which is why the board of the cleaver is narrower.
- `SIGN`: the gun comes off its hooks and is at the hands by the time the one in hand has gone. The tag starts to fall before that, after `SIGN.wait`.
- The leaf of the tag falls about an axis at its lower edge. It lies in front of the plate, and then flat on the board. A light on a shape is worked out where it is at rest, and the leaf has two such places: up, and hanging the other way round below.
- `hang` turns a weapon side on, with its barrel to the left and its middle at the origin. It gives null while the weapons part is still a stub.
- `Shade` is the shadow of shapes on a board as pixels, and how far every other pixel is from it, filled in two sweeps. A pixel counts within 0.7 of the triangle, so that a thin barrel is not lost between two of them. The hand that drew the chalk was not steady, and chalk skips over the grain of the wood.
- `tag`: what is long gets smaller, and not narrower. `size` is how fine the picture is, since the sheet has little room left. `refill` says what more of it costs, and a blade needs nothing.
- `lightHung`: the lamp shines on what hangs there too, if its material is a standard one.
- Every board shows four or six of the seven tools in another order. One of them somebody took and never brought back.
- The two hooks are measured from the bottom of the hanging silhouette to the centreline of each curved hook. The left one supports the thin cutting edge of the cleaver, the right one cradles the much higher handle.
- Only signing out moves a gun. One that comes out of the crane, or goes because another took its place, does so while nobody is at the board. On its way to the hands the gun stays side on and turns no further than the wall lets its barrel.
- The tag claps away from the board, up as well as down, and less and less on its way from one to the other.

# Notes on the tests

## fake.ts

A small hall with every station in it, and rules that do what they are told. It serves the tests and `dev/stations.html`.

- `tear`, `fix` and the others do what the rules would: they change the numbers first and tell the bus then. `clear` is a new run, and the stations are not told.
- `setBusy` is like the real one and does not care to hear the same twice.
- `toSurface`: how far a point is from a surface, and what of three corners the nearest place is made of.

## balk.test.ts

Up and down again in 0.115 s is half of the way in the fastest frame. Turned round it would be twice as much.

## batch.test.ts

- `draws` calls for all that is in the picture, from the middle of the hall and all the way round: the most there are.
- 80 calls are for the whole part. What hangs on five tool boards and turns over in the crate belongs to the weapons, and needs its share.

## boards.test.ts

- Rules may change its numbers without a word, and may be reset in the middle of anything.
- `off`: how far the points of a plank are from where they hang at rest, the most, and the most towards the wall.
- A plank that is nailed up while the one below it is pulled: the hands take hold of the new one, and the other sinks back. The new one is held askew and stands off the wall until the hammer has driven it home. From then on it is pulled, from rest.

## crane.test.ts

- In the hall the pump costs 900, the smg 1000 and the lever 800 on a wall. No wall sells the carbine.
- The one light may only be moved from the lamp to the crate while it is dark.
- Until the crate is well above the floor it is in the hatch, and the hatch is open.
- A find that nobody took goes down without a net, and so does an empty hook. A new run in the middle of it begins without one.
- A drowned hand may hang down before the crate, but not through the planks. The sound of it is timed by the same share.
- The tips of the flaps leave room for the block of the hook, and the open hatch for the crate and the bar above it. All of it is under the floor when the crate is hung on, and nothing is through the hatch when it is shut.

## doors.test.ts

- A door that opens is a reward: one looks first, light comes out of the other room, and all of it follows from the rules.
- The freezer door runs to the right, so what is free first is at the left.
- The one real light goes out at the crane, comes up behind the door, goes down there, and only then is it back.
- The dock shutter has a motor and takes its time, so it is tested in `gate.test.ts`.
- `free` counts the metres that are free: beside the freezer door, whose leaf laps 12 cm over each side, or under the others. `clear` is what must be free, to the millimetre, from the moment the way is cleared: the whole width beside a freezer door, 2 m for a standing person under the others. An opening that is itself lower can never give 2 m and must not stay shut for ever, so it is free when its door is all the way up, and not before. No door of the map is lower than a person.
- The first moment at which the way counts as free is looked for only to the end of the movement, also when it never comes.
- The curtain may shiver by a finger's breadth on its way up, but once the way is clear it stays clear.
- The boxes with the price hang in the middle of the opening, 0.4 m and more from the wall on either side, one before the other and with the door between them. One looks into the room in front, the other into the room behind.
- Once the rime is off the door it goes straight down and is not dragged along.

## gate.test.ts

- Four poles at 50 Hz turn at 1500 a minute less a little slip.
- The fastest moment is the one when the slat jumps out: 2.5 m/s.
- The frame round the opening stands out by 45 mm up to 2.92 m. The lamp hangs over the middle and gets deeper from 3.3 m up.
- It takes the motor half a second to tear the bar off, from its left end to its right one, which stays on the floor until the last moment.
- A fold of a third of a millimetre, where the curl of a slat meets its sheet, may look inwards.
- From above a shot may hit the roll, which has a round face. Beside the opening it is the wall that counts, and that is not the business of the gate.

## gear.test.ts and veins.test.ts

What stands on the lockers has to hold up from 1 m, where the camera goes. The player's own hands are seen as near as the hands on the gun, and right after them. Rubber is blue and the oilskin is not.

## grip.test.ts

What the zombies are told about the plank that one of them pulls at. Through a wide gap the second hand comes only for the last pulls. In the frame of a hand y points away from the plank over the edge, x along it to the left, or to the right for a hand under the plank, and z into the room. A hand that is still coming is not there yet, but it is told where it goes.

## hall.ts

- `hall`: a new run. Modelling the hall takes longer than most tests, so the tests of one file share one, as all runs of the game do. Whatever `reset` leaves behind shows up in the next test.
- `dice` is a small generator of its own, so that a failing order can be played again.
- `hanging` counts the planks in the mesh itself: those whose points are all on the wall over the opening, or no more than 15 cm off it. The lowest one may hang down from a single nail.

## lamps.test.ts

The light is looked for in what the graphics card gets. The worst case is a price that changes the moment the lamp has got somewhere. Three changes a second would be 60 in the time of that test.

## light.test.ts

How much the stations draw in the real map, from one place and all of it. An 8 GB laptop shares its memory with the picture, so this has a limit. Each tool rack beyond the first seven adds at most 2,500 triangles to the whole map. Guns belong to the weapons and do not count. What is painted on is never drawn simpler, or it would sink into what it is painted on.

## lockers.test.ts

- Nobody has named a price: the hooks are empty. When the prompt is gone and nobody else says, better no price than an old one.
- It gets dearer with every purchase, and a long run goes past 9999.
- The gun goes down and up as the rules do it: it is down while use is held, and comes up again at the end of the step that buys. Something else taken up and let go during the meal leaves it down. When the meal ends while the rules have something in hand, the gun comes up when the rules let go, not before. A new run always begins with the gun up.

## pickups.test.ts

A change of light counts once it has gone a tenth from where it last turned, as in WCAG 2.3.1. Two of them are a flash.

## shader.test.ts

What GLSL leaves open is right on one card and wrong on another, and no container has a card. So it is looked for in the text of the sources, subfolders included.

## shot.test.ts

The camera may leave the player's eyes for a shot from outside. What the player holds is not seen then, and what flies to the hands does not go by the camera. On the floor one may see a tin, and it lies as near to the player as ever.

## sight.test.ts

What is behind a wall is left out of the picture, and nothing else is.

## slow.test.ts

At a third of the speed three pictures are drawn for every step. Whatever moves has to move in all of them, and not once a step. What comes or goes does so all at once. It blinks when it is there for two steps or less, or back in the same place within two.

## solids.test.ts

- A roller that lies in the gap of a wheel touches the seat and does not go into it.
- The outer plates of the chain lie outside of the inner ones, and one link ends where the next but one begins.
- Whatever sticks out of the tube stays below the first layer of the curtain. Nothing of the guide stands where the slats run.
- The finger is the part of the bar that stands out farthest at its right end. The lever lies level when it meets it.

## tins.test.ts

- All tests share one hall, as all runs of the game do.
- Digits are measured for 480 lines, the usual field of view of 78 degrees and the 1.9 m of the rules. Under a dozen lines a digit is a smudge. One card laps over the next, so they must not lie in one plane.
- What is in the air when a meal ends may drift away. Nothing new begins, even if it is told twice.
- The rules may change their mind without a word, or let the player die or begin again in the middle of a meal.

## wall.test.ts

Every board shows what the rules sell at it: the gun and its price, or an empty place and what rounds cost. The barrel does not go into the boards it hangs on.

## windows.test.ts

- The distance to a plank is less than 0 in front of the wood. The nails go into the wall and are left out of most measures.
- The last one who pulls takes the stump of the last plank along. With nobody at it, the first five leave their stumps on the wall, and those come down with the last one.
- Who stands holds the plank with the hands of its own body. Who crawls has the hands that the stations draw, is slower, and so is its second hand. With two planks left one would see that no body hangs on those arms.
- Fingers lie round an edge: the hand is above or below the plank, never in the middle of the wood. Hands need a moment to draw back. One that comes begins outside, and one that is there never leaps.
- A line between the silhouettes of two planks must clear even the ragged ends.

# Notes on the tools

## gate.py and gate/

Makes the solids of the roller gate: motor, brake, gearbox, chain, sprockets, drum, guides, bar and control box.

```
pip install build123d trimesh embreex scipy numpy
python tools/stations/gate.py public/stations/gate.bin [--no-check]
node tools/stations/lighter.ts public/stations/gate.bin
```

- The second step leaves out the corners that nobody can see. The tests hold the file to what it weighs after that.
- Every measure that another part of the game knows too comes from `src/stations/machine.json`.
- Solids are made in millimetres in the axes of the game: x to the right, y up, z out of the wall. Each part has its origin at the point it turns about or is bolted to. The file is described under `solids.ts`.
- `gate.py` is the command. What it needs lies in the folder `gate/`, which it puts on the path. The modules are imported in the order in which the parts are made.

### gate/measures.py

The same sums as in `src/stations/machine.ts`. `roller` is where a roller of the chain is, as y and z: `roller()` of `machine.ts`.

### gate/shapes.py

- `at3`: along an axis a the plane across it has the coordinates u and v, so that a, u, v is always right-handed.
- `soft` breaks the edges. Where the kernel cannot do all of them at once, as many as it can.
- `outline`: a closed line through u, v. A third number rounds that corner.
- `slab`: a plate cut along a line, from `a0` to `a1` along the axis. `holes` are u, v, r.
- `turn`: a profile of a, r turned about the axis, starting at u and going towards v.
- `put` turns what was modelled along z so that it looks along `to`, and moves it there. `to` is a name or a direction.
- `bolt`: a hexagon head of thread d on a washer, or with `stud` a nut on a bolt that sticks out.
- `screw`: a round head. Where it is large enough to be seen, a dark stripe lies on it as its slot.
- `Own`: a mesh of its own, with the solid that it stands for, to measure gaps with.
- `Tube`: a mesh of its own for what is bent or coiled, a line with a thickness. Where `solid` is set the kernel gets rods for it, to measure gaps with.
- `coil`: a spring with its ends closed. The first and the last turn lie flat on their seats.

### gate/parts.py

What the parts are made of, and how a solid becomes a mesh.

- `Part`: `origin` is where it stands in the machine, in millimetres. `wall` means that it is bolted there, so what looks at the wall is never seen.
- `Part.add`: `n` is how many corners a full circle gets. `faces` gives single faces another look, and `drop` leaves some away that are never seen. `solid` is what the gaps are measured with, when it has a hole that nobody can look into.
- `Part.placed`: its solids where they stand in the machine, turned about its own origin and moved from there.
- `mesh`: the triangles say which way is out, and the normals must agree. A narrow broken edge takes the normals of the wider faces beside it. So it shades as a round edge and needs no points of its own.

### gate/chain.py

- `teeth`: the tooth form of ISO 606 for roller chain, a seat for the roller, convex flanks and the tip. The middle of one seat lies towards +z. The flanks are so flat that a line is within 0.4 mm of them. The teeth get thinner towards their tips, so that they find their way between the plates.
- `ring`: the same teeth as a mesh with only the corners that show, a seat in three steps, two flanks and the tip. One `gap` runs from the tip below it, down into the seat and up to the tip above it, each point with its normal.
- `sprocket_big`: three screws pull the bush into the hub, and that holds the wheel on the shaft.
- `sprocket_small`: the shaft of the gearbox turns with it, so it is a piece of this.
- `waist`: the plate of a link, two round ends and a waist that runs into them without a corner. u is along y and v along z, where the pins are.

### gate/drum.py

- `drum`: collars beside the bearings keep it from wandering. The strip holds the end of the curtain. Its hinge is at +z, and the strip lies below that.
- `cheek` is the bearing plate. Its rims have rusted most, because there the paint went first. The bearing is a cast flange on four bolts with a cup round the inner ring.

### gate/gearbox.py

`gearbox`: a cover on the side of the chain, the housing with the seam where its halves meet, the neck on the side of the motor, the sump with its feet, and a cover towards the room to look at the wheels. For the oil there is a glass to see how much there is, a plug to let it out, and one on top to fill it that lets the air through.

### gate/motor.py

- `motor`: it has no fins where the box for the cables and the feet are. That box looks into the room. The cowl over the fan has slots in rings to let the air in.
- `gland`: where a cable goes in, a hexagon, a nut and a collar of rubber.

### gate/brake.py

- `brake_drum` carries the coupling to the motor: two flanges with a disc of rubber between them.
- `brake_arm`: the shoe is cast and hangs between the arms on a pin. Its lining is riveted on. The plate at the top is what the spring presses on.
- `brake_coil`: a post at the wall, and the arm that holds the magnet over the drum. The magnet is an iron frame open to the room, with the coil in it and brass screws for its wires. A rod joins the arms, with a nut at each end that holds the springs.
- `brake_core`: the rollers of the arms lean on its slopes. It is wider below, and so it spreads them when the magnet lifts it.

### gate/frame.py

`channel`: rolled channel iron along an axis. `opens` is the side without a web: `+u`, `-u`, `+v` or `-v`.

### gate/bar.py

The bar, the guides, and the switch that ends the way.

- `FRONT`: the strips are 3 thick and the steel 4. In front of that stands the switch.
- `bar`: a plate in the middle carries the hinge, with rolled angle iron on both sides of it, and the shoes run in the guides. The finger that strikes the switch stands out past the edge of the guide.
- `guide`: its mouth is where the curtain comes down from the drum. The lip towards the room ends lower, because the roll grows until it is close above it, and it leaves room at the side for the finger of the bar.

### gate/control.py

The control box and the contactor in it.

- `control_box`: a switch that cuts everything off, three fuses in porcelain and a strip with the ends of the wires. The door hangs open. A wire goes across (`way`) only where there is room for two bends side by side.
- `contactor`: the magnet, and the coil round its core. Each pole has two contacts that stand still, one above the other, and the bridge joins them.

### gate/hand.py

The chain wheel for a day without current.

- `hand_box`: an arm to the wall keeps the box from turning with the shaft.
- `hand_wheel`: ribs across the groove, so that the links of the hand chain do not slip.

### gate/bake.py

Light, and the file.

- `rays`: directions over the half sphere round z, more of them where they count more. `seen` is how much of the half sphere over each point is free, 0 to 1.
- `finish` joins the pieces of a part by what they are made of, leaves out what nobody can see, and bakes how much light reaches each point.
- `finish`, `long`: a long triangle can lie under something at all four of the points that are asked and still be seen beside it.
- `finish`, `same`: points that mean the same become one, for each look by itself. Faces that meet at a shallow angle share their normal. That is how castings look, and it saves points.
- `finish`, `pull`: the light at a corner is taken a little inside its triangles. Where another piece covers it, its neighbours say how dark it is.

### gate/check.py

Does anything touch?

- `gap`: the smallest distance between two lots of solids, 0 when they touch or overlap. Pairs whose boxes are farther apart than that are left out.
- `lever_angle`: how far the finger of the bar has turned the lever of the switch, in radians. Past the end the lever springs back.
- `least`: `moving` is the name of a pose to its solids, and the tightest pose is written down.
- `check`, `trains`: the chain as a train of boxes, as wide as its pins and as high as its plates, loose on one side, on the other, and on both.
- `check`, `lifts`: the bar on its whole way. When the gate is open it hangs at 2642 mm, after it has swung up to just under 2696: `OPEN` and `FILM` in `machine.ts`.
- `check`, the brake: shut, half open and open. The core rises and its slopes push the arms apart.
- `back_arm`: the other arm of the brake, the same one mirrored at the plane of the shaft.

## lighter.ts

Takes points out of the shapes in `gate.bin` and `sculpt.bin` where nobody can tell from where one stands. Run it after `gate.py` or `sculpt.py`:

`node tools/stations/lighter.ts public/stations/gate.bin public/stations/sculpt.bin [--try]`

- A point may go when the surface without it stays as near as `far` to where the point was, and is lit and coloured there as before. `bend` is the length between two normals and `tint` a part of the colour. Points only go and never move, so folds, seams and outlines stay where they are. A shape that is light already is left alone.
- `HIGH` is for what one sees from 2 m and more, a machine over one's head. `SLACK` has other amounts for what one stands closer to or what there are many of, and coarser ones for the gearbox, motor, cheek and drum over one's head. One's own hands are half a metre from the eye. There are 78 links, each as long as a finger is wide.
- The easy points go first, so that what is nearly flat is empty before anything round is touched.
- A triangle must not turn over nor lie flat on its edge, and it must look where its corners look.

## look.ts

Takes pictures of the stations in `dev/stations.html`: `node tools/stations/look.ts <folder> [name ...]`. Pictures go to `<folder>`, `shots/stations` if none is given. Git ignores `shots/`. `CHROME=/path` picks the browser.

- An act runs in the page, so it goes there as text and cannot use anything from this file. `code` is for one with a number in it.
- Three pages share the work, because the processor does the drawing here.

## real.ts

Pictures of every station in the real map, with the whole game, its own light and its own rules. It uses the dev server: `node tools/stations/real.ts <folder> [name ...]`.

- `QUALITY=low` is the other quality, and high is what it takes else. Left to itself the game takes low where there is no graphics card, so the tool checks what the game chose.
- `SCRIP=100` or `SCRIP=9000` is what the player has, and the lamps go by it. `LEAVES=off` leaves out the doors that the map draws. `PAGES=1` is for a busy machine, since three are open at once else. `BUILT=dist` takes the pictures from the build. `SIZE=768x480` is a small window. `UI=on` keeps the interface in the picture, once the menu has faded out.
- `cam` is metres in front of the thing it looks at, metres to its side, height of the eye, height it looks at, how far to the side it looks and how far the eye is lifted off the floor. The ids are those of `src/world/layout.ts`. With 10 m in front, the tool looks for a clear place to stand as far away as the room lets anybody.
- The hundreds in the names of the gate pictures are hundredths of a second.
- The player stands where the eye is, so that what follows the player is right. Nobody comes, unless a scene asks for one of the drowned.
- `refuse`, `nail`, `half`, `buy` and `sign` hold or press use as a player does, so the real rules count, refuse and sell. `taken` comes in the middle of the offer, here after two of its ten seconds.
- `prices` stands before everything that has a price and compares what is on it with what the rules ask. It does it again once the guns are signed out.

## rubber.ts

Moulds what is made of thick rubber and stands on the lockers: a pair of long gloves and a sea boot. They come from nothing but numbers and go into the same file as the hands:

`node tools/stations/rubber.ts public/stations/sculpt.bin && node tools/stations/lighter.ts public/stations/sculpt.bin`

- A `Field` is metres to the surface, less than nothing inside. `span` stands in for `Math.hypot`, which takes several times as long and would be asked a million times.
- `melt` is the smaller of two distances with a fillet k wide where they meet. `mould` looks coarsely first, and finely only where the skin can be. Hollows and folds come out darker.
- The glove dries on its peg with all five fingers up, flat, dented and folded at the joints. Empty rubber is wider than it is deep. Hand and sleeve are asked only where they can be nearest, which halves the work. The dents are least at the hem that stands on the locker.
- **One finger has fallen over**: the ring finger of the left glove, the little one of the right. It must never be the first one, which would make a sign with the thumb.
- The boot is turned down at the top, points its toe to the right and is open. Its white rubber is as in a fish hall, cold enough not to look like skin under a warm lamp, with a cuff in the colour of the tin.
- The last colour byte is how wrinkled the rubber is. Pips and ribs fade in with it from 0.3 to a half, so the boots, at a quarter, have none.

## sculpt.py

Models the round shapes of the stations: gloved hands, the bare ones that come through the windows, and who else came up in the crate. Made here, from nothing but numbers. The gloves are those of the hands on the guns, from `tools/weapons/hand.py`: they are the same hands.

```
pip install numpy scikit-image fast-simplification
python3 tools/stations/sculpt.py public/stations/sculpt.bin [name ...]
node tools/stations/lighter.ts public/stations/sculpt.bin
```

- With names only those are made anew, and the others stay in the file as they are. So do the gloves and boots of `rubber.ts`. The last command thins out what is new.
- A shape is a distance function: smooth unions of capsules and balls. Marching cubes gives the surface. The function itself gives the normals and how deep a point lies in a fold, so few triangles look round. Lengths are metres, and a list of points `P` is (n, 3).
- The file: the length of a JSON head as 32 bits, the head, then for each shape its positions (int16 x 3, times `head.scale`), normals (int8 x 3), colours in sRGB with roughness (uint8 x 4) and index (uint16). On a gloved hand the fourth byte is not how rough it is but what it is: 1 for rubber, 0 for the sleeve. Their fine grain is made in the shader, see the kind `glove` in `materials.ts`.
- `grain`: cheap smooth noise, -1 to 1.

The hands of the living:

- `Y`, `LONG` and `THICK` have one entry for each finger but the thumb, from the index finger to the little one. `Y` is how high each of them lies when the thumb is up.
- `round_grip`: a right hand round a rod or a tin that stands along y, the palm at -x, the wrist at -z, the thumb up. Each joint follows the circle until the next one is the length of the bone away.
- `flat_hand`: the same hand laid flat. It presses against a wall at x 0.
- `pinch`: thumb and first finger hold something flat between them at the origin, the others are folded away.
- `Gloved`: a hand in a work glove and the sleeve it comes out of. `bend` is the axis and the angle of the wrist. With `left` the pose is that of a right hand, and this is its mirror image.
- `Gloved.folds`: the folds of the cloth, as how far up, on which side, how deep, how wide and how slanted. There are more of them near the hand, where one sees them.
- `Gloved.cloth` is hollow at its opening, where the cuff goes in, but not as far as that reaches. The two are one skin, and the veins find their way over it.
- `Gloved.curve` is over 0 where the rubber is stretched over a knuckle and under 0 in a crease.
- `bare_hand` gives the distance and what it is made of: the thin hand of a dead man, without a sleeve.

The ones outside:

- A left hand that comes over the edge of a plank from outside. The edge runs along x at y 0, the plank is below it from z -0.012 to 0.012, the room is at +z and the thumb at -x. It is thin, with thick joints: skin that has hung on its bones in the sea for years.
- `REACH`, `BONE` and `LEAN` go from the index finger to the little one. `LEAN` is how far each one is spread.
- `claw`: with `shut` 1 the fingers lie over the edge and press on the front of the plank, on the wood and not in it. With 0 they come over it, open. `grip` and `wide` are the angle under the horizontal of each bone, and every finger does it a little otherwise.
- `sea_hand`: behind each finger lies its bone with a hollow on each side, and the sinew stands out over it. The last ball is the knob of the wrist.
- `sea_arm` goes on from the wrist at the origin along -z: two bones under the skin, and what is left of a sleeve.

The one from 1961:

- `drowned` sits in the crate with a bent back and looks up, and one arm hangs over the edge. The rim of the crate is at y 0.2, z 0.3.
- The head is modelled upright round its own middle, then laid back and to the side. In the order of the code: brow, cheek bone, sockets, hollow cheeks, nose, chin, and a mouth that stands open.
- The coat is heavy wool, soaked, that hangs from the shoulders. Its folds are sharp ridges with soft valleys, deepest where the sleeve bends and where it is pulled in at the waist.
- The hand that hangs out is the bare hand in the slack pose of `droop`, turned so that its fingers point down.
- The hair is a wet cap and locks that stick to the face (`locks`). They follow it, narrower towards the chin.
- The weed lies flat on the cloth, whatever shape the cloth has: strands seen from the front, as thick as a leaf.

Colour, and the file:

- `TONE`: colour and roughness by what a point is made of.
- `arm_of`: the paint of a gloved hand is that of the hands on the guns (rubber and oilskin in `tools/weapons/kit.py`), rubbed pale over the knuckles, with fish, oil and rust in the creases.
- `skin_of`: how deep a point lies in a fold is the distance function a little way out, compared with an open surface. Skin has blotches of purple and green under it. What was in the sea is white and swollen, blotched blue, and brown where it has begun to go.
- `SHAPES`: name, function, lowest corner, highest corner, voxel, triangles. The arm of `palm` reaches up to a plank, so more of it is in view, and it goes back towards the shoulder. `hug` is the same hand as `hold` round the widest tin, Ironbelly, instead of a stretched one, so its fingers are as thick as those of the other hand.
- `build` goes coarsely first, then finely only where the surface can be. The rest of the box is empty or solid. The triangles are turned so that they wind outwards.

## textures.py

Makes the surfaces in `public/stations` from Poly Haven originals (CC0).

```
for a in weathered_planks rusty_metal_02 rusty_metal_04; do
  python3 .claude/skills/threejs-photogrammetry/scripts/fetch_scan.py $a <raw>/$a --size 2k; done
python3 tools/stations/textures.py <raw> public/stations
```

- There are two files for each surface. `<name>.webp` is the colour. `<name>_b.webp` holds the normal in red and green, and in blue how rough it is. For paint, blue is the order in which it rusts, so that "a fifth of it is rust" is one comparison.
- `save`: 1024 wide at most. A picture of 2048 takes 21 MB on the graphics card, and nobody saw the difference.
- `blur` wraps round, so that the surface still tiles.
- `wood`: crate wood, paler and greyer than the scan, with its grain a little stronger. Boards must read against a night window.
- `paint`: painted steel. Where the scan is orange it is rust: the more, and the wider the patch, the sooner.
- `steel`: bare, rusting steel for chains, rails, bolts and hinges.

## truth.ts

Does what the stations show agree with what the rules hold? The pilot of core plays whole runs of the built game, everything is compared four times a second, and a run is broken off in the middle and begun anew. It takes no pictures. Run `npm run build` first, then `node tools/stations/truth.ts [tides] [seed,seed...]`. `most` is how long a thing may take to get there. A door counts as open from 0.95 on, because the gate with its motor comes to rest at 0.964 of its opening and never at 1. A comparison of nothing proves nothing, so it counts what it compared.
