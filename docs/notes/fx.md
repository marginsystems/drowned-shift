# Notes on the picture and its effects

Reasons, measured numbers and traps behind `src/fx`, by file. Lengths are metres, times are seconds and angles are radians unless a line says otherwise. "Heights" are heights of the picture, counted from its middle.

## air.ts

- Specks that drift through the light. They live in a box that follows the eye. One that leaves on the left comes back on the right, so there are always the same few hundred.
- Their places come from a fixed seed: they are only looks, so they are the same every time.
- A speck that is smaller than a pixel gives less light. A dot of full light would blink.

## atlas.ts

- Two sheets of 4 x 4 pictures for particles and marks, worked out point by point. Nothing is downloaded.
- The noise gives the same numbers on every computer.
- `fine` keeps the cover as its root. Without it the faint edge of a glow ends in a visible ring where eight bits run out.
- A puff is round at its rim, or a thick one is a square. It is lighter on top and where it is thick.
- The tongue of fire (`TILE.flash`, `TILE.flashB`) has a hot middle and ragged tongues, none as long as the next.
- The wet shine of a drop of blood goes into green and blue alone: `particles.ts` reads "more green than red" as wet.
- Mist is not smoke. It is a thin veil, and in it drops too small to be flown one by one.
- On the sheet of marks a value of one half means "nothing". Below it the wall gets darker, above it brighter.

## blood.ts

Dark blood with sea water in it, thrown along the way of the shot: many small drops that the air stops soon, and a few heavy ones that fly on, fall and leave a mark.

- `SPILL` counts for each step of the game, however many bodies are hit in it. A dozen clouds of mist on one spot fill up to a flat red disc. `near` is the distance up to which a shotgun tears a body open. `shell` is how far from the middle of a shell its pellets still draw blood.
- `WAYS` describes one body hit, once for all pellets of a shot. `fast` is m/s, `wide` is how far off the way of the shot (1 is 45 degrees), `lift` is m/s up, `water` is the part that is sea water, `heavy` is the number of drops that leave a mark when the hit kills.
- `WAYS.back` comes out of the hole on the side one sees, slower and in a wide fan.
- `WAYS.chain` comes ten times a second, up and back over the bar to the open side. More of it, or thicker mist, is more than three red flashes in a second.
- A heavy drop is followed for at most `LONGEST` seconds, in three straight pieces, to where it lands. The mark appears when the drop is there.
- A blade cuts close to the eye and often, and a big drop of water is a hollow ring there. So it throws no water, or fine drops where no blood is to be seen.
- Drops of the chain fall in front of the one who shoots, and a fast gun must not fill the pool with them.
- A shell opens a body over a hand's breadth or two. So each drop begins at another place, dealt like the seeds of a sunflower, without dice.
- The hit that kills throws twice as much. A gun that fires fast leaves room for the rest in the pool.
- Few drops are heavy: the fourth power leaves one in six above a half.
- The mark on the floor under a body is there with the kill and grows for a quarter of a second.

## brine.ts

The sea comes in with the drowned: footfalls of runners kick water backwards, and the Foreman draws water in as he braces, then splits it with his shoulders. It uses the same lit pool as the spray of a falling body, with walls in the way of lamps and the light of a shot passing through.

- `CHARGE.wind` in the zombies is the length of his cry. Only the gait can tell when he launches, so the gait is watched in every step of the simulation, also between two puffs.
- It works in the frame of the runner. At the start the water peels back from both boots. At a stop the crest carries on past either shoulder.
- When he is hit the simulation has already put him back into his ordinary gait. The charge is used up once, even with several hits in one step.
- The cone of foam around the impact is hollow, so that the flinch can be seen, also in bullet time.
- A pack of 24 may run at once. Most of the shared pool is kept for combat even then.
- The veil begins just behind the shoulders and leaves the face free. A crawler sheds the same torn veil low, level with the elbows.

## contact.ts

Where things meet, less light gets in: feet on the floor, a crate against the wall, fingers round a grip. It works from the depth of the picture, with the horizon method of Jimenez and others, "Practical Realtime Strategies for Accurate Indirect Occlusion", 2016. It has half as many points as the picture along each side, then a blur that stops at edges. `frame.ts` takes the result, where bright light keeps its strength.

- `GUN_DEPTH`: `src/weapons/screen.ts` squeezes the depth of the gun into this first part, so that it never cuts into a wall. `test/fx/contact.test.ts` holds the two numbers together by reading the source text of `screen.ts` and `contact.ts`, so the text of `SLICE`, of the two `gl_Position` lines and of the blur loop matters to it.
- `REACH`: the baked light knows the walls and machines already, so this is only for what is close, and shorter still for the gun in front of the eye.
- `WAYS` is how many directions are looked at, and how many steps each.
- `DEPTH` is GLSL that reads the depth. `sees(p).x` is the distance from the eye, `.y` is 1 for the gun. `turned` is 1 when the renderer counts depth from far to near. Counted back, the gun lies in the first part again.
- `SIXTEEN` is GLSL: which of sixteen neighbours a point `cell` is, the same in every picture. The blurs take exactly these sixteen together.
- In the small picture a distance below 0 means the gun.
- `look` takes the way a surface faces from the neighbour that is on it too, and not from the one across an edge. Points of the gun and of the room never count for each other: the gun is no part of the room.
- `look` goes along `WAYS` lines from each point, `STEPS` steps to both sides. The first line turns another way for each of the sixteen points of a square of four by four, always in the same order. The blur puts such sixteen together, so nothing crawls.
- One line alone can say more than all or less than all of a flat floor. Only the sixteen together are right, so nothing is cut off or bent before the blur.
- `blur`: a floor runs away from the eye, and how much it does from one point to the next (`tilt`) is no edge. Without this the sixteen would not count alike there, and their pattern would show.
- `CONTACT` is for the shader that uses the result. `touch(uv, air)` gives how open the place is, 0 to 1, and the haze before it. It takes the four nearest points of the small picture, those on the same surface first.
- `haze` is as large as `contact`, or one black point while no lamp is near.
- The small point c is taken at pixel 2c, and the blur takes the points c-2 to c+1 together, so what it leaves in c belongs to pixel 2c-1. Pixel p is therefore at (p+1)/2 in the small picture, and not at p/2.
- A thin thing of which the small picture has no point stays as open as it is: both sums in `touch` begin at 0.004.

## debris.ts

Shell cases, bits of plank and bits of the drowned. They fall, bounce off the level and lie still.

- `add`: `scale` 1 is the size as modelled. `seconds` is how long a piece lies there before it sinks away.
- A stone is a sphere with every corner pushed in or out, the same way for corners that share a place.
- A case is turned on a lathe, because one may fly by a hand's breadth from the eye. Every ring stands there twice, for the band below and for the one above, so that edges and colours are sharp.
- Metal shows what is around it, and here nothing is. So a case gets the light of the place and a shine on what looks up.
- Each debris kind starts hidden with `count = 0`, tracks its highest active slot, and shrinks back to hidden once all pieces expire while still zeroing expired matrices.

## events

What answers an event of the game, one file for each subject. `index.ts` makes them, tells them what happened and gives them their frame. They share one set of dice, so the order in which they are asked is part of how the game looks.

### events/grains.ts

- One table for everything that flies, in metres, seconds and linear colour.
- A pellet of a shell is slower than a bullet, so that one sees them part.
- `cordite` is what a fast gun leaves in the air with every shot. It hangs for most of a second, drifts off and is lit by the next one.
- A wall gives back a fast jet along the way out, a cloud that hangs, and crumbs that run down from the hole.

### events/bursts.ts

- `many` says how many grains a number comes to on this quality. `burst` throws that many of one kind out of a point, or from `around` it, along a direction and up to `wide` away from it. The floor the player stands on stops what falls near them. Below it, on a lower floor, nothing does.
- `CLOSE`: what glows for a moment gets smaller once it is closer to the eye than this many metres, so it never takes more of the view than from there. Otherwise a fast gun fired at metal right in front of one fills the view with light eight times a second. `hit` is where a bullet hits metal. From `sparks` on fewer of them fly off it. `arm` is the flash at the muzzle, which a wall pushes back towards the eye together with the gun. The gun fills more of the view then and jumps with every shot, so the flash gets smaller still, with the square. Held as usual, a muzzle is at `arm` or further. `wall` is how far the muzzle of a fast gun is from what it is fired at.
- `farness` is how far a place is from the eye as a part of a distance, and 1 from there on. What `scaled` gives is good until the next call.

### events/lamps.ts

The two lamps for everything that flares up. They are always there and dark most of the time: a lamp that comes and goes would make every shader in the scene be built again.

- `SHOT` is the light of a shot on the room. It falls off slower than real light, or a body at arm's length is burnt to white while the wall behind it gets nothing.
- Fast fire that lights the room each time is a danger to people with photosensitive epilepsy. WCAG 2.3.1 lets a quarter of any 10 degrees of the view (341 x 256 points) go up and down by 0.1 in relative luminance three times a second, and is as strict with saturated red.
- So only the first shot after `rest` seconds without one lights the room, whatever the gun: `slow` for a gun that takes its time, `first` for one that shoots more than three times a second (`often`, in shots a minute), which has a smaller flash as well.
- A burst keeps one light on beside the gun (`burst`, which falls off by `near`) and holds it a little past the time of the next shot, and then lets it fade fast (`out`). From dark it goes on twice a second at most, however one pulls the trigger. A shot that may not switch it on gives next to nothing (`quick`, which hardly falls off at all, `flat`).
- While it is on it does flutter: it sinks to `keep` of itself and is back in full with the next shot, 14 times a second for the fastest gun. That is not capped. WCAG counts a change from 0.1 on, and 13 % of the light is less than that wherever the wall is darker than 0.77, so only what is nearly white can count as a flash with each shot. `tools/flashes.ts` counts those points like all others, and a smaller `keep` makes more of them.
- Whoever changes this, or makes a room darker, measures again: `node tools/flashes.ts --light`.
- In a `Shot`, `stay` is what stays on after the flash, for `long` seconds, until the next shot of a burst takes over.
- In a burst the lamp stands behind the muzzle and above it, or a wall ahead gets a burnt patch and the gun its light from in front only.
- `MOON` is the lamp of a shot from outside: cold, as from the sea. In such a shot nobody fires, so the lamp of the muzzle lights the one who falls.
- What burns on the floor keeps the lamp of the explosion on.

### events/muzzle.ts

- `FLAME` is how large the flame is next to that of the other guns, in normal play. The Netmender shoots 14 times a second, and next to the boiler its flame, not its light on the walls, brings it to the limit for flashes: 25 % at full size, 21 % at this one.
- `CALM` is for the setting `fewerFlashes`: a shot does not light the room, and a spark at the muzzle is left, so that one sees that the gun went off. It has sizes of its own, those that were measured: a larger flame in normal play does not make it larger.
- Right in front of a dark wall the light of a fast gun lights all one sees, and the flame flickers on top of it. So both are weaker there, down to half the flame and a quarter of the light. It counts from the muzzle, which can be in the wall: a ray of its own from there would miss it.
- With the eye behind the sights the smoke of a fast gun may not cover what is aimed at.
- A tracer goes from the gun to where the middle of the shot goes. Up close it would only be a blink. A shell has none down the middle: each pellet draws its own line, and one sees how far they part.

### events/cases.ts

- An empty case goes out of the port and to the right. `LONG` is how much larger the case of a rifle is than that of a pistol.

### events/impacts.ts

- `HOLE` is how large the hole of each weapon is next to the one of a rifle. The knife only scratches.
- A hole in stone or wood gives dust in the colour of what was hit, and pieces with weight that fall, bounce and stay for a while. Close to the eye the dust would cover the picture, pale and with every shot. From `CLOSE.dust` on it is smaller and slower the nearer it is, so that it looks as large as it does at that distance. The bits of brick and concrete are held back in the same way, smaller, slower and fewer, because the Netmender would send them through the whole picture 14 times a second.
- What a fast gun already has hanging in the air counts, or half a second of it is a solid ball. The jet of each shot stays as it is.
- What a bullet throws off a wall flies out along the normal of the wall.
- All pellets of a shot together make one cloud.
- The chain on a wall: what it tears out comes back along its lower side, at the one who holds it, and it leaves a groove.

### events/blasts.ts

- Something goes up: light first, then fire, then what it throws, and smoke that stays. What is left of it burns on the floor.
- It looks for what it touches straight down and four ways round. A ring of dust runs along the floor.
- With `fewerFlashes` the fire swells and does not flash, and the explosion does not light the room (what burns on the floor after it still does).

### events/kills.ts

- `BIG` is the seconds that the picture stands still for the kill that makes a moment: a head shot, a kill by explosion at any distance, or one that a gun tears apart nearer than `near` metres.
- The kill and the moment it makes come in either order, so the frozen picture waits for `frame()`. The end of a tide has its own, which rules sends in the same step: `last`.
- What flies off the one that matters hangs in the air as long as time is slow.

### events/tempo.ts

Hit stop, slow motion and the end of a run. `reset` is back in the eyes and at full speed.

- `DIE`: the end of a run is slow while one falls and no longer, or one waits for the end screen. After `falls` seconds of the game the eye is nearly on the floor (it takes 0.75, see `src/player`), and time comes back by `back` a second.
- Two stops in the same step use the longer one, also on the last kill of a tide. The Foreman's bell strikes before the spray breaks.
- Slow motion belongs to real time, or it would slow itself down.

### events/drips.ts

- `CLEAR`: water leaves the middle of the eye free, where one aims, so many heights of the picture to each side, and on an upright screen half of each side.
- `wetAt` is where it gets on the eye, from the middle to the side, for a die from -1 to 1. It runs straight down, so it never gets to the middle later either.
- Drops stand still, let go, run and get thinner.

### events/place.ts

- `MIST` is how strongly each kind of place mists the air: the sea, the cold store, inside.
- `AIR` is what each place gives to its air as a whole, for the fog and the specks. `NEAR` is what it gives to smoke, dust and blood close by. `NEAR` goes by what the eye measures there: a white sheet in it is about six times as bright as the place on the whole.
- It follows the light of the place at once for what is close by, and slowly for the air of a whole room. In thick fog what is close by is lit by the fog.
- The light of a shot is on the cases beside the gun as well. Smoke and dust get it from `flares`, by how far away they are.
- Low mist lies around the player, never on the other side of a wall.
- Breath is harder after running.

## film.ts

The last of a tide is shown from outside: the camera flies along the way of the shot and then slowly round the one who falls. Only the picture is taken from there. The camera is moved for whoever draws and is back in the eyes for everybody else and for the steps of the game, which must not know of it.

- `FILM`: a faster flight, a longer way round or a place nearer to the body draws bright edges over the picture more than three times a second, which is the limit for flashes. Whoever changes one of these numbers measures again, at every place: `node tools/flashes.ts --only last`.
- `wait` is real seconds in the eyes first: the frozen frame, and time for the click too many that comes after a kill.
- For one who falls out of a window the shot is over sooner, because nobody is left to look at.
- Where the storm comes in (`SEA`), the sky, the sea and the wet boards lie over each other in stripes, and a view that flies or sinks makes each point go through all of them. So there it cuts straight to the body, stays at its height and goes only part of the way round.
- A way is looked at in several places, with some room round each: little where it leaves the eyes, which may be close to a wall, and all of it round the body. One way is tried in each picture, or the shot would be late.
- The place of the player stays outside the picture, because there is no body to be seen there.
- The lamp of the shot hangs behind the body as the camera sees it in the end, a little to one side, and far from every wall, where it would burn a white spot.
- Slow motion goes with it: `FILM_TIME.hold` real seconds after the kill it begins to get faster, and it is over `FILM_TIME.early` before the shot ends.
- A fast change of height or field of view also sweeps the white tiles of the cold store and the bright ribs of the boilers across the lens.
- The five oilskins in `tools/world/shift.py` are soft scenery: shots pass through them, a camera cannot. Their bounds are from `cannery.bin`, with the hems that hang down at full gust and some space for the lens between two samples. Issue 614 was a flight through the right one in the packing hall.
- The boards in a window are in no ray, so a way out of a window has to be refused separately.
- Who hangs in a window does not come down on this side of the wall. Then the camera goes on looking at the window.
- The lamp is put first up and then out, each as far as the way is free, so that it never hangs behind a wall.
- A body can slide away from the hit. The lens follows to where it lands, but the camera stays on the path that was checked.
- `ask` says true when a way is looked for. That is not yet a shot.

## focus.ts

In bullet time the one that matters stays sharp, and so does the middle, because the player goes on aiming. The rest goes out of focus and a little darker, never so far that somebody who comes from there is missed.

- `FOCUS`: `tall` is the height of a body and `middle` where its middle is, both in metres. The circle and the sharp part in the middle are in heights. `back` is the seconds until the circle is in the middle when the body is behind the player or gone. `dark` is the light the sides lose. `pale` is how far the colours go to grey.
- `spot`: x and y in heights, z the radius, w how far it is on, 0 to 1.
- `distance` is the view depth for a safe last kill that stays in first person. `visibility` fades that lens back into ordinary bullet time at the edges of the picture.

## fog.ts

The world has a thin haze of its own and eases it all the time. The fog of a fog tide lies on top of it only while the scene is drawn, between `put` and `back`, so that the two never pull at the same number.

- At its thickest a shape at 8 m is half gone and one at 16 m is gone.
- `GLOW` is how much of the light that the place gives to smoke goes into the fog.

## frame.ts

A linear half-float picture with several samples a pixel, a little bloom, a filmic curve, grain and a vignette, and what happens to the eye behind it. Colour is converted once, at the very end.

- `BLOOD` and `MURK` are what the drops on the eye do to light that goes through them (`stain`) and what comes back from them (`own`). Murk is the water that is there when somebody wants no blood.
- `EYE`: `at` is the brightness in stops at which the eye does nothing, `share` is how much of the difference it makes up for, `most` is the limit in stops.
- `Look.low` 0 to 1: colour drained, edges closed. `grey`: colour turned to grey by this much more, when the run is over. `jolt`: colours pulled apart for a moment. `rush`: how far a flight smears the picture, as a part of the way from the middle to the edge. `focus` 0 to 1: the sides go dark. `subject`: focus distance and visibility of the finishing lens, zero is off. `lift` 0 to 1: the middle opens up, for a dark room only, because a bright sky would flicker with everything that passes in front of it. `spot`: see `focus.ts`, w is 0 outside bullet time. `pale`: colours go to grey, and what is clearly red hardly does. `wash`: rgb and strength. `hits`: x and y are the side of the picture, z how strong. `drops`: x and y in heights, z the radius, w how long it is stretched. `eye`: whether the spatter is seen at all, which it is not from outside.
- The samples a card supports for this very format can be fewer than for the canvas, so the card is asked for the format. The count stays the same across resizes and changes of quality.
- A pixel that is not a number must not get past the first look at the scene: the bloom would spread it over the whole picture and the eye would keep it for good. `min` and `max` give one or the other of two values for it, each renderer its own, so the shader looks at the bits. A highlight that is too bright for the format is infinite and no mistake, and is held to `top` like every other.
- The bloom goes down with 13 taps (caching the 5 shared center/edge taps in exact 4-term summation order), so that a small bright thing does not blink while it moves. The first step also weighs down single hot pixels and lets only light through that is brighter than a lit wall.
- `end` hoists `texture2D(seen, vec2(.5)).r` once and reuses it for both exposure and eye spatter lighting.
- The eye gets used to the dark: a small picture of the brightness in stops is averaged by its own mipmaps to one point, and `seen` follows that point. What the player looks at counts, the gun in the corner hardly does.
- `adapt` goes into the light twice as fast as into the dark.
- `open` is how far the eye opens. It goes only a part of the way (`EYE.share`), so a dark room stays a dark room.
- `defocus` has a sign: below 0 is nearer than the subject, above 0 is behind it. The sights have their own depth range and stay sharp.
- A drop on the lens (`drops`) is round and a little uneven while it holds, no two alike. One that runs draws a thin tail above it. 1.18 is the widest that the uneven outline can be, so nothing is worked out for the rest of the picture.
- Water right in front of the eye has no outline: the room in it is blurred and a little larger. It must not bend so far that the picture folds over, or the folds stand there as rings and the drop looks like a plate that floats in the room. Light from above ends up at its lower side.
- `jolt`: a blow smears the picture outwards, a little more for red than for blue. It takes eight small steps, because two or three would stand beside each other as copies and turn windows and tiles into a rainbow.
- `finish` is the lens of the last fall, with an oval iris. The sharp region follows the subject in depth even as the camera goes round to the side. `same` keeps the silhouette out of the blur of the background. At the rim of the iris more of a highlight gets through.
- `rush`, `focus` and `spot` share one loop: what a shutter that stays open does to the picture of a camera in flight, and what a lens does to all that is not in the middle. The glitter of the sea must run together there: a camera that moves would make each spark of it a flash.
- Each point of that loop starts somewhere else, so that the few steps never show. A bright one counts for less, or it would be left as grains.
- Four samples a pixel still leave visible steps along a backlit diagonal. They are averaged along the edge, never across the full change in brightness. The sharpening uses the same samples and must not sharpen that step again, so it gives way where `edge` is.
- `straight` keeps fine lines and corners: a straight edge crosses one pair of neighbours and changes much less along the other pair.
- `shut` is how dark it is where things meet. Light that comes straight from a lamp or a flash minds that less, and the haze before it not at all.
- `finish` also makes the dark parts cold and the bright ones amber, and bleeds the brightest light sideways through the glass, out of the bloom that is there already.
- `hits`: when the player is hit, the side it came from goes dark. The blood itself is in the drops.
- `render`: `watched` is the seconds the eye had to get used to what it sees. It is 0 in the pause, where the picture must not change. A fresh eye looks once all the same: after a graphics reset the pause is on and what the eye was used to is lost, and without this look the picture would be dark until the game goes on.
- Shadow maps are not updated during the passes, which have no shadows of their own.

## haze.ts

The damp air takes the colour of the lamps of the world, and what stands in their light throws a dark way through it. For every second point of the picture it goes along the look, up to what stands there, and adds up what the air gets from each lamp. The steps lie close together near the lamp (equi-angular sampling, Kulla and Fajardo 2012), so a few of them are enough.

- `THROWN` is how much of the light that gets to it a metre of air throws to the eye, for each part of the density of the fog.
- It is rendered after the contact shadows, which leave the distance of each point.

## index.ts

The picture and everything in it that answers something: a shot, a hit, a board that breaks, water on the lens. It listens to the bus for what happens and reads the rest from `ctx`.

- `target` is where the scene is drawn. Shaders built with it set are the ones the game uses.
- `ratio` is how many points of the canvas there are for one of a page of this size. It is asked before every picture, as it changes when a frame takes too long. `wish` is the quality that would be better for this computer, on auto. `main.ts` changes it when nobody plays.
- `open` begins the opening shot with the next picture and says how many seconds it takes, or 0 when there is none. `film` comes before the parts have their frame and settles whether the camera is away in this picture. `pressed` means since the last one. `away` takes the camera to its place in the shot for those who draw what it sees, or back into the eyes.
- `prepare` draws what is not in the scene and does not show yet, so that nothing of it is built in the middle of play. `blink` lets the eye be used to the next picture at once. `seen` is one point, how bright the eye takes the picture to be, in stops, for checks.
- `points` in `createFx` is how many of the picture the graphics card should manage, see `pace.ts`.
- There are 700 marks, so all of a tide has room. With 220 the first blood was gone after a minute, pushed out by bullet holes.
- `VEIL` is how much of the dust of the last shot goes while the camera is with the one who falls. It gives way as the picture turns to them. What is gone stays gone when the shot is over.
- Every target of the frame is drawn anew for each picture, but for one: what the eye is used to is carried over from picture to picture. It is gone with the memory of the card after a graphics reset, and has to be made again here.
- The parts start side by side, so the lamps of the world are not there yet in `init`. The first picture is drawn before the shaders are built.
- Below zero `ctx.now` means that the opening plays.
- Between two steps a new particle is not born yet, and it must be there on the frame of the click. In slow motion there are few steps, so there it also gets the time that has gone by since the last one.
- From outside, the body is in the middle anyway and the shot has a focus of its own. The depth and strength of that focus ease to where they are wanted, so that it does not pop at the start or end of a shot. The depth stays where it was while the strength fades out.
- What the player feels is not seen from outside.
- The menu shows the same rooms, so the picture can find its size there. It gets no sharper there, because nobody fights in it. The picture stands still in the pause, and so does the eye.
- An edge that jumps with the kick of a gun is a flash too, and sharpening makes edges stronger, so it is held back.
- When a quality chosen by hand goes back to auto, it may be the same one.

## loan.ts

The camera belongs to the part of the player. Whoever films from somewhere else borrows it for whoever draws and gives it back as it was. `back` may be called at any time, also when the camera is not away. After `take` and `aim`, `done` has to be called when the camera is where it should be. `fov` is for the shorter side of the picture, so that what it shows also fits a phone held upright.

## marks.ts

A mark multiplies the light that is already there. So it is right in any lighting: dark in the dark, and red only where the wall is lit.

- `life` is the seconds until it is gone, and 0 stays until others need the room. `spread` is the seconds in which it grows to its size. `wait` is the seconds until it is there.
- In the shader `i0` is the place and the size, `i1` the normal and the angle, `i2` tile, birth, life and spread, `i3` the tint.
- On a wall "up" stays up, so that blood runs down.
- `covered` says whether a mark of this kind that stays and is about as large or larger lies on the place already.
- Starts hidden with `instanceCount = 0`, grows `instanceCount` with `used`, and uploads only dirty slot ranges via `quads.ts` (at most 2 coalesced `updateRanges`, collapsing to a full upload on a 3rd disjoint range).

## moments.ts

When the game slows down for something the player did. It counts real seconds, or slow motion would slow itself down, and only while the game is played. The simulation does not know of it: it only gets its steps later.

- `hold` is real seconds at the lowest speed. `gap` is from the start of one moment to the start of the next, so that it stays special. A moment that is stopped still makes the next one wait.

## opening.ts

The start of a run: over the water to the cannery, along its lit windows, and through the hall into the eyes of the player. The world knows the ways. All of it is before the run: `main.ts` lets the time go up to 0 meanwhile and takes no step.

- `OPENING.into` is the end of the last way, where it becomes the player's own view. Up to `ease` it goes at an even speed.
- `focus` keeps the sides dark and out of focus in the hall, until it opens up in the last `clear` seconds. Without it the floor and the tables sweep past the eye so close that 42 % of a window of 10 degrees flashes more than three times a second, and 25 % is the limit. Whoever changes any of this, or the light in the hall, measures again: `node tools/flashes.ts --only opening`, also with `--size 768x480`.
- `last`: a long picture does not take these last seconds with it. `dt` is the time that has really gone by, so a picture that took long brings the shot to its end at most. The view of the player comes before the run, and the last step is one of a tenth of a second at most, like all others in the game. The sound tells the end of the shot from a press by that.
- The end is the view of the player, whatever they have set and whichever way they look.

## pace.ts

How much picture this computer can draw. It starts with as many points as the card should manage, then goes by the time a frame takes: down only when that makes the game run better, and up again when things have been calm. A screen that is held at 30 frames a second does not get faster from a smaller picture.

- In play only the size changes. Another quality has other shaders and other targets, and the card builds all of it anew: 7 seconds of standing still on an Apple M2. So `wish` only says which quality would be better, and `main.ts` changes it when nobody plays.
- Each step of `SCALES` down has 28 % fewer points.
- `keen` is how much a stretched picture is sharpened: nothing at one point for each point of the screen along a side, and no more from a half on.
- `POINTS`: high goes no lower than `least`, and low is better then. `low` is what the first picture on low has at most. Nothing goes below `bottom`.
- `SLOW`, `POOR` and `HELD` are milliseconds of a frame: too slow, too slow for the smallest picture on high, and the time from which the size makes no difference, which is no screen of 30 a second. `CALM` is a number of frames. `HELPED` is the part of the old frame time at which a smaller picture counts as a gain. `PATIENT` is how many steps down without any gain are allowed.
- `FIRST` and `LATER`: the frames that make a look, those that are left out after a change, and the longest ones that are not counted. At first, when nobody has seen the picture for long, both are short.
- From each number of milliseconds in `FAR` on it goes down by two, three and four steps at once.
- How long a frame takes is measured without the longest of those looked at, because a hitch says nothing. It is not the one in the middle: on a screen with 60 pictures a second, work of 22 ms gives two frames of 16.7 for each of 33.
- When a smaller picture did not help, the size is not what costs, and the picture gets its sharpness back.
- High that was too slow once is not tried again. What it has come to want in a run stays. Calm in the menu says nothing about play.
- `manages` and `weak` guess from the name of the card. An Apple M2 was measured. The others are guesses from how much faster they are, and wrong guesses are put right downwards by the frame time.
- `whole` always gives a whole number: the loops count down to exactly 0, and from 4.5 they would never end.

## particles.ts

A particle is written once, when it is born. After that the graphics card works out where it is from the time, so a thousand of them cost nothing on the processor. When the pool is full the oldest makes room.

- `Grain`: `size` and `grow` are metres from the middle to the edge at the start and at the end, so what is drawn is twice as wide. `glow` 1 adds light, 0 covers what is behind. `fall` is m/s² down, below zero for smoke that rises. `drag` is per second: 0 flies on for ever, 10 stops at once. `spin` is rad/s. `stretch` is the seconds of its way that the picture is pulled out over, 0 keeps it square. `flat` 1 lies flat like a ring on water. `soft` is the part of its life in which it appears.
- In the shader `i0` is the place and the birth, `i1` the speed and the life, `i2` the colour and the cover, `i3` size, grow, fall and drag, `i4` tile, spin, stretch and floor, `i5` glow, flat, soft and angle.
- No two puffs are of the same size, or a cloud of them fills up to a disc. What lies flat and what is stretched keeps the size it was given.
- A streak lies in space, half before the point and half behind it, but never behind the place where it began. Seen from the front it is a dot, so its length is measured the way the eye sees it.
- `add`: a particle does not fall below `floor`.
- `LAMP` is how much of the light of a coloured lamp dust and smoke throw to the eye. They are lit from all round, so it does not matter where they face.
- `LINE` is the most a streak of light is wide, as a part of its distance. `size` is half of what is drawn, so a spark of 0.006 is 12 mm wide, from 1.5 m on.
- Without `LINE` a spark that flies past the eye would be a bar of light across the view, and a bullet on metal throws up to nine.
- `vUp`: the floor would cut a big puff in a straight line, so it thins out in the last half metre. x is how high the place is above the floor, in half metres, and y how much that counts. y comes in little by little with the size, or smoke that grows would jump.
- A cloud is as thick as it is wide. A flat picture of it would stand half in the wall and end there in a straight line, so in depth it counts as nearer by its size.
- The light of the lamps on dust (`vLamp`) is held down as a whole and not for each colour alone, or a strong lamp would turn dust white. Dust is paler than smoke, so its own colour counts for the limit.
- A particle comes in fast, or at once: a flash belongs to the frame of the click, when its age is 0. It goes out slowly. Close to the eye big ones would fill the picture, so they go.
- `vOld`: the thin places go first, so a cloud tears open instead of only getting fainter. What glows cools down with it, to a dark orange.
- Where a picture has more green than red, it is wet: that much of the light comes back white, whatever colour is under it.
- Clouds that live shorter than `BRIEF` make way for a shot of the film. The smoke of a fire and the fog of the place stay. What a wall gives back is as bright as it is because it is gone in a moment. In slow motion it would hang there white, in front of the one who falls.
- `flares` are what flares up, a muzzle and an explosion: the place, and in w the strength. Dust and blood in front of them are lit as the wall is.
- `lamps` is called once, before the first picture. From there on the lamps of the world light everything that does not glow itself, and what stands between counts.
- `veil`: x is how much of the dust and gun smoke in the way of a shot is gone, y takes only those born up to this time, so what the body stirs up when it lands stays.
- Colour comes in multiplied by its cover, so light that adds and dust that covers fit in one draw.
- `show(at)` updates `time.value` and hides the mesh once `used === 0` or `at > until + 0.1`, while `geometry.instanceCount` tracks `used` and dirty slots upload via coalesced `updateRanges`.

## soil.ts

Blood and water on gun, gloves and sleeves. Nothing is painted. Each material works out from the place on the surface, as it is at rest, where a drop sits, so a drop stays on its finger when the hand moves. No picture is needed.

- `SOIL`: seconds until fresh blood is dry, until rain has made everything wet, and until that is gone. `most` is the largest part of the drops that ever shows, or the gun would be lost under it.
- Little blood takes as long to dry as much. The drops that came first are dry first. Some of it is wiped into the glove, and water takes all of it along, slowly.
- The uniform `soil` is four numbers from 0 to 1: how many drops of blood there are, how many of them are dry, how wet it is, and how much blood is dried on in patches. The patches are what was wiped over it.
- `soilDrop`: there is at most one drop in each cell of a grid, and all of it is inside, so one look is enough. x is how thick it is here in metres, y is its number from 0 to 1. The lowest numbers come first.
- `BUMP`: a drop has a height. The derivatives stand outside the condition: inside one that differs from pixel to pixel they are undefined.

## spatter.ts

Blood on the eye: drops with a thickness that hang at the edge of the picture, let go, run down and leave a thin trail. They live in a small picture of how thick the film is at each place. What is there gets thinner by itself, and each drop is drawn into it where it is now, so a drop that runs draws its own trail. The last pass bends, darkens and lights the picture by that thickness.

- `ROOM` is how many drops there can be, `TALL` how tall the small picture is, and `DRY` for how many seconds the last of a film still shows.
- `CLEAR`: the middle of the picture, where one aims, stays free, so many heights to each side. Over it nothing lets go, or it would run through that place.
- `film.r` is how thick the water is: 0 for nothing, and in the middle of a drop `b.x`, which is 0.22 and 30 times its radius, at most 1.
- `blow` takes a direction of length 1 with y up. `specks` are from a kill close by.
- A blow is three to seven clusters, each a large drop, or two that ran together, and fine ones that flew on, away from where the blow came from, the finest the furthest.
- Only what is heavy enough lets go. It runs in jerks, not quite straight, and loses what it leaves behind.
- What was there runs together and dries: thick fast, thin slowly.
- `prepare` draws the film once where nobody sees it, or its shaders would be built at the first hit one takes. What is on the glass stays. `lost` marks the targets after a graphics reset, and the next `prepare` builds both again.
- `SPATTER` goes into the last pass. `thickness(at)` reads the film at one place, and its slope, and the last pass looks through the film that much aside. `stained(c, room)` is the picture with the film before it, and `room` is how bright it is around.
- A drop is flat in the middle and steep at the rim, as water on glass is.
- Light that goes through blood gets redder the thicker it is. A little comes back from the drop itself, and it shines on the side of the lamps, at its upper left. What falls in from above comes out again at the lower rim, so that is where a drop glows.

## splash.ts

What a body throws up when it comes down: water flat on all sides, a few drops high, a thin veil over it, and a wet place that grows.

- `SPLASH` counts for each step of the game, however many come down in it. `still`, `soft` and `hard` are the m/s up to which there is nothing, from which on there is a veil, and at which there is all of it. `red` is the part of the drops that is blood.
- Who was hit is kept by the last digits of the id. Ids count up, so a place is taken over by one that came that much later.
- Every fourth drop goes up, the others flat along the floor.
- A mark takes light away, so there is none on top of another, or the floor goes black where many fall.

## taste.ts

- When a tin works, the picture takes on its colour for a moment. `after` is the seconds from the event `perk` until it runs up through the glove (`EAT.veins` in `src/stations/meal.ts`). Before that the locker springs open and the tin comes into the hand, and nothing may lie over that.
- It fades like every wash. When another wash is on the picture, such as Dead Calm, or comes while this one rises, the other one stays.

## tone.ts

The one tone of the game, see "Tone" in [DESIGN.md](../DESIGN.md). It is worked out once into a small cube of colours, so a pixel costs one look into it however much the grade does.

- The cube covers a number of stops, one channel along each side.
- The curve is a straight line of `slope` through (grey, `at`), in stops against brightness on the screen, bent at both ends. Its last bit goes down to a true black.
- Strong light runs into its neighbours and so to white, 1 as in AgX.
- The change of a hue is by degrees, how far it reaches and how much. What is strong already gains less, so muted stays muted.
- Cold gains (the sea, the moon, the cold store), and wood, brick and mustard lose. The yellow green of old lamps turns to brass. A little of the sea is in every shadow.
- Oklab is by Björn Ottosson, public domain: the same step in it looks like the same step to the eye.

## Tests

- `contact.test.ts` takes something that gets darker by one with each pixel, sees it through the small picture at every second pixel, blurs it, and reads it again at each pixel.
- `blood.test.ts` finds the mark of a heavy drop a few centimetres beside its way, because the way is followed in three straight pieces.
- `index.test.ts`: the dust of the last shot does not come back with the eyes, and what is born after the cut is as thick as ever. The test of a hit is about coming back at all, because a count that is no whole number was an endless loop once. A head bleeds 1.5 times as much, and 4.5 of them froze the game on high.
- `room.ts` is no test. It sets up the effects in a room without a graphics card, with the clock set as a new game does it.
- `opening.test.ts` works out the end of the shot by the same sum by which the sound tells it from a press.
- `splash.test.ts`: when others needed the room, the floor is dry again there.
- `tone.test.ts`: one blue from faint to loud. The louder it is, the less the grade adds.

### events

- `blasts.test.ts`: the fire on the floor still burns afterwards, or one walks into it.
- `impacts.test.ts`: what is measured are parts of the distance to the wall: how large a puff gets, and how far it comes towards the eye. Of twenty hits it counts the bits, which whirl, and the sparks, which are drawn long. Dust neither glows nor whirls.
- `lamps.test.ts`: from shot to shot the light may sink by a fifth and no more. However one pulls the trigger, it does not go on from dark more than twice a second. Another gun in the hand is no rest, and a new run is one. The limits were measured in pictures of the built game: with more than this, or more often, it is over the limit of WCAG 2.3.1, see [STATUS.md](../STATUS.md).
- `muzzle.test.ts`: the muzzle is 60 cm in front of the eye, and `far` is from the muzzle to the wall. The largest thing that glows and is no spark is measured by its size at the end, as a part of its distance. The Netmender has a smaller flame than the other fast guns in normal play, and only there. This keeps it under the limit next to the boiler.
- `place.test.ts`: smoke is no brighter than a white sheet in the lamp light of the room, or it seems to glow.
- `tempo.test.ts` does it as `main.ts` does: steps by the time scale, and the end screen after 2.6 s of the game. Of two kills in one step the bigger one counts, whichever comes last. The end of the tide comes first and must not take the moment from the kill that ended it. Turned off in the middle of it, a moment ends with the next frame.
