# Notes on the core

What the code of `src/contract.ts`, `src/main.ts`, `src/core/` and `test/core/` cannot say by itself: promises between the parts, reasons, units, traps and measured numbers.

Lengths are metres, times are seconds and angles are radians unless a line says otherwise.

## src/contract.ts

The one file every part of the game agrees on. Each part lives in `src/<part>/` and exports a create function. Change the contract only in a pull request of its own that says which parts it touches: other people are building against it.

- World Y is up. Yaw 0 looks along -Z and positive yaw turns left, as in three.js.
- The simulation steps at a fixed 60 Hz (`STEP`). Drawing happens once per frame, after the steps.

### Words

- A round is called a tide. Between two of them is slack water.
- **`SpecialTide`.** A tide with something about it. `fog`: you see less far. `rush`: fewer of them, and fast. Rules decides, and warns in the slack water before it.
- **`Habit`.** Something the drowned learn on a late tide and keep for the rest of the run. `planks`: they pull them off two at a time. `sides`: each lot comes in at two ends at once. `low`: some crawl in from the start. `rest`: slack water is short from now on.

### Events

Events are facts, sent after they happened. Never use one to ask for something: call the part that owns it.

- **`quality`.** `ctx.quality` has changed while the game runs.
- **`graphics:restored`.** The browser took the graphics card away and gave it back. Textures and meshes come back by themselves. What was drawn into a target once, like an environment map, has to be made again by its owner. Whoever needs time for that hands in a promise with `wait`: nothing is drawn and nobody can go on until all of them are done.
- **`run:over`.** From rules. `main.ts` keeps the simulation running for a moment and then shows the screen `over`. `scrip` is all that was earned in the run, not what is left of it. `special` is the kind of the tide it ended in. `left` is how many of that tide were still to come or still up. `streak` is the most put down in a row without being hurt, `combo` the longest combo, and `before` the best of all earlier runs.
- **`tide:clear`.** `learned` holds from the next tide on. Each habit is told once, and never in the slack water before a special tide.
- **`lightning`.** From world: a stroke over the sea begins to flash. It comes once for every stroke that is drawn and for nothing else. In a run it comes from `step()`. In the opening shot, where `ctx.now` is below zero, it comes from `frame()`. With `settings.fewerFlashes` it comes for the slow swell as well.
- **`scrip`.** `amount` is below zero when it was spent.
- **`weapon:fire`.** `eject` is where an empty case leaves the gun. It is missing when none does, or when the case only leaves with `weapon:cycle`.
- **`weapon:cycle`.** The pump or the lever is worked after a shot. It comes in the moment the hand moves.
- **`weapon:jam`.** From weapons, for a gun whose bolt gets caught. `stops` comes with the shot it got caught on, right after its `weapon:fire`. The click that finds it out is a `weapon:dry`, also from a trigger that is still held, and no round is lost. `racks` is the next pull, and a hand goes to the bolt. `clears`: the bolt has run home, or the jam was cleared without a rack, in a reload or by a crate. A gun that is put away stays jammed.
- **`weapon:handle`.** From weapons, for what the hands do with the gun between the stages of a reload. It is always the gun in the hand, and when the reload is broken off nothing more is sent.
  - `drop`: an emptied magazine or the spent shells of the pump leave the gun by themselves and will fall.
  - `knock`: a hand hits the gun once more, at the contact.
  - `spin`: a turn around the finger begins.
  - `throw`: the gun is thrown shut with one hand, at the moment it snaps shut. On the pump and the lever it comes before `weapon:reload` `rack`. On the flare gun it comes in the last stage, after `rack` if the gun was empty and with no `rack` otherwise.
- **`blast`.** Something went up, like the round of the flare launcher. The damage is already done, through `zombies.blast`.
- **`weapon:swing`.** From weapons, for a blade that has a slot of its own: it sets out. Whoever is in its way gets a `zombie:hit` each, a little later. There is no `weapon:fire` and no `melee`, which is the knife. `heavy`: from above, with both shoulders. `side`: 1 from right to left, -1 back.
- **`foreman:rise`, `foreman:down`.** Rules marks one runner per tide. Only a kill by the player earns the key.
- **`combo`.** From rules: `count` of them went down in a row. `over` comes once, when the row has ended. `seconds` is how long there is for the next one, in `ctx.now`, and it is missing together with `over`.
- **`moment`.** From rules: something worth slowing down for, see "Moments" in [DESIGN.md](../DESIGN.md). `multi`: several down at almost the same time. `close`: a kill at arm's length with little health left. `last`: the last kill of a tide. `combo`: the count of a combo has come to `MOMENT.first` or to a multiple of `MOMENT.every`. `id` is the one that matters and `dir` the way the shot went. `safe`: nobody else is up and nobody comes for some seconds. It is sent whatever the settings say, but at most every 12 s, and near the end of a tide only for the last kill. fx decides whether anything is shown.
- **`zombie:land`.** From zombies: a part of a dead one has come down on something, a knee, a hand or the weight of the trunk. It always comes after its `zombie:die`, for each knee and each hand at most once and for the trunk once. One that is gibbed sends it for what is still on it. What lay on the floor already, or is laid down gently, sends nothing. So do not wait for one: a crawler may end without any. `at` is only good during the call. `speed` is downwards, in metres a second.
- **`door:machine`.** From stations: what one hears of the machine of a door that has a motor, see `Stations.machine`. It only comes after the `door:open` of that door, from `step()`, and in this order. `at` is only good during the call.
  - `contactor`: the switch in the box pulls in.
  - `motor`: it starts, and runs for `seconds`.
  - `chain`: its slack is out and it goes tight.
  - `free`: the bottom bar lets go of the wet floor.
  - `slat`: one hangs in its guide and jumps out. This may happen more than once or not at all.
  - `off`: the limit switch has opened the contactor.
  - `stop`: the brake holds, and everything swings out.
- **`buy`.** `level` is only there for a gun that was owned already and has been overhauled: the level it has now, from 1.
- **`crate`.** `seconds` is how long the stage lasts.
  - `lift`: the crate comes up.
  - `roll`: it opens. `weapon` is what it will show, and none means something drowned.
  - `offer`: `weapon` can be taken.
  - `taken`: the player took it.
  - `sunk`: it goes down again, with a weapon that nobody took or, without one, with something drowned.
  - `move`: `at` is the new place, a spot of `world.crates`.
- **`pickup:drop`.** `seconds` is how long it lies there. After that comes `pickup:gone`, unless it was taken.

### `Ctx` and `Part`

`main.ts` makes one `Ctx`, creates every part in the order of its fields and then calls `init()` on each. A part may keep `ctx`, but it may use another part only from `init()` on, never inside its create function.

- **`practice`.** True only during a weapon practice run, including its pauses and its result screen. It is set before the parts reset.
- **`now`.** Simulation time in seconds. It stops in the pause. The time between two steps, for drawing, is `now - STEP + alpha * STEP`. Below zero it is the time before a run, while the opening shot plays: pictures are drawn and nobody takes a step. In the first `step()` it is `STEP`.
- **`random`.** Seeded, 0 to 1. Rules and AI use this and never `Math.random`, so that the tests can replay a run.
- **`assets`.** Loads through one manager, with up to three retries and with progress for the loading screen. Paths are relative to `public/`.
- **`Part.init`.** Loads files and builds meshes. The `init` of every part runs at once.
- **`Part.reset`.** Back to the first second of a new run.
- **`Part.step`.** One simulation step of `STEP` seconds. It is only called while the screen is `play`.
- **`Part.frame`.** Once per drawn frame, also in the menu and in the pause. `alpha` is how far between the last two steps, 0 to 1. `dt` is wall-clock seconds since the last frame, at most 0.1. Hit stop, slow motion and the pause do not slow or stop it. So what belongs to the simulation moves in `step()` or by `ctx.now`, not by this `dt`.
- **`Part.dispose`.** Optional teardown hook called on non-persisted `pagehide` before `disposeGraphics` releases the scene and loses the WebGL context.

### `Assets`

- There is one shared result per path and options, except for `pixels()`. Clone a scene before you change it, with `SkeletonUtils.clone` for a skinned one.
- **`pixels`.** A picture to read or cut up, already decoded, the first row at the top. Every call decodes it anew and gives you your own. Call `close()` when you are done: a large one is 64 MB. To put a picture on a surface, take `texture()`.
- **`optional`.** For the files in `public/local/`. Null when the file is not there, and also when it is there and cannot be loaded or read: then the console says so as a plain message, never as an error.

### `Input`

- **`move`.** -1 to 1, x right and y forward. Keyboard, gamepad and touch all end up here.
- **`takeLook`.** Radians since it was last read, already scaled by the sensitivity. Reading clears it.
- **`pressed`.** True for everyone who asks during the one step after a press, then gone.
- **`touch`.** The touch controls that ui draws feed this. `move` as above. `look` is in radians like `takeLook`, before the sensitivity.

### `Settings`

ui changes a value and calls `save()`. That keeps it, and hands volume and quality to the parts that need them.

- **`fewerFlashes`.** For people whom flashing light harms. Whoever draws light that flashes reads it at that moment, and keeps the light steady or leaves it out. What the player needs to see stays.
- **`cinematic`.** Off means no slow motion and no shots, and the camera stays in the player's eyes. The short hit stop stays. fx keeps to it, so nobody else has to ask.

### `World`

- **`Spot`.** `yaw` faces into the room, the side a player stands on. `position` is on the floor, centred.
- **`WindowSpot.open`.** A way in that is never boarded, like the slip. It has no entry in `rules.boards`.
- **`Glow`.** A coloured lamp that is not in the baked light. It lights whatever stands near it, the building and what moves alike, and the haze takes its colour.
  - `color` is linear, times how strong the lamp is: at one metre a white wall gets this much.
  - Beyond `reach` the lamp gives nothing.
  - Without `beam` it shines all round. `dir` has length 1 and may turn. `inner` and `outer` are half angles: full light and none.
  - `power` is 0 for off up to 1 and may change with every picture.
  - `baked`: its light on the building is in the bake, so it is only for the air and for what moves.
- **`Glows`.** All of them, and what a shader of another part needs to know them. `glsl` is for `count` lamps. `gAt[i]` is place and reach and `gLight[i].rgb` the colour. `vec3 gShine(int i, vec3 p, out vec3 to)` is the light at p without what stands between. `float gFree(int i, vec3 fromLamp)` is how much of it gets past the building.
- **`DoorLeaf`.** What hangs in a door and moves, for as long as the game runs. Whoever moves it keeps it up to date. `free` is how many metres above the floor of the door are free under it right now. `ray` gives the nearest place where a ray meets it. `dir` has length 1, and the hit is only good until the next call.
- **`ray`.** Meets the static level and closed doors. Boards and zombies are not in it. Once the world has `leaf`, which it has not yet, a door with a leaf is the leaf alone, open or not, and never the closed door as well.
- **`move`.** Moves an upright capsule (feet at p) and slides it along what it meets. It writes p and returns what is under the feet.
- **`path`.** Points on the floor from a to b, through open doors only. Empty when there is no way. It is cheap enough for 24 zombies at 4 Hz.
- **`leaf`.** Not in the world yet, see issue 589, and optional for that reason: call it as `leaf?.()`. While it is missing, `ray` knows a door only as closed, which stops every shot, or as open after `setDoor`, which stops none, whatever stations shows there. What it will do: stations hands it in once, for a door that moves slowly enough to matter. From then on `ray` asks the leaf instead of the closed door, open or not, so that a shot passes below it and stops at what still hangs there. `move` keeps everybody out as long as the door is closed, as it always does, and once it is open only out of what is higher than `leaf.free`. `path` knows nothing of it.
- **`light`.** Brings the bounce light and the reflections of the room to things that move. Attach it once to a material set.
- **`glows`.** The coloured lamps, always the same list. fx colours the haze around them.
- **`shots`.** Ways for the camera that fx may use for the opening shot. Each goes from `from` to `to`, looks at `look` and is free of walls. `tall` is the most degrees that may be seen from top to bottom on a phone held upright, where there is nothing to see above and below that.
- **`setTide`.** 0 calm, 1 the height of a tide: water level at the windows, fog, lamps that flicker.

### `Player`

- **`position`** is where the feet are.
- **`setPerks`** is called by rules when a perk is bought or lost.
- **`kick`** kicks the camera, in radians. Weapons call it.

### `Weapons`

- **`WeaponStats.fuel`.** It burns something instead of firing rounds. `mag` is a full tank in hundredths, its slot counts down in fractions of one, and there is no reserve. A weapon of kind `melee` without this needs nothing at all: `mag`, `reserve` and `ammoCost` are 0, and its board sells it once.
- **`Motor`.** An engine in the hands, for the sound. `rev` is how fast it turns, 0 idling to 1. `load` is how hard what it cuts holds it back, 0 to 1. `on` is false while it is out of fuel or on its way up. `starts` counts the pulls of the cord.
- **`slots[].level`.** How often this gun has been overhauled, missing when never. It goes with the slot when another gun takes its place.
- **`aiming`.** 0 hip to 1 aimed, for the camera, the crosshair and the HUD.
- **`spread`.** The current cone in radians, for the crosshair.
- **`give`.** Fills an empty slot, otherwise replaces the gun in hand. A gun that is carried already is filled up and taken in hand.
- **`overhaul`.** One level more for a gun that is carried. From now on it does `damage` times what `stats` says, for body, head, blast and all. The factor belongs to the slot, like the level, and `stats` stays what the gun came with. Rules sells it at the tool board of the gun and offers nothing while this method is missing. The number comes from there.
- **`setBusy`.** Both hands are busy (boarding a window, opening a tin), so the gun is lowered.
- **`boarding`.** Fit the hammer once, using its local face centre. Null comes back if the rig is missing, so that the station can draw its own hands. Otherwise a callback comes back, to be called after each board frame. It takes the nail and palm targets in world space (or null to release the plank) and the swing amount. It converts the targets to eye space and returns the hand lift from 0 to 1.
- **`motor`.** The engine of the weapon in hand, the same object all the time. Null while that one has none or is put away.
- **`model`.** A stand-alone model for the wall and the salvage crate, with shared geometry.

### `Zombies`

- **`max`.** The most that may be up at once. The director keeps to it.
- **`ray`.** All bodies a ray meets, nearest first. Weapons compare the distance with `world.ray`.
- **`surfaceRay`.** For a hand tool: first contact with the posed surface, or null on a miss. The direction has length 1 and `max` is in metres. The caller checks the scenery and uses up the borrowed hit before starting the next query.
- **`near`.** Everything within reach in front, for the melee.
- **`damage`.** Emits `zombie:hit` and `zombie:die`. `push` is metres per second.
  - `also`: where the other pellets of the same shot went in. Only the eye asks for them: they add no damage and no scrip.
  - `pellets`: all pellets that hit this body, including the primary hit. The damage of each is already in `amount`. They are used for local injuries only and are borrowed for the duration of the call.
  - `severs`: a fatal blade strike can remove the head, the struck section of an arm or the lower leg. A torso strike sometimes takes a forearm on the side of the hit.
- **`pin`.** The harpoon holds this one at a point of the world for so long. Alive it cannot walk, dead it hangs there. Call it after `damage()`.
- **`hurry`.** Whoever is up and still walks starts to run. Rules calls it for the last few of a tide, so that nobody has to search for them.

### `Rules`

Rules has numbers only and no three.js meshes, and runs in node.

- **`Prompt`.** `label` is a whole sentence without the key or the price, like "Nail up a plank". `hold` is how many seconds use is held, 0 for a press.
- **`Best`.** Each value is its own maximum, and they are not all from the same run. `streak` is the most put down in a row without being hurt.
- **`LastBlow`.** What ended the run. `by`: the gait of the one that struck, or the player's own blast. `near`: how many of the drowned were within 4 m, the one that struck included. `behind`: it came from outside the front half of the view.
- **`foreman`.** Identity and starting health while the Foreman is alive. The current health is in `zombies.list`.
- **`key`.** A key opens one door and services the player's weapons. Unused keys carry over between tides.
- **`special`.** What is special about this tide, or about the next one in slack water.
- **`left`.** Still to come plus still alive.
- **`best`.** The best of all runs on this computer.
- **`prompt`.** What the player looks at and stands near enough to use, or null. Holding or pressing use is handled by rules.
- **`priceOf`.** What a tin costs right now. Second Wind gets dearer each time it is bought: ask at `run:start` and at every `perk` event.
- **`asks`.** What use would cost at the spot with this id right now. -1 when nothing is for sale there: the door is open, the tin is eaten, the gun has all it can get, or the crane is at work, empty or somewhere else. A prompt there has `can` when this is 0 or more and not more than the scrip. It allocates nothing, so ask in every step.
- **`progress`.** 0 to 1 while use is held.
- **`breakBoard`.** A zombie pulls a board off. It returns how many are left.

### `Stations`

Stations is what stands in the world and answers to rules: boards, doors, wall weapons, the salvage crane, the tin lockers and the pickups.

- **`DoorMachine`.** A door that a motor opens. `seconds` runs from `door:open` until everything hangs still. `view` is a good place for a camera during that time, free of walls, with the machine and the opening in the picture.
- **`grip`.** Where one of the drowned holds the plank that it pulls at, as of the last step, or null when it holds none. Left hand first. `on`: 0 away, 1 holds. `at`: the place on the edge of the plank. `turn`: x along the plank to its left, y over the edge, z into the room. All of it is in the world. It is the same object each time: read it, do not keep it.
- **`crateAt`.** Where the crane stands. Rules asks it for a weapon to be shown, stations plays it out and rules gives the weapon.
- **`machine`.** The machine of a door, or null when it has none. The same object each time. It sends `door:machine`.

### `Fx`

- **`render`.** Draws the whole frame: scene, bloom, grain, damage and the look of low health.
- **`hitStop`.** Freezes the simulation for a few hundredths of a second. `main.ts` reads and clears it with `takeStop`.
- **`timeScale`.** The slow motion factor, 0.2 to 1. It only changes how fast steps are taken, never what happens in one.
- **`shot`.** Set while the camera is away from the player's eyes, for whoever has to hide or hush something meanwhile. `seconds` is how long the shot is and `k` how far it is, 0 to 1. Any press ends it at once. Only the one of kind `last` goes on when somebody just walks. The one of kind `opening` comes before the first step of a run. In a step that has it set, and in the next one, nothing that is pressed, held or turned counts, so that nobody walks blind and the press that ends it costs no round. Nothing else in a step may depend on it.
- **`soil`.** Lets blood and water show on what the player holds. Call it once for a set of materials that nothing else uses, after `world.light(root)`.

### `Sound` and `Ui`

- **`Sound.wake`.** After the first click: browsers keep sound off until then.
- **`Ui`.** Build the DOM in `createUi`: `show('loading')` and `setProgress` are called before `init()` is done. `on` is filled in by `main.ts` after `createUi`, and ui calls it from its buttons.

## src/main.ts

Makes the context and the parts, moves the game from screen to screen and runs the loop.

- `AFTERMATH` is the seconds of simulation between the end of a run and the screen that says so.
- `?check=blind` plays without a picture, for the long runs of `tools/pilot.ts`.
- `AGAIN` is in milliseconds. Whoever starts again so soon wants to play and has just seen the opening shot.
- `early`: the opening plays, and the run has not begun.
- **`start`.** A new run, also from the pause and from the end of the last one. `open`: with the opening shot.
- **`takeSettings`.** `auto` starts from the guess again and follows the frame time from there. A check takes a new quality at once and waits for nothing.
- **`change`.** Another quality has other lights, and so other shaders. The graphics card builds all of it anew, which can take seconds, so it never happens in play: after a choice in the settings also in the pause, and when `auto` finds by itself that another one is better, only in the menu or after a run. A curtain says so as long as it takes. The wait of 80 ms before the work lets the words appear first. Low quality lets go of the pictures of the drowned close by, and they come back one after the other (`assets.ready`).
- **`resize`.** A new size empties the canvas, so it is only taken on right before the next picture is drawn.
- **`webglcontextlost`, `webglcontextrestored`.** The browser may take the graphics card away at any time, and three.js puts its own things back when it returns. Until all of it is back nothing is drawn and nobody can go on, and not at all if the card was taken away once more in between.
- **`giveUp`.** Nothing goes on from here, and the loading screen says why.
- **`warm`.** Builds the shaders of all there is, without holding up the page. Every part has a frame first, without a picture: what it sets there, like the light all round, makes another shader. So does fx's own target beside the canvas.
- **`sendAll`.** One picture with all there is, so that nothing has to go to the graphics card when it first comes into view.
- **`trouble`.** One part that fails must not stop the others. It says so once a second at most, and the checks fail on that.
- **`playStep`.** The blade is drawn at the contact, before another catch-up step can move it or the body.
- **`OUTSIDE`.** Who draws what the camera sees has the camera on its way during a shot. The player, the gun, the ear and the screen keep the eyes, and so do the steps: they never see that the camera was away.
- **`lead`.** The time before a run, while the opening plays. The sea, the rain and the lamps go by `ctx.now`, and nobody takes a step. At its end the run begins as it does without an opening. The press that ended it is forgotten, and a key that is held stays held.
- **`frame`.** `real` is the time that has really gone by, where `dt` counts a long picture as a tenth of a second. The run goes slower on a computer that cannot follow, but nobody waits longer for it to begin: the opening takes its 5 seconds everywhere. Whoever fights taps the keys to walk with all the time and would never see the last one fall, so those keys end the opening only.
- The eye of fx saw every lamp at once in the picture that sends everything, so `blink` has to follow it.
- **`visibilitychange`, `wakeLoop`, `stopLoop`.** While `document.hidden` is true, the render loop stops (`cancelAnimationFrame`) and `loop` returns without drawing. Leaving hidden or resuming/starting/quitting wakes the loop again via `wakeLoop`, resetting `last` to the new frame timestamp.
- **`pagehide`.** Non-persisted `pagehide` halts the loop and disposes input, assets (disarming `pictures` before `disposeGraphics` so texture `dispose` events do not re-decode), weapon unpack worker, sound worker and `AudioContext`, stations `Sheet` canvas, UI timers, FX, world, and WebGL resources.
- The first `warm` happens behind the loading screen and not at the first shot. `reset` comes after it again, because the eye has got used to a picture that nobody sees.

## src/core/assets.ts

Every file of the game comes through here: one progress, the same retries (see `fetch.ts`) and results that are shared, see `assets` above.

- The list of files and sizes, and the names in `public/local/manifest.json`, are filled in by `vite.config.ts` when the game is built. A file that is served smaller than it lies there counts with the size it is served with.
- **`again`** sends the pictures of the models again after the graphics card was lost. **`ready`** says when the pictures that somebody took off the card are there to be drawn again. **`release`** drops the cached raw bytes of a file once its owner has parsed it. **`dropTranscoder`** ends the KTX2 Basis worker once the textures of the start are decoded. **`dispose`** tears down `pictures`, the KTX2 transcoder, and retained byte caches on non-persisted `pagehide`.
- What failed is not kept, so that a second try can work.
- Files are held once, by whoever parsed them, and not a second time as raw bytes. Those for `pixels()` are held here, since nobody else does, and those for `binary()` until `release()`.
- The Basis decoder has a fixed name in the loader and a hashed one in the build. It is only fetched for the first KTX2 picture, be that a `.ktx2` file or one inside a `.glb`.
- **`pixels`.** Not from an `<img>`: the browser soon forgets what it decoded for one and does it again on the main thread, half a second for a large one. The file stays, because it is asked for again when the graphics card was lost, maybe with no connection by then.
- The check for a word in a `.glb` looks at its JSON part, which comes first.

## src/core/clock.ts

Turns the uneven length of drawn frames into whole simulation steps. Hit stop and slow motion only change how much simulation time a frame is worth, never the length of a step.

- `LONGEST`: after a hitch the game goes on from where it was, it does not catch up.
- **`advance`.** `dt` is the real seconds since the last frame, `stop` the hit stop asked for since then. It returns how many steps to take. `hurry`: somebody pressed something. In slow motion the next step can be 60 ms away, and a shot must not wait for it. That step is taken ahead of time and not given away: `owed` goes below zero, and no other step comes before that is made up for. The work of one draw is bounded without dropping time from the interrupted one.
- **`run`.** A tick returns false to be drawn immediately. The rest of the frame counts against the incoming hit stop in real seconds, including the fraction between ticks. A negative balance from a press that took a step ahead of time is kept.

## src/core/covers.ts

How much of the picture a box covers, for the rooms of the map and for the stations.

- `Part` is a part of the picture: left, bottom, right, top, from -1 to 1. `Box` is x0, y0, z0, x1, y1, z1.
- **`covers`.** The part of `within` that a box covers in the picture of a camera, or false if it covers nothing of it. `m` leads from the world into the picture. Where an edge goes past the eye, what counts is the place at which it leaves the picture.

## src/core/dresser.ts

Puts something more into the shader of every solid material under an object: the dirt on a gun and the blood on a blade. Each material gets it once, after whatever changed it before, and what one sees through gets none.

- **`swap`.** Puts text in the place of a piece of a shader of three.js. It throws when the piece is not there, so a new version of three.js cannot drop the change without a word.

## src/core/drift.ts

Behind the menu the eye floats just over the water in front of a boarded window, and the swell moves it.

- `find` takes the boarded window nearest to where a run begins. `along` points to the right for the eye that looks at the wall. The words of the menu stand on the left, so the window is to the right of the middle.
- Call the drift after the parts have had their frame: the player's part puts the camera on its own place.

## src/core/everything.ts

`everything` shows every shape there is in a scene, hidden or not, in front of the camera or not, and asks every light that is on for its shadows, so that one picture sends all of it to the graphics card. A hidden light stays hidden, because another number of lights means other shaders. It gives back what undoes it.

- Lights stay on or off, because another number of them makes other shaders. Only those that can throw a shadow have `castShadow` set, and they all have a `shadow`.
- A mesh of which there is none yet, like the splinters of a board, gets one. Otherwise its first would be drawn in the middle of play.
- three.js draws nearly all shadows with one material, which takes on the sides and the picture of each thing in turn. It asks whether that needs another shader only when the kind of mesh changes. So which shaders there are would depend on what happens to be drawn one after the other, and a missing one would be built in the middle of play. Here it asks for every thing.

## src/core/fetch.ts

Downloads that survive a bad connection: when nothing arrives for a while the request is dropped and asked for again.

- `STALL` is the milliseconds without a byte, `TRIES` the number of tries and `REST` the milliseconds between them, doubled each time.
- `onBytes` gets new bytes only. What comes a second time is not counted twice.

## src/core/graphics.ts

- A browser may refuse a renderer, for instance with hardware acceleration turned off. At that point there is no interface yet, so the page itself says what is wrong, in plain text, and nothing starts half.
- The scene is drawn into fx's own targets, so smoothing, depth, and stencil belong there and not to the default framebuffer (`depth: false, stencil: false`).

## src/core/hatch.ts

A way in for checks and for trying things out: `window.__shift`. It is only there in dev, or with `?check` in the address.

- `lost`: the graphics card is gone, or not all is back on it.
- `busy` says which part is at work and since when, so that a call that never comes back has a name. See `guard()` in `tools/browser.ts`.
- `start`: `open` plays the opening shot, which takes 5 s of pictures before the first step.
- `run` plays `seconds` of the game at once, without drawing. `frame()` of the parts still runs, `fps` times per game second.
- `draw` draws one picture of how things stand. `hold` holds the loop still, so that only `run()` and `draw()` move the game.
- `pilot` lets the game play itself, or gives the keys back. Call it after `start()`. `help` and `tour` are explained at `pilot.ts`. `report` is what the pilot has seen and what it is doing.

## src/core/input.ts

Keyboard and mouse, gamepad, touch and the pilot all end up in one place, so that no other part knows which it was.

- The gamepad buttons are those of the standard layout: A B X Y, bumpers, triggers, back, start, sticks, d-pad.
- The mouse is in radians per count at sensitivity 1, the stick in radians per second when it is all the way over. There is a limit for how much stick travel counts as rest, and one for the mouse counts in one event that can only be a driver's mistake.
- **`Bot`.** What the pilot wants. `think()` is asked before every step.
- **`CoreInput`.** `poll` reads the gamepad, once per drawn frame. `begin` puts in the wishes of the pilot, before every step. `end` comes after every step: the presses this step has seen are over. `waiting`: somebody pressed something that no step has seen yet. `clear` lets go of everything, because a key that is released out of sight never says so. `active` is true only while the game is played: otherwise keys and clicks belong to the menus.
- **`takeAny`.** What was pressed since the last call, for whoever only has to know that somebody did. 2 for any key, button or tap, also those that do nothing in the game, 1 when it was no more than a key to walk with, 0 for nothing.
- **`stick`.** A stick pushed diagonally is as fast as one pushed straight, small pushes are fine, and rest is really rest. The turn goes by the square, so that the middle of the stick is for aiming and the edge for turning round.
- Each device holds its own actions: letting go of the key must not let go of the trigger.
- **Catching the mouse.** One question at a time: with two on the way the browser lets go of the mouse in between. Raw counts are used where the system offers them: no acceleration, the same turn for the same hand every time. Older browsers give no promise, and there the events are the answer. The click that catches the mouse is not a shot, unless the browser will not let go of the cursor at all. The first movement after the lock can carry the way to the middle of the window. If the game was paused before the browser said yes, the menu needs the cursor. Right after Escape the browser refuses for about a second, so one refusal says nothing yet.
- Tab does nothing in the game, but it would take the keyboard to the page around it, and the run would go on without anybody at the keys. Who wants to get there pauses first: in every menu Tab is the browser's.
- A key held through the pause repeats. It counts as held again, but not as a new press.

## src/core/packed.ts

Files that the build has packed with gzip begin with its two bytes. Everything else comes out as it went in.

## src/core/phone.ts

Touch devices (phones and tablets) get smaller textures, compressed light maps and lazy weapon loading, so that Safari stays within its memory limits. This is always decided by touch (`pointer: coarse`), so desktop files and pictures stay untouched.

`forPhone` names the copy of a model that a phone loads, `phone/` beside the original, if the build has one. `tools/phone-models.ts` writes them: the same file with its pictures at the size a phone shrinks them to anyway.

`releaseBytes` drops the cached raw bytes of a one-shot file when the `Assets` in use can do that.

## src/core/pictures.ts

The pictures inside the models. Unpacked, each of 2048 x 2048 takes 16 MB, and three.js keeps it for good beside the copy on the graphics card: 600 MB for the guns and the drowned. Here only the packed file stays, a megabyte or less, for the day the graphics card is lost.

- One constant is the milliseconds until a picture that did not unpack is tried once more. Another is the longest side of a model picture on a phone: it keeps the drowned under a quarter of their desktop graphics memory.
- `plugin` is for `GLTFLoader.register`. `watch` is for a model that has just been read: each of its pictures is let go as soon as it is on the graphics card. `again` unpacks and sends those that were on the card again when it is back, one after the other, because ten guns at once would be half a gigabyte that nobody needs at the same time. `ready` is done when all that were taken off the card so far have their picture again, or did not get it at the first try.
- Two textures can share a picture. It goes when the last of them is on the card.
- When somebody took a texture off the card, whoever draws with it again finds its picture, as three.js has it. It could be unpacked once, so if it can't be now, memory is short, and it is tried until it can. three.js asks for it with every draw.
- Browsers that cannot unpack this way get an `<img>` from three.js, and those look after their memory themselves.
- When the graphics card goes a second time while the pictures are being sent, the newer round takes over.
- **`dispose`** closes open bitmaps, cancels pending retry timers, and prevents `gone()` from spawning new decodes when `disposeGraphics` disposes scene textures during page teardown.

## src/core/pilot.ts

Plays the game by itself, with the same buttons as a person, for the checks and for looking at a long run. It is loaded with the hatch only. It finds out whether the parts hold together and is no measure of how hard the game feels.

- **`PilotReport`.** `saves`: the tide of every death that was called off. The first one is where an honest run would have ended. `unreachable`: places without a way to them. `silent`: places where nothing was offered. `blocked`: where the pilot itself hung. `stuck`: drowned that did not move although they should.
- `TURN` is the radians per second of a quick wrist and `WOBBLE` the radians that the hand is off. `STILL` is the seconds without a step after which a drowned counts as stuck.
- **Options.** `help`: a blow that would end the run is called off and counted, so that one run shows both how far it goes and what comes after. `tour`: nobody comes, all doors are open, and the pilot walks to every place of the map.
- **`think`.** Rounds are fetched while the drowned are after the player, or there will be none when they have them. With nobody in sight, something close behind a corner is let come.
- **Finding the head.** The ray through the drowned knows nothing of walls, so the pilot asks separately whether a bullet would get there. How low and how far to the front they carry the head depends on the motion, so it is looked for with rays, as a bullet flies: the middle of all that meet it, kept beside the body until a ray through it meets no head any more. When a plank or the head has moved, the body is what there is until the next look.
- **`pick`.** Whoever is close goes first, then whoever is already looked at.
- **`power`.** How much a gun does in a second, in the hands of somebody who has to aim. What cuts has no rounds, and this pilot keeps its distance: it neither buys a blade nor counts on one, so that the balance stays that of the guns.
- **`hands`.** The better gun as long as it has rounds. In front of a new gun the worse one stays in the hand, loaded or not, because the new one takes its place.
- **`shoot`.** What stands behind a wall is not hit, and is not on the cross either. When the cross is on it and nothing is there, it holds its head somewhere else. With no rounds left it goes in, gives one blow and stays out of reach until the next.
- **`flee`** looks at 6 places picked at random and runs to the one furthest from all of them, if it is at least 6 m from each and the first points of its way stay more than 1.3 m from them.
- **`follow`** is true while there is a way and it is not at its end.
- **`bump`.** Pushing against something for a second leads to a jump and a step aside. With one of the drowned in the way it is a fight, and not a wall.
- **`way`** is asked for every place of the map twice a second, so an answer stays good for 4 s.
- **`plan`.** The side of a door that can be stood on is the one with a way to it. When somebody is up and does not show, the pilot goes and looks. Otherwise it waits where the shift began.
- **`short`.** The best gun is nearly empty, and the rounds can be paid for.

## src/core/random.ts

The one source of chance in the simulation: the same seed gives the same run. The formula is mulberry32.

## src/core/settings.ts

What the player chose, kept between visits. A browser may refuse the store (a sandboxed frame, a private window) or hold something broken in it. Then the defaults apply and nothing is said. Where the store refuses, a choice holds for this visit only.

- `onSave` runs after every `save()`, so that the game can take over what changed.
- Whoever wants less motion starts without the cinematic shots and may still turn them on. Only a choice is kept, or the browser would never be asked again.

## src/core/shadows.ts

Soft shadows for less. three.js looks at 16 texels of a shadow map for every pixel and every lamp, and most of a room is either all in the light or all in the shade.

- The 9 heaviest texels for the current sub-texel offset f hold (2 + a.x) * (2 + a.y) / 9 of the filter weight. When all 9 agree and the 7 omitted texels together weigh at most 0.22 (at least 7.02 / 9 probed), the answer is 0 or 1 directly. Otherwise the remaining 7 are read and all 9 are used again, to match the 16-texel filter of three.js exactly.
- Call `quickShadows` before the first shader is built.

## src/core/teardown.ts

Releases the WebGL resources when the page is actually leaving, so that mobile Safari gets its graphics memory back between visits. It never does that when the page goes into the back-forward cache (`pagehide` with `event.persisted === true`), from where it can come straight back alive.

- The context may already be gone when it is given back. That is no error.
- `installPageHide` runs `onDispose` once.

## Tests

- **`core.test.ts`.** In the test of the chop pause, the rest of the frame has already paid for part of the 98 ms. In the test of the second interrupted draw, the expected count is 12 real ticks less the first hit, one frozen tick and two for the slow hit.
- **`everything.test.ts`.** One of the lights was on, but in a closed room. When the room is shown, it must not add to the lights. A `BatchedMesh` finds out for itself what of it is in sight.
- **`input.test.ts`.** What the browser answers late must not pause the game or keep the cursor. Two of the presses have a use in the game and wait for a step.
- **`limits.test.ts`.** A picture is counted with all its smaller levels, and a second one in the place of the first replaces it. The depth of a volume gets smaller too. Lines have no triangles, and a strip of 4 points has two.
- **`phone.test.ts`.** The models for the tool boards are there at once from `boards.glb`, even before `pump.glb` is downloaded. Giving a weapon that is not in the starting set fetches its `.glb`.
- **`pictures.test.ts`.** The pretend card tells the texture when it is on the card, once for each version of it, like the one of three.js. `read` does what `GLTFLoader` does with the loader that the plugin put there.
- **`pilot.test.ts`.** `room` is an empty floor with a gun on the wall, a player who does what the buttons say, and drowned that are only targets. `held`: something is in the way, and the player gets nowhere. The targets are balls: in the test of the head, a small one for the head and a bigger one for the body.
- **`shadows.test.ts`.** The patched GLSL is rewritten into JavaScript and run, for all 65,536 binary 4 x 4 shadow maps at nine offsets, and for 4000 random straight edges at random offsets. `box` is what three.js gives: a square of three texels that lies between them. At f = (0.5, 0.5) the omitted weight is over 0.22, so every pattern reads all 16 texels with no error.
