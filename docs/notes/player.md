# Notes on the player

What the code of `src/player/` and `test/player/` cannot say by itself: reasons, units, traps and measured numbers.

Lengths are metres, times are seconds and angles are radians unless a line says otherwise.

## src/player/help.ts

Aim help for thumbs: gamepad and touch only, never the mouse. It is two small things and no snapping. Over a body the look is slower, and while the player moves, the view follows a part of the way that body moves across it.

- `HELP` has the radians round the middle of the view in which it helps, how far it reaches, how much slower the look gets and how much of the way it follows.
- `slow` is what the look is multiplied with. `step` adds what it follows to `turn`.
- It does not help through walls. That is looked up a few times a second, which is enough.

## src/player/index.ts

The body the player looks out of: walking, falling, health and the camera. The position moves in steps of 1/60 s and is drawn between the last two. Look does not wait for a step: it goes straight into yaw and pitch on the frame it arrives, so that aiming has no lag on a fast screen.

- **`Body`.** What `src/weapons` needs to know as well. Everybody else uses `Player`.
  - `crouch` is 0 standing to 1 crouched. `breath` is 0 to 1, what is left of the sprint.
  - `stride` is the steps walked: a foot lands at every whole number. Its neighbour is the same between two steps of the clock, for everything that swings with the stride.
  - `pace` is 0 standing still, 1 walking and about 1.5 sprinting, softened.
  - `turned` is the radians turned since the last drawn frame, for the sway of the gun. `surge` is metres per second gained since the last drawn frame, along the view and to its right, for what trails behind the body.
  - `down` is the seconds left on the floor with Second Wind.
  - `away`: the camera is somewhere else for a shot, or came back within this step. No press counts, and nothing turns the view.
  - `steady`: not sprinting for a moment, for a shot, a knife or an aimed gun.
  - `kick`: the aim hangs for `hold` seconds and comes back by `rate`. A shot also drives the shoulder back at `drive` metres per second.
  - `punch` is a blow to the eye that turns nothing: the picture jumps closer by this share and tilts by so many radians, and is most of the way back within a tenth of a second.
  - `dash` goes at this speed for so many seconds, for the lunge of the knife.
- `SOFT` is how long the view takes to begin its way back after a shot.
- `carry` is the weight of the head: it trails the legs. `shoulder`: the slide starts moving at once, and the shoulder takes the weight one step later. `aim` is where the kick wants the view, and `shown` how much of it is on screen. `dip` and its neighbours are only for the eye, never for the aim.
- **`hurt`.** The view is knocked away from where the blow came from.
- **`kick`.** Half of the kick is on screen in the very frame of the shot, and the rest follows within three.
- **`frame`.** Everything the camera does by itself goes by the clock of the simulation: it holds its breath with a hit stop and in the pause.
- **`turn`.** Pulling down against the climb of a gun uses the climb up first. Otherwise the view would dive when the kick recovers.
- **`settleAim`.** It lets go softly: from almost still to its full rate within `SOFT` seconds, most of them before the end of the hold.
- **`heal`.** Health is full again `regenWait` + `regenTime` after the last hit, however much was gone.
- **`walk`.** Crouch is held, and standing up waits until there is room for the head. A sprint goes forward only, until out of breath, and then, while the key stays down, not again before some of it is back. Speed goes to the wanted one along a straight line, so that a turn does not swing wide. What was gained in a step is no more than legs can do, so that a wall or a lunge is not a blow to the neck, and little at the pace of a walk.
- **`room`.** Is there room to stand up, over the whole width of the body?
- **`travel`.** The body goes in pieces shorter than half its width, so that no speed carries it through a wall. Stopped by something low, it tries again from a step higher and comes down on it. Walking down a step or a ramp it stays on it, rather than fall for a few frames. What a wall took away is gone, so that nothing is stored up against it.
- **`draw`.** All of it is between two steps, also how far the sights are up: in slow motion there are three pictures or more to a step. The bob is a centimetre or two of the stride: enough to feel feet, not enough to read as shaking. The eye is lowest when a foot lands. The recoil moves the camera along the optical axis, so that the target stays in the middle. The player's eye, movement and ray origin stay alone even during sustained fire.

## src/player/spring.ts

Damped springs, solved exactly instead of step by step: the same motion at 30, 60 or 144 frames a second, and never unstable.

- `hz` is how fast it answers. With `damp` 1 it comes to rest without swinging, and with less than 1 it swings past.
- `ease` moves a towards b by the same share in the same time, whatever `dt` is. `toward` goes to b at a fixed speed and stops there.

## src/player/tune.ts

Every number of the player in one place.

- `jump` is how much of the kick of a gun the view takes. An edge that jumps flashes as a lamp does, so with fewer flashes it is half.
- `ground` is metres per second gained in a second. `gather` is the same above the speed of a walk: the legs have to gather a sprint.
- `coyote` is how long after the edge a jump is still allowed. `early` is how long a press before landing is still taken.
- `downFor`: with Second Wind, the time on the floor. The number after it is how long one is safe once up again.
- `land` is what the eye does with a landing: how fast it goes down after a fall at this speed, and at its square.
- `carry`: the head stays behind when the legs start and goes on when they stop. The number after it is how far it leans into a sprint.
- `punchMost` is the most that shots may pull the picture closer, as a share. `recoilTravel` is the most that a shot moves the eye back.

## Tests

- **`room.ts`** is a room of boxes and a few dummies, so that the player and the weapons can be tested and tried while the real parts are stubs. `move()` is naive on purpose: it jumps to the end of the way and only then looks what it is stuck in. A caller that asks for too long a way at once goes through a wall here, which is what the tests are after. The dummies are bodies made of a head, a chest and legs. `Keys` are keys that a test holds down. `random` gives the same numbers on every run. The context has the real player and weapons put in by the caller.
- **`slow.test.ts`** is about bullet time and shots: steps come three or more pictures apart, and the camera may be somewhere else. In its `frame` a press is gone after a step, as in core. During a shot trigger and aim key stay as they are: held from the hip, and the aim key let go when it was aimed. From the step after it the aim key counts again. The trigger does not, because it was never let go.
- **`weight.test.ts`** is about the weight of the body: what the eye and the gun do when it starts, stops, lands and turns, and what they must never do to the aim.
  - Only the direct child of the rig is the rifle, since a shotgun also has a moving part named lever.
  - Places in the picture are in per cent of its height from the middle. What one lays on the mark is the rear sight, or the bead of a gun that has nothing else.
  - A hit stop can draw the same instant of the simulation many times.
  - The gun floats up in a fall and is driven down by the floor. A step of the clock is a tenth of a step of the foot. Out of a sprint the sights begin to come up a little later.
