# Notes on the picture and its effects

Reasons, measured numbers and traps behind `src/fx`, by file. Lengths are metres, times are seconds and angles are radians unless a line says otherwise. "Heights" are heights of the picture, counted from its middle.

## air.ts

- Specks that drift through the light. They live in a box that follows the eye. One that leaves on the left comes back on the right, so there are always the same few hundred.
- Their places come from a fixed seed: they are only looks, so they are the same every time.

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
- `CONTACT` is for the shader that uses the result. `touch(uv, air)` gives how open the place is, 0 to 1, and the haze before it. It takes the four nearest points of the small picture, those on the same surface first.

## debris.ts

Shell cases, bits of plank and bits of the drowned. They fall, bounce off the level and lie still.

- `add`: `scale` 1 is the size as modelled. `seconds` is how long a piece lies there before it sinks away.
- A stone is a sphere with every corner pushed in or out, the same way for corners that share a place.
- A case is turned on a lathe, because one may fly by a hand's breadth from the eye. Every ring stands there twice, for the band below and for the one above, so that edges and colours are sharp.
- Metal shows what is around it, and here nothing is. So a case gets the light of the place and a shine on what looks up.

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
- The bloom goes down with 13 taps, so that a small bright thing does not blink while it moves. The first step also weighs down single hot pixels and lets only light through that is brighter than a lit wall.
- The eye gets used to the dark: a small picture of the brightness in stops is averaged by its own mipmaps to one point, and `seen` follows that point. What the player looks at counts, the gun in the corner hardly does.
- `render`: `watched` is the seconds the eye had to get used to what it sees. It is 0 in the pause, where the picture must not change. A fresh eye looks once all the same: after a graphics reset the pause is on and what the eye was used to is lost, and without this look the picture would be dark until the game goes on.
- Shadow maps are not updated during the passes, which have no shadows of their own.

## haze.ts

The damp air takes the colour of the lamps of the world, and what stands in their light throws a dark way through it. For every second point of the picture it goes along the look, up to what stands there, and adds up what the air gets from each lamp. The steps lie close together near the lamp (equi-angular sampling, Kulla and Fajardo 2012), so a few of them are enough.

- `THROWN` is how much of the light that gets to it a metre of air throws to the eye, for each part of the density of the fog.
- It is rendered after the contact shadows, which leave the distance of each point.

## loan.ts

The camera belongs to the part of the player. Whoever films from somewhere else borrows it for whoever draws and gives it back as it was. `back` may be called at any time, also when the camera is not away. After `take` and `aim`, `done` has to be called when the camera is where it should be. `fov` is for the shorter side of the picture, so that what it shows also fits a phone held upright.

## marks.ts

A mark multiplies the light that is already there. So it is right in any lighting: dark in the dark, and red only where the wall is lit.

- `life` is the seconds until it is gone, and 0 stays until others need the room. `spread` is the seconds in which it grows to its size. `wait` is the seconds until it is there.
- `covered` says whether a mark of this kind that stays and is about as large or larger lies on the place already.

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
- `add`: a particle does not fall below `floor`.
- `LAMP` is how much of the light of a coloured lamp dust and smoke throw to the eye. They are lit from all round, so it does not matter where they face.
- `LINE` is the most a streak of light is wide, as a part of its distance. `size` is half of what is drawn, so a spark of 0.006 is 12 mm wide, from 1.5 m on.
- Clouds that live shorter than `BRIEF` make way for a shot of the film. The smoke of a fire and the fog of the place stay.
- `flares` are what flares up, a muzzle and an explosion: the place, and in w the strength. Dust and blood in front of them are lit as the wall is.
- `lamps` is called once, before the first picture. From there on the lamps of the world light everything that does not glow itself, and what stands between counts.
- `veil`: x is how much of the dust and gun smoke in the way of a shot is gone, y takes only those born up to this time, so what the body stirs up when it lands stays.
- Colour comes in multiplied by its cover, so light that adds and dust that covers fit in one draw.

## soil.ts

Blood and water on gun, gloves and sleeves. Nothing is painted. Each material works out from the place on the surface, as it is at rest, where a drop sits, so a drop stays on its finger when the hand moves. No picture is needed.

- `SOIL`: seconds until fresh blood is dry, until rain has made everything wet, and until that is gone. `most` is the largest part of the drops that ever shows, or the gun would be lost under it.
- Little blood takes as long to dry as much. The drops that came first are dry first. Some of it is wiped into the glove, and water takes all of it along, slowly.
- The uniform is blood, dry, wet and patches.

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
- `hits.test.ts` is about coming back at all: a count that is no whole number was an endless loop once. A head bleeds 1.5 times as much, and 4.5 of them froze the game on high.
- `opening.test.ts` works out the end of the shot by the same sum by which the sound tells it from a press.
- `splash.test.ts`: when others needed the room, the floor is dry again there.
- `tone.test.ts`: one blue from faint to loud. The louder it is, the less the grade adds.
