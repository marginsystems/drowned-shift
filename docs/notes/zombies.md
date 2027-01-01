# Notes on the drowned

What the code of `src/zombies` cannot say by itself: reasons, units, measured numbers and traps. Look up the file, then the function or the field.

## Rules that hold for the whole folder

- Units are metres, seconds and radians.
- The simulation runs in Node. It knows no drawing, no clock and no `Math.random`. It takes its dice from `ctx.random()` and its time from `ctx.now`, so a run can be replayed.
- Whatever is only seen (faces, swings, drops, wounds, the hands on a plank) takes no number from those dice. `luck()` in `scare.ts` gives each body its own fixed numbers instead.
- A step or a frame should leave as little garbage as it can: results come back in arrays and objects of the module, which the next call overwrites.
- Body axes: +X is the left of the body, +Y is up, +Z is ahead. In a pose, x ahead is a bow, +y turns to its left, +z leans to its right.
- In the bind pose the world rotation of every bone is the identity. A clip stores how far each bone is turned against its parent.

## angles of arms and legs: `elbow.ts`

- An elbow is a hinge. What brings a hand to its goal says where the arm goes, but not how its bones lie about their own length. Left alone the sleeve is wrung, and where the goal is right behind the hand the bones spin by half a turn in one step. Nothing in this file moves a joint.
- `AXIS`: the axis of the left elbow, in the axes of the upper arm and of the forearm, as all clips have it. On the right side y and z point the other way.
- `ELBOW`: `free` is how far each bone may turn about itself from where the axis would have it. `bent` is the sine of the bend from which that counts, and from which it counts in full: a straight arm bends about nothing. `most` is how far a bone turns about itself in one step.
- `LEG_AXIS`: the knee is a hinge too. In all clips it bends about what goes straight across thigh and shin. `LEG.toes`: a straight leg has no such axis and lies as its toes do. This is how far they may point beside its front.
- `Joint`: `near` and `calm` are the cosines of `free` and `most`.
- `Hinges.step`: `fresh` means the body was just put there, so there is no earlier step to go on from. `mark` only looks how both limbs lie. `limb` takes the shoulder, elbow and wrist as three points in a row from number `i` on.

## `clasp.ts`: hands on a plank

- The stations say where on the wood the hands lie and how it is turned (`grip()` in the contract). Here the arms go there: the wrist behind the plank, the palm on its edge, the fingers round it. Where the arms are too short the body comes nearer.
- All of that is in the pose alone. Where the body stands, how long it pulls and when the plank goes do not depend on it.
- `Clasp`: index 0 is the left hand, 1 the right one. `on` is how far the hand is there, `off` whether it lets go, `at` and `turn` where the wood is and how it is turned, `tilt` and `slant` how the hand lies about the edge and along it. `ahead` and `up` are metres the body moves, `bow` and `shrug` radians of back and shoulders. `since` is the time since it held anything: from one plank to the next nothing goes back. `was` is where the hands were a step ago, seen from where the body stands, if `knows` is set.
- `follow`: a hand that nobody speaks of any more lets go where it was, and goes all the way back before it takes the next plank.
- `lean`: runs before the arms do anything. The feet stay, and the face goes on looking where it looked.
- `LIES`: how the hand lies for a tilt from -80 to 40 degrees in steps of 20: how far the fingers bend, and where the knuckles are over the edge and in front of the middle of the wood.
- `clasp`: (ix, iz) is the way in through the window. The hand leans towards the shoulder as far as a wrist lets it. It comes up from behind and below, and the open fingers go over the edge before they close. If the wood is too far for the arm, the shoulder has to come nearer by what is missing. A hand is never in two places: what is left of its way it goes in the next step.

## `crowd.ts`: nobody is inside anybody

- Bodies meet with their trunks as they are drawn, not with the points they stand on: one that leans forward has its chest well ahead of its feet.
- Each step only says how fast each one is pushed. Whoever closes in is braked the more the closer it is, so nothing jumps and nothing trembles. The heavier one gives way less.
- The player comes last. A crowd never shoves a player who stands still, and gives way slowly, with the weight of all who stand there, to one who pushes.
- `step`: the pose is from the last step, and so is the place. The own speed of a body is what it walks plus what its chest does over its feet as it bends or straightens up. One that strikes stands firm, one that climbs in goes its own way, and a fast one is harder to hold.
- A push goes a little to the side as well. So two never lean on each other head on, and a fast one gets past.
- Nobody gets into a wall, neither pushed nor walking. Then the other one has to give way, and whoever comes behind has to stop.
- What a body is pushed with grows and fades. Only the player's own shoulder is there at once.
- `ahead`: how much room there is in front, and how fast that goes on. From it a body holds back in time.
- `meet`: the player is held back by the weight of those who are pushed, and they go where the player goes. A move of 0.4 m or more in one step is a teleport and counts as none. After the move the real position is read back, because there may be a wall.
- `arms`: says only where a hand is to be. How it gets there is a matter of its weight (`heft.ts`). Returns 1 for the left arm, 2 for the right one, 3 for both. One ray a step for each body, at both hands and both feet in turn: between two looks the wall is where it was. An arm gets out of the way at once and comes back slowly, or it would tremble at the edge of a trunk.

## `death.ts`: how a dead one goes down

- The points of the fall are only weight. This file says what still holds them up for a moment: the soles stay where they stand, the hips have a height that only ever sinks, and when they get too far from the feet the hind foot is put down in front of them. That is a stumble. Then the legs give way, each time in another manner.
- `Case`: what there is to know about a death. `going` is metres a second, `last` means nobody else is up.
- `choose`: `dice` is 0 to 1, `before` the two ways before this one. These are the only dice in the file.
- `start`: call it after `begin()` of the fall. Everything is set before the early return for `Way.Weight`, or a body from the pool would go over like the one before it. It goes over on the side away from the shot, on with its own speed and with the shot. One with a foot in the air puts it down first.
- `tread`, `swing`: the sole keeps its length. For a foot behind the body the shorter way from where the toes pointed to flat and ahead is past straight down.
- `aim`: a foot comes down in front of the hips, the further the faster they are, and never through a wall.
- `give`: what tips it over is the way it was leaning already, and a little to the side.
- `carry`: runs once a step, before the links are drawn tight. Nobody dead stays on knees and forehead, and nobody sits: the hips tip over to a side, and the trunk goes on to where it leans.
- `hold`: runs between the rounds that draw the links tight. Of one that goes to its knees or folds only the toes are held.
- `grip`: flesh does not slide and does not roll like a barrel. Runs once a step, near its end, just before `settle`. An arm does not hold the body up like a post, the hand slips away and the elbow folds. Nothing lifts the dead: the links push a folded body apart like a spring, and without the limit it would turn heels over head.
- `settle`: last of all in a step. Without it, limbs that lie on each other push for seconds.
- `apart`: what is still up keeps its distance from the player. With the player right on top of it, it goes backwards.

## `drops.ts`: water that falls off them

- A drop gathers at a finger tip, a chin, a hem, or the end of a rope, of weed or of wet hair. It hangs and grows, lets go with the speed its place had, and falls to the floor.
- `DROPS`: `near` is for how many bodies at most, `within` the distance from the eye in metres, and over the last `fade` of them drops get smaller. `every` is seconds between two drops at one place, `r` the radius in metres, `blur` the share of a picture's time for which the way is drawn and `most` the most seconds of it, `falling` how many drops are in the air at once at most, `g` the pull of the earth in metres a second squared, `fast` the highest speed in metres a second, since no arm throws one faster.
- `GLASS`: a drop is a lens. Its lower edge holds the light from above and its upper one is dark, plus one small point of the lamp. All of it is a share of the light on something that faces up at that place, so no drop is ever brighter than a white thing there.
- Each drop is a flat piece that faces the eye, and its roundness comes from the place on it: smooth from any distance with two triangles. A ball of some hundred tiny triangles would be shaded once for each of them.
- `Place`: the joint it hangs on (from `BONES` on: a swing), the piece of clothing, and corners of the body, three numbers each. With several corners, as round a finger tip, the lowest one as a drop begins is used.
- `APART`: two places on one swing are at least this far apart: a hem is wide, a rope has one end. A beard takes the water of the chin, and a strand with another one on its end has no place of its own.
- A finger that points up lets its water run down the hand, and what lies on the floor has nowhere to let it fall.
- `Drops`: whoever stays among the nearest keeps its line in the arrays. A new owner of a line may have fewer places than the one before, so the line is cleared. The ring of falling drops gives up the oldest one. `which` names a drawn drop: the place it hangs at, or `PLACES * near` and how many had fallen before it. Tests need it.
- `warm`: draws a drop without size for a few pictures, behind the loading screen or after a change of quality, so that the shader is ready before the first drop.
- `frame`: `now` is the time at the last step, `alpha` how far the picture is between the step before and that one. A drop younger than the last step still went along with its place. The matrix is sent for the warm-up point too, or the graphics card would still show the last drop.
- `put`: a drop is drawn as what the eye sees of an egg: as wide as it is thick, and shorter the more one looks along it.

## `face.ts`

- Every body has a jaw that moves, near or far. Lids, brow, nose and lips are the shapes of the close version, in the order of `SHAPES` in `tools/zombies/bodies_list.py`.
- `Doing.pace`: how hard it breathes, 0 standing to 1 at a sprint.
- `say`: a lesser voice does not cut a scream short. `wince`: the face shows a shot even when the body walks on.
- In death it lets go: one last breath, then nothing holds jaw or lids, and one lid stays further open than the other.
- A face is never the same on both sides, and now and then something pulls at it. Lids go down with the eyes and close one after the other.
- Rage, scream and pain share the same lips. More than 1.25 of them together tears the mouth, hence `FEEL.lips`.

## `files.ts`

- `facesOf`: the shapes of a face are in the file as morph targets, and only the corners that move are there, put first by the tool. three.js would mix them for a whole mesh at once, but each of the drowned has its own face, so they go into a texture that the shader reads. The normals are halved in the file, because they can turn by more than 1.
- The morph attributes are removed, or three.js keeps them and draws with its own mixing. The game keeps files it has read, so a geometry can come here twice.

## `fine.ts`: skin and cloth from close by

- Creases, pores, weave and strands are not in the atlas, where a face has one texel a millimetre, but in four pictures that tile (`tools/zombies/detail.py`). The shader finds its place in them by the place on the body in the bind pose, from three sides. So there is no seam, and nothing swims when the body moves.
- `SHEET`: texels each way, the four layers one below the other, and `edge` texels of the other end above and below each.
- `FINE`: all of it up to `near`, nothing from `far` on.
- `slopes`: four bytes a texel come in and the first one is the height. Slopes go out as 0 to 255, where 128 is flat.
- In the shader, slopes are metres up for a metre along, and a tile has its length in metres.

## `head.ts`: a head that comes off

- A cleaver leaves the head intact. Head and jaw go to another instance of the same skin at the moment the body loses them.
- The view folds every missing ancestor into the root joint. So those vertices are tucked inside the neck.
- The pivot of the physics is inside the skull and is no joint of the skin. The same stroke on opposite sides of the head gives opposite spin.
- A vertical sweep of its own lets the head land on a table or roll off it.

## `heap.ts`: the dead lie on each other

- A body that goes down meets those that lie there as round bars from joint to joint. It works one way only: the later one lies on the earlier one, which does not move for it. So nothing pushes to and fro, and a heap comes to rest.
- The table of bars: from, to, how thick, the bone it goes with, and whether it belongs to the trunk or is a leg from the knee down. Such a leg stands on the floor while the legs still carry the body.
- `MOST`: all bars of all slots, so none is ever left out. `BEDS`: on how many others one can lie.
- `settled` remembers where hips and chest of those below are as a body falls asleep. `held` asks whether they are still there. `wake` makes it loose again for a moment, as when it died.
- `gather`: whoever went down before it, alive or dead. A skin can keep a short stump on a bar whose other joint is gone. The hidden joint never supports anything.
- `press`: `first` is the one round in a step in which the speed towards the other goes too, and it drags. The first look takes spheres, a little larger, because bodies move while the links are drawn tight. The next rounds only look at those that are near. One that is not remembered cannot wake the body, so it does not bear it either. A touch of the skins counts as lying on it: almost at rest it sinks too slowly to press in again.
- A landing on a body sounds as if the floor were there.
- `closest`: answers in the array `C`, because it gives back several numbers and nothing may be allocated. It never points downwards: below is the floor.

## `heft.ts`: a hand has weight

- Clips change, a hand reaches for the sill, lets go of a plank or is held out to you. Each of these says where the hand is to be, and from one step to the next that can be somewhere else. The hand follows, but its speed changes only so much in a step. It makes up for the rest softly and the way an arm goes: round the shoulder, not through it.
- `HEFT`: `most` is the largest change of speed in one step (metres a second), besides what going round the shoulder changes. A man who strikes hits about that. `blow` is the same while it strikes. `fast` is the highest speed when it does not strike, `back` how soon it makes up for what is left (per second), `slide` how fast it comes out of a wall, `tip` the flesh beyond the last bone of a finger.
- `Heft`: two hands, left first, from the shoulder on, in the axes of the body. `off` is the turn from where the arm is to be, and how much longer it is, `rate` how fast that changes, `was` and `go` place and speed of the hand. `aim` is where it was to be a step ago, `free` is 1 for an arm that is where it is to be. `bend`, `eases`, `side` and `whirl` are the same for the elbow, which swings about the line from shoulder to hand.
- `wall`: where the wall under a window is (x, z), the way in (x, z), how far that way a wrist gets, and up to which height. `sunk`: a wrist that comes down behind the face of the wall slides out, it is not thrown out.
- `step` runs after everything else that moves an arm. Returns 1 for the left hand, 2 for the right one: their fingers have to go along. Nearly always a hand is where it is to be, and then nothing is held back: the arc it is on is no further from the straight line than v * v / n.
- `follow`: left alone, the hand of a stretched arm goes on round the shoulder and that of a bent one straight on. It brakes before the arm is straight, or the straight arm would stop it dead.
- `stop`: no finger comes out on the other side of the wall. The whole hand goes back, because a finger does not leave its hand.
- `lag`: the hand goes on as fast as it goes now, seen from where it is to be. Never faster than the rest of the way can use up, or it shoots past.
- `elbow`: no faster than a hand. A straight arm has no side.

## `hits.ts`: what you hit is what you see

- Capsules on the bones of the pose that is drawn. The table: bone, the joint it runs to (-1 is the crown of the head, -2 goes on past the hand), radius, and how far it runs there.
- `tip`: a cleaver can leave a part of a forearm. Its capsule ends where the sleeve ends, without the usual length beyond the wrist.
- `clipEnd`: a severed end is flat. A round cap could catch the same passing blade several centimetres past the cut, and block a clear shot behind it.
- `sweep`: the nearest intact part on the ray, including an arm raised in front of the face.
- `boneAt`: an arm hit without a bone may be stale. Its original side is found even when it is gone, so that `damage()` can reject it.
- `reachOf`: for the knife, the part closest to where the player looks, within reach and angle.

## `impact.ts`: the feet catch the weight of a shot

- The world moves the capsule, the clip moves the skeleton relative to it.
- `x`, `z` and `left` are the metres still to travel and the time that is left under constant braking. `vx`, `vz` are the speed for this step, which the crowd and the walk both use.
- `hit`: the momentum is the average of the pellets that reached this target. The gun has reduced `push` for a partial shell already. `spin` is the y part of (contact - chest) x impulse, in world axes.
- The first blow takes the full stride. Under automatic fire the next steps are shorter as the feet brace, but the shoulders still react.
- The trailing foot takes a step to catch the body. Never lift the second foot in mid-step, and never restart the same step on each pellet.
- The stride eases back in instead of replaying its first frame.

## `index.ts`: loading and drawing

- Until the files are there, and if they never come, the plain skeleton and clips of `fallback.ts` are used. Nothing waits for them.
- The fine skin and the close versions come along with the other files, and nobody waits for them.
- The captured clips, where there are any, play their own parts, and the free ones play the rest.
- A change of quality changes the lights and with them the shaders, so the meshes are warmed up again.

## `leg.ts`: what a hip, a knee and an ankle allow

- The points of a falling body only know how long its bones are. Left alone a thigh ends up beside the head, a knee bends to the side and the toes point backwards.
- `LEGS`: about what nineteen of twenty of all that walk, climb, crawl and strike do. `behind`, `front`: how far a thigh swings back and up to the front from where it hangs, in radians. `across`, `out`: how far to the side, as a sine. `least`, `most`: how far the thigh turns about itself (out is more), because a knee that bends elsewhere wrings it. `toes`: how far they point beside where the knee does. `close`: a fall may begin with more, and the limit closes this fast, in radians a second. `share`, `step`: how much of what is over the limit is taken back each time, and the most in radians. `knee`, `hip`: how much of it these do, and not the foot. `calm`: how much of it is no speed.
- `legs`: `f0` holds the axes of the hips (left, up, forward). `rest` is, for each leg, where the thigh points and the axis of its knee, in these axes, as it stands. `axis` is that of the skin of each leg (see `Knees`). `stands` has bit 1 for the left foot and 2 for the right one that is held where it is, 4 and 8 if only its toes are. `first` is the one round a step in which the limits close by `close`, or give way for one that lies.
- The whole leg keeps its shape for the intact skin. At a cut the joint beyond it takes all of the correction, and the nearer one none.
- Of a leg that stands the knee comes round to the toes, about the line from the hip to the ankle.

## `limb-hit.ts`: springs of a struck arm or leg

- Stride and reach go on underneath a hit. The springs move the struck side and lose their energy over the next half second.
- `Bend.push`: a burst can only drive the joint as far as the travel that is left allows.
- `Side`: the collarbone leads, and the elbow bends as the wrist trails. `fold` eases in so that a straight leg does not snap on the first tick.
- `swing`: the turn comes after the reach. An elbow raised to strike has to swing round another axis than one that hangs by the hip: (shoulder to elbow) x shot. A little way outwards lets a straight arm fold when the shot runs along the bone.
- `hit`: the collarbone scores as chest, but its arm goes along. The real direction of the pellet counts, in the axes of the body.
- `step`: the injured hip drops. The thighs turn against it so that the feet keep their targets, and the ribs catch the weight.
- `feet`: undoes the shift of each hip at the feet. The ball of the struck foot stays as its heel comes up and the knee folds ahead.
- `land`: recoil can stall a running clip while both feet are in the air. The weight comes down with the buckle without straightening the struck knee. It also catches a toe that sinks in on the way out of a climb.

## `motion.ts`: clips, poses and the skeleton

- `solve` works in body axes, `place` puts the result into the world.
- `Blow`: the clip, the moment it lands (`hit`), and where the clip may be left (`end`).
- `Cast`: which clip plays which part. What a set leaves out comes from the set below it. `up` is getting up from the floor. In `climb`, `up` is the way onto the sill, of which the seconds `from` to `to` are used, and `over` is the way into the room, made for a sill of height `sill`, with the share `way` of its own travel.
- `Body`: `rest` are the joints in the bind pose and `off` the step from the joint of the parent. `hip` is the height of the pelvis next to the one the clips were fitted to. `hem` is how much wider than the leg the cloth is, at thigh and calf. `curl` is the axis a finger bends about, for each hand, and the palm it bends to. `palm` is the turn from x, y and z to how a hand lies in the rest pose: it carries x to the finger axis, y to the fingers and z to the palm. `swings` is what hangs on it.
- `readRig`: bending has to take the finger tip towards the palm, which looks down and inwards.
- `readSet`: null when a set is not whole, so a bad file costs only itself. `castOf` also fills in for a part that names a missing clip.
- `sample`: returns which soles stand, 1 left and 2 right. `travel`: metres walked at a time, and it goes on over the seam of a loop.
- `Fade`: what differs at the change of a clip is kept and fades away, so the picture stands still at that moment. A fade may be interrupted.
- `share`: a small turn goes the cheap way. A large one goes evenly by its angle: near half a circle the cheap way does most of it in one step, and the arm of one that gets up would jerk.
- `Layer`: a rotation vector for each bone, in body axes, laid over the clip. Children follow. Length `BODY * 3`.
- `long`: the length of two or three numbers, the square root of the sum of their squares. It runs thousands of times a step.
- `arc`: for opposite directions it is half a turn about any axis square to the first one.
- `limb`: two-bone reach. `a`, `a + 1` and `a + 2` are the joints, and the last one goes to (x, y, z) as far as `weight` says. The end keeps its own turn. The elbow stays on its side, pulled towards the pole. With `side` it remembers where the elbow pointed and swings round instead of jumping. The lower half first goes along with the upper one and then bends, so the joint stays a hinge.
- `follow`: all places anew from the turns, for the bones `from` to `to`, after `limb` moved something.
- `match`: the time in a gait, in seconds, where the legs look most like the pose that is shown, so a change of gait lands on the same foot.

## `outfits.ts`: one body, several people

- Six bodies, up to four of each at once. Copies differ in the colours of clothes, hair and skin, in what the sea has taken, in what ran out of the mouth and in build. Cut, folds and dirt are the same, and nobody looks at those.
- `PIECE`: the pieces that `tools/zombies/bodies_parts.py` finds, in its order. `STIFF`: for each body the piece that is metal and has no folds. Only the diver has one.
- Colours are linear, as the cloth has them in the middle. `spill` is how much has run out of the mouth and down the front, 0 to 1. `build` is the thickness of limbs and trunk, and of the head.
- The wardrobe in the order of the bodies: gutter (oilskin coat and hat, trousers, beard), packer (blouse, skirt, apron, long gloves), stoker (overalls, cap, scarf), deckhand (torn trousers), diver (twill suit, breastplate with weights and hose), clerk (jacket, skirt, glasses). The first outfit of each is as it was made.
- `BAKED`: how bright each piece is as it was baked. A new colour is a share of that, so dirt and folds stay. `MUCH`: a little of the old colour stays in the stains.
- `Worn.texels`: eight texels. For the skin a factor, for every other piece its new colour and how much of it. An alpha below 0 means the piece is not there.
- Hands, feet and what holds the head keep nearly their size, or wrists and neck would show a step.

## `points.ts`

- `THICK`: metres from each point of a falling body to its skin, for a body of size 1. `LOUD`: metres a second from which a point that comes down is heard.

## `scare.ts`: what makes them watch you

- `luck`: a number from 0 to 1 that belongs to this body and this question. It takes nothing from the dice of the run.
- `attend`: changes `e` into the point the head looks at. Far away the head lags, now and then it forgets you and finds you again with a jerk. Close by it never loses you. Returns how hard the neck works, 0 to 1.
- `eyes`: the eyes have no weight. They are on you before the head is, and stay on you when it is not.
- `prop`: chest, neck and crown (points 1, 2 and 3 of the fall) rise slowly, and it holds them there.
- `rouse`: for a body that the fall has posed. Head and jaw only, a bit further than a neck goes.

## `sever.ts`: limbs that come off

- A detached limb is another instance of the same skin, in the pose and outfit it had, with the curl of each finger. Only the bones beyond the cut travel with it. The others shrink to the inside of that end, so the same triangles close the wound on both sides.
- `Joint`: follows its momentum. Its path is swept against the world, and it remembers the surface under it for the lengths. Only an incoming hit bounces.
- `branches`: three moving links each. The fingers ride with the hand and the ball of the foot with the boot. The hip stays on the pelvis.
- `stump`: a plane at either end of the loose piece. A second, higher cut keeps the first one too.
- `take`: the link spans only the part that came off, and the skin turns about its new end, so wrist and fingers keep their places. A strike at the ball can leave only the toe: then a point further along the boot is used, or the link would have no length. The speed taken over from the clip is limited, for example when it was reaching for a board. The severed end moves faster than the far one. A whole leg is heavier, and a clipped boot can skid like a hand.
- Knee and elbow fold further than ankle and wrist. All missing parents join at the pelvis, which is put just inside the cut so that the ragged rim faces out.
- `release`: removes the branch from the skin, the capsules and the targets of the knife alike. The last joint has no following bone: the wrist caps the forearm, and the ball of the foot caps the piece from ankle to toe. A second swipe at the exposed end cannot take the missing piece again. The hip or shoulder stays with the torso.

## `skin.ts`: where a shot meets what one sees

- The simulation knows only capsules. The view looks for the place on the mesh, once for each wound, when it draws it for the first time.
- `RIM_WIDTH`: metres over which the skin folds in to close a cut. `RIMS`: one end for each attached limb, or both ends of a loose piece.
- `Skin`: the triangles sorted by the bone that moves most of each, so a line looks at only a few of them. Hair and weed let a shot through.
- `moved`: call it when the bones have changed.
- `meet`: goes from 70 cm before the place to a little behind it and takes the first surface that faces it. The answer is in `met`.
- `pin`: a ring of points round the entry, projected in one pass over the local triangles. The outer layer wins, like a coat over a shirt, but a point is never put on a missing apron or a sleeve.
- `follow`: mixes the corners exactly as the rasterizer does. It has to match `pose()` in the vertex shader, also when both sleeves and both trouser legs are shortened.

## `swing.ts`: what hangs on them

- Hair, a beard, hems, ropes, weed, the end of a hose: each is one pendulum on a bone, or two for what bends half way. Nothing in the run asks where they are, and there is nothing to do when a body lies still.
- `SwingFile` is what the tool writes into `rig.json`. `on` is a bone, or from `BONES` on the end of an earlier one in the list.
- `Kind`: `pull` is back to how it was made (per second squared), `drag` by what it hangs on and `air` by the air (per second), `most` how far it goes, in radians. `limp` is how fast it gives way when thrown above its root: a pendulum would stand there for a while, a wet strand does not. `sink` is the share of its length that it may sink into what is behind it.
- `Hang`: `out` and `back` say which way is out, and seen from which bone. `hem`: both thighs push it. `under`: what it lies on at a third, two thirds and the end, so it follows a bent back and a lifted thigh. `round`: for what hangs about the hips, bars instead, so a rope slides off a thigh. `lies`: the same for one that is down. `Bar.stood` is 0 for what is not asked about while it stands.
- `LIES`: for one that is down. `free` is how far a strand may turn at least, `bend` how far its middle may sink into the flesh (a pendulum cannot bend, and an end that stands off looks worse), `pull` how much its own shape still pulls, `wet` the slope up to which it clings, `drag` what it loses besides, `down` and `up` how fast it goes over to all that and back.
- `readSwings`: a file from before there were swings gives none. What falls from the head lies on neck, chest and back, not on the head, since that one can hang upside down. Only a skirt stands off from the hips.
- `Swings.step`: what was thrown up collapses to its own side, or it could get caught between two limits. Out is square to the line along the body, far enough out to clear what is between. Of its way along what it lies on it loses as much as it is pressed. The floor has the last word.

## `tears.ts`: open flesh

- The visible layers are cut at the shot, and each opening is filled with torn edges, tissue and a recessed floor. All bodies share one draw.
- `Rim`: fitted once for each hit and mesh. Only the anchors are needed again when the body bends. Where a fold or a rib turns the triangle almost edge on, a more frontal projection is tried, then a tighter edge round the same hit. Never move the centre sideways in search of intact skin.
- The outline is the same irregular one as `openTear()` in `wounds.ts`. A silhouette is not opened and a missing part of the coat is not bridged.
- An unbroken highlight rolls over the rim. The grain is in local coordinates, or it would swim when the skin stretches or the slot moves.
- Repeated shots widen a split. Its stains stay, but two floors never compete in one opening.
- The skirt is buried under the intact surface, and frayed strands roll over the cut and back down into the chest. The slope of the chest is taken out before the inward roll is added.

## `wounds.ts`: where the shots went in

- What is kept is a line in the bind pose: the place on the capsule and the way of the shot. The capsule is not the skin, so the view moves the line to the mesh. Nothing in the simulation asks for it.
- `EACH`: the texels of a mark hold place and radius, direction and kind, direction of gravity and age of the fluid, then the direction of the split, its ratio and the damage that was there already.
- `GRID`: a grid over the bind pose seen from the front, one bit for each mark that a cell can see. A row of 16 cells is a texel. A pixel asks only for the marks near it, and most ask for none.
- `AFAR`: beyond this size of a pixel the split has a single stream and no small detail. `TRIES`: in how many pictures the place on the skin is looked for. `REACH`: metres round a wound, soaked in, in front of the skin and behind it.
- `shapes`: how wide a round tears and how long the split is against its width are two numbers. A harpoon leaves a slit, a blast pulls in all directions.
- Only hits into the same patch from the same side widen it. This goes by the capsules, so the answer is the same whether or not a frame has put the earlier shot on the mesh. The split is turned round the shot without taking a number from the dice.
- `data` is the line as the simulation keeps it. `seen` is the copy the view reads and changes. `surface` is the bind normal and piece + 1 for a real hit of the torso: a ray that missed and was moved onto a capsule can stain, but never opens a hole.
- `copyFrom`: a detached part keeps the marks it had. Revisions belong to the destination, so cached anchors go stale even when the next body has just as many hits.
- `add`: (x, y, z) is the place on the capsule and (dx, dy, dz) the way in, of length 1, both in the world. `bone` runs from 0, only flesh, to 1, bone close under the skin.
- `settle`: the view calls it. A line that goes past the mesh is moved towards the body. One that still meets nothing is tried again in the next pictures, when the body stands otherwise.
- `put`: for a picture between the last two steps, so it runs evenly in slow motion. `step`: blood runs as long as down is where it was. From one that lies it no longer runs along the body.
- `hurtBy` gives the shader `raw` (open flesh), `stain` (blood on it), `water` (thinned blood), `bare` (skin in a tear of the cloth), `lip` (the edge of that tear), `deep` (0 at the rim to 1 at the bottom) and `pit` (how it slopes).

## `wrong.ts`: what is broken in each of them

- A clip walks like a tired man. These turns, laid over it, make a dead one of him. All are written for one side and mirrored for the other.
- `arms`: which arms reach out (1 the near one, 2 the other), how high, how far to the side and how far ahead, as shares of the height.
- In the order of the table: the neck is broken and the head lies on a hanging shoulder. One arm leads and the rest is dragged along. Bent over, it looks up from under its brow, hands at its knees. It walks half turned away and only the face looks ahead. The back has given way, the chest leads and the mouth points to the ceiling. Both arms are out, one much higher.

## `tuning.ts`: every number of the drowned

- `MAX`: up at once. `SLOTS`: those, and the dead that still lie there.
- `GAITS`: speed in metres a second, turn in radians a second, `board` the seconds for a plank, `climb` and `windup` in seconds. `RATE`: how far a clip may be slowed or hurried. `QUICKER`: faster each tide, up to `most`.
- `CHARGE`: the Foreman plants, draws breath and commits.
- `ATTACK`: `after` is how fast the clip goes on once the blow has landed. No more than `atOnce` swing at once, and two blows never begin closer together than `apart`.
- `CLAW`: the blow of one that crawls. The hand waits `out` beside, `up` above and `ahead` of its shoulder, `rear` is how hard the chest comes up, `leg` where on your leg it lands.
- `SWIPE`: the hand on its way to your face: from which share of the wind-up, how near, how far to each side, from how high above the eyes, how far down, and how much of it.
- `SPRING`: how often one springs onto the sill instead of pouring over it. `POUR`: share of the time, how far the hips are inside, how high above the sill, and how far the body is turned from lying on its belly. `POURED`: how long it lies there.
- `WINDOW`: `hoist` is how far it hauls itself up at most, `lean` how hard it pushes its face into the opening, `further` and `nearer` how much harder and closer when an arm feels its way in.
- `GRIP`: `off` seconds until a hand has let go, `next` how long the body waits for the next plank. `tilt`: the lean of a hand about the edge from below and from above, how much it follows the arm, and how it lies by itself. `slant`: the same aslant. `stretch`: how straight an arm gets before the body comes nearer, `ahead` and `up` by how much at most. `bow`: how far the back bends for a low plank, `shrug`: how far a shoulder rises for a high one. `fast`: the longest way of a hand in one step.
- `PLANKS`: at which sixth of the window the last, the second last .. the sixth plank hangs. The middle ones come off first.
- `APART`: `player` is the distance a falling body keeps, `trunk` and `you` how thick a trunk and the player are, `feet` how near to each other they stand, `sees` the gap from which two notice each other. `soft`: seconds in which one that closes in is braked and two come apart, `most` how fast at most, `near` the same with the player. `fast`: how much harder a fast one is to push, `aside` the share of a push that goes to the side, `rounds` how often all of them are gone through, `lean` the highest speed of a chest over its feet that counts. `haste`: how fast a push grows, in metres a second per second. `sole`, `wall`: how far a foot and a hand keep from a wall, `arm` how thick an arm is for the trunk of another, `dodge` and `back` how fast an arm gets out of the way and back. `strong`: against the weight of so many the player still goes half as fast, `fastest` the fastest that one is pushed. `follow`: seconds one stays behind another, `shove` how much closer a fast one comes.
- `STRIDE`: how far a foot is from where it belongs before it steps there, standing and on the move, and how far it may trail at most.
- `BROKEN`: for each gait how much of what is broken shows, how uneven it goes, how deep it sinks on the bad leg. One that crawls has no posture left to break, but its arms pull it along in heaves.
- `FAN`: they come abreast, not in a row: how far to the side at most, and how much of the way ahead.
- `FACE`: close by it looks you in the face. From how far, from where in full, how far up, down and to the side the neck gives, how fast. Below the height `low` to `most` its back holds against its own blow, by `back`.
- `WATCH`: further off they watch you too. `much` and `hard`: how much of the turn the neck takes on, always and when it jerks round. `lag`, `jerk`: how fast it follows, per second. `every`, `forgets`: how often it loses you and for what share of that. `eye`: where the eyes are, above and ahead of the head joint. `side`, `updown`: how far they turn. `dart`: how fast.
- `LISTEN`: one that has not seen you stops and listens, because you are behind a wall or more than `side` to its side. `share` is how many ever do, `pause` seconds until the next may, with fewer than `up` about nobody does. `near`, `far`: from where to where, `heard`: how near behind a wall. `still` how long, `snap` how long the face is on you before it comes, `keen` and `after` how much faster it then is, and for how long.
- `SILL`: a hand comes over the sill before the body. `share` of those who find it open, `seen` only with you this near, `sink` seconds to go down behind the wall, `under` and `arm` how far head and shoulder joint are below the sill then, `off` how near the shoulders come to the inner face, `slap` when the hand is down, `hold` how long it lies there alone, `rise` how long the head takes, `quick` how much shorter the climb after it is.
- `CORPSE`: one that was thought dead. `share` of those thrown down, `first` and `pause` seconds until one may, with fewer than `up` about none does. `dead` and `lie`: how long at least and at most. `reach`: how near to its shoulder it tries, `arm`: how near you still have to be for it to get you. `wind`: seconds from the growl to the blow, whatever the tide. `hold`, `back`: how long the hand stays and takes to let go. `step`: how far you have to have gone to be out of it. `prop`: how high chest, neck and crown come off the floor. `face`, `mouth`: how far the head turns and the jaw opens.
- `DEATH`: `chance` is, for each place of the hit, how often it drops, stumbles, goes to its knees, spins and folds. `fast`: from this speed on it stumbles on. `step`, `high`, `splay`: how long a stumbling step takes, how high the foot comes, how far the toes point out. `stands`: how long a sole holds on once the legs gave way, `most` how long they carry it. `kneel`: seconds down to the knees. `spin`: radians a second. `tip`: how much it tips to the side from its knees. `lean`, `pace`, `sink`: how far over it is bent as it stumbles (first, last), how fast it gets at least, how much lower the hips are at the end. `limp`: seconds until the muscles have let go, for each way. `grip`: metres of its way on the floor that flesh loses in a step, `lies` the same for a trunk on its side. `side`: how many go down over a shoulder, `roll` how hard. `off`: how fast a heavy blow lifts one at most. `slump`: how hard hips tip over that stay up (metres a second squared). `slip`: how far the knees under them slide in a step. `rise`: how much hips and back, and all the rest, may go up in a step. `rest`: from when to when it comes to rest once its trunk has touched something.
- `HEAP`: `near` how far it looks for others, `soft` how far flesh gives way, `push` and `firm` how far out it comes each time at most and which share of the way, `drag` how much of its speed along the other it loses, `up` how much more upwards than sideways it goes. `gone`: from which share of its fading on one bears nobody. `stir`: how far one moves until it wakes those on top, `again`: how far on they are with coming to rest then.
- `ARMS`: how far a change of speed throws loose arms, how much more the forearm, how far out on it takes half as much, and the largest change that counts, in metres a second per step.
- `DOWN`: what throws one down that lives on, how long it lies, how much a pair of legs takes (share of its health), how fast it gets up.
- `SEVER`: upper arm and forearm give way one by one. The first tide takes two pistol rounds at close range. Late tides have tougher arms, but the lever rifle still breaks one in a single hit.
- `WOUND`: radii in metres. `pellet` and `pellets`: each further pellet of a shell, and how many are kept. `whole`, `arm`: from so many further pellets on a deadly shell takes an arm along, that often. `run`: seconds in which most of the blood has run down, `soak` until the cloth has drunk it. `through`: from which share of the health on a shot comes out again. `bone`: how near the bone is under the skin.
- `FEEL`: the jaw in radians. `hang`, `drop`: how far open in the living and the dead, from and to, and each body has its place between. `pant`, `breath`: how much more with a breath, and breaths a second standing and at a sprint. `open`, `snap`, `fall`: radians a second as it moves, bites and falls open. `shut`, `bite`: the jaw when the teeth meet, and for how many seconds. `quick`, `slow`, `lids`: how much of a shape comes or goes a second in the living, in the dead, and of a lid. `last`, `wince`: seconds. `slack`, `heavy`: how far a lid is down in the dead and the living. `follow`: how much further when the eye looks down, per radian. `blink`: seconds between two. `lips`: the most of rage, scream and pain together. `voice`: seconds, then jaw, rage, scream, pain and wide eyes, then the seconds of breath before it.

## Tests: `test/zombies`

What holds for all of them: they run in Node on a small test level, with the free clips and, where they are on this machine, with the private ones too. A clone of the repository alone does not have the private ones. Many of them measure anew what the source works out, on purpose, so that a mistake in the source shows.

- `stage.ts`: a run without a browser. The test level, a player who walks a route, rules that count boards, and the simulation. `up` puts the same level on another storey. `dress` changes the files before the run, for example with other clips.
- `level.ts`: two rooms with a doorway between them, a third one behind a closed door, tables, four windows and a slip. Boxes only, with the same promises as the real world. `dev/zombies.html` uses it too. A wall takes holes as [centre, width, sill], and a sill of 0 is a doorway.
- `stubs.ts`: what the drowned need from other parts, in a few lines, so that tests and pages do not reach into other folders.
- `overlap.ts`: how far bodies are in each other as they are drawn. A `Tally` counts one kind of overlap: how deep, how often, and how long without a break. `inside` is the depth in metres that counts. Call `turn` at the end of a step: whoever is out of the other begins anew.
- `again`: a second run on the same page uses the bodies of the first one, and nothing of the last life may show. Resets in the order core does: the dice and the clock first.
- `apart`: before `crowd.ts` existed the shares were 6 to 14, 11 to 16, 3 to 15, 0 to 4 and 2 to 12 %, for up to 9 seconds without a break.
- `charge`: the aisle below window `w1` is free down its length. A step behind the packing table, to the right of the player, breaks the line of sight.
- `close`: corners that share a place to a hundredth of a millimetre count as one. Under the cuffs of the diver the tool took the skin away, so a hand ends there. The row after the last one belongs to nobody: a point there brings shader and maps to the graphics card.
- `cost`: nobody is hidden before all rays have been asked. From the sill of the second window the first thing a ray meets is the sea, and only its kind keeps the one in the water in the picture.
- `deaths`: a sole may roll over its toes, so of ankle and toe the one that moves less counts. One that ran on all fours had its hands on the floor before.
- `drops`: runs past the first pictures, in which a point without size is drawn for the shader. Each drop is compared with itself in the two pictures before. What falling adds is allowed, plus half a millimetre for the moment it lets go, a sixth of a drop. What is written has to go to the graphics card, or the last drop would still hang there.
- `elbow`: angles are measured anew in degrees, and an arm that is nearly straight has none. Bodies that are put back into the sea are left out.
- `even`: clips that cover the same ground in half the time. Without a common pace these could be hurried to 6 m/s and never go below 2.
- `face`: one plays dead only among others, so it needs company. The plain skeleton has only limbs from the right arm on.
- `falls`: the head of one that walks bent over is lower, so it is asked only once the blow is over. Three of the seeds once failed.
- `feet`: the floor may lift the toes on top of the limit. `apart()` takes 0.6 of a distance before it moves the body. For one second the test puts what the body looks at two metres beside the player, because of `attend()`.
- `hands`: speaks of hands the way the stations do: one plank after the other, one hand after the other, and only one across a wide gap. The same planks have to go at the same steps with and without hands.
- `heap`: the bars are written down anew. It tries seeds until one lies, another lies on it and a third one hunts, and remembers which seed that was. One is laid out with the hips level and the shin well above, or another bone would touch first. The search is slow, so the runner has to hear of each try.
- `heft`: of the hands that are behind the wall, those just sinking over the edge are left out, because they slide out.
- `impact`: the same walker in the clear aisle each time, with the same phase of the gait, compared with a centre hit to take out the usual sway. Two pellets out of ten give 60 % of the 8.5 m/s of a full shell. Light, steep rounds let the grip return before the brace wears off.
- `leg`: measured on the drawn bones, in degrees: how far the thigh swings and turns, how far the knee of the skin bends beside that, how far the toes point beside the front of the shin. Null where the knee is nearly straight or the foot points along the shin.
- `leg-fall`: the cut can happen while the leg is in the air. Same body and same blow, and only the hidden joints are pushed back into the floor.
- `leg-mesh`: shin and boot are put in front of the torso, so that the broad pass over the capsules still lets the ray in once the end is cut away.
- `limb-hit`: the same phase of the gait with the other side struck, so that travel, the shared recoil of the torso and the normal bend of the walk cancel out. The retreat of the upper arm is measured against the ribs, with the collarbone. Weapons lend their vectors until `damage` returns. A single bad pose must never pass as a visible reaction.
- `motion`: the legs of a gallop whip round fast frame after frame. A foot that jumps does it in one frame, with slow frames beside it.
- `outfits`: the bodies have to be the same bytes, with not one more to download.
- `scare`: a tenth of a second after a step aside the eyes have come nearer to you than the face has. The twitch before a grab is measured in the legs, which the lifted hand does not move.
- `sever`: the shipped bind pose, two metres in front of the eye and in the open. The bone is square to the view, so distances on the ray are exact. The plain mesh has one capsule for the whole forearm with the finger tips.
- `shoulder`: the limits are soft. A part of what is over is taken back in each round, so an arm against its limit is over it by up to one degree in its swing and five in its turn.
- `smooth`: a jump is a step much longer than the one before and the one after it. Shoves by others do not count, nor that the root is put under the hips after a climb or after getting up.
- `surface`: loads the shipped triangles and weights without their pictures, so the loader can read the file in Node. Close detail counts only once its warm-up picture is over. With blood off an arm stays visible and has to shield the face.
- `swing`: lists anew what a strand can lie on, from joint to joint and how thick.
- `visible-skin`: different depths make a wrong version of a body, or a reversed order of hits, show.
- `waist`: bodies that lie are each turned about their own chest, so that they are only turned and not pushed.
- `wet`: the noise of the shader in numbers, with its slope and its height. Water is a thread in metres, not a hose. The flash of a gun is direct light, and none of it is taken. Thin flesh goes up to 0.4 in the same channel, an eye is 1.
- `wounds`: a slow and simple search over every triangle stands against `skin.ts`. The pattern stays on the torso, because an arm in front can break from a direct hit of its own. The shader stops at the first empty mark. Only the indexed triangles of a picture count, since the pool still holds old vertices.

## Tools: `tools/zombies`

- `clips.ts` builds `public/zombies/clips.bin` and `clips.json`, the free motion: `node tools/zombies/clips.ts <folder with the BVH files of 100STYLE> <folder with the GLB files of Mesh2Motion>`. 100STYLE is motion capture by Ian Mason and others (CC BY 4.0), the clips of Mesh2Motion are CC0. See `ASSETS.md`.
- `clips.ts`, `gait`: the best loop in the whole take, of 0.9 to 2.6 seconds unless the call gives other bounds, as the runs do. The walker goes up and down the room, so it looks at one stretch of the take after another and skips those whose first half bends.
- `clips.ts`, `keyed`: `from` and `to` in seconds. `back` plays it backwards, so a fall becomes a way of getting up that no living man has.
- `clips.ts`, the cast: `hit` is the moment a blow lands, `end` where the clip may be left. `knock` is a hard push from the front in which it keeps its feet. The clip `hit-knockback` throws the body flat through the air, so it is not used.
- `motion.ts` fits motion from any humanoid skeleton (BVH, glTF, FBX) to the bones of the drowned. `clips.ts` and the build script of the private motion use it. In the bind pose the world rotation of every bone is the identity, so what `fit` returns is how far each bone turned away from it, in the axes of the body: left +X, up +Y, forward +Z. `pack` stores each turn against the parent.
- `motion.ts`, `Source`: everything in metres. The bind pose of a loaded file is the pose it opens in, unless another one is given.
- `motion.ts`, `fit`: world rotations away from the bind pose, for the frames `from` to `to` at 30 a second. The height of the pelvis above the ankles is kept as a share of the leg, so a crouch stays a crouch. The feet go where the source feet went.
- `motion.ts`, `forward`: turns a take so that it travels along +Z from the origin. With `face` it goes by where the body looks and not by where it goes.
- `motion.ts`, `findLoop`: the two ends look and move alike. That the path is straight is checked before, in `gait` of `clips.ts`. The less the score, the better. `closeLoop` bends the end onto the start, so that the last frame is the first one plus the travel, and spreads the slow drift of the heading over the loop.
- `motion.ts`, `split`: takes the travel out of the pose as a curve in metres. The body leans and catches up within a step, so the root follows the pelvis smoothed over about a third of a second.
- `motion.ts`, `centre` puts the middle of a loop over the root, `strideSpeed` is how fast a standing sole slides back in a gait keyed on the spot, `ground` keeps soles on the floor, `rest` puts the lowest joint of each frame on the floor for what lies, crawls or crouches.
- `motion.ts`, `pack`: rotations are local, 16 bit. The last number of a frame has bit 1 for a left sole that stands and bit 2 for a right one: near the floor and, with the travel added back, not moving.
