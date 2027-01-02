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

## `bones.ts` and `turns.ts`

- `bones.ts`: the bones in the order of the files. `BODY` counts those without fingers, `BONES` all of them. Fingers come last.
- `turns.ts`: turns are four numbers somewhere in an array, each with the place they begin at, so nothing is allocated. `frame` gives the turn of two directions, `basis` turns three axes into the four numbers.
- `long`: the length of two or three numbers, the square root of the sum of their squares. It runs thousands of times a step.
- `arc`: for opposite directions it is half a turn about any axis square to the first one.

## `clasp.ts`: hands on a plank

- The stations say where on the wood the hands lie and how it is turned (`grip()` in the contract). Here the arms go there: the wrist behind the plank, the palm on its edge, the fingers round it. Where the arms are too short the body comes nearer.
- All of that is in the pose alone. Where the body stands, how long it pulls and when the plank goes do not depend on it.
- `Clasp`: index 0 is the left hand, 1 the right one. `on` is how far the hand is there, `off` whether it lets go, `at` and `turn` where the wood is and how it is turned, `tilt` and `slant` how the hand lies about the edge and along it. `ahead` and `up` are metres the body moves, `bow` and `shrug` radians of back and shoulders. `since` is the time since it held anything: from one plank to the next nothing goes back. `was` is where the hands were a step ago, seen from where the body stands, if `knows` is set.
- `follow`: a hand that nobody speaks of any more lets go where it was, and goes all the way back before it takes the next plank.
- `lean`: runs before the arms do anything. The feet stay, and the face goes on looking where it looked.
- `LIES`: how the hand lies for a tilt from -80 to 40 degrees in steps of 20: how far the fingers bend, and where the knuckles are over the edge and in front of the middle of the wood.
- `clasp`: (ix, iz) is the way in through the window. The hand leans towards the shoulder as far as a wrist lets it. It comes up from behind and below, and the open fingers go over the edge before they close. If the wood is too far for the arm, the shoulder has to come nearer by what is missing. A hand is never in two places: what is left of its way it goes in the next step.

## `contact.ts`

- `Contact` is a `ZombieHit` and what only the drowned say to each other: the capsule that was met, whether the limb looks whole, and the direction of the single ray. `How` is what came with the blow. `cleaves`: the blow of the cleaver that goes through.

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

## `fall.ts` and `fall/`: a body that falls

- 18 points with lengths between them, limits for knees, elbows and back, and the world to land on. It begins with the speed the body had, takes the push where it was hit, and follows the clip with a muscle that lets go. When it lies still it costs nothing. Plain arrays, and nothing is allocated while it runs.
- `begin`: starts from the pose that is shown (`wq`, `wp`) and the one a step before (`pp`), with the push of the blow. A blow moves what it strikes most and the whole body a little. `limp`: seconds until the muscle has let go.
- `fall`: one step. `wq` and `wp` come in as the pose of the clip, which the muscle follows, and go out as the body that falls. The clip gives the shape and the points say where, so a push carries the whole body along.
- `moved`: a loose end that settles against the floor cannot keep the trunk awake.
- `YIELD`: one that lives and lies is not turned for ever against a floor that is in the way, or it would never lie still. The dead have their own way to come to rest, see `death.ts`. From `from` seconds after the fall began a limit takes on what is left, by `by` radians a second.
- `faceUp`: above 0 it lies on its back.

### `fall/body.ts`

- `BONE`: the bone whose joint each point is. The crown is no joint, it rides on the head.
- `was`: the turns of the step before, once there is one. `air`: the last place of the chest that was not in a wall. `hidden`: points that are still on their way out of a wall, one bit each.
- `detached`: joints beyond a cut still drive the skin with blood off, but cannot support the body.
- `high`, `fell` and what goes with them are for who listens: points that were in the air, those that came down in this step, how fast (m/s) and on what, and what the listener was told already. One bit each.
- `elbows`: how the bones of its arms lay, also while it stands, so nothing springs as it falls or gets up.
- `wrung`, `strain`, `bent`: how far waist, shoulders and legs may be turned beyond the limit just now, in radians: as far as they were when the fall began, and then less and less. For each leg the thigh to the front or back, to the side, about itself, and the toes.
- `toes`: where the toes of both feet point, from the ankle. `pin`: held by the chest, by a harpoon.
- Of a dead one, see `death.ts`. `way`: how it goes down, or -1 for one that lives. `legs`: 1 while they carry it, `steps`: how many it may still take, `hold`: until when they do at most, `gave`: when they gave way. `over`: the shoulder it goes down over, 1 with the right one below, -1 with the left one, 0 as it comes. `low`: for how long chest or hips have been down. `loose`: 1, and 0 once it has come to rest.
- `borne`, `beds`: in this step the trunk lies on another one, on how many, which these are, their ids (each of them may be somebody else later), and where they lay.
- `stand`, `swing`: where ankle and toes of both feet are, and how far a foot is on its way: -1 it stands, -2 it is loose.

### The other files of `fall/`

- `build.ts`, `LINKS`: from, to, shortest and longest as a share of the length in the bind pose, and a point between: then the length runs over it. The last ones are for parts that would pass through each other. `hinges`: for each arm in the axes of the ribs and for each leg in those of the hips, where it points and the axis of its elbow or knee, square to that.
- `frame.ts`: the turn whose X runs from the right to the left point and whose Y goes from one point, or the middle of both for -1, towards `to`.
- `knees.ts`, `KNEE`: knees bend forward, and a thigh does not go far behind the hips. `most` is how far that moves a knee each time at most, in metres. `keep` is how much of it is no speed: where forward is turns with the hips, and a stiff knee would fling the leg after it. An ankle that is gone can follow the knee but cannot push it.
- `land.ts`: the chest never goes through a wall. A third of the points look in each step for the floor, and for a wall between them and the chest. `PULL`: how far a limb is drawn out of a wall, or lifted onto what it slid under, in one step. `HIGH`: a point that comes down counts from this height over the floor, in metres. Between the chest and a point there is air, and when a corner comes between them, a hand is drawn round it and does not jump. `keepAbove`: a body comes up onto a table little by little, but is never left in the floor it stood on.
- `links.ts`: across a cut only the loose side of the joint can move.
- `shoulders.ts`, `SHOULDER`: what a shoulder lets an arm do, as in the clips. `cone`: how far the upper arm swings from where it hangs at rest, so that it does not go past the neck to the other side (in the clips 99 % are below 2.13). `least`, `most`: how far it turns about itself, for an elbow that bends elsewhere would wring it (nine poses in ten are between -1.3 and 0.7, hardly one is below -1.8). `back`: a fall may begin with more, for an arm that reaches does, and this is how fast that goes, in radians a second. `share`, `step`: how much of what is over is taken back each time, and at most, in radians. `elbow`: how much of that the elbow does, and not the hand. `calm`: how much of it is no speed. The whole arm swings, then the hand goes round the upper arm, and the elbow a little the other way.
- `skeleton.ts` turns points back into bones, parents first. `keepOffsets`: the difference between what the points say about a bone and what it was is the twist, and it is kept from the moment of the start. The mouth belongs to `face.ts`. `carry`: an arm or a leg goes with its points and keeps its own turn about itself. `swing` finds that turn anew in each step, and for a limb folded back on its parent the answer springs round by up to half a circle. So it goes on from the step before and comes round to that answer little by little, by `SPIN` radians a step at most. `write`: arms and legs keep their lengths exactly, and only shoulders, hips and the back take the places of their points. What is left over between hips and chest is shared by the two joints of the back.
- `soles.ts`, `SOLE`: ankle and toes are close together and weigh little, and what draws the leg tight would fling them round. A sole only turns so far in a step, and the rest is taken from the speed of the toes. `markSoles` keeps where they point for the next step. One that is pressed together is made as long again as it is, along the floor.
- `waist.ts`, `WAIST`: how far the ribs turn against the hips. A fall may begin with more, for a blow swings wider than a dead one lies, and `back` is how fast that goes, in radians a second. `share`: how much of what is over is taken back each time. `arch`: how far the ribs bend over backwards. `wrung`: that turn with the bend of the back taken out, -PI to PI. Lengths alone do not know it, for a trunk and its mirror image have the same. `waist` turns the shoulders one way about the ribs and the hips the other way. A chest that hangs on a harpoon stays where it is.

## `files.ts`

- `facesOf`: the shapes of a face are in the file as morph targets, and only the corners that move are there, put first by the tool. three.js would mix them for a whole mesh at once, but each of the drowned has its own face, so they go into a texture that the shader reads. The normals are halved in the file, because they can turn by more than 1.
- The morph attributes are removed, or three.js keeps them and draws with its own mixing. The game keeps files it has read, so a geometry can come here twice.

## `fine.ts`: skin and cloth from close by

- Creases, pores, weave and strands are not in the atlas, where a face has one texel a millimetre, but in four pictures that tile (`tools/zombies/detail.py`). The shader finds its place in them by the place on the body in the bind pose, from three sides. So there is no seam, and nothing swims when the body moves.
- `SHEET`: texels each way, the four layers one below the other, and `edge` texels of the other end above and below each.
- `FINE`: all of it up to `near`, nothing from `far` on.
- `slopes`: four bytes a texel come in and the first one is the height. Slopes go out as 0 to 255, where 128 is flat.
- In the shader, slopes are metres up for a metre along, and a tile has its length in metres.
- `fine` in the shader gives the slope of one layer in the space of the bind pose (xyz) and its height (w). `dx` and `dy`, the steps across a pixel, come from outside, because no branch may ask for them.
- `tilt` turns a normal by a slope that is known in the bind pose: how much higher the next pixel is follows from where on the body it lies (`dx`, `dy`). `px` and `py` are the steps across a pixel in the space of the camera.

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
- The captured clips, where there are any, play their own parts, and the free ones play the rest. Their optional fetch runs in parallel with the initial `Promise.all`, and both `local/zombies/clips.bin` and `zombies/detail.webp` release their retained raw bytes once decoded.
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

## `loose.ts`: what came off

- What a limb (`sever.ts`) and a head (`head.ts`) on the floor have in common: another instance of the same skin with the look and the wounds of its body, which fades over the last `SEVER.fade` seconds and is gone after `SEVER.seconds`.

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

## `sim.ts` and `sim/`: the life of one drowned

`sim.ts` only puts the parts together and runs the step. Each file in `sim/` does one thing and keeps its own state. Most are a factory that is called once, such as `createHunt`. Its last argument names the other parts it calls. `act` in `sim.ts` says which part runs a body in which `Mode`.

### Order of a step

1. Springs of the shots (`impact.step`), then the crowd, the loose limbs and the loose heads.
2. `listening.step` and `feigning.step` let go of a listener or a false corpse that is gone. There is one of each at a time.
3. Every body from the last to the first, because one can leave the list in its turn: its mode, `stuck`, then `pose`.

The dice are shared, so the order of the calls is part of the result. Whoever moves a line that asks for `ctx.random()` changes every run after it.

### Who writes which field

All fields of a body are in `sim/drowned.ts`, because a body is used again and has to be new in everything. One part owns each of them. Only the exceptions on the right also write it.

| Fields                                                                           | Owner                                               | Also written by                                                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `body`, `win`                                                              | `roster.ts`                                         | `spawn.ts` gives it a body, `windows.ts` a window                                                                                                                                                                                                       |
| `mode`, `state`, `since`, `charging`, `chargeAgain`                              | `modes.ts`                                          | `hunt.ts` begins a charge. `sim.ts` counts `since`, and who starts a new part of a mode sets it back                                                                                                                                                    |
| `health`, `hurtArm`, `hurtLeg`, `struckBy`                                       | `damage.ts`                                         | `spawn.ts`, `die.ts`                                                                                                                                                                                                                                    |
| `size`, `seed`, `outfit`, `wrong`, `mirror`, `tilt`, `quick`, `full`, `damage`   | `spawn.ts`                                          | nobody: they hold for a life                                                                                                                                                                                                                            |
| `gone`, `lost`, `stump`                                                          | `lose()` in `drowned.ts`, `LooseArms`, `LooseHeads` |                                                                                                                                                                                                                                                         |
| `clip`, `at`, `rate`, `pace`, `fadeIn`                                           | `playback.ts`                                       | `pose.ts` moves `at` on, `spawn.ts` sets the first clip, and a mode may hurry or stop it                                                                                                                                                                |
| `position`, `yaw`, `going`, `vy`, `wall` and its direction                       | `walk.ts`                                           | `climb.ts`, `windows.ts`, `floor.ts`, which carry a body without steps. `arrive.ts` walks it to the window, `planks.ts` and `sill.ts` move it at a window, `pins.ts` holds it, `feign.ts` turns it, `damage.ts` stops it, `crowd.ts` counts `wall` down |
| `way`, `ways`, `leg`, `wayAt`, `left`, `direct`                                  | `route.ts`                                          | `modes.ts` and `hunt.ts` ask for a new one, `hunt.ts` also steps `leg` on, `windows.ts` empties `ways`                                                                                                                                                  |
| `spotIx`, `rowX`                                                                 | `windows.ts`                                        | `arrive.ts` takes a place, `climb.ts` frees it                                                                                                                                                                                                          |
| `markX`, `markY`, `markZ`, `markAt`                                              | `stuck.ts`                                          | whoever has a reason to stand still sets `markAt`                                                                                                                                                                                                       |
| `pulled`, `holds`, `grope` and its goal, `palm`, `hoist`                         | `planks.ts`                                         | `sill.ts`, `attack.ts` and `feign.ts` use the same arm, `arrive.ts` and `sill.ts` move `hoist`, `arrive.ts` sets `pulled`, `damage.ts` makes it let go, `reach.ts` lets `grope` fall                                                                    |
| `creep`, `caught`                                                                | `sill.ts`                                           | `planks.ts`                                                                                                                                                                                                                                             |
| `from`, `pitch`, `perch`, `perched`, `pourY`, `pourP`, `lift`, `over`            | `climb.ts`                                          | `die.ts` and `roster.ts` clear them, `floor.ts` sets `pitch` back                                                                                                                                                                                       |
| `hark`, `cock`, `keen`                                                           | `listen.ts`                                         | `hunt.ts` chooses who listens, a hit ends it, `layers.ts` lets `cock` fall back                                                                                                                                                                         |
| `feign`, `grab`, `grabs`                                                         | `feign.ts`                                          | `damage.ts` finds one out, `reach.ts` lets the arm sink                                                                                                                                                                                                 |
| `blows`, `wind`, `struck`, `nextBlow`                                            | `attack.ts`                                         | `feign.ts` strikes too, `floor.ts` and `pins.ts` put the next blow off, `planks.ts` sets `struck`, and `arrive.ts`, `climb.ts` and `windows.ts` use `wind` for their own waits                                                                          |
| `pinned`, `pin`                                                                  | `pins.ts`                                           |                                                                                                                                                                                                                                                         |
| `fade`, `deadAt`                                                                 | `die.ts`                                            |                                                                                                                                                                                                                                                         |
| `layer`, `spring`, `brace`, `shows`                                              | `layers.ts`                                         | `flinch.ts`, `dangle.ts` and others push through `fling` and `dipping`. `floor.ts` clears `spring`, `damage.ts` and `spawn.ts` set `shows`                                                                                                              |
| `grip` and its place, `elbows`, `bent`, `free`                                   | `reach.ts`                                          | `spawn.ts` sets `bent` for a new body                                                                                                                                                                                                                   |
| `plant`, `planted`, `step`, `soles`                                              | `feet.ts`                                           | `damage.ts` when a leg is gone                                                                                                                                                                                                                          |
| `raise`, `across`, `gaze`                                                        | `gaze.ts`                                           | `eyes` in `scare.ts` writes `gaze`                                                                                                                                                                                                                      |
| `wq`, `wp`, `pq`, `pp`, `snap`, `slip`, `brow`, `moon`                           | `pose.ts`                                           | `windows.ts` sets `snap`                                                                                                                                                                                                                                |
| `gap`, `place`, `stop`, `evade`, `halted`, `drawn`, `pushX`, `shoveX`, `touched` | `crowd.ts` in the folder above                      |                                                                                                                                                                                                                                                         |

### `sim/drowned.ts`

- `hurtArm`: damage at each upper arm and forearm, by bone. `stump`: the share of the last segment of a limb that is left, 0 for a joint that is whole.
- `wrong`, `mirror`, `shows`: what is broken in it, on which side, and how much of that shows now. `moon`: how much of the storm outside lies on it.
- `gaze`: where the eyes look, in the space of the head, to its left and up, in radians. `see`: the point in the world that the head follows.
- `brow`: how high its head is without what the body does for the hands on a plank.
- `went`: where it was a step ago and which way it faced, how fast it went and turned: x, z, yaw, and the speeds of those.
- `hark`: 1 about to listen, 2 at it. `cock`: how far its head is tilted. `keen`: until when it is in more of a hurry. `seen`: whether it has seen you yet.
- `charging`: spans the stare and the sprint. Only the Foreman tries one.
- `creep`: seconds since its hand is on its way to the sill, before the body. `caught`: you have seen it at that, then it comes the ordinary way.
- `feign`: 1 it lies there, 2 it has you. `grab`: seconds since then. `grabs`: how much of the arm follows.
- `gap`, `gapGoes`, `wall`: how much room it has ahead, how fast whoever is there goes on, and the wall it is at: for how long that still counts, and which way it faces.
- `place`: its number in the crowd. `stop`: what stops each hand, which way that faces, where it is, and for how long it counts. `evade`: how far each hand is out of the way of others. `halted`, `drawn`: the same for the feet.
- `perched`, `pitch`, `perch`: turned about the hips, which are at this height. That is how it hangs over a sill.
- `renew`: makes one that is used again like a new one, in everything it has and without a new object. A list of what to clear would miss the next field that somebody adds.
- `bites`: with one hand left it leads with that one. Without either it has to get close enough to bite.

### `sim/arrive.ts`: out of the sea and to the window

- `pushedBack`: outside the collision map it stays in the lane to its window. A shot never carries a body in through a boarded window, or over to another queue.
- The slip is no window. There is nothing to climb, so they walk on in.

### `sim/attack.ts`

- `clear`: nothing solid between its chest and the player's.
- `fight`: it aims until just before the blow lands (0.72 of the wind-up), so a step aside at the right moment is a dodge.
- `swipe`: the clips strike low, where one does not see it. The hand that is up is led on to where your face was when it stopped aiming, across it and down. One sees that coming, and a step aside gets out of its way.
- `claw`: on its belly there is no clip for it. The chest comes off the floor, one arm goes up, stays there a moment, and comes down on your leg.

### `sim/climb.ts`

- `enterWindow`: two ways in. Slow ones hang over the sill and pour in headfirst, fast ones spring onto it and are inside.
- `pourOver`: it lies on the sill like a crawler on the floor and is turned about its hips, from how it stood or lay at first to head down at the end. One that lies there first rears up along the wall, not through it. Then the weight takes it down onto the floor in a heap.
- `keyed`: a smooth curve through the keys of `POUR`. `first` is what the first key is for this one.
- `overSill`: how much higher or lower this sill is than the one the clip was made for. Without a clip for it: off the sill and into the run.

### `sim/contacts.ts`: what a shot or a knife meets

- A shell asks ten times in one step and still holds what the first pellet found when the last one has flown. So the pool has room for more than all that can be up, ten times over.
- The capsule stays on the hit as `bone`: a raised hand often crosses to the other side of the body.
- The push follows the aim, a wound follows the single ray. Its direction is kept as `dx`, `dy`, `dz`, so a pellet from the pool cannot share the vector of the next ray. `wayOf` reads it back.

### `sim/damage.ts`: what a hit does to one that lives

- `damageArms`: a shell counts once towards health. Only the pellets that hit an arm count towards breaking it.
- `armOf`, `struck`: with blood off the visible sleeve still takes a strike, and `release()` refuses to take off a part that is gone already.
- `bladeDamage`: on the first tide even a light stroke is more than full health. So a first cut through a leg takes at most 0.6 of the full health: it can finish a wounded one and leaves a healthy one to go on.
- `loseFooting`: a second hit in mid-fall keeps the speed the body has. Outside it keeps its place at the window, and the way in of a crawler carries it on.
- `overthrown`: a shell can rock a tough one onto its heels. A heavy wound still sends it to the floor, and the fall has it from there.
- `stepBackFrom`: it keeps its place at the window, the grip fades while it steps off the sill, and on the way back it reaches for the plank that is next then.

### `sim/dangle.ts`

- Arms are heavy and nobody holds them: they stay behind when it starts or turns and go on when it stops.
- `jerk`: no change of speed in one step counts for more than `ARMS.most`.
- One on all fours stands on its arms, so they do not swing. Neither does a hand that carries the body, and the further out an arm is, the less it takes.
- The shoulder is pushed one way, so the hand turns about it the other way. An elbow bends one way only.

### `sim/die.ts`

- `side`: above 0 is on its left. `turnOf`: which way a shot past its middle turns it about itself.
- `cutOff`: a long blade takes off the limb it goes through, and out of a chest it takes an arm along now and then. `wholeShell`: nearly the whole shell in one body is a shot from close by, and it often takes an arm along. Neither uses the dice (`luck` instead), so a run stays what it was. The cleaver has taken the limb off at contact already.
- `chooseWay`: on its legs it has a way to go down, see `death.ts`. Thrown, or not on its legs, it is only weight: the clip gives the first moment, and the push says for how long.
- `reset` forgets the last two ways to die. `choose` looks at them, so that the same one never comes three times in a row.

### `sim/feet.ts`

- A sole that stands stays where it stands, whatever the blending above it does. When it has to be somewhere else it takes a step, it does not glide.
- A long step of a sprint can outrun its plant. Then the swing is finished from the edge of reach, and the foot is not moved there at once.

### `sim/feign.ts`: playing dead

- One that was thrown down, lies there and is not dead. It breathes no more, only its eyes go after you. Whoever steps over it is taken by the ankle. First it growls, twitches and lifts the hand, for as long on the last tide as on the first.
- It does nothing before `CORPSE.dead` is over, and 2.5 seconds if it still moves: you have to believe it first.
- `grab`: the hand goes up and back first with the fingers spread, then forward and down on the ankle.

### `sim/flinch.ts`

- The struck part gives way: a turn about the joints above it, from the lever of the blow.

### `sim/floor.ts`: thrown down and up again

- `throwDown`: off its feet. From here on the points of `fall.ts` carry it.
- `jolt`: a push for one that lies there, along the floor, so less of it the steeper the shot.
- `crawlOn`: the prone pose is put where the hips really landed, and the arms get a moment to take the weight before the first low swipe.
- `getUp`: the way up that begins on the side it lies on.
- `rebone`: from points back to a pose, seen from a root that stands as this clip begins, so a fade can go on from there. The root goes onto the floor its hips lie on, if there is that floor under the root too: a railing can hold the root on the dock while the hips hang out over the slip.

### `sim/gaze.ts`

- The head follows the player as far as a neck goes. It is kept in the layer, so it is one step late and never jumps.
- Close by, however low it is bent, it works its face up until the eyes meet yours. Further off the neck stays as broken as it is.
- `holdBack`: a blow carries the head down with it, but not out of your sight. The back holds against that, the harder the lower the head is, and the nearer it is the higher that has to be. Never over backwards.
- The turn is a push on the springs of neck and head, so it arrives with weight.

### `sim/harm.ts`: the wounds of a hit

- `wound`: where it was hit and which way the shot went, in the bind pose, so that the hole stays where it is on the body. No dice: what it looks like changes nothing.
- A shot goes in and, if it was hard, comes out. A blade leaves a cut, never twice in the same place. A blast tears up to three places on the side that faces it. `TEARS`: a bone, and the joint it runs to.
- A cleaver gives the point on the skin itself, also when a wrist crosses the face.

### `sim/hunt.ts`: the chase

- Fast ones do not start fast: they stop, look, then run. Slow ones stop to look now and then. Never in a doorway.
- It sees you when nothing is between you and you are ahead of it. Its eyes are clouded, and what is to the side it only hears.
- `follow`: the one behind waits half a step for the one in front and passes when there is room. Whoever is much faster comes closer, and shoves.
- Out of a run it brakes in time to stand there, and does not start again for the width of a hand.

### `sim/land.ts`

- What has come down in this step, for the sound: the trunk once, with the first of its points, and each hand and knee once. The event object is used again and again.
- One that lands alive says nothing, and a later hit must not play that landing again.

### `sim/layers.ts`: what is laid over the clip

- `NECK`, `BEND`: what carries the face, and how much of its turn each joint takes.
- `breakPosture`: a clip that runs bent low is broken enough, so less of `wrong.ts` shows in it. One that waits on all fours still heaves its back.
- `limp`: it sinks on the bad leg and throws its body over it.
- `turnWithBody`: over a sill the pose is worked out lying down and turned afterwards, but what is laid over it is meant for the body as you see it. That also holds while it slides off: its muscles pull towards the pose as it hung.
- `brace`: the shoulders coil over a bent knee, and the pose eases off also when the wind-up is broken off.

### `sim/listen.ts`

- `harks`: one at a time, and nobody when only a few are left: then you want them to come.
- `listen`: quite still, the ear to you. Then the face is on you, and it comes.

### `sim/pins.ts`: on the harpoon

- The chest is held at this point. Alive it hangs there and struggles. Dead it hangs there and drops when the time is over.
- It ends a blow that was on its way: the arm sinks, and nobody waits for its turn.

### `sim/planks.ts`: at a boarded window

- `tear` is one plank: grip, strain, off. The wrist stays outside and the fingers go over the edge that lies free. After the last plank it stands up again, or goes for you.
- `clawThrough`: hands through the gap. `gropeIn`: with two planks off one arm comes in, the one that does not hold, and feels for whoever is there, past its own face and not before it.
- `feel`: the arm that feels its way in, and the body that leans after it. It sinks back by itself.
- `haul`: it pulls itself up on the ledge until its eyes are in the gap the first plank leaves, and puts its face into the opening. Returns how much is missing. It holds on to the sill, or its arms would lie in the wall.

### `sim/playback.ts`: which clip, how fast

- `even` is the set whose gaits set the pace when `cast` brings others. Whoever has the other clips gets the same game.
- `kept`: the pace at which this clip covers the ground as fast as the body goes already.
- `like`: how long its strides are in the even set, against those of this clip. How fast and how slow it can go, and how soon it is that fast or stands, are measured in those. A gait with longer strides must not bring it sooner.
- `stride`: goes on, or into, the gait at about this many metres a second. `PACE`: what slows or hurries it takes a moment to do so.

### `sim/pose.ts`

- `sleeps`: nothing of it moves any more but the face. `onlyFalls`: no muscle follows a clip any more, the fall alone says how it lies, and its fingers stay as they are.
- `evenFingers`: while it falls each step goes on from the last one, so the turns of the fingers are made length 1 again every time, or rounding would add up.
- `slide`: the joints of a heap are a little out of place. They slide back as it gets up.
- `mouth` goes on top of what the fall made of the jaw. One that plays dead opens its mouth itself.
- `turnOver`: turns the whole body about its hips and puts those over the root, at this height.

### `sim/reach.ts`: where the hands are

- `reach`: what an arm is out for is one of `For`. `Sill` holds something, `Broken` is held out towards you, `Grope` strikes or feels about. An arm can be on its way from one to the other, and each keeps its own elbow. No arm folds up into its own shoulder. The fingers go with the hand.
- `hold`: what the body does to bring its hands to a plank is only seen. Where it stands and how far it hauls itself up go by the pose without it. The hands follow what they are to hold, fast but not at once: they let go when a board breaks, they do not vanish from it.

### `sim/route.ts`

- `straight`: with room for the shoulders on both sides, at the knee, there is no need for a way.
- `lane`: how far beside the straight way this one goes, so that a crowd comes abreast, as much as there is room for. With somebody right in front it goes past them on the side where it already is.

### `sim/sill.ts`: a hand comes over the sill first

- `creeps`: only over a sill that hides the rest of it, and only where you can see it.
- `creep`: it goes down behind the wall, close to it. One hand comes over the sill, slaps down and lies there. Then the head comes up behind it, slowly, the other hand, and all of it. You at the window, or a new board, and it is up again at once (`withdraw`) and does what it does there anyway.
- `layHands`: that hand goes up outside, over the edge, and down. The other one waits below and comes up when the head does, along the wall: through its own shoulder there is no way. The shoulder of the first arm goes up and forward with it, and it lets go of the last board first.

### `sim/spawn.ts`: who comes

- `figure`: one of those of whom the fewest are about. Two of the same beside each other look like copies.
- `unlike`: one of `n` that no other of the same body has just now, or the one that fewest have.

### `sim/stare.ts`

- During the cry the player may have gone behind a table, so the way is looked for again before a charge.

### `sim/stuck.ts`

- Has it come anywhere? If not for too long, it goes back into the sea and comes in somewhere else, where nobody sees it.

### `sim/walk.ts`

- `walked`: what the clip walks in this step. `go` puts into `going` the speed it walked itself: a shove by another is not part of it.
- `halt`: nobody stops dead out of a run. It slows down on its legs first, and stands when they hardly move any more. `out`: how far a blow out of a run still carries it in this step.
- `shift`: moves the root in steps that no wall is thinner than.
- `settle`: puts the root under the hips, for clips that end somewhere else than they began, and goes on with the gait. The picture does not move.

### `sim/windows.ts`

- `measure`: `deep` goes to the face that the planks are nailed to. The ground on the way in is looked up once, so that they walk on it and not on a straight line.
- `atSill`: you are so close inside a window that you see over its sill what is behind the wall. `inside`: how far one of its joints is inside a window.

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
- `tissue`: the last step of its shader holds back the spots on exposed strands that would be as bright as a mirror, and darkens the narrow floor, which the room probes cannot resolve.

## `view.ts` and `view/`: drawing them

Every body is drawn with one call for each body and level of detail. The bones come from a texture that the CPU fills once a picture: two texels a bone, the turn and then place and size. After them come the wounds in the bind pose, the clothes, and where the eyes look. A bone of size 0 pulls its flesh into the joint. That is how a head or a leg goes.

`view.ts` runs a picture. Each file in `view/` owns one thing:

| File                                                          | Owns                                                                         |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `shown.ts`                                                    | `Shown`: what the view needs to know of a body, a loose limb or a loose head |
| `layout.ts`                                                   | where things are in the texture                                              |
| `palette.ts`                                                  | one row of it: bones, cuts, what swings                                      |
| `batches.ts`                                                  | the meshes and the lists of who is in each                                   |
| `sight.ts`                                                    | who is in the picture and how fine                                           |
| `walls.ts`                                                    | who is behind a wall                                                         |
| `closest.ts`                                                  | who has the close version                                                    |
| `contact.ts`                                                  | where a ray meets the skin that is drawn                                     |
| `materials.ts`                                                | the materials and their uniforms                                             |
| `vertex.ts`, `fragment.ts`, `light.ts`, `eyes.ts`, `water.ts` | the shader text                                                              |

- `shown.ts`: `body` is -1 for an empty slot. `stump` is a cross-section on each shortened limb, or the two ends of a loose piece. `fade` is 0 there to 1 dissolved. `face` is how much of each shape the face has, a step ago and now.
- `frame`: `alpha` is how far the picture is between the last two steps, `near` the distance in metres to which the best level is used.
- `warm`: shaders, maps and meshes go to the graphics card when a thing is drawn for the first time, and that takes longer than a picture may. So all of them are in the first pictures, behind the loading screen, as a point, and the first of the drowned comes without a jolt.
- `free`: on low quality the maps of the close versions leave the graphics card. Should they be needed again, they go there again.
- `refine`: takes the close versions in, one for each body. They come after all others, and nobody waits for them. The group it returns is what still needs the light of the world.
- `SEARCH`: for how many of them a picture looks where new wounds meet the skin. After a blast the others wait for the next pictures.
- `tears` is made with the view and not at the first hit, as that takes longer than a picture may.

### `view/batches.ts`

- `LATEST`: after so many pictures without a shadow there is no light that throws one.
- First the versions of every body for the picture, then those for shadows and mirror. A coarser one does there, and other bodies are in them, so each has its own list.
- One list serves all passes of a picture, and each pass draws as much of its beginning as it needs. None at all is no call. The mirror draws the beginning of the same lists that the shadows go through, so those that it shows come first. The mirror is the floor, at height 0.
- `put`: the row is rounded where it is read, so the share of water goes along in the same number.
- `throwing`: how much of a list this light needs, up to the last one that it shines on and whose shadow may fall into the picture.
- The last row of the texture stays empty: whoever is drawn with it is a point.

### `view/palette.ts`

- It serves the picture and the exact contacts. The contacts run before the next step, so they take the pose at `alpha` 1.
- `rim`: a signed plane in bind space and the centre in the world. The two pieces have opposite signs, so the same ring of the sleeve meets on both.
- All that is lost goes to one joint, the one where it came off, and a little into what is left (`SUNK`, in metres), so that the edge turns in and no point stands out.
- `hang`: a strand begins where its bone holds it, as thick as that is and as far out. Detached arms carry no hanging clothes: rope, hair and apron fold up with their hidden parent.

### `view/sight.ts`, `view/walls.ts`, `view/closest.ts`

- `SEEN`: `flesh` is how far it reaches past its joints. `wide` is the field of view in degrees for which the distances are meant: what counts is how large it is in the picture. `keep` is how much further than its distance a version stays, so that nobody flickers between two. `turn` is what the eye may turn, as a sine, until a shadow map is drawn again. `deep` is how far below the feet of one its shadow may land.
- `WALL`: how many rays a picture may ask, how far eye and body may move until it is asked again, how far to the side of the eye it looks from as well, and nearer than what nobody is hidden. `LOOKS`: from the eye to the body, each beside the straight line. All of them must end in a wall.
- A verdict holds for as long as neither the eye nor the body has moved out of the place it was made for, so nobody comes round a corner before he is drawn. Water, glass, gratings and the net gate hide nobody.
- `CLOSEST`: for how many at most, up to which distance in metres at the field of view `SEEN.wide`, and how much longer one keeps it that has it. Head and hands are a mesh of their own with a map of their own, the rest is another with the map of the body. It is used once it has been to the graphics card. A detached head keeps the close version, a loose arm does not.

### `view/contact.ts`

- The capsule only chooses who is asked. A ray through air, hair or clothing that was taken off must fail even when it crosses the capsule of the head.
- The close head and hands replace those triangles in the base body, and the nearer of the two meshes counts.
- With blood off a visible limb can stop a ray even past the end of its shortened capsule.
- A coat moves with the joint it hangs from. Fingers belong to the wrist, and not to the leg that comes before them in the table of bones.

### The shader

- `vertex.ts`: only shortened limbs carry the extra bit, 256 on the fourth number of the attribute `one`. The skin is closed at the rim and not stretched back to a joint. A piece the sea has taken is all in one point, and nothing of a point is drawn. A lid slides over the eye, not through it and not off it (`LID`, metres). `ACROSS` in `layout.ts`: corners in a row of blocks, each block as high as there are shapes, and in it for each shape a change of place and one of the normal.
- `BARE`: under a hat or an apron no light was baked in. Where it is gone, light comes in again. Under a lid the eye is black in the map, and a lid that goes up shows it.
- `PLAIN`, `SURE`: between corners whose normals are opposite, as on thin cloth, the normal runs through 0, and 0 normalized is not a number. The mirror of the wet floor spreads one such pixel over a whole patch. There it takes the direction to the eye. The same trap is in the vertex shader.
- `CREEP`: light creeps round wet flesh, and a little round soaked cloth. Only the diffuse part: what shines keeps its edge.
- `WATER`: where a noise that is drawn out along the body crosses its middle is a line that wanders and never ends: a runnel. It has a round back, so lamp and storm stand in it as one narrow streak, and beads slide down it. Only the one side of each hill is used, or the lines would close to rings. `at` in `runnel` is how far a place is from the middle of the line, from -1 to 1. xyz is how the surface leans there, w how much water. The noise comes with its own slope, for the price of one.
- `FILM`: how wide a runnel is in metres, and from which size of a pixel on it thin ones are too fine to be drawn. `filmAt`: only the few that have the close version get any water, and it is gone before that is exchanged for the ordinary one, so nobody sees it end.
- `EYE`: from `far` on the eyes only glint. At `near` that much (`low`) of the glint is left, and one sees the eye itself. In metres. `EYEBALL`: grey white with blood in it, an iris of fibres with a dark ring round it, milk over all of it, and the shadow of the lid. Under the cloud there is a pupil that has shrunk to a point.
- `PALE`: `much` and `tint` are how much of the colour of a warm lamp their skin does not take, and what a white light looks like on it instead: a little brighter, a little green. `tame` is how much a bright light of any colour is held back on skin. At 0.15 a light of strength 1 loses 13 %, a dim one next to nothing. `window`: before a window the outline comes first and the face when it is through, so the light of the room is less there. Only the indirect light is cut: what comes out of a barrel still lights them as it lights all.
- `WAN`: living skin turns brown under a warm lamp, theirs keeps the brightness and only a part of the colour. All light is added up by then, the baked lamps too, so it is read back from there. Clothes, blood, eyes and what shines keep their colour, and so does all in cold light. Skin right under a lamp is held back a little: the faces in the cold store were white. It is one factor after the other on the light there is, never a part taken off after another, so it cannot fall below nothing.
- `WAN` also puts the small lights on a body close by. A wet eye gets a small sharp light and a wide faint one, which stand for the nearest lamp or window. They are as bright as the light is where the body stands, and their places are fixed in the space of the camera.
- The rest of a body is wet through, and the lamps hang above it: what light there is lies on every ridge that turns up, and breaks on the fine surface.
- A runnel is a lens that stands upright: whatever is bright in the room, high or low, is one narrow line on its back. The line of the lamp is where `lean` is -0.26, the line of the storm where it is 0.32. The one of the storm is as strong as `storm`, like the wet edge, and in a place without any light there is none.
- `SURFACE`: cloth drinks the water and goes dark, by up to a quarter. Pale skin only shines, and loses 5 % at most.
- `iris` and `pupil` are circles where the ball of the eye faces the way it looks. `ahead` is the cosine between the two, in the space of the bind pose. For a normal without a length it is 0: no iris there, and no dot of a pupil.
- `hollow` is how much of the light of the storm gets to a place: 0 in the mouth and behind the eyes, 0.35 in thin hair, 0.06 in weed. Only the close version reads it from its map, all others start at 1.
- `CLOSE`: the fine surface has dirt in the depths, which are darker, and water on what stands out, which is smoother. `wade` is the share of water that `put` in `view/batches.ts` adds to the row times 0.4. Runnels go down what stands upright in the bind pose. On the rest the water lies flat, so there are none. Hair and weed get none either.
- The blades of weed are so thin that they would glitter under a lamp, so their roughness is 0.5 at least in the close version.
- `lean` is how far the fine surface and the wounds turn the normal to the side, as one sees it: x in the space of the camera.
- `storm` in `GLOW`: the storm lies on every wet edge. Outside it is behind them and counts in full. In the hall it is 0.45, or one on the floor is lost in the dark. `WAN` reads it as well.
- The blue of the roughness map says what a place is: 1 an eye, 0.7 teeth and tongue, up to 0.4 how thin the flesh is. The noise of the file is up to 0.1, hence the lower edge of the eye: without it all of them glowed in patches. `thin` starts above that noise too. In the red of a ribbon of hair or weed is where there is something of it.
- `alphaToCoverage` gives hair soft edges: how much of it is in a point goes into the samples of the picture.
- Ribbons have the normals of what they hang on. From behind those point away, and weed seen along the body has them square to the eye: all of it would shine like tin. So they are turned to the eye.
- No branch may ask for a derivative, so those are read before it.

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
- `openTear` opens the skin only if this view has a matching, closed interior. `Tears.apply` says so: it adds 2 to the damage in `split.w`. The projection is in bind space, so it follows every fold, including the layers below.
- `splitAxis`: the split lies in the plane square to the shot, in the bind pose. Its projection on a sloped surface stretches along the line of fire.
- `onSurface` fades a mark along the line of fire, so a shot that grazes a sleeve does not stamp a second hole into the chest behind it.
- `inward` is the way of the eye into the body, in the bind pose. It follows from what a step of a pixel is there (`bx`, `by`) and in front of the camera (`vx`, `vy`).
- `trickle` is blood that runs: threads that wind a little, get thinner further down and end in a drop. `u` is across, `v` is down.
- `hurt`: `noise` is any noise from 0 to 1 that the pixel has already. Where a limb came off (`vStump` above 0) there is a torn edge, then flesh in lumps, and the end of the bone in the middle.
- `hurt` has two loops over the marks: the first for a pixel that is larger than `AFAR`, the second for all others. So a whole distant body skips the parallax, the threads and the droplets.
- The second loop finds where the eye meets the bowl of the wound. The line of the shot stays fixed, while the sides of the wound follow the direction of the split. Bone is only its broken edge, here and there, and flesh stands up round the hole.
- In cloth irregular cracks run out from the split, and alternating bunches of threads are pulled up into the light. Fabric wicks outward, and down first. The fringe stays broken, with small beads that separate from the main stain.
- The last stain in `hurt` is what a body brought with it (`spill` of its outfit): from the mouth down the front, wide below, and long dry.
- `bleed` puts the colours on. Dry blood is dull and dark. The freshly soaked edges and the light frayed fibres still pick up the lamps of the room.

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

A test has the name of the file it is about: `test/zombies/sim/planks.test.ts` is for `src/zombies/sim/planks.ts`.

What holds for all of them: they run in Node on a small test level, with the free clips and, where they are on this machine, with the private ones too. A clone of the repository alone does not have the private ones. Many of them measure anew what the source works out, on purpose, so that a mistake in the source shows.

- `stage.ts`: a run without a browser. The test level, a player who walks a route, rules that count boards, and the simulation. `up` puts the same level on another storey. `dress` changes the files before the run, for example with other clips.
- `level.ts`: two rooms with a doorway between them, a third one behind a closed door, tables, four windows and a slip. Boxes only, with the same promises as the real world. `dev/zombies.html` uses it too. A wall takes holes as [centre, width, sill], and a sill of 0 is a doorway.
- `hunter.ts`: one that has come in and is after the player, and a shot at one of its bones.
- `stubs.ts`: what the drowned need from other parts, in a few lines, so that tests and pages do not reach into other folders.
- `overlap.ts`: how far bodies are in each other as they are drawn. A `Tally` counts one kind of overlap: how deep, how often, and how long without a break. `inside` is the depth in metres that counts. Call `turn` at the end of a step: whoever is out of the other begins anew.
- `clasp`: speaks of hands the way the stations do: one plank after the other, one hand after the other, and only one across a wide gap. The same planks have to go at the same steps with and without hands.
- `crowd`: before `crowd.ts` existed the shares were 6 to 14, 11 to 16, 3 to 15, 0 to 4 and 2 to 12 %, for up to 9 seconds without a break.
- `death`: a sole may roll over its toes, so of ankle and toe the one that moves less counts. One that ran on all fours had its hands on the floor before.
- `drops`: runs past the first pictures, in which a point without size is drawn for the shader. Each drop is compared with itself in the two pictures before. What falling adds is allowed, plus half a millimetre for the moment it lets go, a sixth of a drop. What is written has to go to the graphics card, or the last drop would still hang there.
- `elbow`: angles are measured anew in degrees, and an arm that is nearly straight has none. Bodies that are put back into the sea are left out.
- `face`: one plays dead only among others, so it needs company. The plain skeleton has only limbs from the right arm on.
- `fall` and `sim/die`: the head of one that walks bent over is lower, so it is asked only once the blow is over. Three of the seeds once failed.
- `fall`: the cut can happen while the leg is in the air. Same body and same blow, and only the hidden joints are pushed back into the floor.
- `fall/shoulders`: the limits are soft. A part of what is over is taken back in each round, so an arm against its limit is over it by up to one degree in its swing and five in its turn.
- `fall/soles` and `sim/walk` and `sim/listen`: the floor may lift the toes on top of the limit. `apart()` takes 0.6 of a distance before it moves the body. For one second the test puts what the body looks at two metres beside the player, because of `attend()`.
- `fall/waist`: bodies that lie are each turned about their own chest, so that they are only turned and not pushed.
- `files` and `view/closest`: corners that share a place to a hundredth of a millimetre count as one. Under the cuffs of the diver the tool took the skin away, so a hand ends there. The row after the last one belongs to nobody: a point there brings shader and maps to the graphics card.
- `heap`: the bars are written down anew. It tries seeds until one lies, another lies on it and a third one hunts, and remembers which seed that was. One is laid out with the hips level and the shin well above, or another bone would touch first. The search is slow, so the runner has to hear of each try.
- `heft`: of the hands that are behind the wall, those just sinking over the edge are left out, because they slide out.
- `impact`: the same walker in the clear aisle each time, with the same phase of the gait, compared with a centre hit to take out the usual sway. Two pellets out of ten give 60 % of the 8.5 m/s of a full shell. Light, steep rounds let the grip return before the brace wears off.
- `leg`: measured on the drawn bones, in degrees: how far the thigh swings and turns, how far the knee of the skin bends beside that, how far the toes point beside the front of the shin. Null where the knee is nearly straight or the foot points along the shin.
- `limb-hit`: the same phase of the gait with the other side struck, so that travel, the shared recoil of the torso and the normal bend of the walk cancel out. The retreat of the upper arm is measured against the ribs, with the collarbone. Weapons lend their vectors until `damage` returns. A single bad pose must never pass as a visible reaction.
- `motion`: the legs of a gallop whip round fast frame after frame. A foot that jumps does it in one frame, with slow frames beside it.
- `outfits`: the bodies have to be the same bytes, with not one more to download.
- `scare`: a tenth of a second after a step aside the eyes have come nearer to you than the face has. The twitch before a grab is measured in the legs, which the lifted hand does not move.
- `sever`: shin and boot are put in front of the torso, so that the broad pass over the capsules still lets the ray in once the end is cut away.
- `sever`: the shipped bind pose, two metres in front of the eye and in the open. The bone is square to the view, so distances on the ray are exact. The plain mesh has one capsule for the whole forearm with the finger tips.
- `sim/playback`: clips that cover the same ground in half the time. Without a common pace these could be hurried to 6 m/s and never go below 2.
- `sim/pose`: a jump is a step much longer than the one before and the one after it. Shoves by others do not count, nor that the root is put under the hips after a climb or after getting up.
- `sim/roster`: a second run on the same page uses the bodies of the first one, and nothing of the last life may show. Resets in the order core does: the dice and the clock first.
- `sim/stare`: the aisle below window `w1` is free down its length. A step behind the packing table, to the right of the player, breaks the line of sight.
- `skin`: loads the shipped triangles and weights without their pictures, so the loader can read the file in Node. Close detail counts only once its warm-up picture is over. With blood off an arm stays visible and has to shield the face.
- `skin`: different depths make a wrong version of a body, or a reversed order of hits, show.
- `swing`: lists anew what a strand can lie on, from joint to joint and how thick.
- `view/sight`: nobody is hidden before all rays have been asked. From the sill of the second window the first thing a ray meets is the sea, and only its kind keeps the one in the water in the picture.
- `view/water` and `view/light` and `view/eyes`: the noise of the shader in numbers, with its slope and its height. Water is a thread in metres, not a hose. The flash of a gun is direct light, and none of it is taken. Thin flesh goes up to 0.4 in the same channel, an eye is 1.
- `wounds`: a slow and simple search over every triangle stands against `skin.ts`. The pattern stays on the torso, because an arm in front can break from a direct hit of its own. The shader stops at the first empty mark. Only the indexed triangles of a picture count, since the pool still holds old vertices.

## Tools: `tools/zombies`

### `clips.ts` and `motion.ts`: the motion

- `clips.ts` builds `public/zombies/clips.bin` and `clips.json`, the free motion: `node tools/zombies/clips.ts <folder with the BVH files of 100STYLE> <folder with the GLB files of Mesh2Motion>`. 100STYLE is motion capture by Ian Mason and others (CC BY 4.0), the clips of Mesh2Motion are CC0. See `ASSETS.md`.
- `clips.ts`, `gait`: the best loop of 0.9 to 2.6 seconds, or of the bounds the call gives, as the runs do, in the whole take. The walker goes up and down the room, so it looks at a stretch in the middle of each way, where the path is straight.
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

### The bodies: `bodies.py` and the files beside it

- `bodies.py` builds `public/zombies/bodies.glb`, `close.glb` and `rig.json`. It runs in Blender as a Python module: `pip install bpy==5.3.1 numpy pillow`, then `python3 tools/zombies/bodies.py [--only 0,2] [--size 1024]`, which bakes into `--work`, and then with `--assemble`, which writes the three files. `--preview out.png` only draws a body. It needs the add-on MPFB 2.0.18 (extensions.blender.org) and the CC0 asset packs listed in `ASSETS.md`, unpacked into the user data folder of MPFB.
- `python3 tools/zombies/bodies.py --sizes` writes only girth and hem from `bodies_list.py` into `rig.json`, without a bake.
- Every body comes from MakeHuman's base mesh, wears CC0 clothes, is aged, soaked and torn by the shaders in `bodies_look.py`, and is baked to one atlas. Coats, aprons, hats, hair, weed and barnacles are made in `bodies_extra.py` from the shape of the body itself, so they fit whoever wears them and take their weights from it.
- The result has no Blender skeleton: only joint positions in `rig.json` and joint numbers with weights on the vertices, because the game poses them itself.
- Besides its three levels each body gets a close version for the nearest few: head and hands as fine as they were made, with an atlas of their own, a tongue and hair of thin ribbons, and the rest of the body cut off along the same edge.

`bodies.py`

- `REST`, the numbers of the close version at the top: triangles of all that is neither head nor hand, triangles of the teeth, and the size of its atlas.
- `express`: how far each shape of the face moves each corner of the skin goes with the mesh from here on, through every cut and split. The left of a body is +x.
- `make`: the jaw takes its weights from another rig of the same mesh, so that a mouth can open.
- `atlas`: strands and shells all share one piece of the atlas, of a fixed size in metres. Texels go where the player looks close up: face and hands get more, boots and hair less. One factor for each island keeps it whole, the middle value inside it. The inside of the mouth and what lies behind the eyes is in the dark and stays small, so that the face gets the room. The close version is twice as fine at the nose and coarser towards the back of the head.
- `weights`: by the bones, and behind them by the points that swing. The jaw takes its share, and what the other bones had is scaled down to make room.
- `arrays`: what the game needs of a mesh. `keep` says for each corner whether it takes the normal that was stored with it. Corners at one place count as one for the shapes of the face, whatever the maps do there. The corners that move come first.
- `close`: cuts the joined body in two. Both halves keep the corners along the cut, and those next to them stay where they are. Where the mesh is coarse, on the skull and the hats, its outline has corners: an edge that lies more than a third of a millimetre beside the curve through its ends is split, and the new corner is put on the curve. The cap of hair ends in the skin and not above it, or it looks like one that can be taken off, and its edge is a curve, so the first three rows go to the middle of their neighbours. The teeth are finer than anyone sees and are thinned out. Hair is lit like the head it lies on. What grows on the face goes where the skin under it goes.
- `close`, the bake: each ribbon of hair is threads with gaps, but to the bake it is a board that keeps the light from the face. So they are somewhere else meanwhile.
- `draw`: the body from four sides and its face, with the materials as they will be baked. `sizes`: what the game widens its hit capsules by.
- `upright`: where front and back of thin cloth were merged, their normals cancel each other out. A normal without a length is no light but a hole, so such a point takes the normal of the largest face it is in.
- `Glb`: meshes that share a few maps, with only what the game reads. `few`: an accessor of which only the rows that are not 0 are in the file. `mesh`: a normal needs three bytes and has four, so the piece of clothing goes into the last one. A normal can turn by more than 1, so half of the change is stored.
- `balls`: middle and radius of both eyes, so that the game can lay a lid on top of them. A lid that moves in a straight line would go through.
- `relax`: nothing moves along the cut, or it would gape. Two units pull the same skin over itself beside the nose, which makes a hard bright edge: there the movement is spread over the neighbours until no triangle turns over. Not the lids, which have to fold.

`bodies_list.py`: who is under the water, data only

- The bones in the order of the files. Fingers come last: the game poses them by a curl and skips them far away.
- `FACE`: what the sea did to every face: eyes sunk in and open, cheeks and temples hollow, lips drawn back from the teeth. `SHAPES`: what a face does, as expression units of MakeHuman and how much of each. `src/zombies/face.ts` mixes them in this order. With a side, only that half of the face follows.
- For each body: `hem` is how much wider than the leg the cloth is for a shot, at thigh and calf. `shape` are the macros of MakeHuman, 0 to 1. `wear` is kind, asset and look (the looks are in `bodies_look.py`). `face` is what differs from `FACE`, `extra` what `bodies_extra.py` hangs on them.

`bodies_extra.py`: what no wardrobe has

- `Fit`: the body as something to hang things on: the nearest place on it, the weights there, and how wide it is all round. What is added becomes part of what other things lie on. Only so many things of one body may swing, each on a point of its own.
- `swing`: a point that hangs on a bone, or on another such point, from the middle of `ats` to the middle of `tips`. For the close version it is there already. `links`: cords that bend half way have two points, the second on the first.
- `round`: the radius all round at height z, the hull of torso and legs with whatever is worn. Angle 0 is in front.
- `tied`: what swings hangs on what is at its root, and not on what it lies on further down. `strands`: fast at the root, free from 0.42 of their length on.
- `legs`, `skirt`: the thighs push cloth that hangs from the waist, and a point before and one behind let it swing. An apron over a dress hangs on the same two points, for with a pair of its own it would swing through the dress. Below a hole nothing hangs. `lined`: the same cloth again from behind, so that it can be seen from inside.
- `tube`: round or flat strands along paths, all on one strip of the atlas, clear of what lies beside it. With `tile` every step has all of the strip, for a rope, whose twist begins again after each.
- `hang`: a wet strand goes down, lies on what is under it and drips off where that ends.
- `scalp`: a cap of hair close to the skull, so that no skin shows between the strands. `ribbon`: flat strips seen from both sides. Only every fourth of them may hang before the face, or nobody sees it.
- `locks`, `kelp`, `cords`: hair, weed and ropes again for the close version: thinner ribbons that the atlas splits into threads, flat blades with a torn edge, and three strands laid round each other with ends that come apart.
- `lower_teeth`: the lower row and the tongue go with the jaw. 32 of the pieces are teeth, in two rows, and the largest is the gum of both: each corner of it goes with the nearest tooth.
- `cap`: a soft crown that hangs over the band and sags to one side, and a short stiff peak. `gumboots`: the shafts only, the feet come from the shoes underneath. `souwester`: each ring is a share of the radius, the height above the band, and how far the brim is out. `apron`: bands from the bib over the shoulders. `specs`: what is left of a pair of glasses.
- `corselet`: the breastplate of a hard-hat diver, with the ring where the helmet was screwed on. From the neck down it goes to the middle of the chest in front and behind, and only over the shoulders at the sides. Through the hole of the neck a search would hit the far side. Metal does not follow every fold, so it is smooth, but never inside what is under it. `hold`: one piece, but it gives where the shoulders push, or they would come through.
- `lead`: two slabs on cords, one before and one behind, and the end of the air hose. Rubber keeps the bend that it had on its reel.
- `weed`, `barnacles`: `spots` are from which side, the height as a share of the body, and how long, or how wide and how many. With `sunk`, strands begin as a point in the cloth, for an open end catches the light, and hang on the trunk, for on an arm they would rise with it. Each bunch swings by itself, on the bone that holds most of it. A barnacle is a round cone with a sharp lip.
- `cut` takes away what is always hidden under the things worn over it. `tear` rips the ends of trousers or sleeves.

`bodies_look.py`: what sixty years under water did to them

- `veins`: where a smooth noise crosses its middle is a line that wanders and never closes into tiles.
- `look`, skin: dark as a whole, pale and swollen in ragged patches where the water was at it longest and the upper skin came off. When the heart stands still the blood sinks: blue-black in hands, forearms, feet, lower legs, the back and the underside, with a ragged purple edge. Veins show through as they rot, a wide soft one in its own stain and a net of small ones. Bites are given from the mouth: across, back, up, and how wide. Nothing is left between the skin and the ribs.
- `look`, cloth: water drains to the hems and the cuffs and stays there, nearly black below, with a ragged tide mark of salt and silt above it. The cotton shirt has a print, so it gets plain cloth instead.
- `look`, the rest: barnacles have slime at the foot, grey plates with grooves, a chalky lip and a dark mouth. Metal is dull where it stands out and has verdigris in the rest. Rope is tarred hemp, three strands of fine yarn that runs across the lay, and its pattern ends as it begins, because every step of a rope has all of it.
- `look`, ribbons: a bundle of threads that end one after the other. The root is as ragged as the tip, and the edge of the strip is empty, or its outline shows. Weed is dark olive with a paler rib, thinner and lighter towards a torn edge, with holes where it rots. How dense it is there goes where the roughness is.
- What lies under stiff things comes out from under them when the body moves, so with `open` it must not be black.
- The blue channel says what a place is: 1 an eye, and in the close version 0.7 teeth and tongue, and up to 0.4 how thin the flesh is, so that light comes through ears and nose. Lids, lips and cheeks are thin too, for the head is hollow, but behind them is no lamp, only the skull. So the ears and the nose alone.
- `dress`: what is only for the close version is made last, so that nothing else changes its place.

`bodies_parts.py`: which piece of clothing every corner belongs to

- `python3 tools/zombies/bodies_parts.py public/zombies/bodies.glb OUT.png` draws a picture to check it by: all bodies coloured by piece, the finest level from both sides, the coarsest from the front.
- The game needs it to colour copies apart and to take a hat off one of them. It is known from what the corner was made of, but for two things: the suit of the clerk, whose jacket and skirt are one piece of cloth (the blouse under it is white), and barnacles, which go with what they grow on.
- The kinds: what stays as it is, two cloths, what they wear on the head, what hangs on them, strands, kelp, boots and gloves. The same cloth or cord can be another piece, by body and by the name of its material: the oilskin hat, the cord round the apron, the cords that hold the lead. Blender puts a number behind the name of the second of a kind.
- `islands`: corners that hang together. The atlas has cut the mesh at every seam. `vote`: a triangle must not have two pieces, so an island goes as a whole.
- `pieces`: `best` are the corners and pieces of the finest level, and all other levels take theirs from it.

### `detail.py`: the fine surface

- `python3 tools/zombies/detail.py [OUT.webp]` makes `public/zombies/detail.webp`. It needs numpy and pillow. Made of numbers alone, nothing in it comes from a photograph. `src/zombies/fine.ts` knows its size and its edge.
- Four heights, one below the other, each of them tiles. Skin that has soaked: soft wrinkles that run along with each other and fork, fine plates between them, and pores (8.5 cm). Woven cloth: over and under, 34 threads each way over 10 cm, none as thick as the next. Wet cloth that hangs: long folds that run down, fork and end, with short ones across (60 cm). Strands: threads that stick together in locks (8 cm).
- Each has a little of its other end above and below, or WebP would mix the last row of one with the first of the next.

### `paint.py`: is the paint dark enough?

- `python3 -I tools/zombies/paint.py [folder with bodies.glb]` reads the files that the game loads, at every corner of every body. Skin is to be dark, with pale and black in it. What they wear is to be darker at the hems than at the shoulders, for it is soaked from below. It ends with 1 if one of them is not. Something that is not a number is no pass either.
- The limits are brightness, 0 to 1 as light: the middle, and how many times brighter the light tenth is than the dark one. A hem has at most a share of the brightness of the shoulders, on the average of all six.
