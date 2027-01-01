# Notes on the weapons

What the code in `src/weapons`, `test/weapons` and `tools/weapons` cannot say by itself: reasons, measured numbers, units, sources and traps. By file and function.

Unless a note says otherwise, lengths are metres, times are seconds and angles are radians. A gun looks along -z, y is up and x is to the right. The origin of a gun is where the web of the right hand meets the grip.

## How the files fit together

`index.ts` has the two slots, the trigger, the cone of fire, the knife and the gun on screen. `table.ts` has the numbers, `action.ts` the trigger and the reload, `shot.ts` and `flight.ts` what a shot hits. `rig.ts`, `holds.ts` and `moves.ts` say how the gun is carried and what the hands do. `assemble.ts` takes a model apart into what moves, and `screen.ts` is how it is drawn. `reach.ts` has both arms on the guns, `arms/` bends them, `drills/` has the reloads of the guns those arms hold, one file for each gun.

"Fewer flashes" is a setting. With it every edge that jumps counts: a gun that swings in front of something darker or lighter flashes as a lamp does, and more than three flashes in a second are too many (WCAG 2.3.1). Many numbers below exist for that reason. They were measured with `tools/flashes.ts`.

Anything that appears with a shot (glare, breath, smoke, smear, the light of a flare) is always drawn and only empty, tiny or dark between shots. The first shot must not wait for a shader, and a light more or less makes three.js build every shader of the room again.

## action.ts

What the gun in hand is doing: trigger, rate of fire and reload. It has no three.js and no randomness, so the tests run it alone.

Two rules hold everywhere. Time that is left over is carried into the next shot or stage, so 840 rounds a minute are 840 at any step length. And rounds move from the reserve into the gun in exactly one place, so no order of cancelling can lose or double one.

- `Slot`: `level` is how often the gun has been overhauled and `gun` what it does since then. `fresh` means nobody has looked at the new ring yet. `left` is a reload that was broken off with the magazine out (`in` is next) or not racked yet, and `bare` whether the gun was empty when it began. `spent` are fired cases still in Gullscare, left bit 1 and right bit 2: one live shell always occupies the right barrel. `lot` is how many more shots until this magazine jams the gun, drawn with the first one. `jam` means the bolt is caught, and it is felt once the trigger has been pulled on it.
- `Hands.shoot`: `late` is how many seconds before the end of this step the shot fell.
- `Hands.pair`: drawn once, and only when both chambers and two fresh shells are available.
- `Hands.lot`: which round of a new magazine jams the gun, from 0. More than there are in it means none does.
- `EARLY`: a press just before the gun is ready still counts. `LATE` is the same while the gun comes up or is loaded, where nobody can tell the moment as well.
- `PAIR`: one wind-up and flick, with a little more time to collect the two shells.
- `createAction`: `halted` and the slot fields keep a reload that was broken off with work left. It goes on from the start of that stage as soon as the hands are free. `openingCases` keeps the extracted hulls in flight after they have left the chambers. `racks` is the hand at the bolt of a gun that has jammed: that is no reload.
- `resumed`: after a break the old magazine is gone. The motion starts from the pocket, even while it waits for the hands.
- `loadingMag`: the hand follows through on the same throw after the ammo count has changed.
- `done`: 0 when idle, else 0 to 1 over the whole reload, counted from the rounds that are missing.
- `take`: another gun, or the same one again. A reload is broken off, and the one that was broken off with that gun goes on.
- `cancel`: the hands have to do something else. A magazine that is out stays out.
- `forget`: somebody else has filled the gun. `hurry`: the gun is loaded, so the hand need not come back at leisure. `hold`: no shot for this many seconds, for a swap or a knife.
- `start`: a reload gets rid of a jam as well, so there is no need to wait for the end of the rack. What was pressed last counts: a trigger before the reload is forgotten, one after it is not. First the case has to go.
- `step`: `rate` is how fast the hands work (Quick Hands), and `free` is false while the hands do something else.
  - While the gun is not ready, a trigger that stays pulled counts until it is.
  - A trigger pulled in a reload of the Longshoreman breaks it off at once and fires, if there is a round in the gun. Only after the first 0.12 s of `open` the press has to last until `open` is over. Gullscare instead finishes the shell in hand, and is closed and locked before the buffered shot goes. A magazine the trigger stops only before removal or after the last required stroke.
  - A tap on an empty gun while it is still breaking open is too early.
  - There is one lot for the whole magazine, so it jams once at most. The last round leaves nothing behind that could get caught.
  - Jammed: a click for the pull that finds out, held or not, and from then on only a new pull counts. Empty: a click once per pull, and the reload starts by itself. In both cases the time that goes by is not saved up, or a crate would let all of it out in one step.
- `forward`: the old magazine takes along what was in the way of the bolt.

## ammo.ts

The cartridges on top of a magazine are part of its mesh, and an empty one must not show any. So their triangles go to the end of the list when the gun is put together, and what is drawn stops before them: no second mesh, no second draw call.

- `ABOVE`: cartridges and the links of a belt lie higher above the origin of the magazine than this, with all they have. Nothing else does.
- `Ammo.bare`: how many corners of triangles there are without the cartridges.
- `ammo`: the geometry is copied, because the gun on the wall has the same. Null means there is no cartridge to be seen on it. Corners at the same place count as one whatever way they face, and what hangs together is one body.

## arms.ts and arms/

The two arms of the player, from `public/weapons/arms.glb`: where each hand is, how its fingers lie around a thing, and where the elbow goes. What is in that file and which way its bones point is in `tools/weapons/hands/README.md`.

`loadArms` gives null when the file is missing or is not what it should be. Then the game goes on with the hands of `hands.glb`. `root` hangs in the space of the eye, and all places below are in the space of `root`. It is used like this:

- Once for each gun and hand, with the grip point in the space of the gun: `arms.right.fit('sidearm', { pose: 'pistol', at, turn, gun: model.root, solid: [model.metal], trigger, seat: true })`.
- In every frame, for each hand: `arms.right.take('sidearm', at, turn, 1, pulled)` closes it all the way, with the first finger `pulled` of the way to the trigger. `arms.left.take('foreend', at, turn)` takes a grip of the file as it is. A second `arms.left.take('mag_hold', there, turned, closed, 0, k)` puts it `k` of the way from the fore-end to the magazine.
- Then once for both: `arms.frame(dt)`, before the matrices of the scene are worked out.

A grip point has the axes of a gun: -z to the muzzle, y up, x to the right. Which point of a thing it is stands in the table of that README. Places that were tried on the real guns are in `dev/arms.ts`, and that page shows them.

Without a `k` a hand goes over softly by itself: one that takes another pose than in the last frame gets there in `fade` seconds. `snap` leaves that out once. Both `meshes` have one material, so that it can be bent for the screen like that of a gun.

`loadArms` works on a copy, because a skeleton can only be in one place. The shape and the pictures are shared. The arms are always in the picture, and a hand of the player throws no shadow on the world.

`arms/arm.ts`, one arm:

- `Fitting`: what `fit` is told. `pose` is the grip to begin with, `at` and `turn` the grip point in the space of `gun`. `solid` is what the fingers must not go through: all that can be seen below these. The other arm can be one of them, after a frame in which it holds the gun. `trigger` is the middle of the front of the trigger, and without it the trigger is where the grip of the file has it. `seat`: the thing is thicker or thinner than what the grip was made for, so the hand moves up to 12 mm along where its palm looks, until the palm lies on it. `around`: fingers, 0 to 3, that hold something thin: once they touch it, their last joint goes on around it until the tip lies on something too. `tuck`: the little finger around a corner: local knuckle angles and the curl of both outer joints, in radians, before the fitting.
- `Fingers`: how far each finger opens from its fitted grip.
- `Arm`: `bones` go by the names of the README, without the ending. `shoulder` and `pole` are where the arm comes from and where its elbow goes while it is stretched out ahead. They can be changed at any time. `elbow` is where it is now, to look at only. `fade`: seconds to go over to another pose, 0 is at once. `soften`: the next frame begins such a way over whatever pose it takes, from where the hand is now.
- `take`: puts the hand on a grip point. The first one in a frame counts all the way, each one after it `share` of the way from there. `closed` 0 is open fingers, 1 as the pose has them. `trigger` 0 has the first finger along the frame, 1 on the trigger: `closed` leads to whichever of the two it is. On the way to and from the trigger the finger swings out around the frame.
- `relax`: opens the knuckles and the pads separately. Without numbers for the pads the whole finger moves together. The middle joint keeps some of the bend as the knuckle lifts away.
- `thumb`: reaches a control with the thumb only. The other fingers stay on the grip.
- `fit`: closes the fingers of a grip around the real thing and keeps it as a pose called `name`. For when a gun is loaded, not for every frame. Everything is worked out in the space of the hand, where nothing moves but the fingers. The trigger faces down the barrel even when the grip is raked or the wrist is rolled.
- `facing`: the turn of a grip point at which the fingers of a pose point one way and its palm looks another.
- `createArm`: the hand must not shift on the grip when it pulls the trigger, so the first finger alone goes to where the other grip has it. `taken` is what has been taken in this frame, `held` and `shown` what was shown in the last one. `point` and `axes` are the grip point that counts all the way, and `was`, `wasAt` and `wasTurn` the hand as it was when it began to go over to another pose, seen from that point: it starts from where it was on the thing, so that it stays there however the thing moves meanwhile.

`arms/elbow.ts`, where the elbow is and all of the arm below it. The hand stays where it is. An arm that is too short, or has no room, moves its shoulder.

- `UPPER`: from the shoulder to the elbow, which nobody sees. `FORE`: from there to the wrist. `SHOULDER`: from the eye. `POLE`: where the elbows go while the arms are stretched out ahead, down and out to the side.
- `FOLLOW`: the elbow also goes to where the hand comes from. Under 1, so that the two can never cancel each other out and the elbow always knows where to go.
- `SOFT` and `NEAREST`: the last and the first bit of the way of an arm. There the shoulder begins to give way, so that the elbow does not snap straight.
- `ASIDE` and `BENDS`: how far a wrist bends to the side and up or down. It gives way from `GIVES` of it on. `ROLLS`: how far the forearm turns around itself. More than that no arm does, and beyond it goes back instead of jumping to the other side.
- `place`: the pole goes round with the arm by the shortest way, so there is no direction in front of the shoulder in which it is lost. `out` is out of the plane of the arm, on the side of the back of a hand whose thumb is up: this is how an elbow is hinged.
- `spareWrist`: the way to the elbow as the hand sees it. A wrist only bends so far, then the elbow goes with the hand and the shoulder gives way again.
- `roll`: what is left of the turn between hand and elbow is spread along the forearm.

`arms/joints.ts`: `Pose` is where the hand is, seen from the grip point, and how each joint of `JOINTS` is turned. `trigger` is a row like `q` for the pull, and only the three joints of the first finger in it are used. `blend` goes over from a to b by t, for whole rows of turns.

`arms/sleeve.ts`, `longer`: the sleeve ends a little behind the elbow, and a hand that reaches across the picture brings that end into it. So the sleeve goes on from its last row as its own mirror image, for as long as it is itself. Shape and picture go through without a seam.

- `CUFF` and `LAST`: the rows of the sleeve in its picture, the first one behind the hem of the cuff and the last one before the elbow ends it. `MORE`: the mirror image is this much longer than what it shows.
- All that hangs together with the point furthest from the hand is the sleeve. The plane of the last row is its middle, and across it by Newell. All of the new piece hangs on the bone of the last row. The old end goes, and the mirror turns its triangles round.

`arms/metal.ts`: what the fingers close on.

- `triangles`: the triangles near the hand, in its space: three corners, then the middle and the radius of a ball around them. Those that lie together stand together, and `heaps` has a ball around each such lot, and where it begins and ends, so most of them never have to be looked at. `TRIANGLE` and `HEAP` are how many numbers each takes.
- `away`: the square of how far a point is from a triangle. After Ericson, Real-Time Collision Detection, 5.1.5.

`arms/skin.ts`: the fingers as rows of balls inside the skin, and the palm the same way. All in the space of the hand.

- `Skin.balls`: for the 15 bones of the fingers x, y, z and radius of each ball, y along the bone. `length` is how long each bone is. `palm`: balls that touch the skin from inside, and how far each follows the outer half of it. `THICK`: the radius of a ball of the palm. `TIP`: the last ball of a finger is this far from its end.
- The root of a finger is part of the palm and does not go where the finger goes, and the tip is a ball itself. The end of the thumb is flat and lies on things with the side of its pad: half a millimetre less than round. The last ball also stands for the end of the finger, which is rounder than a ball that only fits its sides.

`arms/finger.ts`: where the bones of a finger are.

- `bend`: where the three bones of a finger are when they are turned as in `row`. `carry`: takes a point on one of those bones into the space of the hand. `padNow`: the ball that lies on the trigger.
- `reach`: turns the first finger so that its pad lies at `goal`: the two outer joints for how far away that is, more or less bent than in `like`, and the knuckle for the direction. `pad`: where a grip has the pad of the first finger, for a hand that has the same thing in another grip.
- `thumb`: aims the fitted thumb at a moving control and uncurls it only as much as the reach needs. The last ball lies inside the pad, just short of the tip.

`arms/clearance.ts`: how much room there is.

- `PRESS`: how close the skin comes when it touches: a little into the metal, as a finger gives way. `FAR`: further away than this nothing is near.
- `pick`: picks the heaps that are not further than `far` from a point. For each ball the last place at which it was measured is kept, and how far it was from everything then: while it has not moved that far there is nothing to measure. The heap that was the closest to each ball the last time mostly still is, and after it nearly all others are too far away to look at.
- `room`: the room between a ball and what is near it, or `best` if that is less. It is measured a little further than asked for, or every ball would have to be measured again at every step. A triangle without a surface may give no number at all, and that is never less.
- `ofFinger`: the room around a finger, from its bone `first` on. `touched` is the bone that is the closest. `tip`: only the outer half of each bone. `ofPalm`: the same for a palm that is moved by `z` along where it looks.

`arms/search.ts`: `until` goes from s, where there is room, to `to` until it is used up, and gives back the last place where it was not. NaN means nothing was touched. `back` goes back from s to `to`, out of whatever is there, and gives back the first place with room.

`arms/fitting.ts`, `createClose`: closes all fingers of a pose on the triangles, bone by bone from the knuckle out.

- `Fitted`: what came of it, for index, middle, ring, little finger and thumb: whether it has found something to touch, and how far it is from it (below 0: in it). `pull` is the same for the first finger on the trigger, `seat` how far the hand was moved towards the thing.
- `SEATS`: how far a hand goes to lie on something. `SLANTS`: so many degrees a finger moves aside for something. `BEYOND`, `CURLS` and `WRAPS`: how far a finger looks for something to touch: this much of the way from the open hand to the grip, its outer joints alone further still, and the last joint of one that goes around something thin. `FURTHER` and `FURTHER_THUMB`: past the grip a joint turns by so much for each whole way, three joints of a finger and then of the thumb.
- `seatPalm`: from a little off the thing the hand goes on until the palm lies on it.
- Fingers go back the way to the open hand. A thumb goes off the thing the way its nail looks: the open hand has it beside the palm, and that leads along the thing.
- `speedOf`: how fast the tip can go. Nothing between two looks may be thinner than what it moves.
- `lay`: a finger starts where the grip has it and not at the open hand: from there the way of a finger under the guard would lead through the guard. If something is in its way there, it first moves aside a little and then opens until there is room. The open hand may have no room either, as beside a very wide frame: then a finger too goes off like a thumb. And a thumb for which there is none at all lets its root be in there, which is half palm and hidden by it. What touches nothing stays as the grip has it. The bones after the one that has found something go on without it.
- `pullTrigger`: the pad lies on the front of the trigger, as near as the rest of the finger lets it.

## assemble.ts

A model on its way to the screen: how it is carried, what moves on it and what the hands take.

- `Blow`: a blow through the arms, as speeds: back (metres a second), up and roll (radians a second).
- `Hold`: how a gun is carried and how it throws.
  - `eye`: eye to the rear sight when aimed. `kick.sights`: the share of the way up that is left with the eye behind the sights.
  - `ride`: a burst pushes the gun into the shoulder: how far back and up it is held, and what share of that one shot takes.
  - `last`: the last round: how much harder it throws, and the blow with which the empty gun falls forward `after` so many seconds.
  - `blows`: what the arms feel of a reload when the old one comes out, when the new one goes in, and when it is ready to fire, which is the strongest.
  - `length`: from the grip to the muzzle. `glare`: how wide the light of a shot is, 0 for none. `bell`: the muzzle is wider than the flame, so the gun hides the middle of it and the light comes round the rim.
  - `sink`: how far the right hand goes down when aimed. `out`: how much further out the hip is than the place that the reload below the picture was made for. Only a gun with this has the arms of `SHOULDERS.hip` and `.aim`. One that is held where it always was (the harpoon, the flare gun, the knife) keeps the arms it was made with.
  - `over`: a gun with nothing but a bead at the front. The eye is a little above the barrel, and the gun is tipped up by `tip` about that bead, `at` metres ahead of the grip. So one looks along the top of it and not into the back, and the bead stays where the shot goes.
- `Model`: `sight` is on the line of the sights, at the rear one. `eject` is where the empty case comes out. `parts` is what moves, with where it rests and how far from there it is drawn. `metal` is all of it but the hands: what turns around the finger. `hands` are those whose fingers move. `stiff`: the stand-ins of `blocks.ts` have no fingers, so it says how far it is to where the palm lies on what they take, and the part that this goes with.
- `assemble`: the loose round of Gullscare is a third instance. So one hand can load without disturbing a live round on the other side, or the two flying empties. `cast` is a target of its own for the wrist once the shells leave the fingers. The paired grasp is fitted in a rest position: local +y becomes left across the breech when the round rolls into alignment. `lid` and `next` are places that a hand goes with and nobody sees: the lid, which it does not lift all the way up, and the next round or magazine while the empty one still flies. Parts are looked for below the gun only: its own name is its id, and the lever rifle and the shotgun share theirs with the part that moves.

## blades.ts

What cuts and has a slot of its own: cleaver, machete and saw. `table.ts` has the guns, `ARMS` is all of them together.

- `BLADES.cleaver`: one short, top-heavy cut, with less reach and fewer targets than the Kelpcutter. `BLADES.machete`: for the weed on the slip, one sweep for everybody who stands in it. `BLADES.saw`: built in the yard to cut hulls off the slip. Whoever is on the bar stays there until it is through, and `mag` is a full tank.
- `SWING` counts seconds from the press. `slash` and `heavy` say from when to when the edge cuts, when the next one may begin and when the arm is home again. `heavy.raised` is how much of the way up is done already when the blade was held up there. A press `early` seconds before it is free still counts. `hard` is what the blow from above does more and `throws` how hard it pushes: whoever still lives goes down. Whoever is up to `find` metres off brings the feet along, to `keep` metres and at most `step` of them. `reach` is along the floor from the eye, and the angles are beside the blade and above or below it. Everything stands still for `stop` at the first body, for `more` at each one behind it, and for `crash` at a blow from above. While the blade goes through somebody it has only `drag` of its speed, for `sticks` seconds.
- `CHOP`: a shorter step keeps the cleaver close. It hangs in the cut before the wrist pulls it free.
- `SAW`: `catches` is how long after it is up the engine needs to catch. `up` and `down` are how fast it gets up to speed and falls back in a second, and `cuts` from where on it cuts. `burns` is hundredths of the tank a second with the trigger pulled, and `bites` how much more under load: all of it in a body, a good half of it against a wall. A body on the bar is held between `near` and `far`, for `holds` seconds after each tooth. Nobody is `through` before the chain has been in them for that long, however little there is left of them, or the weak ones would only vanish. `find` and what follows it is the push forward: who it finds, how close it brings one, how long it lasts, until the next one, and what its first bite does more.
- `SAW.chain` is the chain as `tools/weapons/models/keelhauler.py` has it: the middle of the bar, its two wheels, and how far the rivets are from them. `speed` is metres a second at full speed.

## blocks.ts

Stand-ins made of simple solids. A modelled gun in `public/weapons/` has the same named parts and takes the place of its stand-in.

- `tube` runs along z from `back` to `front`. The place of the `left` hand is the middle of its palm, palm up. The place of the `pinch` hand is that of the round between its fingers.

## boarding.ts

At the window the same two sleeves change jobs. The tool has the lens, the depth range and the contact lighting of a gun. Only the things it is aimed at are in the room.

- `createBoarding`: the face of the old hammer points along its local +z, while in a gun grip -z is forward, hence `flip`. The shaft is an oval, slimmer near its head. The hand grips just below the taper, knuckles to the right, with the thumb curled back across the fingers. The left hand starts from a cupped grip, so that even the little finger clears the rim: its four fingers curl over the same 24 mm timber edge, the thumb on the near face.
- `target`: both marks go through the same sight line as the world camera, so there is no zoom when one aims or turns. At the ends of a wide window the reach stops where an arm does. Across a break between two boards it goes over without stretching or popping to the next nail. The bottom plank is caught as it rises into view: the fingers travel up with it instead of waiting in midair above the lower edge of the screen.
- `lower`: from 0 to 1 the gun goes out of frame, from 1 to 2 the hammer comes in. Reversing in the middle retraces exactly the part already shown, even on a one-frame tap. The next reach must start from its own grip even if the last arm pose was the hammer, so both are assigned out of sight at the bottom of the arc.
- `frame`: the hammer turns around the wrist, with a small lift from the elbow. At contact the centre of the striking face is at the nail, not the pivot of the head. The fingertips unhook over the rim before the wrist is withdrawn, and the same path in reverse seats them from above, even if the player lets go early. `frame` is handed out by itself, so it must not use `this`.

## breath.ts

What the harpoon gun gives back: a blast of cold air at the muzzle and a streak of mist along the way of the spear, which is far too thin and fast to be seen by itself. It is air and not powder: it covers what is behind it and never shines.

- `JOIN`: how fast what is seen joins the true line, per second. The spear starts at the muzzle, its true line at the eye.
- `HANG`: how long the mist hangs in one place. `BLAST`: the same for the blast at the muzzle.
- `PUFFS`: metres ahead of the muzzle at once, metres it is thrown on, half its size at once, what it grows by, how thick it is, and the side it goes to when aimed. The gun hides what is ahead of it then, so the air leaves as two jets and the target stays clear.
- `JET`: metres from the middle of the muzzle to where it is seen first, its length at once and what it grows by, half its width at once and what it grows by, how thick it is.
- `picture`: three pictures side by side: a puff, the streak (soft across and torn along), and a jet that leaves on the left and spreads. Only the alpha counts. It never ends at an edge or a hole: seen alone in front of something dark, that would be a ball of cotton and not air.
- `path`: where the spear was seen `age` seconds after the shot. Once it sticks it is seen on its true line, so the streak has to end there.
- `fire`: `now` is the simulation time of the shot, `v` the speed of the spear, `off` from the eye to the muzzle, `aimed` 0 to 1. `frame`: `end` is how long the spear has flown, or flew before it stuck. The rod itself covers the last bit.

## chain.ts

The chain of the saw: one tie and one tooth from the file, 120 times round the bar. When it runs, the eye sees no links any more but a grey band, so a band comes up with the speed and the links stay below it.

- `LONG`: all the way round. `PITCH`: from one link to the next.
- `round`: the place `s` metres from above the wheel that drives it: z and y, and how far a link there has turned over.
- `strip`: lies over the teeth, open where the case hides it. Across it are the left cheek of the chain, its top, and the right cheek.
- `createChain`: takes the still chain out of the model and puts one in that runs. Null for the stand-in, which has none. Every third link cuts, to one side and to the other by turns. A mirror image needs x the other way and the triangles turned with it.

## cleaver.ts

The steel ends 234 mm from the palm. The heel is raised first, the edge is driven down across the sight line, then the weight pulls the hand below the cut. On the return the wrist turns over, so that the edge and not the spine meets the next body.

- `PORTRAIT`: a tall display crops the sides of the 52° weapon projection. The hand settles nearer the centre there, and the tip clears the crosshair.

## contact.ts

The gun casts no shadow on the room, but its own light has to stop under the fingers, even as they peel off a magazine. The shader approximates the solid angle of each pad as seen from the surface.

- `PADS`: joint, distance along its local y axis and radius, in millimetres. One row for each pad, and both hands use the same rows. The thicker middle phalanges and the bare tips cover both sides of a closed fist.
- `frame`: reads the final pose, after the springs and the slide have moved. `vViewPosition` is in eye space, before the field of view and the depth slice are applied.
- `SHADOW`: a pad that faces the back of a surface is on its other side and counts for nothing. This also keeps the fingers from darkening their own skin. The shade of a pad is zero from four times its radius on.

## curve.ts

A curve through marks that never stops at one and never goes past one, after Fritsch and Carlson. Where the way turns back it stands still for a moment. `at` is the number at a mark, `step` the slope from it to the next one. `reach.ts` and `strokes.ts` both go by it.

## cycle.ts

The two stops of the action. A moving part hits the back of its track, then it brings a round forward and hits home. Both blows go into the same springs as the shot, never into the player's aim.

- `Cycle`: seconds from the start of a stroke, and the speeds at contact (m/s back, rad/s up and roll). On a hand-worked gun the stroke starts before the case leaves. On the self-loaders `bolt` is the full travel in metres (`docs/GUNS.md`).
- `pullAt`: the case leaves near the back of the stroke. The cue, the fire rate and the timing of a queued reload stay as they are.
- `slide`: the travel belongs to `moves.ts` and `drills.ts`. The slide is already opening as the case leaves. It slows against the spring, holds at the stop for a moment and picks up speed on the way home. A caught bolt stays half open. The hammer rides back with the bolt instead of jumping from down to cocked on the very first movement.
- `step`: splits a frame at each stop, also a slow frame that spans both. Pausing, drawing twice or switching guns never delivers the same blow twice.
- `fire`: at 840 rounds a minute the bolt can seat and the next shot leave between the same two pictures.

## drills.ts and drills/

The reloads of the guns that the arms of `reach.ts` hold. `moves.ts` has the reloads for the hands of `hands.glb`, and what is the same for both. Gullscare's reload is in `twinload.ts` for either kind of hand.

One clock runs through a whole reload, and everything is a mark on it: where the gun is before the eye, where its parts are, what each hand takes. The stages of `action.ts` drive the clock, so the picture can never say anything else than the numbers do.

`drills/clock.ts` has that clock and what every gun does with it. `drills.ts` only says which gun has which reload.

- `clock`: one unit for each stage. `out` is 0 to 1, `in` 1 to 2, `rack` 2 to 3 (of an empty gun; the Tallyman racks after every reload, and `tallyman` counts its `end` from 3 itself), `end` 3 to 4 if the gun was empty, else 2 to 3. Rounds one by one: `open` is 0 to 1, `each` 1 to 2 for every one of them, `close` 2 to 3. Without a reload it is -1.
- `lay`: the whole gun along its marks, which are places before the eye, from the hip to the hip. No two reloads tip it by the same amount.
- `touch`: the gun gives way under a hand, swings past its place and is still again. `at` is on the clock, and the stage there is `long` seconds.
- `rackBolt`: a jam, for the three guns whose bolt the right hand draws: the gun rolls to its left side and the hand goes to the bolt as it does in a reload. `rack` says which moment of `right` that is.
- `later`: the same keys, so much later. `PALM`: overhauled, the palm strikes the magazine of the Netmender and the Breakwater once more, `left` after the first blow and `leftBare` after the bolt has run home. The gun waits for it.

Tallyman (`drills/tallyman.ts`, `TALLY`, sidearm):

- The heel of the open glove receives the magazine and presses it home.
- `gunJam` and `leftJam`: the gun rolls to its side, the left hand comes over the slide, draws it and lets it run home. `clear` is 0 to 1, `back` 1 to 2.
- `gun`: one continuous roll shows the well. Then the side of the slide is presented, so that the support hand and the travel of the top can both be read.
- `mag`: the base comes out 60 mm into the open palm and pauses for the fingers to close. The way into the well reverses that handoff. The brass in the fresh magazine shows before it straightens for the well.
- `left`: meets the base with an open palm, rocks onto the side to draw, and unrolls the fingers before pushing home, so that they clear the other hand. The open hand rolls over the top, closes onto the slide before it starts to move, and the fingers uncurl as the palm lifts.
- `tallyman`: both partial and empty reloads finish with a slide stroke. On a portrait display the two hands need room, also for the overhand stroke, so the whole assembly moves and the contacts stay. The loaded gun rolls back towards the sights with the wrist, and the firing grip is kept all the way through.

Netmender (`drills/netmender.ts`, `NET`, smg), Breakwater (`drills/breakwater.ts`, `WATCH`, carbine) and Foghorn (`drills/foghorn.ts`, `HORN`, lmg):

- `NET.gone`, `falls` and `turns`: where the hand lets the empty one go, and how it flies. `FREED` is when the empty magazine drops. At the Breakwater the first finger lets it go, and it falls while the other hand is on its way to the next.
- The Breakwater is caught open by the last round. The hand draws it a little further, and it runs home.
- Foghorn: the left hand throws the lid open and goes with it to its stop, takes the box out from below, brings the next one and shuts the lid again. `lid` is lifted by the hand and thrown the rest of the way. `leftBare` is the same way home while the other hand is at the bolt, where a stage is shorter. With fewer flashes the lid stays shut: open it would stand up into the picture. The heaviest gun gives way the least. The box that goes was shot empty, the next one has a belt.
- `HORN_AGAIN`: overhauled, the hand claps back onto its hold, and that is the blow that is heard.

Gaffer (`drills/gaffer.ts`, `GAFF`, harpoon):

- The only one that is loaded from the front: a spear comes up from below, its end goes into the muzzle, and the hand pushes it home. `clap` is the overhauled one: the hand claps back onto its hold, and that is the blow that is heard. The last stage is at 3 on this clock however the gun was loaded.

Distress Call (`drills/distress.ts`, `CALL`, flare):

- The barrel tips, the empty shell jumps out over it, and the left hand brings the next one, pushes it home and swings the barrel shut. `out` is when the barrel is open and lets the empty one go.
- `flick`: thrown shut with the wrist, down and up again so fast that the barrel stays behind. `away`: the other hand is away by then.
- `shell` is in the space of the barrel, whose breech looks up and back by then. Let go at the rim, it slides home by itself.
- With fewer flashes nothing is tossed: out of a lowered gun it would jump up into the picture. The barrel meets its stop, the shell the rim, and the barrel shuts. There is no bolt to draw, so the clock goes from 2 to 3 at once.

Longshoreman (`drills/longshoreman.ts`, `LONG`, lever):

- The rifle feeds from the left. The hand withdraws on that side of the lever once the round is seated.
- It is loaded with the lever shut. One that was shot empty stands open, so the hand shuts it on the way up. At the end it gets a whole stroke, which brings the first round into the chamber.

`DRILLED` is like `CUES` in `moves.ts`. The wrist roll of the Tallyman keeps the grip and makes no spin sound.

## edge.ts

The weapon is drawn in a 52° lens, in its own slice of the depth buffer. The sharpened edge is projected through that lens, and the visible flesh beneath each point is tested only as far as the outstretched arm of the player can reach.

- `edgeReach`: a deep downward swing brings the shoulder lower. The same screen ray is intersected with a sphere around that shoulder. This buys vertical reach at the player's boots without extending the swing across the room.
- `bevel`: heel to toe, in metres from the grip. The slight belly follows cross sections of the SimReady mesh. Neither the spine nor the handle cuts.
- `seat`: holds the exact point on the steel against the world hit while the camera finishes its interpolated step and reacts to the impact.
- `trace`: subdivides the travel of the blade, including the first and last fractional ticks, and returns at once while the pooled hit still names this bone. The view model is foreshortened: reach peaks at full extension and falls as the hand draws back, so an overlapping silhouette alone cannot score. A tangent that skims the outside of a rounded hit capsule is ignored.

## eject.ts

- `clear`: from the brass face to the unfolded mouth, plus 4 mm.
- `eject`: extracts with the opening barrels, then snaps each spent case free. It is sampled from the reload clock, so a skipped frame never changes the throw. Both rims lift together and one ejector trips a beat later. The spring accelerates the case for the first 6 ms, then the bore guides it out. Only the unsupported hull can pitch and fall. The leading one rolls low across the sight line while the trailing one kicks up over it.

## fingers.ts

Fingers that move. A hand of `tools/weapons/hands.glb` is frozen around what it holds, and it brings the joints it was made from. Here they become its bones, and each corner finds its own by where it lies, so the file needs no weights. At rest nothing is bent: the hand is what was baked.

- `Joints` is in the space of the gun. `at` is where the hand has its origin, `way` where the forearm goes from the wrist. `chains` are index, middle, ring, little and thumb, each knuckle, joint, joint, tip, the thumb from its base.
- `Grip`: where the palm is and how it is turned, and which way each of the 15 bones and the forearm point in it. A hand without the length of its fingers.
- `RADII`: how thick a finger is at each joint, as `tools/weapons/hand.py` has it.
- `grip`: the palm as a frame, y from the wrist to the knuckles and x from the little finger to the first.
- `weigh`: which bones a corner hangs on: 0 the palm, then three to a finger, then the forearm. Around a joint it goes over softly from one to the next. Across a joint the distance counts along the middle of the two bones that meet there, or a bend would cut into the edge of the palm. Where the arm has a share the finger tips have none. The last five of the measured bones are those of the palm.
- `Reach`: what a hand can take, and the part of the gun it belongs to, so that the hand goes where that goes. `now` is how far it is there, 0 to 1. `off` is how far from there it is held, in the space of the gun. `back` undoes where the part rests.
- `Taken.elbow`: where the arm comes from for this one, from the eye. Without it, from where it always does.
- `limb`: gives the hand below `node` its bones. The node stays, its meshes are replaced. `part` finds a part of the gun while all of them rest. `carry` is how the hand carries the gun if not as it was baked: the palm has to be the same. The same hand loaded once is weighed once. The bones live in the space of the hand, so nothing has to be turned into the room and back.
  - The origin of the hand is not its wrist. This hand has its own knuckles and its own length of fingers, so each bone turns half way from where the grip has it to where the next joint should be.
  - `want`: how far the hand has let go of the gun without taking anything else. `press`: 1 pulls the trigger, at once, and it comes back in its own time.
  - `frame`: all that moves on the gun has to be in its place already. `quick` puts the hand there at once. `elbow` is where the arm of the shooter comes from, in the space of the gun, and `tipped` 0 to 1 how far the gun is turned away from how it is carried. The hand opens on the way to a thing and closes only when it is around it, and the other way round when it lets go. The arm goes from the wrist to the elbow, wherever the gun has taken the hand, as far as a wrist bends.
- `AIM`: how far a finger turns from the direction of the grip to its next point: 0 follows the direction alone, 1 the point alone. `BENDS`: the cosine of how far a wrist bends. `SLACK`: how far each bone of the first finger is off the trigger until it is pulled.

## flight.ts

Rounds that take time to arrive: the harpoon and the flare. Each step looks along the whole way it goes, so no speed takes one through a wall or a body. What is seen starts at the muzzle and joins the true line, which starts at the eye, within a moment.

- `STAY`: how long a harpoon stays where it stuck. `HOLD`: how long a body is held by it. `CARRY`: a body this near to the wall behind it is carried to the wall. `BURN`: how long the flare burns on after it went up.
- `CALM`: how bright a flare burns with fewer flashes. In its red light a red gun that moves is a string of flashes in saturated red, for which the limit is lower.
- `createFlight`: one light, dark between shots. It stands in the scene by itself and is never hidden: one light more or less, and every shader of the room is built again. The rest is hidden in the menu. The mist of the last spear can be one object, because the next spear takes longer to load than it hangs.
- `stick`: the spear trembles, but not right in front of the eye: its thick end fills the picture there and would flash.
- `blow`: the flare hardly shakes the view. The room is bright red for as long as it burns, and each edge that jumps in that light counts as a flash. With fewer flashes it does not shake at all.
- `advance`: the last body the spear went through goes along to the wall, when that is near.
- `frame`: the flare spits rather than shines: two waves that never meet. With fewer flashes it burns quietly, and where it hits it only burns out.
- `warm`: builds everything out of every picture before the first shot.

## glare.ts

The light of a shot that spills over the gun into the eye. The flash itself belongs to `src/fx` and stands in the room, behind the gun, so a shooter who looks down the barrel would not see it. This one lies over the gun and is gone within a tenth of a second. A muzzle that is wider than the flame is the exception: over the bell of the Foghorn it would burn on the back of the horn, so there it stays behind the gun.

- `picture`: round and soft, with a small hot middle and a few uneven rays.
- `createGlare`: `depth` is GLSL for the z of what is drawn with the gun, which has the front slice of the depth to itself. Without it the gun would always hide the glare.
- `fire`: `size` is metres across. At the hip the real flash is in sight, so after the frame of the click this one only helps. `behind`: the gun hides what is behind it.
- `frame`: `at` is the muzzle as the eye sees it, in the space of the camera, and `grown` how much larger than life the gun is drawn. The frame of the shot shows all of it, then it goes.

## gore.ts

A film on the cutting edge, in addition to the fine spray on everything the player holds. It works in blade metres, so it stays put through a swing and across the seams of the steel's UVs.

- `FILM`: the last layer of the material, after the normal, the grain and the drops of `src/fx/soil.ts`, but before three.js builds the BRDF. Both the baked field and the room reflection see the same normal.
- Uniforms: `gore` is how much blood there is and how dry the older stain under it is. `goreAt` holds the bounds (`from` of `createGore`). `goreCuts` are the recent cuts: centre, slant, load and freshness.
- `goreBead`: a raised cap inside each cell of a grid. In `FILM` smaller drops break away from the smear with it. A bead on bare steel stands proud, and in a pool it joins the film.
- A hit brings fresh streaks across the older ones. Only the new strokes glisten again.
- `height` is in metres: a narrow raised lip at the rim of the film, ripples where the steel dragged, and rounded drops.
- Thick blood absorbs more light, and a thin wipe still lets some of the steel show through. Under a shallow wet film a part of the metal is kept, so its tinted reflection stays.
- The film fills in fine scratches first and bends the highlights after that. The slope is limited, or it would be too steep on faces that one sees almost edge on.
- `createGore`: `from` is where it begins along the blade and where it is all there (z), and the heights of the edge and the back (y).
- `add`: a replayable spread across the edge, independent of the random stream of the simulation.
- `frame`: blood can be switched off in the pause, while the clock is stopped.

## grain.ts

What a picture of 1024 dots for a whole gun is too coarse for: the grain of paint and metal, and hair scratches. One small tile for all guns, made when the game loads. It bends the light a little and changes how dull the surface is. It has no colour, so without a light on it nothing shows.

- `REPEAT`: how often it repeats over the sheet of a gun: every 3 to 7 cm.
- `grain`: r and g are which way the surface leans, b how dull it is. It has no seam, and it is the same each time. Grain in three sizes, from soft bumps to dust. Most scratches run along the gun one way or the other.
- `GRAIN`: paint and wood lean a good deal. Smooth steel leans far less, or the rim of a light on a barrel looks like fur.

## grips.ts

What the hands take in a reload, and how they lie around it: the joints of a hand in the space of the gun, with each part where it rests. The holds a gun is carried by are in `tools/weapons/guns.py`. These need no mesh of their own: `fingers.ts` bends the hand that is there.

- `ARM`: from the far lower left, where the arm of the shooter is.
- `around`: the left hand around a magazine from the side, the palm on its left, the fingers around its front, the thumb up along it. `top` is the middle of it where the first finger lies, `lean` how far its foot is ahead (below 0: behind) for each metre down, `w` and `d` half as wide and half as deep as it is.
- `below`: the left hand from below, the palm under the point, the fingers up the right side of what is `2w` wide, the thumb up its left. `k` is how far up they go.
- `fist`: the left fist around a rod along z, `2r` thick.
- `hook`: the right hand over a bolt handle that sticks out to the right. It comes from behind and above, and two fingers go down in front of it.
- `jar`: the left hand around a big shell of `2r` along z from the left, as around a jar: the first finger next to its base at z, the thumb on the side of the shooter. `push` is further down, around the barrel, with the thumb on the base.
- `lift`: the fingers of the left hand under the front edge of a lid, the thumb on top of it. `flat`: the open left hand on something at height y, the fingers to the right.
- `cap`: the left hand over the top of a slide that is `2w` wide, its upper edge at y: the fingers down its right side from z on forward, the thumb on its left.
- `side`: the hand of `flat` on the left side of the gun, the fingers forward and up. It is that hand stood up around its middle: its fingers, its thumb and what is above it each have a new way to go.
- `hang`: the right hand beside the gun, one finger through the guard and the others loose, so that the gun hangs on that finger. `PIVOT` is where that finger is: the gun turns around it.
- `tray`: the box of the belt from the left, the fingers under it, the thumb up its side.
- `ASIDE`: the elbow out to the side. The lid is close to the eye, and from its usual place the arm would lie across half of the picture.
- `GRIPS`: `to` is the part it goes with. Without one it stays where it is, whatever the gun does.
- `CARRY`: hands that carry the gun a little differently from how they were baked, the palm where it was. On the smg the fingers lie slanted forward along the jacket: upright, the first one stood in the ring of the sight.
- `Take`: what a hand of `arms.glb` takes, and where: the grip to begin with (`tools/weapons/hands/README.md`) and its point in the space of the gun, with every part at rest. `turn` is degrees around x, y and z, `hand` instead says which way the fingers point and which way the palm looks. `on` is the part it goes with, none means the gun. `eye` puts it in the space of the eye, for a hand out of the picture. `solid` is what the fingers close around: parts, or the right hand, none means all of the gun. `fit: false` leaves the fingers as the grip has them. `trigger` is the middle of what can be touched of the front of the trigger. `around` names fingers, 0 to 3, whose tip goes on around something thin until it lies on something as well.
- `HELDS`: the guns held by the arms of `reach.ts`. `gun` is how each hand carries it.
  - Cleaver: one hand has it. The other one is before the body for balance: at rest, up ahead when the right one winds up, and pulled back past the hip as it cuts.
  - Machete, right: the fist of the knife turned round, for here the arm is behind the back of the blade, and a little askew, as a handle lies across a palm.
  - Saw, left: the upright of the handle on the left side. Over the top of it the arm would hide the whole saw.
  - Sidearm, `mag`: the base of the magazine lies against the cupped glove.
  - Pump, `shell`: the thumb is underneath the rim. A separate pinch is fitted around both hulls for the double toss, with the back of the glove towards the eye.
  - Smg, right: all three fingers wrap around the twine inside the guard that extends to the foot. Left: the magazine is the handle of this gun, so the hand is where the reload begins.
  - Harpoon: its body is so wide that a thumb has no room beside it. It lies around the grip.
  - Flare, left: the next shell by its brass, behind the rim of the barrel, and the barrel from the left, to swing it shut.
  - Lmg, left: the lid by its front edge, from the left and from above. The box from below, on the palm.

## gullscare.ts

Both chambers are open towards +z. Metres and radians in the gun frame. The brass head of the shell is 36.7 mm behind its grip origin, flush when seated. `tools/weapons/models/yard.py` reads the numbers of `TWIN` out of this file as text, so they have to stay plain literals in one flat object.

- `FAN`: the second shell relative to the first in the grasp. The crimp fans outwards while the brass sits further back on the middle finger.
- `SEAT`: the fraction of an insertion at which the brass rim comes to rest against the breech.

## holds.ts

How each gun is carried, how it comes to the eye and how the arms take the kick. Metres and radians from the eye.

- `QUIET`: what has no shot. Nothing kicks and nothing glares.
- Cleaver and machete: the hip has no turn. `machete.ts` takes its place off again, so the blade stands where the marks of the blow say. Running, the point comes down to the side.
- Saw: low and across, both fists on it. Its bar is let come close to a wall, for that is what it is good at.
- Sidearm: a short slide stroke into the palm, then the wrists break upward. The brace behind the sights is harder, so that the next deliberate shot still finds its mark.
- Pump: one heavy blow that does not swing past its place. With fewer flashes the barrel may not cross a dark wall three times for a shot.

## hulls.ts

The lathed rings in `tools/weapons/models/gullscare.py` share their atlas between the fresh and the fired version. The crimp unfolds into a recessed wall, which keeps the outer edge inside the chamber and the brass in place.

- `unfolded`: packed normals round the tiny triangle areas to zero while they are added up. So they are rebuilt in floating point, and the packed live round stays intact.
- `hulls`: only the two chamber copies change. The hand always takes the live mesh.

## index.ts

- `QUICK`: Quick Hands is 45% faster.
- `Arms`: what `src/player` needs to know as well: the magnification of the sights, how fast one walks with the gun, and how far the sights are up in this picture, between two steps.
- `createWeapons`: `up` is how far the sights are raised, `change` seconds until the gun after a swap is ready, `round` where in the pattern the next kick is, `out` that there is a gun to be seen, `pulled` a trigger that was held while the camera was away and has not been let go since, `late` seconds until the sights begin to come up after a sprint. `hauled` and `find` say until when there is something in the crane, and what came out of it. `tossSeed` is separate from spread, jams and the drowned: a top-up never draws from the shared sequence.
- `lowerOpenGun`: a one-tick board tap or a crate can cancel a reload even while both hands are on screen. The open gun is carried all the way down before its hinge is reset.
- `hands.stage`: no two reloads are quite the same, and no two rounds. One that goes on after a break is still the same one. The strongest impulse belongs to the last operation before the gun can fire.
- `hands.cycle`: the arm that works a lever pulls at the head as well, to the side the shot did not throw it.
- `hands.lot`: the dice are thrown once for a magazine, and not at all for a gun that cannot jam: every number that is drawn here is one that the rules and the drowned do not get.
- `init`: the same files as from `ctx.assets`, but their pictures wait until somebody sees them.
- `reset`: on phones only the sidearm was loaded at the menu, and practice bypasses the racks.
- `give`: fills an empty slot, else replaces the gun in hand. Two of the same would be no use, so one that is owned already is filled up instead.
- `setBusy`: the rules see the release after `weapons.step`. The press from this very tick is kept before `input.end` clears it.
- `step`: a blade eats the key, or the gun after it would be loaded.
- `frame`:
  - It goes by the clock of the simulation: a hit stop holds the gun as well. Nobody sees hands that hang in the air, and what they do goes on.
  - A quick double swap can reselect the gun that is still travelling down. It is put away completely before a saved reload is restored or a blade starts again in its resting position.
  - For the knife the gun is lowered all the way, because the returning knife hand crosses above the receiver.
  - The gun that is put away goes down as it was, with the magazine out if it was out. The open breech and the shell in the hand drop out of view together. Only motion that has already left the hand or the chamber continues on the outgoing model, and the cancelled transfer of ammo never advances. It slows at the rim as the gun goes down, short of the seating cue.
  - Turning blood off also clears the tool that goes down and any in the other slot.
- `progress`: the shell rims, the pistol magazine and the slide stay on the same clock as their contacts.
- `handle`: what the hands do between the ends of the stages is told in the step in which they are seen to do it. `through` is how far that was in the step before. The lock sound, the kick and the controller pulse match the contact, before the hand settles.
- `shoot`:
  - Through the sights all is larger, a jump of the picture as well. What an overhauled gun gives more (it is in `feel` already) is for the hip. With fewer flashes there is none of it: the view stays where it is, and the gun as well.
  - The flash has to sit on the barrel in the frame that shows the kick, so the gun and the view kick first. Of the view, four fifths show by then. A gun that is still in the shoulder shakes the head less as well.
  - The picture jumps closer in the same frame and the gun does not. So what stands in the room at its muzzle has to be as much nearer to the middle.
  - A one percent lens punch gives the shoulder about 6.4 mm of travel. Bracing, aiming and the brass rings scale the two together.
- `bite`: any hit holds the picture for `feel.bite.hold` seconds of the gun, a kill for `feel.bite.kill`. `hold` is above 0 for the Tallyman, Gullscare, the Longshoreman and the Gaffer, so each body they hit stops time for a blink. For the Breakwater, the Netmender, the Foghorn and Distress Call it is 0: only a kill does. A kill that comes 0.25 s or less after the last one that got `kill` counts as a mere hit and gets `hold`.
- `cut`: the blade comes from one side, goes across the middle where it lands, and leaves on the other. The next cut goes back. It lands where the body is seen that it is for, stays in it for a moment and is pulled out the way it came. It is the left arm both ways, so the forearm always comes from below and only the blade is turned over in the hand, to lead with its edge. It is not a step behind like the rest: a hit stops the world in the frame of the blow, and there the blade has to be in the body. It is turned about the eye towards the body, and the gun has its own field of view, so the same place in the picture is another angle for it.
- `see`: how fine the pictures of each gun have to be now. The one in the hands is in its slot, or still on its way down. The crane can put the whole rack in view, so the spare knife stays small then until it is drawn.
- `add`: a missing gun may have brought the stand-in gloves with it, and only the skinned pair stays. The round that the hand brings has no hand here, and what sits in the gun stays.
- `dress`: every gun gets its own materials, because the same gun also hangs on the wall and lies in the crate, where nothing may be bent. Gloves and sleeves have their own fine pictures, and the stand-ins of `blocks.ts` have none to go with the grain.

## knife.ts

The gutting knife: a short lunge at a body in reach, a cut, and back to the gun. One rule decides all of it: what is cut is what the blade is seen to touch. So the lunge brings the body to the blade, the blade goes to where the body is seen, and the reach of the cut ends where the arm does.

- `NEAR`: how far a point in reach may be from the eye, all heights counted, down to one that crawls at the feet.
- `LUNGE`: seconds of full speed in a dash. Whole steps of the clock, and the last of them only sets the foot down. `machete.ts` has the same in `RUN`.
- `createKnife`: times below 0 mean not in use. `struck` is when the blade went in.
- `aside`: how far to the side of the view a point is, and how far above or below. They are kept apart, or a chest at arm's length would be further off than one behind it.
- `choose`: near counts, and so does being in the middle. Nobody behind a wall.
- `start`: says whether it was free to cut. The lunge goes up to arm's length and no closer, along the floor.

## machete.ts

Hand blades: slashes that go to and fro, and one from above. The rule of the knife holds here as well. So a sweep has no list of victims when it begins: in every step the blade has gone a little further across the picture, and whoever it has passed in that step is cut then, one after the other.

- `CALM`: with fewer flashes another blow is drawn, `simple` in `strokes.ts`, and it goes this much of the way across. Where it turns round it is slow, and the pale spots on the steel pass the same place again and again: with less of the way that is most of the picture, and with all of it the sleeve lies across a pale table. The cleaver follows this shorter path too.
- `LOW`: the blade is held this much lower then. Before a dark wall the glove is the brightest there is, and its folds and knuckles go past the same spot many times a second.
- `LEFT`: the left arm swings against the right one, its fingers loose.
- `createMachete`: `t` is seconds into the blow, below 0 while there is none. `side` is 1 across from the right, -1 back. `asked` is seconds since a press that came too early. `went` and what follows it is for fewer flashes: how far down it is and how far raised, now and where this blow began.
- `framing`: the same hand, turn and portrait adjustment feed the mesh and the sweep. The gentler motion has no wind-up or bright trail, and it must still land on the edge the player sees, including on the way back.
- `start`: a foot goes along to whoever is just too far away.
- `meets`: the part of a body that the blade goes through: where it is looked at, else at the height at which the blade passes it. The plane of the sweep hangs a little below the eye and falls towards its end. The one under the crosshair is cut there.
- `strike`: pushes along with the blade and away from whoever swings it. From above: down and away.
- `sweep`: everybody between where the blade was and where it is. Whoever is close fills more of the picture.
- `step`: stops at the first contact inside the tick, not at its far end. With nobody there the wall gets it, in the middle of the way.
- `move`: during a swap the old blade is still going down, and it keeps its last pose even if taking it back at once has already reset the swing on the simulation clock. The edge is never drawn beyond the last tested position: a hit is held at the fraction of the step where the sharpened edge first touched. It hangs from the place of the hip, which has no turn of its own. The left hand is there while the blade cuts and a moment longer. With fewer flashes it stays down: before a pale table it is one more change from light to dark in every blow. The arms do it, not the hand: the right shoulder goes along, and the left one goes back for it.

## mist.ts

What the breath of the harpoon gun and the smoke over a muzzle are made of: one strip of points that is moved by hand and lies in the light of the room.

- `TONE`: water in the air, pale. The room decides how bright it is: `LEAST` in the dark, where it would not be seen at all, and never more than a little over half, or it would glare right under a lamp.
- `mist`: paint for anything that hangs in the air. It takes the light of the room as the guns do, from above whichever way it is turned.
- `createMist`: the normals all look up. `cut` are the places in the picture. Only the smoke moves them in every frame.

## models.ts

The modelled guns from `public/weapons/`, made by `tools/weapons/`. `hands.glb` has the spare knife hand for when the arms did not load. A file that does not come leaves the stand-in of `blocks.ts` in its place, and the game goes on.

- `Models.board`: the gun for a board or the crane, from `boards.glb`: at most 4,000 triangles, with the maps of the whole one. Null if the light mesh did not come. Without the whole gun it is also null, except on phones, where the light mesh gets a plain dull material.
- `Models.load`: for phones, so that unused weapons are not downloaded before the menu.
- `loadModels`: `bare` names the guns that take no hands of `hands.glb`, because the arms of `reach.ts` hold them. Without the arms a gun gets those that are in the file, and if there are none it is drawn without: a gun whose own file came is never blocks.
- `whole`: the left hand with a round between the fingers is for the guns that are loaded one by one.
- `spear`: it flies along +z, its point a little ahead of its place.

## moves.ts

What the hands and the parts of each gun do: firing, working the action, reloading. It is driven by the state of `action.ts`, so the picture can never say anything else than the numbers do. Each function writes how far a part is from its rest, and the caller eases towards it.

- `Now`: `edgeLock`: during a cleaver strike the keyframed hand takes over from the sway of walking. `stage` and `part`: where in the reload, and 0 to 1 through that stage. `since`: since the last shot. `spent`: Gullscare only, the spent cases retained during opening, left bit first. `pair`: both chambers are being filled with one toss. `jam`: the bolt is caught half open. `held`: for how long after a shot the finger stays on the trigger. `tuck`: how far a wall holds the gun back, as it was in the picture before. `calm`: the setting for fewer flashes, nothing crosses the picture. `lit`: a flare flies or burns. `cutting`: the support hand is holding the knife. `resumed`: a suspended insertion restarts with the old magazine already gone.
- `Own`: what sets one reload apart from the next, each -1 to 1: how far the gun is tipped, how it is rolled, which way round the hand comes, and whether it is slow first or fast first. The most of it are `TIP`, a tenth of the way more or less, `ROLL` in radians, `ROUND` in metres, and `PACE`, which puts the middle of a stage a tenth of it ahead or behind.
- `differ`: the numbers for the n-th reload come from the count and not from `ctx.random()`. What the hands look like must not change a run.
- `paced`: the same way through a stage in another rhythm. Both ends stay where they are.
- `bow`: a hand that goes out by `gone` comes back by another way, and is where it always is at both ends.
- `proud`: whoever has had the gun overhauled is proud of it.
- `Cue`: what can be heard between the ends of the stages, and at which part of which stage. The movements take their moments from here, so that the two cannot get out of step. `bare`: only of a gun that was empty. `own`: only of one that has been overhauled.
- `TOSSED`, `SECOND`, `TWIRL`, `SHUT`, `SNAPS`: an empty magazine flies, the second blow lands, a turn around the finger begins, a lever is shut again (`SHUT_BARE`: from an empty gun a little earlier), and the flare gun snaps shut.
- `Frame`: `part` adds up within one frame, so the hand can let go of a magazine and reach for the bolt at once. `aspect` is width divided by height of the view. `hip` is the place of the gun from the hip: x, y, z and the three turns. `out` is `Hold.out`. `arms` are the arms of `reach.ts`, if they hold this gun. `hold`: a hand lets go and takes one of the grips in `grips.ts`, `k` of the way there, held off it by x, y, z, and a later one goes over an earlier one. `open`: the fingers let go, `k` of the way. `spin` turns the gun around the finger on the trigger while the hands stay. `swap` shows `other` in the place of `name`: a gun without `other` keeps `name`.
- `key`: through points in time, soft at each.
- `slam`: there and back within the first `long` seconds after a shot.
- `tip`: tips the whole gun for a reload. `differs` is how much of the difference between two reloads a gun of its weight shows. To the bolt of a gun that has jammed the hand goes as at the end of a reload, and the gun is held the same way for it.
- `alone`: while the left hand is away for the next magazine the gun does not hang in the air: the right hand turns its open side further to the eye and back again, and it rocks a little. `from` lies in `out`, `to` in `in`, and `share` is how much of that time lies in `out`.
- `glance`: a bolt that the last round has left open gets a glance into the empty chamber, from the last shot until the hands get to work, and the right side of the gun rolls to the eye for it. A long gun only leans: rolled all the way and back right after its last shots, it flashed more than three times a second next to the boiler.
- `magazine`: a magazine and the left hand. `pull` is the way out. Each gun has its own way with the new one: `drop` goes home in one push, `rock` is hooked in at the front and swung back until it catches, `slap` is slid in and then the palm hits it from below, with an overhauled gun twice. With rounds in it, and with `drop` also when it is empty, the old one is pulled out and carried away. An empty one of the other two is thrown out by a flick of the wrist and flies by `toss` while the hand is on its way for the next.
  - `gone` is how far away the hand is, `flown` the magazine that is thrown, `under` how far the hand has gone from the side of the magazine to its foot. `next` is where the hand has a magazine, or will have it. The one that is thrown leaves by itself, along its shaft first.
  - The second blow comes from below and harder, and not on its side: there the arm goes through the middle of the picture, and it flashed too often.
  - The pull takes the gun along, and it comes down to meet the new one.
- `rounds`: rounds put in one at a time by the left hand. `at` leads from where it holds the gun to where it holds a round at the gate, and how it is turned there. `shell` leads from the round's own place to the gate, `out` from the gate to where the hand gets the next one. `push` is the last bit, by the hand, and `into` the same for the round, all the way in. On an overhauled gun the other hand does the rest alone, and this one comes back for the shot. The hands change places out of the picture. The thumb pushes the round on, further than the hand goes. It stays in there when the thumb comes back, and is put away only once all of it is in.
- `stroke`: the lever after a shot, 0 shut and 1 open. On an empty gun it stays open, and shutting it is the end of the reload. But the lever of a gun in the arms of `drills.ts` is shut first: rounds go in at the gate on its side, and that is free only then. With fewer flashes nothing moves between two shots, and only the last one opens it.
- `beside`: how much of the rocking of a stroke is taken away after a shot right in front of a wall. The hand is close before the eye there and fills half of the picture, and a bright hand that goes back and forth in front of something dark flashes. A reload keeps the whole of it, because there the hand has to get somewhere.
- `thrown` and `fling`: the lever of an overhauled gun in one hand: the gun is thrown down and up again, and what it weighs opens and shuts the lever. Once up and back down: with a swing down before it, or twice as far, it flashed more than three times a second next to the boiler.
- `blow`: a blow of the left hand on the gun in the last stage: how far the hand is there, how far it is drawn back for it, and how much the gun feels. `slap`: the flat hand on the left side of the gun.
- `over`: the right hand off the grip and at the bolt. It lets the bolt run home at the very end of `rack` and goes back in `end`. After a jam that is `clear` and `back`.
- `low`: with fewer flashes the gun goes down out of the picture, is loaded there and comes up again. Dark hands that go to and fro before a pale table are as many flashes for those who cannot take them, and so is a red barrel that is tipped in the red light of its own flare. A gun that is held far out comes back as near as it was when this was made, or its muzzle would stay in the picture.
- `CAUGHT`: how far open a bolt is caught. `REACHED` and `LETS_GO`: when the hand has reached it, and when it lets go of it. `caught`: the hand draws a jammed bolt from there all the way back and lets it run home. In a reload it does so when the old magazine comes out. `ran`: how far it has run away from the hand that let go of it.
- `reachOver`: the right hand lets go of the grip and hooks the bolt. The gun rolls back for it, so that its right side comes into sight.
- `tallySlide`: the slide is already held open on the last shot. On a top-up it travels from battery. The support hand lets go before the spring runs.
- `MOVES.sidearm`: the foot of the grip swings up to the left, where the magazine is seen coming and going. In the turn around the finger the other hand stays out of the way, at arm's length, where it takes less of the picture.
- `MOVES.carbine`: caught open by the last round. The hand draws it a little further, and it runs home. Drawn further back it would show metal that is black from the shadow in the gun.
- `MOVES.lmg`: the heaviest one, with the largest flat face. Turned further, its lid flashes in the light of a lamp. The fingers lift the lid by its front edge and let go: all the way up, the arm would be in the eye. An open hand shuts it from above. The lid of an overhauled one gets another blow with the flat hand: a fist would be right in front of the eye.
- `MOVES.harpoon`: a new spear from below, in over the muzzle, and pressed home. Overhauled, the flat hand slaps the tank: it has held so far.
- `MOVES.flare`: the overhauled one is thrown shut by a flick of the wrist, and the other hand has let go of it by then. The round lies in the barrel and swings with it: from there the way out is straight back. The empty one jumps out by itself while the hand is on its way to the next, which comes from below, over the breech, and down into it. The thumb pushes it down, the fingers close around the barrel, and the hand swings it shut.

## overhaul.ts

A gun that has been overhauled: what it does more, and how one sees it. A ring of brass round it for each level, and steel that has been cleaned and oiled. What the hands have learned about it stays true: the path of the aim, the rate, the spread and the reload.

- `RINGS` and `heft`: how many rings there are, and how much more of a blow a gun of this level gives to the hand: a fifth with all of them.
- `OILED` and `DARKER`: what is left of the roughness and of the light of the surface with each level.
- `Place`: the part a ring sits on, the middle of the section there, half its width and height, how square it is (2 is round), and where the rings are, from the first towards the muzzle. They are on the back half of the gun, for that is what one sees from the hip.
- `band`: rounded outside, so that a line of light runs along it.
- `rings`: puts them on a gun, out of sight, and gives back what shows as many as a level has. The stand-ins of `blocks.ts` have no such part, so there the ring goes on the whole gun. The name of the hinged assembly also names the whole gun. The brass is old and dark: on the Tallyman new brass flashed with each shot where a wall holds the gun close to the eye.

## pictures.ts

The pictures of the guns, the arms and the knife on the graphics card, only as fine as somebody can see them. All eight guns at once took 512 MB there and as much again unpacked in main memory, and a player holds two. The packed files stay, about 14 MB.

A picture has one `THREE.Texture` for good, in whatever material it lies, and only its size changes. A worker unpacks it, and `frame()` sends one of them per picture on the screen. The old size stays until the new one is there.

- `SIZE`: the longer side in pixels: of the gun in the hands, of the one in the other slot, of what lies in the crane, and of what is far away or not to be seen. `BOARD`: guns on a board, from the camera so many metres and nearer, so large. A screen of 1800 lines shows no more of them there. `ROOM`: so much further before it gets smaller again.
- `HANDS`: so many are unpacked at once, the three of a gun. `TRIES`: a picture that does not unpack, maybe because memory is short just then, is tried so often, and again when another size is wanted.
- `gltf`: like `ctx.assets.gltf`, for the files of this part. The textures are empty until somebody wants them. A test has shapes and no files, so there it falls back to `ctx.assets`.
- `all`: everything that is wanted is on the card. For the loading screen, when nobody minds a long frame. `held`: bytes on the card, with the smaller copies that belong to every picture.
- `open`: the plugin goes by the name of the loader's own reader for these pictures, and so takes its place.
- `next`: the largest first, which is the gun in the hands.
- `graphics:restored`: the card was taken away and is back, with nothing on it.
- `createWork`: unpacks in a worker. A sandboxed frame may refuse one, and then it happens on the main thread.

## reach.ts

Both arms of the player on the guns: what each hand takes on each gun, and its way from one to the next. `arms/` bends the fingers, `drills/` says when. A gun that has no entry in `HELDS` keeps the hands of `hands.glb`.

All places are in the space of the gun, with every part of it at rest, but for a take with `eye`, which is in the space of the eye. A take that goes `on` a part follows it: the hand that has a magazine moves the way the magazine does, so nothing can slip or hang in the air.

- `Key`: a hand at one moment: which take, how `open` its fingers are, how far `off` beside the thing it is (gun space) and how it is turned there (degrees). `bow`: the way to it leads around, by so much in the middle. `fingers`: how open the knuckles are. `pads`: separate opening at the last joints, the same as the knuckles without it. `way`: soft at both ends, a `blow` that is fastest where it lands, or `off` from there at once.
- `Mark`: a part or the gun at one moment: place and turn from its rest.
- `through`: through the marks by `curve.ts`. `from` is what the marks count from. A mark with nothing but its time is there.
- `goesOn`: whether the end of one way is the beginning of the next. No way at all means the hand is on the gun. A short first stage can be a quarter done before the next picture, and its initial pose is already the steady grip, so another cross-fade would send the thumb through steel. Each shell starts in the same hand at the same pocket: with Quick Hands a single frame can skip the end of one stroke and the beginning of the next, and blending from the last frame drops the shell.
- `home`: a cancelled shot or aim can come with either hand still around a moving part. The hand follows its authored clearance path to the nearest full grip, because a straight blend cuts through the receiver. Once a magazine is in, it reaches up from its foot: reversing the insertion stroke puts the thumb in the bolt, because the magazine no longer travels down with it.
- `Reach`: `add` lays the fingers of every take around the gun and takes a moment for each, so it is done while the game loads, and on phones when a gun first comes. `knife`: the same left glove grips the gutting knife, whichever gun was lowered. `hand`: the way of a hand in this frame, without one it holds the gun. `thumb`: the centre of the pad on the top lever, in gun coordinates. `toss`: the old magazine, or the empty shell of a gun that has none, falls from where it is when the clock `t` of a reload goes past `at`. `from` is how far it has come out of the gun by then. It is asked for in every frame: a reload that is taken up again later has its old one on the floor already. `lean`: a shoulder goes along with a blow in this frame. `pull`: how far the first finger pulls. `frame`: after the gun and its parts are where this picture shows them, and with `fresh` (another gun has just come up) the hands are there at once instead of going over softly.
- `createReach`: `fly` is the magazine that falls: its speed and spin, in the space of the eye. `known` and `told` are for the pages in `dev/` and the tests.
- `put`: a hand on its way to something else opens first and closes when it is there.
- `knife`: the edge leads in both directions, so the hand is fitted against the handle on each stroke.
- `frame`: when a shell was on the way to the loading gate, the hand pulls clear below it before the glove closes.
- `drop`: a magazine starts from its place in the gun, a shell from where it is now, because the barrel it lies in has been tipped. It shows as many rounds as the magazine did.

## recoil.ts

What a shot does to the gun in the hands, link by link: the gun goes back, that turns it up in the wrists, and that pushes the shoulder. Each link gets its share later than the one before and comes back slower, so they peak one after another and nothing stops all at once.

- `Chain`: `back`, `up` and `roll` of one shot and how stiff the wrists are describe the gun itself. `late` is the share of climb and roll that comes only through the wrists, `lag` how late. `shoulder` is what the shoulder does at its furthest, how fast it comes back, and how late it gets the blow. `butt` is how far behind the grip the gun turns: at the butt of a long gun, so that the grip goes up with the muzzle, and 0 in the wrist of a pistol.
- `FINE`: the springs are stepped this finely, so that the motion is the same at any frame rate.
- `VARY`: shot after shot, none is quite like the last one. Shares of the roll and of the way to the side, one after another.
- `pass`: what comes through to the next link in this time: half of it before the springs move and half after, or a slow picture would be a little ahead.
- `take`: another gun in the hands. If it is `still` the same one with other numbers, what a shot has set going goes on. It measures how far the shoulder goes for a blow of 1, so that the numbers of a gun are the way it really goes.
- `fire`: `give` and `rise` are how much of the way back and of the climb this shot has, `more` how much it had if it threw the gun all the way, `yaw` how far the view goes to the side with it. A shot that finds the gun pinned back is one the shoulder takes: it feels more of it than one sees at the barrel.
- `drop`: the shoulder has nothing to push against any more.
- `show`: behind the sights the shoulder only pushes. What turns the gun or lifts it would take them out of line.
- `ahead`: the pose a frame from now, and all springs back where they were: whoever asks for the muzzle in a shot gets it where the next frame shows it.
- `anew`: the shots of a new run differ from each other the way those of the last one did.
- `jolt` is handed out by itself, so it must not use `this`.

## rig.ts

The gun on screen: where it is held and everything that moves it. Nothing in here decides anything, it only follows.

It hangs in the scene in front of the camera, so the lamps of the room light it. How it is drawn is in `screen.ts`, what hangs on a model in `assemble.ts`, and how it lags behind the body in `sway.ts`.

- `LOOK`: a look at the gun: how it is turned for it, on top of how it is held, and for how long.
- `SHOULDERS`: where the arms come from, seen from the eye. Nobody sees a shoulder, but it says from where a forearm comes into the picture: from below and never across it. The left one is well ahead of a real one, or a hand that far out on a long gun would pull it straight. `work`: in a reload, where a hand goes to the pocket and back, and for a gun without `Hold.out`, it is further behind, so that a sleeve never ends in the picture, as in `arms/elbow.ts`.
- `ELBOWS`: how far an elbow points out to its side for every metre that it points down: close to the body while a gun is held, and where the reloads were made for in one.
- `LEFT` and `RIGHT`: the elbows of the shooter, from the eye.
- `FOLLOW`: the first shot throws the gun hardest. The ones that follow it within `APART` seconds find it still in the shoulder and have this share of the whole kick. `PULLED`: a wall close ahead pulls gun and hands in, and this much of the kick is left there, or the gun would come through the eye.
- `SINK`: the way down and up in a swap. 1 would be even, more keeps the gun longer in sight. Out of sight the gun is low, and on the way there and back it lies on its side: that is when one sees what it carries there. So most of the way down is at the far end of it.
- `eased`: how far the gun is on its way to the eye, for how far the aim has come. It runs ahead of the aim and slows at the end: the sights are all but there before the aim is full.
- `QUICK`: these parts snap, and so do the moving parts of Gullscare, the magazines of the Tallyman in a reload, and what nobody sees. Everything else is drawn towards where it should be.
- `MATT` and `DULL`: what is left of the streaks of the lamp in `screen.ts`, with fewer flashes, and on a gun that a wall has pulled in all the way.
- `createRig`: `loose` says whether the last shot threw the gun all the way. `ride` is how far a burst has pushed the gun back, `pushed` how much of that is shown, `ridden` the seconds since its last shot. `falls`: until the empty gun falls forward, 0 if it does not. `gaze`: since the hands began to turn the gun for a look at its new ring, below 0 if they do not. `whirl`: how far the gun has turned around the finger.
- `asSeen`: a point of the gun in the space of the camera, where it is seen: the gun has its own field of view, so its own coordinates would miss it.
- `since`: time since this gun fired. Taking out a fresh gun must not work its action for the shot of the previous gun.
- `wide`: how much wider the world is drawn than the gun: the same place in the picture is a smaller angle for the gun.
- `kick`: part of the shot is there at once, so the frame of the click already shows it. Turned to its side for a look, tipped for a reload or on its way around the finger, the gun is in its place again for the shot. With fewer flashes it only comes to its place and stays there: how much movement is too much depends on the room, so a shot moves neither the gun nor the view. Of the flame the small one of `src/fx` has to do. It still counts as a shot, for whoever turns the setting off in a burst. `more` is how much harder an overhauled gun kicks, but not behind the sights: there it fills the picture, and a burst would flash too often. Whoever asks for the muzzle now gets it where the next frame shows it: the springs will have moved on by one frame.
- `show`: all of it is still again before a fast gun fires the next one. `jolt`: a blow through the arms, for a magazine that goes home or a bolt that slams. `admire`: a look at the gun for a moment. Whatever else the hands have to do ends that. `share`: how much of its blow the last shot gives to the head: all, or less if it found the gun still in the shoulder.
- `frame`: `real` is the seconds this picture took, or 0 while time stands still: the player turns as fast in slow motion as ever, and the gun has to keep up. `low` is how far the gun is put away.
  - Taking the knife suspends the reload at the start of insertion. The replacement stays in the pocket while the one hand that could carry it is occupied. The stand-ins have a separate knife hand, and their magazine is already below the frame.
  - A turn around the finger that is called off on its way round takes the shorter way home.
  - Aiming with the cheek on the stock, the eye is right above the wrist, so the hand sinks out of the picture.
  - With fewer flashes bolt and hammer stay where they are. On a pistol the bolt is the whole bright top of the gun, and what is scratched into it flickers even if it moves by 4 mm. Not for a jam, and the bolt of the harpoon gun is where it is for another reason.
  - What comes into sight is there at once. But the left hand was only out of sight, at the round: a shot in the middle of loading sends it back from there. The hinged pair and both rims share one sampled angle: filtering positions after rotation makes them travel on chords through steel. The fallback glove must track the same curve up to release too.
  - What a hand holds is in its place before the hand is moved, so the hand can be there too.
  - In a burst it is held back for as long as the finger stays on it, then let forward again.
  - Close to a wall the arms come in and the muzzle goes up. It goes by where the player looks and not by where the recoil has the view: that jumps onto a thin rail and off it again, and the gun would swing in and out with every shot. With fewer flashes not while a flare lights the room: one that goes off right ahead pushes the player aside, past the post that was in the way, and the gun would swing across the fire into the sights. Its edges flashed more than three times in a second. A gun that a wall holds back leaves the eye again: up there one would look at the back of it, and with a long one into it.
  - The broad flat face of the cleaver reflects the entire fill panel, so the room and the lamps supply most of the highlight on that stroke of steel.
  - `foot` is 0 just after a foot has landed and 1 in the middle of the step: the gun goes down with the foot, a little behind the eye. Coming up to the eye the gun swings in from below instead of sliding along a line.
  - The machete already lies across the wrist. Rolling it like a long gun turns its elbow into view on a wide display when the arm rises.
  - The moving edge is also the collider. The additive stride, the wall tuck and the look lag fade out while it cuts, before fingers and elbows are solved.
- `seen`: where the muzzle or the ejection port is seen, as a point of the world.

## rumble.ts

What the hand feels: the motors of a gamepad, or those of a phone. It only listens to the game and never changes anything in it.

- `Pulse`: shares of the heavy motor, a dull push, and of the light one, a sharp buzz, and for how long.
- `SHOTS`: those of the fast guns end before the next shot, so that a burst is felt as shots and not as a hum. `CUTS`: a blade through the air, in somebody, and through somebody from above. And the engine of the saw, again and again: free, and with a body on the bar. `LAST`: the last round throws harder, and so it does here.
- `LAND`: a landing is felt from the first speed on, 6.4 metres a second, and in full at the second, 14. A jump on the flat comes down with 5.9, so it is not felt. `HURT`: how much of the health a blow takes that is felt in full.
- `PATIENCE`: how long a weak pulse waits for a strong one to end: later it would belong to nothing. `NOES`: how often a device may say no before it is left alone.
- `createRumble`: `noes` is a new object in each run, so an answer that is still on its way goes to the old one.
- `play`: a pad says no later. What was not played is not in the way of the next one, unless that one is playing by then. A phone is on or off, so what is weaker is shorter there.
- `feel`: the browser drops the old pulse for the new one, so a weak one may not come in the middle of a strong one.
- `still`: stops the device that plays, which need not be the one in use by now. If that fails, the pulse ends by itself.
- `init`: the blow that ended the run is still felt to its end, and nothing after it.

## saw.ts

The saw: an engine, a chain that runs, and somebody on the bar. It does not hit, it stays. Whoever the bar has got is held on it (`zombies.pin`) and loses a little ten times a second until it is through, while the tank empties. Its state is on the clock of the simulation. The shaking and the links of the chain are only for the picture.

- `SPARKS`: seconds between two sprays of sparks off a wall. `SHAKE`: how far it shakes in the hands, idling, running and in somebody: metres, and radians for each of them.
- `createSaw`: `who` is who is on the bar, with since when, and when the last tooth was in them. `wait` is seconds until the engine has caught, `tooth` until the next bite, `thrust` seconds into the push forward (below 0 while there is none), `again` until the next.
- `been`: how long the chain has been in this one without a break.
- `bite`: one turn of teeth through whoever is on the bar. The bar holds one where it has got in: not nearer than the engine, not further than its tip. Whoever walks on pushes one along. The chain runs away from the engine on top and comes back below: it pulls down and to the side what it tears off. In the first `SAW.through` seconds on a body a bite takes at most 0.6 of the health that is left. After that it takes all it can, and can kill.
- `step`: releasing and pulling again between teeth must not buy another bite or spray of sparks. Whoever fills the tank of one that has run dry pulls the cord as well.
- `move`: up and ahead when it runs, further when it is in somebody, and with a push all the way out. Held up it lies on its side, for a neck.
- `frame`: at full speed whole links go by in a picture: then it is the band that one sees, and the links only shimmer through it. Idling it creeps now and then, as a worn clutch lets it.

## screen.ts

How a material is drawn on the gun on screen. Two things are bent in the vertex shader: it is drawn in the nearest slice of the depth range, so that no wall can cut into it, and with its own field of view, so that it keeps its shape on a wide screen.

- `GUN_FOV`: degrees, vertical. `SLICE`: the share of the depth range that belongs to the gun. `GUN_DEPTH` in `src/fx/contact.ts` is the same number, and `test/fx/contact.test.ts` reads it out of this file as text. `inFront`: GLSL for the z of what is drawn in it.
- `uniforms`: one set for everything in the hands. `rig.ts` writes them once a frame, all but `gunFill`, which stays 1.
- `SHOTS`: where the light of a shot on the gun begins to count for less, see `softShots`.
- `FILL`: a soft lamp over the left shoulder for the gun on screen alone, in the colour of the light that reaches it. Worn steel only shows what it reflects, and in a dark room that is nothing: without this the gun is a black shape. It never gets darker than a little below what the eye can still read, and in a bright room it adds next to nothing.
  - Right under a lamp it is the other way round: the gun is far nearer to it than the floor that the eye has got used to, and would burn out to a pale shape that flashes with every kick. So above 0.25 each bit of light adds less, and it never gets more than 0.54. With twice as much the belt of the lmg, bright cases with dark gaps, counted as four flashes in the second in which a reload turns the gun.
  - A wall close ahead pulls the gun in, where it fills much of the picture. There the bright streaks of this lamp with dark gaps between them, as on the ribs of the lmg, flash with the smallest shift. So they go down to `DULL` there. In front of a wall the lamp would not reach the gun like that anyway.
  - With fewer flashes they are down at `MATT` everywhere: on a gun that turns with a shot they run along the metal, and next to a bright lamp that was enough to be over the limit.
  - `BLADE_FILM` comes from `gore.ts`. `glint` catches the narrow, bright part of this lamp on the crests of fresh drops. The BRDF still weakens it, and it is gone when the blood is dry (`wetGlint`).
- `NEAR`: the lamp of a shot hangs a hand's breadth off the barrel. By the square of the distance every edge would blaze like a neon tube and stay so until the lamp goes out.
- `softShots`: the light of a shot or a burning flare on the gun, by a logarithm. In a dark corner it would hit a gun that rattles in its own burst with full force, and that flashes. It keeps its shades, where a ceiling would leave flat patches. Those lights are the point lights, and three.js adds them up first: at this place nothing else is in the sum yet, so the lamps of the room and the moon stay as they are. The world may have put its own loop over the lights in place of the chunk already, and it has the same order.
- `onScreen`: bends a material for the gun on screen and keeps what another part put into it, the bounce light above all. `fine` is the grain of paint and metal, see `grain.ts`.

## shot.ts

Where a shot goes and what it does there: the wall, the bodies in front of it, falloff and going through.

- `FAR`: farther than anything in the cannery.
- `falloff`: full damage out to `range`, then in a straight line down to `far` at twice that.
- `FULL` and `GRAZE`: how hard a shell throws a body: all of its push once `FULL` of the pellets are in there, and `GRAZE` of it for next to none. From far away it makes one stagger, from close by it takes one off its feet.
- `createRing`: vectors for events, handed out in a ring. A listener that wants to keep one copies it.
- `Pellet`: the contacts are kept, including coincident pellets. Only visual marks are deduplicated.
- `impact`: what every weapon says when it meets a wall. The cleaver says it with vectors of its own.
- `bend`: turns `dir` by up to `cone` radians: `r` 0 to 1 from the middle out, `turn` 0 to 1 round it.
- `along`: a ray lends its contact. It is copied into the slot of this pellet before the next ray is asked for, with the contact fields of the body as well as both vectors.
- `fire`: what one body takes from all pellets of a shot is added up and given to it once, at the part that took the most, so that a shell full of pellets is one hit in the scrip and one blow to the body. One pellet alone lands anywhere in the cone. Several fill it evenly: one in the middle, a third of the rest round that, and the others along the edge.

## smear.ts

What the eye keeps of a blade that has just gone by: it crosses the picture in five frames, and without this one sees it here and there and never on its way. A thin sheet between where it is and where it was, by the same curve that the hits come from, so it stands still with the blade when a hit stops the world.

- `LONG`: seconds of the way that are seen. `ALONG`: places along the blade (metres from the hand) with how much of it is there.
- `COLOR`: steel in the light of the room. `MOST`: how much of it lies over the picture. Not bright: in a dark hall it would count as a flash.
- `draw`: `way` puts the nine numbers of `strokes.ts` for a moment into `out`. `now` are the nine numbers of this moment and `facing` its turn. `wide` is that of the rig.
- `createSmear`: `depth` is GLSL for the z of what is in the hand, see `onScreen`. The mesh belongs into the root of the blade.

## smoke.ts

The smoke that stands over a hot muzzle after the shots: a thin curl that rises, thicker the longer the burst was. But for the faint `LEAST` of `mist.ts` it shines by nothing but the light of the room, so it may be as large as it likes without ever being a flash.

- `RATE`: how many points of the curl are let go in a second. `HANG`: how long each hangs in the air. `COOL`: how fast the heat goes: after a second `exp(-COOL)` of it is left. `COLD`: the least that still smokes. `THICK`: the smoke of one muzzle never gets thicker than this. `AIMED`: with the eye behind the sights it may not cover what is aimed at.
- `picture`: two threads that wind round each other, in a thin veil.
- `createSmoke`: `ring` is a ring of points, the newest at `head`: x y z, age in seconds, how thick it was let go, and a number of its own to drift by. The mesh may be seen from either side.
- `shot`: `by` is how much it heats the barrel, 0 to 1. `cool`: another gun, with a cold barrel. What is in the air stays there.
- `frame`: `muzzle` is where it is seen, null when there is none in sight. A point leaves with a little speed, is caught by the air and curls the more the older it gets. The newest one stays at the muzzle until the next is let go, or the curl would hang in the air beside it. What is gone, or was never let go, waits at the end of the curl, which fades out there, or a thread would run from it across the room. Whoever turns fast tears the curl off instead of dragging it across the picture.

## strokes.ts

The way of the machete through a blow. Each mark says where the hand is before the eye, which way the blade points and where the elbow is from there: that is what one sees and can write down, where three angles would say nothing. The edge looks away from the elbow, as it does in every hand that holds one, and so it leads. All of it goes through the marks without a stop.

- `Mark`: seconds, the middle of the palm, the way of the blade, the way to the elbow. Metres from the eye, x to the right, y up, -z ahead.
- `ACROSS`: from the right shoulder down across to the left hip, and out of the picture. The first mark is wherever the hand is when it begins. The elbow drops as the fist crosses the centre: a level elbow exposes the open sleeve on ultrawide screens between ticks, just after the edge goes through the target.
- `BACK`: back up again, from the left hip out to the right: the elbow stays low before the body, the back of the hand leads and the tip comes after it. Were the tip ahead, the forearm would lie across the picture.
- `DOWN`: straight down, with both shoulders behind it, and out of the picture below.
- `along`: one number of the way, by `curve.ts`. `follow`: nine numbers of a mark without its time, at `t` seconds. In both `first` stands for the first mark.
- `simple`: the blow of somebody who wants fewer flashes: how far down across it is, `t` seconds into it. With side 1 it goes over, with -1 back, from wherever the last one left it, and home when no other follows. It never turns round in a blow. Two and a half times a second whatever passes a spot is a flash there, and the real blow passes one three times: as it is drawn back, as it cuts and as it comes home.
- `facing`: the turn of a blade that lies along -z with its edge down and its back to the elbow.
- `bearing`: how far to the right of the middle of the picture a point of the blade is seen, `far` metres before the hand, in radians. `wide`: how much wider the world is drawn than what is in the hands.

## sway.ts

The gun lags behind the turn of the view and swings past it a little (`yaw`, `pitch`). In the air it comes up as the body drops away, and the landing drives it down, the harder the longer the fall (`fall`). `along` and `aside` are what trails behind the body when it starts, stops or steps aside. `falling` is the speed of a fall that has not landed yet. `heavy` is how much a long gun adds to `along` and `aside`.

`step`: `real` is the seconds this picture took, and it takes what the body has turned and gained since the last one. `rest` leaves `along` and `aside` as they are, as it always was.

## table.ts

The numbers of every weapon. `stats` is what the rest of the game sees, `feel` is how it behaves in the hand.

- `Reload`: a magazine: `out`, `in` (the rounds move here and nowhere else), then an optional `rack`, whose duration is added to `end`. Or one at a time: `each` repeats and moves one round (Gullscare sometimes both shells at once), and a shot stops it after any of them.
- `Flight`: a round that takes time to get there: metres per second, and how fast it drops.
- `Feel`:
  - `aim`, `raise`, `lower`: seconds to bring the sights up, to raise the gun and to put it away. `wake`: seconds that the sights wait after a sprint. The shot waits for nothing.
  - `pattern`: the kick, shot by shot, as shares of `stats.recoil`. After the last one it goes round from `loop`. Learnable on purpose. `settle`: the aim hangs for `hold` seconds after a shot and then falls by `rate`: high and it snaps, low and it sinks. `calm`: seconds without a shot after which the pattern starts again.
  - `bloom`, `bloomMax`, `bloomBack`: cone added by one shot, the most it can add, and how fast it goes away in a second.
  - `push`: metres per second given to what is hit. `far`: the share of the damage left at and after twice the range. `through`: the share left after each body it goes through.
  - `punch` and `tilt`: how much closer the picture jumps, as a share, and how far it tilts, now to one side and now to the other. `bite`: a body that is hit gives some of that back: the same share, and seconds that the picture holds. `kill` is for the shot that ends it.
  - `heat`: how much one shot heats the barrel, 0 to 1. That is what smokes afterwards. `cycle`: the lever is worked this long after a shot.
  - `jam`: of a gun that feeds itself: one shot in `odds` leaves its bolt caught half open. `clear` is the rack until the bolt has run home, `back` until the hand is on the grip again. Without it a hand feeds the gun, and it never jams.
- `TRUST`: so many shots of a run come before the first magazine that may jam: nobody should meet that before they know the gun.
- `GUNS`:
  - `sidearm`: what the night watchman hands over with the keys. Quick and honest, a head shot kills on the first tide. Its pattern rises twice as much and then recovers quickly enough to reacquire the head at 400 rounds a minute.
  - `pump`: meant for the gulls on the drying racks. The old rack key stays the same. Left barrel, then right.
  - `carbine`: straight and calm. It rewards a finger that keeps time.
  - `smg`: small rounds, very many. It climbs for six shots, then walks to the right and back.
  - `lever`: one round, one body, or two in a row. Everything about it is slow except what it does.
  - `lmg`: off the harbour defence boat. Heavy to lift and to turn. It throws up for four shots, then sits down and hums.
  - `harpoon`: for seals, once. A bolt as long as an arm that goes through whoever stands in line and nails the last one down.
  - `flare`: says that somebody is still alive in here, and a very good way to clear a doorway. Its sights bring nothing closer: the reload takes them down while the room is still red, and every pit in the rust of the boiler would jump across its neighbour, there and back. Measured next to the boiler at 768 x 480, a zoom of 1.15 that goes down for the reload and up again was half of what flashed red.
- `KNIFE`: all lengths go along the floor, from the eye to the middle of a body, and all angles from the middle of the view. The arm is out after `hit` seconds and cuts what stands within `reach`, as far as the blade is seen to go, and for `late` seconds more what walks into it. A body further off is met by a lunge that ends at `keep`: from `find` away if it is within `cone`, from `beside` out to the edge of `wide`. `high` is how far above or below the view a body may be. A hit holds the blade in the body for `stick` seconds and the world for `stop`.
- `needsRack`: the Tallyman needs the slide stroke even on a partial reload. The actual starting ammo is kept apart from that.
- `reloadTime`: the whole reload, including the return to the firing grip.

## tool.ts

What the cleaver, the machete and the saw have in common: they are in a slot like a gun, but no trigger of `action.ts` works them.

- `Ask`: `aim` is the sights of a gun: here the blade is held up, for the other way to strike. `hard` is the key of the knife, whose work these do themselves. `ready`: both hands are at it, and it is up.
- `Tool`: `build` is for whatever has to be built out of the file before it gets materials of its own, `dress` for what goes over these. `move` stands in place of a reload: where the hands are, and the tool. `frame` runs before the picture, and `now` is the clock of the simulation there. `clearBlood` and `move` are handed out by themselves, so they must not use `this`.

## twinload.ts

Gullscare. Each rim is placed from the same hinge as the bores, also while it opens and closes. There are no independent springs on the cartridges.

- `toss`: the hand uncurls through the flick. The palm follows through while the shells are already in flight, then turns back down for another pickup or the fore-end. Thumb and middle finger already carry the single, and the index curls down onto it in view. With two, it is the ring finger that joins in. Two curves meet at the release, and they share the first follow-through mark as well, so that the interpolation gives both the same velocity at the fingertips.
- `flight`: the shell lines up before the nose reaches the lip. The last stretch is strictly along the bore and slows to a stop with the brass flush.
- `place`: both moving instances and the hand reference share the origin of the shell in the GLB.
- `breakOpen`: the hand comes up around the stock before it sweeps the lever across. The left arm switches to the knife at once, so nothing can remain pinched in empty space, and shells that are already airborne travel on their own. The lower shell sits back and fans out from the middle finger: it squares with the bore in flight, then trails into its seat. The rigid emergency glove takes its palm all the way round the hinge. The breech is drawn in beneath the eye, then lifted back through the closing stroke, with the two rims clear of the top of the receiver. On a narrow screen the open gun is held farther out and a little to the right: both grips follow this pose, and the camera and the shell paths are left alone.

## unpack.ts

- `unpack`: a packed picture as the graphics card takes it, no larger than `size` on its longer side. `full` is how large it is in the file.

## Tests

- `handled.ts`: a gun in the hands of the real game, with the real arms. `play` gives it, 120 steps in, and `step` goes on: with 0 ticks nothing is drawn. `reload` goes through all of a reload frame by frame, and a little of what comes after. No two reloads are the same, so some tests look at more than one. `LOWERED`: guns without a reload of their own for the arms. They go down out of the picture for it, with every setting. `WAYS`: every reload there is, from empty and not, as the gun was bought and overhauled. One that holds a single round is loaded from empty only, and what cuts has nothing to load. The `LOWERED` ones only as bought. `pause`: the tests with these models are long and never wait for anything. Without it after each of them vitest cannot reach its worker for a minute and gives up on it.
- `armed.ts`: the same with the stand-ins of `blocks.ts`. `rail` is how high a handrail of 4 cm stands across the way, half a metre from the eye.
- `picture.ts`: `seen` says whether any point of the skin of the two hands is above the lower edge of the picture. It does not go by the joints: a fingertip lies outside of its joint. `shows` is the same for the gun, for every point that is drawn of it. What is behind the eye is in no picture. `rim` is the open end of the sleeve, the row furthest from the hand.
- `surface.ts`: `FINGER` are the two outer joints of every finger. What is left of a hand is in thick leather and may give way twice as far.
  - `metal`: how far a place is outside of a thing, below 0 inside. The faces of the thing are in its own space, in boxes of 8 mm, and it looks ring by ring until no nearer face can come. On an edge two faces are as near: the one that looks at the place more squarely says which side it is on. `within` says whether more than half of what a place can see around it is this thing, all of it inside and none outside. That holds for a shell too that is open somewhere, where the nearest face may show its back to a place outside. With no face within 24 mm all of its box, 14 mm across, is on the same side, and one look into the distance does for every place in there. It is exact for the first place. For another one it is less by the way between the two, but never less than those 24 mm, so no place counts as further from a face than it is.
  - `grains`: points on all the faces of a thing in its own space, one in every 4 mm.
  - `skin`: the skin of a hand, every third point of it or as many as asked for, without the sleeve and the wrist. `lay`: where the skin is in this frame and which way it looks. `sunk`: how deep a place is in a hand, by the piece of skin that is nearest to it, and in which joint. It is 0 outside, and where the nearest skin only looks past it. The boxes of 16 mm let a place find the skin near it. No part of a hand is thicker than two of them.
- `overlap.ts`, `overlaps`: three questions in every third frame, the body of the gun included. How deep is the skin in the metal: 3 mm for the two outer joints of a finger, 6 mm for the rest. How deep is the metal in a hand: it finds a thin rod that lies in a palm and touches no skin, which the first question never can. And how deep is one hand in the other. Those two may be 6 mm in a finger that is 16 mm thick, and 8.5 mm in the rest. When the firing hand threads back through the long guard of the Netmender a touch can last just one tick, so each one is checked on the way out and back. What happens below the picture is seen by nobody.
- `files.ts`: the real models from `public/weapons/` in a test: shapes, places and joints. There are no pictures, because nothing in a test looks at them. `gltf` gives what `ctx.assets.gltf` gives, without a browser. The guns from `tools/weapons/models/` come packed, the others plain. `every` is the same but with every old hand and not only the one with the knife: from `tools/weapons/hands.glb`, which is not shipped. `skinned` keeps the skins of a file and drops its pictures, because nothing here could unpack them.
- `action.test.ts`: `lot` is which round of a magazine jams the gun, from 0, none as it is. The long run is checked with one comparison instead of `expect()`: 90,000 steps with four calls each take longer than a test may.
- `ammo.test.ts`: one cartridge is about a centimetre thick, and a belt of six lies over the edge of its box. The magazine of the Tallyman has holes at its side that show the next two as well.
- `balance.test.ts`: the health of the drowned is from `docs/DESIGN.md`. The time to kill counts from the first shot to the one that kills, all in the chest and close by. The damage a second is over a whole magazine and its reload.
- `blades.test.ts`: the machete cuts whom it passes when it passes them, and the saw holds on to whoever is on its bar for as long as it has fuel. The flat of the blade is measured a hand's breadth above the middle: 0 is only an edge. The time of the blow is not rounded to the step, because there the view is not pushed by a hit.
- `boarding.test.ts`: checks both sides of the exchange, including the first draw on an ultrawide. All strikes and recoveries have the same hand-to-handle transform, and the wrist never interpolates across from a magazine, a knife or a pump. With a level plank the top edge is at eye height: even the shortest finger reaches over it, next to the ring finger, and curls behind it. Weapons run before rules, so releasing Use and pressing another action can happen in the same input sample, which is cleared before the next tick.
- `boards.test.ts`: the light guns for the boards and the crane, from the real files. `tools/weapons/boards.ts` makes them. `bare` is what hangs there when there is no light one, as `add` in `src/weapons/index.ts` does it. A board costs one additional mesh, without its maps.
- `breath.test.ts`: the streak is seen from one side of its line. Aimed, the eye sits all but on that line, and the gun hides it. With nothing in the way the spear is given up after four seconds, while the mist behind it still hangs.
- `contact.test.ts`: a joint can be very close to the right place while the pad hangs clear, so the drawn skin is measured. The broad steel face is left out: a finger that lies flat on the blade can otherwise pass the distance check without closing around the handle. In the local coordinates of the Netmender the test looks across the grip at the far side of the twine, clear of the narrow steel guard and above the foot ring. The machete is held one-handed.
- `cycle.test.ts`: the shipped gun in the player's hands. The part is sampled in the frame of its parent, so that the wrist and the camera can move freely. One of each throw is replayed from a known run seed.
- `drills.test.ts`: the Tallyman in the new arms when it has jammed: one way to the bolt and one way back. From the hand at the slide until it lets go, the gun stays where it is. An empty magazine falls when the new hand lets go of it, and that is later than it fell out by itself. The fallback hand still twirls the gun. Lowered, nothing of the gun looks up from below either.
- `drills/distress.test.ts`: from the moment the barrel is empty until the hand has the next shell, the shell is in the picture only with a hand at it.
- `drills/foghorn.test.ts`: `told` is how far each part moves, in mm and degrees: in all, and while a point of it or of the skin of an arm is above the lower edge of the picture. That is stricter than being in the picture: what has gone out over another edge still counts as seen. One test follows the box from the old one out to the new one in.
- `drills/longshoreman.test.ts`: emptied, it opens. While a round is in the hand it is shut, and after the last one it goes all the way.
- `drills/tallyman.test.ts`: a fresh reload should still be held the whole way. Each joint is measured in the space of its parent, so moving the wrist cannot stand in for finger motion, and fractions of the range of each joint are compared: the knuckle closes first on approach and opens first on release. The skinned glove is measured in the space of the part: a fingertip pinch can pass a distance check even with daylight between the knuckles and the slide.
- `edge.test.ts`: compares the bevel triangles in the shipped file with a contact in the world, through two different lenses. It does not use the curve of the trace itself.
- `eject.test.ts`: the packed storage of the normals is matched by hand, because the geometry-only loader leaves it out. The eight creases on the 40-sided rim can miss their peak by 0.09 mm.
- `fingers.test.ts`: a tip lies 8 to 10 mm deep in its finger, so around 10 mm it touches. The bolts are drawn with two fingers, and a hand on the foot of a magazine has the grip between. A flat hand on something round has it in the middle. The empty places stand for something, and the thumb that pushes the flare in has its fingers around the barrel. Without the finger on the trigger, that one alone is a little ahead of it. The new magazine comes from the belt in the first third of `in`, and by then the hand has it.
- `flight.test.ts`: the flare, once lit, may only get darker, or a little brighter where it bursts, once. That part stands in `index.test.ts`.
- `gore.test.ts`: light, grain and rain have already dressed the weapon before the blade is given its film.
- `grain.test.ts`: from the last row or column to the first it changes as much as between any two others.
- `grips.test.ts`: the mean over all sides of a fingertip: one that lies on something has 5 to 8 mm. The Longshoreman is held by its lever, and that begins further ahead. An interrupted reload fires with the left hand still reaching for a magazine or carrying a shell. With Quick Hands it aims as soon as the bolt is home, or fires after one shell.
- `gullscare.test.ts`: parallel rays test the opening all the way through. A second ring must meet the muzzle itself, even when it is viewed perfectly end on. The rounds are followed from closed to open with one already seated, then along the actual insertion path from just outside the barrels to the rebate, and through the carry, the free flight and both sides of the change from loose to seated.
- `hand.test.ts`: what the hand told the gun is not forgotten: a reload that was broken off goes on, and a press that came too early counts. The magazines start with one round left, or none in the two that hold a single one. Each time the lit side of a gun goes up and down across a dark wall is a flash, and two shots fall in a second.
- `hands-file.test.ts`: what `tools/weapons/hands/README.md` promises to those who move the arms.
- `index.test.ts`: the zoom of 1.15 going down for the reload and up again was half of what flashed red, measured with `tools/flashes.ts` next to the boiler at 768 x 480. A reload that is broken off a moment after it began has its magazine still in. The blade of the knife reaches 0.8 m, so 1.1 m of arm and blade would cut the air. What the shots before the loop throw up together is counted with 0.8 of it behind the sights, and the view sinks a little in between, by a sixth in this time.
- `jam.test.ts`: measured with 12,000 shots of each gun and three seeds: one jam in 207. The last round of a magazine cannot jam, so it is not quite one in 200. A click in a jam does not shoot, it goes to the bolt, and the reload takes over from there. The bolt test follows the original rigid hand poses, now kept in the workshop file. In the long count an empty magazine is filled up by hand: that is a new one as well, and takes no time. The hand goes with the bolt from a tenth of a second after it has got there.
- `knife.test.ts`: the point of the knife is taken as the picture shows it, because the gun is drawn with its own field of view. The sleeve is measured along the middle of the one in `public/weapons/hands.glb`, which is what a player sees. It is a hand's breadth wide.
- `models.test.ts`: every part and mark that the code moves or looks for, the maps, and the budget, see `docs/GUNS.md`. The guns from the workshop in `tools/weapons/models/` have maps of 2048 and a budget of their own. The packed sizes follow the production packer in `vite.config.ts`, including its 10% threshold.
- `moves.test.ts`: nothing on a gun may move by itself while a hand is meant to do it.
  - Between two stages of a reload what a hand holds is part of where it is: each grip counts as 30 cm to a side of its own.
  - In a 240th of a second 3 cm are 7 metres a second, and more than any hand here does. The way to a thing is 42 cm at most (`fingers.test.ts`), so 0.08 of it are about those 3 cm. Four turns a second are allowed, and a whole turn is none.
  - How far below and left of the gate a hand has to be to be out of sight was measured on screens from 4:3 to 32:9 with every second corner of both.
  - In front of a wall loading is the same: there the hand has to get somewhere. All of a round is in before it is put away: it lies still at the end of its way for a while, whatever the thumb does. Gullscare starts fanned, straightens in flight and then takes up the fore-aft stagger.
  - Everything before the last stage of an overhauled reload is as on any other gun, but for the smaller flick before the big one.
- `overhaul.test.ts`: half a second after a look the gun is where it would have been without it. No two reloads tip it equally far: a tenth of 0.62 more or less. One shell in Gullscare fires the right barrel, so the same bore is compared both times. Some of the reloads are in the stage before the last, where the gun cannot fire yet.
- `pictures.test.ts`: the files are the real ones, the card and the unpacking are stand-ins that count. The size of a picture is near the start of its WebP. A gun that the new arms do not hold yet has the gloves and sleeves of `hands.glb`, whole: 24 MB more. A bought gun is whole within the time that the swap takes, and the Gullscare that went for it is small. When the card refuses for longer than it is tried, the old maps stay, and the next size that is wanted comes.
- `reach.test.ts`: the arms on the guns they hold, in the real game: what a hand carries does not slip, and nothing jumps. A frame at 24 Hz can catch the slash halfway between two fixed steps, so the full arc is sampled more finely, with the return stroke and the projection of the weapon. Split, paired and top-up grips are played even when the draw skips the hand disappearing into the pocket between two throws. In the test of the curve it goes from rest to rest: a mark with nothing but a time is the place where the gun is anyway. Between two keys that say the same the hand and its thing are one.
- `recoil.test.ts`: the numbers of a hold say how far the shoulder really goes. The Tallyman gives a decisive 5 to 6 cm of compression with about 15 to 18 degrees of wrist travel, and by the next legal shot the wrists have taken most of the kick.
- `rig.test.ts`: how a shot moves the gun, frame by frame: how far back it is, and how high its muzzle stands in the picture, in percent of its height. It does not go on without end: the gun does not wander out of the picture or into the eye. All the guns hang there and only one is to be seen. `poses` is where gun, its parts and the view are, step by step, with somebody at the trigger or not, after the hand has turned the new ring to the light. The invisible flash marker of Gullscare selects a bore, and nothing on the gun travels with it. Right in front of a wall the flare hurts whoever fires it. The rail stands just above the middle of the view: 1.65 m is the height of the eye, and the first shot lifts the view by half a degree to three.
- `rumble.test.ts`: what a gamepad and a phone are told to do. How it feels in a hand no test can say.
- `shot.test.ts`: no third of the ring of pellets is empty. The next ray may reuse the same record and vectors.
- `size.test.ts`: how large the guns stand in the picture, and that one sees the side that was decorated: when one runs, and on the way up in a swap. The place of a gun is in half heights from the middle, the way the gun is drawn.
- `twinload.test.ts`: the moving finger wraps down onto the shell. Its travel is measured relative to the palm, so that swinging a frozen hand cannot pass. The back of the glove is towards the eye and the thumb supports the hulls.

## Tools

All of them start from the root of the repository. The Python scripts are in [weapons-models.md](weapons-models.md).

- `boards.ts`: the light guns for the boards and the crane: `node tools/weapons/boards.ts [--budget 3900]`. Run it again when a gun in `public/weapons/` has changed. Each finished gun becomes one mesh of at most 4,000 triangles, in its own axes and metres, with its own UVs: `src/weapons/models.ts` gives it the maps of the whole gun. Its points are points of the whole gun, and what slips on the maps counts when they are chosen. Not in it is what the game takes off a gun that hangs, and what nobody sees from outside, such as the inside of a barrel or a magazine in its well.
  - Left out are the round that a hand brings, as in `add` in `src/weapons/index.ts`, but not in the flare gun, where it lies in the barrel and stays. And the one link of the saw that all others are copies of: it lies where the first palm is, see `chain.ts`.
  - Visibility: the gun is drawn from many sides, evenly over a sphere, and each picture says who is in front. What lies next to a visible triangle stays as well: a bevel can be narrower than a pixel and must not leave a slit.
  - Cost: by surface alone a front sight costs next to nothing and would go first. So how far something moves counts as well, as if that much of the gun moved. A part that lies closer above another one than a limit keeps its shape as much better: half a millimetre is nothing on a butt, but an emblem sinks into it. That height is the one that a quarter of its places keep below, for its rim has nothing under it.
  - Simplifying draws one end of an edge after the other to the other end, always where the shape changes least (Garland and Heckbert), until the budget of triangles is left. An edge may be a seam of the maps: these guns are made of many small parts, and nearly every edge of them is one. So the UVs belong to the triangles. One that gets a corner in its own piece of the map takes the UV from there, and one at a seam goes on as it was, a little over the rim of its piece, which costs. Nothing lies outside the sheet. An open rim, where what nobody sees has been taken away, stays where it is, and what lay beside it may not touch the other end. Two triangles that lie back to back are a leaf without thickness: nothing is left of that part.
  - Normals: a point that lay in the middle of a rounded edge now belongs to large flat sides as well, and with its old normal they would shine like the edge. So each triangle asks at fifteen places what normal the whole gun has there, and its three corners get those that come closest to all of them: least squares, held a little by the mean, so that a sliver does not swing. Corners of one point that nearly agree are one, the large sides first, so the light runs over the edge between them. The whole gun is kept as points about a millimetre apart, in boxes of three.
- `film.ts`: a reload as a strip of pictures, twelve moments a weapon: `node tools/weapons/film.ts <out folder> [--moments=24] [weapon ...]`. The gun is empty, so that every stage is in it. `dev/player.html`, 960 x 600.
- `glb.ts`: writes a GLB whose points and triangles are packed with meshopt, for `boards.ts` and `models/pack.ts`. `addShape` adds the four rows of one mesh, `addBytes` a picture. The bounds are those of the numbers as they come out again: a mantissa of 24 bits and its power of two. Triangles take 16 bits for each corner as long as that is enough.
- `knife-hand.ts`: takes the hand that holds the knife out of `tools/weapons/hands.glb`, with its pictures, and writes `public/weapons/hands.glb`. Nothing in it is packed or rounded anew: every byte is the one of the large file. The other 18 hands are not shipped, since the arms of `arms.glb` hold the guns. Run it after `build.py` has made the hands.
- `latency.ts`: how long from a real click to the frame with the flash, in `dev/player.html` with the clock running. Without a graphics card a frame is slow, so the picture is small. What counts is the second number: frames drawn after the click without the flash.
- `look.ts`: pictures of a weapon in the hand from `dev/player.html`, at 1440 x 900: `node tools/weapons/look.ts <out folder> [weapon ...]`. Each one at the hip, aimed, on the frame of a shot, in the middle of a reload, sprinting and with the knife out. Three at a time: drawing without a graphics card keeps a core busy.
- `all.sh`: builds every weapon file, one lane for each processor: `tools/weapons/all.sh [path to a Python that has bpy]`.
- `models/look.ts`: pictures of a gun file on the bench of `dev/guns.html`, all sides and from close by: `node tools/weapons/models/look.ts <gun.glb> <out folder> [name of a view ...]`. It puts a copy of the file in `public/local/`, which git does not see, and removes it at the end.
- `models/pack.ts`: the last step of `shop.py`: `node pack.ts <folder with gun.json, mesh.bin and the pictures> <out.glb>`. Points and triangles go through meshopt, which the game reads (`src/core/assets.ts`). Places keep to a hundredth of a millimetre. No node is scaled, so that whatever hangs on a part stays in metres. `barrel/shell` hangs on `barrel` and goes along with it.
- `models/python.sh`: for a machine in the cloud. It makes a Python with what the workshop needs, once, and then runs the lines it is given one after the other: `bash tools/weapons/models/python.sh 'python -B ...'`. Blender's kernel asks for Python 3.13 and no other.
- `models/scan.sh`: the raw files of a Poly Haven model as plain glTF with 2K pictures: `tools/weapons/models/scan.sh <name> <folder>`. Also for a machine in the cloud, and never into `public/`.
- `player-page.ts`: opens `dev/player.html` for `latency.ts` and `touch.ts`, on a port of their own each, and closes browser and server when the work is done or has failed.
- `play.ts`: weapons in the real game, against the drowned: `node tools/weapons/play.ts <out folder> [weapon ...]`. It plays seed 7 until somebody comes close, then takes each gun: at the hip, aimed, on the frame of a shot, and reloading. Nobody bites while the picture is taken.
- `strip.ts`: how a shot feels, frame by frame: `node tools/weapons/strip.ts <out folder> [--no-pictures] [--high] [weapon ...]`. Every gun in the real game, at the hip and aimed: one picture each 16 ms from the click to the end of the recovery, and a table. It runs the loop of the game itself, hit stop and all.
  - `first`: how much of the whole kick the frame of the click shows (gun up, gun back, view up).
  - `peak`: degrees the gun turns up, millimetres it comes back, degrees the view goes up.
  - `rest`: milliseconds until gun and view stay within a tenth of the peak. `swing`: how far it falls past its place, in percent of the peak.
  - `hidden`: how much of the target the gun covers: at rest, at most, and when the next shot could go. Every triangle of the gun on screen counts, seen with its own field of view, against the points of the target.
  - `burst`: the same just before each of eight shots as fast as the gun can, for someone who pulls the climb down, and how far the sights are off by then.
- `touch.ts`: do the hands touch what they move? `node tools/weapons/touch.ts [--all] [weapon ...]`, in `dev/player.html`, without pictures. It steps through a whole reload from empty. Whenever a part that a hand carries is on its way, the gap between the two is measured: the smallest distance from a point of a hand to a point of the part, in millimetres, with l or r for the hand, or p for the pinch. A row shows fourteen moments of each part as step:gap, or every one with `--all`. The last row says how long nothing in the picture moves: no point of the gun or of a hand by more than 2 pixels a frame at 1440 x 900. An empty case or flare that flies out by itself has no hand near it, and that is right.
  - It only knows the hands that hang on a gun as `left`, `right` and `pinch`. The guns that the arms of `reach.ts` hold have none of these, so for them every gap reads `3000undefined`.
