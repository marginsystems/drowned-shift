# Notes on the sound

Reasons, measured numbers and traps behind `src/sound`, by file. Lengths are metres, times are seconds, pitches are Hz and levels are dB unless a line says otherwise. LUFS are loudness units as in ITU-R BS.1770.

No sound card is opened before the first click. The sounds are made in the browser by the recipes in `make/`, balanced in one table (`cues.ts`) and mixed in `mixer.ts`. `index.ts` listens to the bus and reads the context, and nobody else plays anything.

## air.ts

Everything that sounds without anybody doing it: sea, wind, rain, lamps, boiler, drips, steel, the buoy and the music. It also knows when to hold its breath: before a tide, and when only one of the drowned is left.

- `HERE` is the level (0 is silent, and a few are a little over 1) and the dullness in Hz of each bed, room by room. `OUTSIDE` is the same out in the storm, high over the water, for the opening shot.
- `HOME` is what a room does by itself: the name, the seconds from one to the next at least and at most, how many metres away, and the height over the ear. `due` holds for each of them the seconds until it may come again.
- Nearer than `CLOSE` one hears the stroke itself, and not only what rolls away from it. `CALM` is the seconds without thunder at the start of a run, and at least that many after each roll.
- `hush` is 0 as usual and 1 nearly silent. `fog` is 0 clear and 1 fog: everything outside is further away and has no edges. `roll` is the seconds until the thunder of a stroke is here, below 0 for none, and `by` how near the stroke was, 0 far out and 1 over the pier.
- `seaward` is the side the sea is on, taken from the windows of the start zone.
- `strike`: `late` is the seconds from the event to its brightest moment. Few strokes are heard, as there can be five in a minute and thunder lies over the steps of the dead. The near ones are heard sooner, louder and brighter.
- `forget`: a new run begins as the first one did, without a stroke of the last one and without the pause that a roll in the menu has left.
- `Around`: `climb` 0 to 1 is how far the tide has come, see `index.ts`. In slack water there is no music at all. `storm` and `dark` are 1 outside and 0 in the room, for the weather and for the lamps, and `quick` is on when they have just jumped, see `opening.ts`. `hurt` is 0 well and 1 nearly gone. `alone` is on when one of them is left. `close` 0 to 1 is one that is near: the rain steps back, so that you hear it. `still` 0 to 1 is one that is close and out of sight: all of it falls away.
- While the building holds its breath, all times stand still, and those of the room itself in a tide too, where you are to hear who comes. Nothing is made up for afterwards.
- Slack water has no music, only the building. The menu keeps the note under it. With one of them left all of it stops but the strain.
- Nobody takes a step in the menu, so there is no lightning to wait for there.
- `tape`: the sea and the wind go with a slow motion, the music does not.

## bake.ts and bake.worker.ts

- The same name and number always give the same sound.
- A room keeps the energy its recipe gave it: it is a filter, not something to hear.
- `order` is what is to be made, first things first: one of each before the second of any.
- The worker gets the tape first, or word that there is none, because the guns are made out of it.

## bank.ts

- Sounds are made in a worker while the menu is up. A sandboxed frame may refuse workers. Then the same work is done here in slices of a few milliseconds, so that nothing stutters. A sound that cannot be made is left out there, and the rest go on.
- A tape that has not come after `PATIENCE` seconds is not waited for: a harbour without its guns is worse than guns made in code.
- `fill` makes all of it at once, for tests and tools. `dispose` terminates any active worker and cancels pending bake timers on teardown.

## blades.ts

- A swing and a cut are moments and come over the bus. An engine is not: it runs from `weapons.motor`, frame by frame. Slow motion bends it because every strip of the desk is bent, and the pause shuts the gate over it as over everything else.
- `GNAWS` is the time between two marks of the teeth in somebody. Ten bites a second are a hum, and the hum is there already.
- `has` is true when it was one of these, and nobody else has to say anything about it.
- Nothing comes out of an empty tank but the cord. A blade has nothing that could be empty.
- The first strokes are in the start itself. What idles comes up under it.
- Free, the saw screams. With somebody on the bar it goes down and gets rough, and the hands have to push.
- It is as loud as a gun and does not stop, so the place and the music stand back for as long as it runs.
- A loop of the engine is there only while it is heard.

## cases.ts

- `src/fx` shows the empty case and tells nobody where it lands, so this works out the same flight and asks the world what lies there.
- `THROWN` is what each gun throws out and how high it rings: a pistol case is short, the one of a rifle long. The Gaffer and the Distress Call throw nothing.
- `OUT` and `HIGH` are how fast it goes to the side and up, in m/s, as `src/fx` throws it on the average. `DEEP` is how far down there still is something to hear.
- It gets as far as it can in the time to a floor that is a metre and a half below, or to the wall.

## cover.ts

What stands between a sound and the ear: 0 nothing, 1 a wall. It asks the world with rays, but only a few in one frame.

- When the rays of a frame are spent, `guess` takes what was true of the nearest place asked about lately. `sure` never guesses: it takes a ray of its own.
- `was` is the last answer for a thing that is asked about again and again.
- Boards are not in the level, so they count for one that stands behind them.

## crane.ts

- All of it follows from the `crate` event and its seconds, step by step with the game. A pause holds it, and after a reset nothing of it is left. The shares and lengths are those of what one sees (`src/stations`), and `test/sound/crane.test.ts` holds the two together.
- `OPENING` is shares of the opening: the knocks from inside, when the lid goes over, the first and the last of the finds, and when somebody drowned sits up.
- `WAY` is metres and shares of a move, in the space of a crane spot: how high the rail is, where the trolley waits, where the crate stands, and then up out of the water, away, and in at the new place. `leg` counts those three, 0 for none.
- Until the lid has gone over it sounds the same whatever is in there, or it would tell.
- `worth`: great is what no wall sells. Poor is what a wall sells for less than the pull has cost.
- What was only drowned sighs as it goes. A weapon that nobody took just sinks. The lid falls shut over all of it.
- On a move, whoever was drowned is hauled up and carried off, and the trolley comes in where the crane will stand from now on.
- `at` gives the same object every time.

## crowd.ts

The eight that matter most have a body on the desk: a throat of their own that moves with them in HRTF, with breath going in and out, muffled by walls and planks, drier and louder close behind you. The rest are heard from where they stand, but only when they speak. One you cannot see comes before one you can.

- `RANK` is what one may interrupt in another: a scream is not cut off by a mutter.
- Walls take the top off a voice, and so does wet air over a distance.
- `PULL` is how far one pull of the arms brings a crawler forward. Nobody says when a crawler moves, so its pulls are heard from the way it has come, unless somebody has just told of this one (`told`). Every crawler comes by once a frame, so a slot in use was seen in the last frame or in this one, and any other slot is free.
- One right behind you counts `BEHIND` metres nearer than it is when the bodies are given out. Further off than `HIDE` nobody is a secret.
- `danger` 0 to 1 is how many, how near and how fast. The music follows it. `stalked` 0 to 1 is how close one is that you cannot see: behind you, beside you, or with a wall between. Planks hide nobody, because you see it through them. `others` is the same for those near without a body of their own, five times a second.
- `k` picks a side of a throat, and each one has its own for as long as it lives.
- `dial` moves a dial only when it has really moved: a mixer with 8 throats has too many to turn all of them every frame.
- `drop` fades a body out first, and it can be lent again a moment later. Its last steps and breaths go with it, or they would end where the next one stands.
- Behind you and close is the one you should fear, so it is louder and nothing of the room is left in it. An ear is open to the front: from behind the top is gone, and what is left sits around 1 kHz.
- `unseen` is 0 before your eyes and 1 right behind you, on the floor plan: how far down its feet are does not count.
- `choose`: nearest first, in a fixed set of slots. One that has a body keeps it unless another is clearly nearer. The dying keep theirs until they have said their last, whatever the list says by then.
- `hidden` is the worst secret among those without a body: nearest first, each with a ray of its own, until none further off could weigh more.
- Standing about, each keeps to its own kind of throat. In a hurry anything comes out.
- `say`: two gains take turns, so that the old word fades while the new one starts. `answer`: one cries out, and up to two others further off may take it up. `knocked`: the floor knocks the voice out of one that comes down on it, whatever it was still saying.
- `wet`: below the floor is the sea, and outside the walls everything is wet.
- Those that run without a body of their own breathe in the same beat. There are more slots for them than there are ever drowned at once.
- `pant` is breath in the beat of the feet. In a run: out, in, and one foot without. In a sprint with every foot. Its own lungs are two of the takes, now one and now the other.

## cues.ts

Every sound in the game in one table: how it is made and how it sits in the mix. The order of the table is the order in which the sounds are made, so what a run needs in its first seconds comes first.

- `level` is what the ear gets from `near` metres away, or closer, in LUFS (loudest 200 ms, for a loop the loudest second). So the balance is set in numbers that can be compared, whatever a recipe does.
- `n` is how many different ones are made, `max` how many may sound at once, `gap` the seconds between two at least. Whoever has the same `kin` shares that number of voices, else it is its own name. `bend` and `vary` are drawn again for every play: pitch up or down by this part, and level by this many dB. `near` is how far away it is as loud as `level`, and `fall` how fast it falls beyond that (1 is open air). `room` is how much of it the room gets.
- `CASE` is a case on each floor. In a fight it is small change, so it stays low. A sheet of metal carries it further.
- The dead lead whenever no gun is fired: at 10 m one that mutters is still above the room, and above your own boots.
- `pant` is the one that runs: a breath with its feet, so that you know what is coming, and how fast, before it is there.
- A dead one goes down in stages, each when it happens (`zombie:land`). All knees and hands share three voices, and so do the bodies.
- The four sounds of the saw that run on are its engine: what `blades.ts` makes of its speed and its load goes over these levels.
- For what the hands do between two stages a gun has only what it needs, see `hands.ts`. For the hands at a plank and what each heave does to it see `planks.ts`.
- The motor and the curtain of the gate lie low, because they go on for seconds: what happens to them in between stands over them, and a shot over everything.
- What the player has earned gets a little softer with each step, because high notes carry further.

## dsp.ts

Plain arithmetic on `Float32Array`, no Web Audio, so it runs in a worker, in node and in a test alike. One `Dsp` belongs to one sound: it carries the sample rate and a seeded source of chance.

- A `Curve` is a fixed value, or one that changes over the seconds of the sound. A `Mode` is a frequency, a level, and the seconds until it has faded by 60 dB.
- `seeded` is mulberry32. Sound never touches `ctx.random()`, which belongs to the simulation. The same name always gives the same seed.
- `deal` is -1 to 1, dealt out evenly over n takes: by chance alone two of them would come out nearly the same.
- `glide` goes from a to b on a scale the ear finds even. `path` is straight lines between points [t, v]. `swell` is the same with rounded corners, for loudness and pitch of something alive.
- `pulses` come unevenly: a throat, a stick that slips, a link of chain. `rough` 0 is a clean tone, 1 has lost its pitch. The ear hears the change in pressure, not the pressure, so it is differentiated at the end.
- `blast` is the pressure of a gun or a burst: up in one step, down through zero, back. `ms` is the time to zero.
- `modes` is struck metal, wood or glass: each mode rings and fades by itself. `ring` runs a sound through things that ring.
- `bubbles` is air that closes into bubbles: each one is a very short note that rises a little. `perSec` is how many. Small ones are common and quiet.
- `env` goes up in `a` seconds, then fades by 60 dB in `d`. `drive` makes it louder and denser, never past 1 while `lean` is 0. `mix` brings everything to the length of the longest. `slap` is the nearest walls: a few early echoes, darker each time. `loop` lays the end over the start, so that there is no seam. `seal` is the last step of every sound that is played once: no rumble below hearing, nothing after it has faded, silent at both ends.

## feats.ts

- Events only note it down. It is played with the next frame, when all that the step had to tell is in. With a freeze frame on its way it waits for the hole to be over, or its beginning would fall into it.
- `AFTER` is the time after the kill when the shot and the mark of it have fallen. `LATER` is the same with a freeze frame: when the hit after that has fallen. Two knocks are never closer than `GAP`.
- `rungOf` climbs up to the eighth, then goes back and forth between the last two, or it would get shrill.
- Two in a row happen all the time: an end three seconds later would only be a riddle.
- `worth`: rules says that this kill was worth it, and `last` that it was the last one of the tide. Dead Calm has an end of its own. `shown` is on when `src/fx` makes something of the moment.
- The end of a tide gets its own space. The Foreman's bell takes the place of a combo knock. The pay for the row comes at the same time, so the lid falls a little later. The hull rings for every tide that is held, and runs over into the water.

## gate.ts

- `ONCE` is what is heard once, at its moment. The motor and the curtain run in between. `GRIP` is the time from the switch until the shoes of the brake meet their drum.
- Nothing goes over the drum before the bar has left the floor.
- `reset` is for a run that ends, or a new one that begins, in the middle of it.

## hands.ts

What the hands do with the gun: the stages of a reload, and what happens between them. Weapons says when, see `weapon:handle` in the contract.

- `FALLS` is the time that a magazine or hull falls from the gun to the floor, about 1.2 m, and `ASIDE` how far to the left of the player it comes down.
- `flown` and `shut`: since this reload began the magazine has flown already, and the gun was thrown shut already. The magazine was heard when it left, and the gun when it snapped shut. An overhauled flare gun is thrown shut after this, and is heard then.
- The extractor trips before the hand reaches the cartridge pocket.
- The Gullscare has a single wrist flick. Only the pistol's flourish lasts until it is interrupted: a shot, another gun or the next reload ends the turn around the finger.

## index.ts

- `WAKES`: for each gun how much of the building it wakes in dB, how deep that sounds, how soon, and how bright in Hz. `KEEPS`: the cold store swallows most of a shot, the boiler house and the open water keep it.
- A bullet hits at the instant of the shot, and the shot covers it up (measured: under the pump nothing of a body hit was left). So the mark of a hit comes `LATE` seconds later, when the shot has fallen, and louder by `THROUGH`. What flies slower is heard on its own. Nobody notices 45 ms, and everybody tells a hit from a miss.
- `BY_HAND`: these actions move only on an explicit cycle or reload.
- `LANDS` is how fast a knee, a hand and the body of a dead one usually come down, in m/s: then they are as loud as their cue says.
- The card sleeps in the pause and in a hidden tab, and goes on where it stopped. `run()` guards against `'closed'`, handles promise rejections, and recovers from iOS Safari `'interrupted'` via `statechange` and `pageshow`. `dispose()` closes the `AudioContext`, clears timers, aborts listeners, and disposes `bank`.
- `there` plays a thing in the world, dull and faint when there is a wall between.
- An overhauled gun has up to three rings of brass on it, and each makes it heavier to the ear.
- Held down, the first shots push hardest. Then crack and push give a little, and what fills the gaps, the action and the room, is only heard in full with the first shot and once the trigger is let go: the drowned are heard in the gaps. No two shots are alike: each one leans a little to the crack or to the body.
- In the last quarter of a magazine there is less behind each shot, and more of the box and the spring. After the last one the slide or bolt is caught, if it is one that stays open. With less than six rounds there is no such thing.
- The place and the music make room for a shot. The drowned do not: you have to hear them through it.
- The lever throws a case. The double only extracts on opening, see `hands.ts`.
- A jam comes in the step of the shot, so nothing of the healthy bolt has been heard yet. Without a rack it was a reload that cleared it, or a crate, and those have sounds of their own.
- The silence 0 to 1 is for one that is close, that you cannot see, when nobody has made a noise for a while.
- What the ear can tell a floor by: outside the walls everything is wet, and so is the slip below the edge.
- The wall answers after the shot as well, or a miss sounds like nothing at all. The pellets of a shell all land in the same step. With a sound for each surface they meet it was the crumbs one heard, loud and late, like a handful of shot thrown at the wall. So the wall answers once to all of them, with one heavy blow, and what it is made of is only a colour in that.
- Whether the leg stays on is only known after the hit: from the next step on it crawls, or it does not.
- The bell of the Foreman carries through the building. The intake of breath comes from himself.
- A scream is worth something only while it is rare. Whatever you are firing, one that goes for you from close by gets through it, and everything makes room for a scream. One that runs says so even when there is no scream left for it.
- A door with a motor tells its story itself, moment by moment.
- How far a tide has come goes by those that are dead already, and counts for more in later tides.
- A pickup hums until somebody has it or it is gone.
- A blow is heard one metre away on the side it came from, so that you know where to turn.
- The slow swell of lightning for those who want fewer flashes is brightest later: by 0.6 s in the opening shot, by 1.1 s in a run.
- `close` is 0 when none of them is within 13 m and 1 at 6 m. What only surrounds you steps back for it.
- While the camera is away for a shot, the ear stays with the player.
- In slow motion one hears the heart as well, however well one is. The hit comes first.
- The dull ear has four causes: low health, a blow, a blast and slow motion. All four close the same filter, and the worst one wins.
- In the last three seconds of slack water the sea draws back, the building listens, and then the horn comes.
- `init` rejects when something in it goes wrong and never throws.

## lessons.ts

- What the drowned learn on a late tide, in the slack water before it: they breathe in together, far out, and `BREATH` seconds later one hears the thing itself, with sounds that belong to it anyway.
- All of it waits in `tell`, and none of it as a delay of `play()`: that one is stretched when a slow motion is on, and the last kill often brings one. `wait` is the seconds until the breath. `look` is where the player looks, for what comes from both sides.

## make/blades.ts

What cuts: air along an edge, the edge in somebody, and the engine of the saw. The engine was recorded (see `tape.ts` and `tools/sound/engine.py`). Without the tape it is made here, out of strokes that come a little unevenly and a pipe they go through.

- Half a metre of thin steel, held at one end by a hand, has a voice, and not for long.
- A swing is a rush that opens and shuts, and over it the thin note of the edge. `hard` is from above, with the shoulders.
- Drawing it is a hand's width of steel along leather, and it rings on for a moment.
- A cut is skin that parts, wet weight behind it, and fibres that go one after the other. `deep` adds what lies under that.
- The saw gets a little more chest than the microphone heard, which stood two steps off.
- The loops lay the end over the beginning. `engine.py` has moved the end so that the strokes fall on each other as well as they do, and so they add up to a little more than noise would: `LIKE` is by how much they are alike.
- `ENGINE_RATE` must be the rate of the tape: a loop of it is not bent to another.

## make/dead

The voices of the drowned. A throat with water in it: pulses that stumble, breath, three or four resonances that move like a mouth does, and bubbles that open and close the sound. Then what is left of the body: feet, cloth and water.

### make/dead/throat.ts

- `Throat` is one utterance. `size` stretches the resonances: a big chest is below 1, a small one above.
- `voice`: two cords that do not agree, and air that leaks past them in time with them. Water in the throat closes it for a moment, many times a second and never evenly. What is left gets through dull.

### make/dead/growls.ts

- `KINDS` are the kinds of idle throat, in the order of the takes: take `i` is of kind `i % 4`. One that stands there keeps to its own kind.
- `breaks` is a voice that gives way: once or twice it falls or jumps for a moment, and finds its note again. `teeth` is the jaw that works by itself.
- `idle` is a long breath out over water, not aimed at anybody.
- `chase`: every third one comes in two or three shoves, as running shakes it out of the chest.
- `hurt` is struck in the middle of a breath: it catches, and spits.
- `run` is the moment one starts to run: air torn in, then a bark that climbs away from you, in one or two shoves.
- `scream`: breath in, then two pitches at once that pull apart, breaking into water at the end.
- `die`: the last breath runs out from under the voice and the water stays.

### make/dead/breath.ts

- `breath` is four seconds that can go round: in through a throat that whistles, out through water.
- `pant` is one breath of one that runs, short enough to end before the next foot. Even takes go out, hoarse and torn, odd ones are the gasp between. In a sprint there is hardly any air left in it.
- `drawn` is many of them, far out in the water, who breathe in together and hold it: they have understood something.
- `sits` is somebody who was drowned, sits up in a crate and breathes in for the first time in a long while.

### make/dead/moves.ts

- `step` is a foot that gives, and lets go of the floor again with a smack. What the coat carries drips off with every step.
- `rise`: it stands up out of the sea, and water lifts, breaks and runs off. `swing` is an arm that comes round: a miss is only air and sleeve.

### make/dead/falls.ts

- `BOOM` is how much of the deep part of a blow each floor lets through. Stone gives nothing back.
- `knee` is bone through wet cloth. `slap` is a hand that lands flat to catch the weight, and slides off. `flop` is the weight of all of it: a wet sack, and what follows a moment later, a shoulder or the head.
- `rest` is what is left when it lies: the weight presses the last air through a throat that nobody closes any more, and the sea runs out of the coat, thick at first, then in drops.

### make/dead/wounds.ts

- `sever` is a leg that comes off below the knee. The bone breaks, once and once more, then wet cloth and what holds under it rip, thread by thread and faster, and it lets go. Each thread that goes is a short rip of its own, higher and closer to the last one the more of them have gone.
- `burst`: nothing is left to fall.

## make/feats.ts

What the player has earned, out of things that lie about in the cannery: tins, a chain, brass, and the hull under it. Single notes, never a melody: the player makes the order.

- The notes are A, D and F, upwards. D and A are the notes of the music, F is the one of the horn.
- A knock is a big tin at first, then smaller ones with a link of chain on them, then brass. The takes are struck in the middle or at the rim, where the high ones answer more. Over the note lies what makes it a tin and no whistle: a lid that rings crooked, 2.4 and 3.7 times as high and not in tune with it.
- Two kills strike one tin. A longer run lets a second piece of brass ring in sympathy.
- The Foreman punches in with a cracked ship's bell: two close partials that beat against each other, a second, softer strike, and a cold breath below it.
- The warning is heard at the shoulder wind-up. It has no impact at the end, as the rush can be interrupted. At his end the same bell is answered a fifth lower by the hull in D.
- The end of a row: the chain runs out through a brass eye, faster and faster as a chain does that falls, and the lid falls shut. That is the last of it. `size` is 0 to 2.
- A tide that is held: the hull is struck, and brass opens over it, one reed after the other: D2, A2, D3, A3. It gives way to the water that runs off. Brass is a rough reed that opens as it is blown harder, and closes again. The higher ones come in later.

## make/flesh.ts, make/floors.ts, make/splash.ts, make/steel.ts and make/wood.ts

What more than one recipe is made of.

- `flesh.ts`: `click` is the small sticky knock of a wet mouth or a joint.
- `floors.ts`: `FLOORS` is what something can come down on, as far as the ear can tell. `under` is what the floor adds under much weight: wood is hollow and its planks jump, a grating rings and rattles in its frame, stone only slaps.
- `steel.ts`: `clack` is steel on steel, small: a short knock with a ring, over a scrape of oil and grit. `slide` is something sliding in a steel track. `rattle` is loose metal shaken, many little knocks. `casing` is a spent case, dropped: it rings and bounces quicker and quicker.
- `wood.ts`: `creak` is something that sticks and slips: a nail drawn out of wood, a dry hinge, a key through tin.

## make/gate.ts

The dock shutter with its motor: forty-three slats, a drum, a chain, a gearbox and a brake, all of it wet and too old. Each thing that the machine does is a sound of its own, because stations says when it happens (`door:machine`) and no two openings have to be alike.

- `RUN` is how long motor and curtain are made. The gate at the dock needs 3.5 s of them.
- `TURNS` and `SLATS` are how the machine at the dock goes, as stations works it out, and the same each time. `TURNS` is how fast the motor turns, 0 to 1, from its start: it takes up the slack, stalls against a curtain that sticks to the floor, is free, and stalls half once more when a slat hangs. `SLATS` is how many go over the drum in a second, from when the bar comes free: it leaps, waits for the motor, and later hangs and jumps. The roll grows, so that they come quicker and quicker.
- The contactor is a coil that pulls three contacts shut, which bounce once, and the lid of the box buzzes with it.
- The motor is the hum of the current, which swells while the curtain is still stuck, the whine of the first pair of wheels that climbs with it, and the growl of the second. The slower it is held, the more current it draws, and the louder it hums and growls. In the slack of the chain link after link lifts off, quicker and quicker.
- The curtain goes over the drum slat by slat: each lies down on the last one with a knock, the hinges grate, and the ends scrape in the channels.
- The chain without slack stands like a bar, and rings. The links that lifted off before that belong to the start of the motor.
- The bar lets go of the floor: the rubber was stuck in the wet for years and comes off with a smack, the bar groans, and what stood on it runs off.
- The limit switch is a small click up at the drum, the contacts fall open, and the motor is braked down to nothing in a quarter of a second. The two shoes of the brake clap onto their drum and rub until the shaft stands. What hangs from the shaft does not stand yet: the bar bounces, the chain whips, and it swings until it is still.

## make/guns

Eight guns, each in layers that are drawn again for every shot: the crack at the muzzle, the body, the thump you feel in the chest, and the action working, each of its own steel. The room adds its own tail (see `make/rooms.ts`). No two shots are alike, because the layers are picked, pitched and levelled one by one.

### make/guns/specs.ts

- `crack` is the muzzle blast: ms to zero pressure, the bite of the hiss in Hz, its fade in s, and how hard it is pushed. `body` is what rings in barrel and room air, as bands of Hz and level, with the fade in s.
- `thump` is what pushes you: a low note that falls from one pitch to another, holds, and fades (s). `grit` bends it, which gives it the overtones that carry it on speakers too small for the note itself. `drop` is the seconds of the fall, if it is to be over quickly. A fall that is over while the crack still rings is a punch, a long one is a rumble that comes after it.
- `steel` is what the working parts are made of: Hz, level, seconds. No two guns share it. `action` is in seconds after the shot, late enough that the shot no longer covers it.
- The sidearm has a heavy slide with a sharp attack and a short, low report. It leaves space for the slide to close before the next shot.
- The double is a long blast with a bright leading edge. Both barrels stay locked until the reload.
- The carbine is a hard, high whip crack over a tight body, and the spring in the stock that sings after it.
- The submachine gun is light and papery, a tin box that chatters. What chest it has lies above 150 Hz, because running feet are heard under it, at 60 to 130 Hz.
- The lever gun is a long hunting rifle: a clang in the crack, a slow bloom under it, brass and steel by hand after.
- The machine gun is heavy and square, with a belt that rattles through it.
- The harpoon has no powder at all: a valve, a steel tube and a line that runs out.
- The flare gun is a hollow tube that coughs, then something that burns.

### make/guns/recorded.ts

- `REAL` is the recorded gun under each of ours but the harpoon, how fast it runs (slower is bigger), and how much torn gas is heard over its blast. Null means that only the body is recorded. A flare coughs, so its crack is made, and a dull shotgun blast lies under it.
- `METAL` is what each gun is made of: how fast its parts run (slower is bigger), Hz of the blow that goes through it when they meet, how much of that, and up to where it is bright. The recordings are all edge: metal as a microphone hears it that is a hand away and holds nothing.
- `played` is a cut of the tape at another pitch, or null where there is no tape. `at` is when the part of a gun is loudest, in seconds, and 0 for a shot.
- `lay` puts a part of a gun at work so that it is loudest at `at` seconds. What it does before that is heard for `lead` seconds at most, and what comes after it for `rest`. Under it lies the same metal an octave and a half lower, and the blow. It gives false where there is no tape.

### make/guns/metal.ts

- `ring` is the long receiver of the lever gun after its shot, as a bell that was hit with a rag around it.
- `knock` is one part of a gun against another: what it is made of rings, over a short dry tap. `twang` is a coil that is pushed together and sings as it opens. `bottle` is full of air, and `lid` is sheet steel.

### make/guns/shot.ts

- `crack`: the blast as a microphone at the muzzle got it, and only a breath of torn gas over it. The push makes it as dense as an ear that is hit by it. On the double a short burst lies above the rumble, brighter and shorter than the recording. The gas is torn and not smooth: it comes in two or three breaths.
- `spread` keeps the blast in the middle and lets the air spread out behind it. The first swell is shared by both ears, so that the low mids survive on a phone. The shorter bursts to either side break up the tail.
- `body` leaves the lowest octave to the thump, as here it would be noise on top of it. Recorded behind the shooter, it is the shot as it leans on the air. It grows dull as it fades, as every body here does, because its upper part is the crack's. `played` gives a copy of its own, so it is shaped in place. What is made lies quieter under it, for the lowest bands that a field does not give back.
- The first push of gas and the ragged part just behind it carry the blow up into the low mids, where a phone speaker can still play it. The long reflections are left to the room.
- A short pressure front goes through the grip. Its lowest part belongs to the thump, and its harmonics reach into the range of a phone speaker and leave the slide and the hit clear. Peaks that fall together are rounded off before the loudness is matched, so that the limiter does not swallow the slide.
- On the harpoon the tube rings, the spring settles, and the line runs out behind it and slows down.
- `thump` is what you feel rather than hear: the gun pushing you, one note that falls and stays a moment. It is its own layer, so that it can vary by itself. Bent more one way than the other, it has its octave as well as its fifth above that. It begins 3 ms into the shot, a moment after the crack. Nothing is left under the note itself: that would only cover the feet of the drowned.
- `blast` is one close by: a wall of air, earth, and what it threw up coming down again.

### make/guns/action.ts

- `action`: the slide or bolt of the real one goes back at the first knock and home at the second, cut close, because the next shot is near. Its own steel still rings in it. The rear and forward stops of the Tallyman follow the contacts of the slide in `cycle.ts`.
- `lock`: the last round is out, and the bolt goes back, is caught there and stays. It is one hit, and the empty gun rings after it.
- `JAMS` are the guns that can jam: those that feed themselves. `RACK` is the seconds from the hand at the bolt until it is right back, as weapons moves it, and `QUICK` how much sooner that is with Quick Hands. The takes are made for quick hands.
- `jam` is a round that does not go in. At `stops` the bolt runs into brass and stands still, and nothing rings after it. At `back` the hand tears it back. At `home` it runs home, and this time all the way. Brass bends under it: a short bite and no ring, for the hand still feels it.
- `dry`: the hammer falls on nothing. Each gun has its own, and on the submachine gun it is the whole bolt that runs home.

### make/guns/reload.ts

- There is one sound for each thing the hands do. Guns that are fed shell by shell have their own.
- `handled` is what the hands do, from the recordings. Metal meets metal at the same moment as in the made ones, because that moment belongs to the hands one sees. It gives false where there is no tape, and for what is not metal on metal.
- `grip` is both hands closing on the gun at the end. How low that sounds is how heavy it is, and what rings along is its own steel.
- The double: the hand reaches the cartridge pocket after the ejectors have sprung, and draws away after reaching the pocket and after seating each round. What seats is one rim meeting the lip of its chamber, without a second click baked into the take. Where there is a recorded take of that, the made clack and ring only stand in for it.

### make/guns/hands.ts

- `hinge` is the thumb lever that releases, and the barrels that swing under their own weight on an oiled pin. The stop is separate, so that it only sounds if the gun really reaches the end of its travel. A single extractor lifts the spent shells together, only on opening. Where there is a recorded take of it, it lies under the made clacks and slides, which are always heard.
- `thrown` is a gun shut with one hand: everything it weighs comes home at once, harder than the other hand would do it. The breech lands flush, then the spring-loaded locking bolt drives home.
- `blow` is a hand that hits the gun once more: the palm under a magazine, the flat hand on the side of a rifle, on a lid of sheet steel, and on a bottle full of air.
- `spin` is once around the finger: the air of it, twice as it goes over and under, and the guard that ticks on the knuckle. It is short, for it may be broken off.
- `flick`: the rim slips off the glove, then a short rush of air. The chamber gets its own sound on arrival.
- `swap`: the gun in hand changes: canvas, a strap, the weight arriving.

### make/guns/dropped.ts

- `FEEL` is how much the floor itself has to say about something so light.
- `spent` is what an empty case or the hull of a shell says to the floor it falls on. A hull is paper with a brass foot: more of a tock than a ring. The last of it is that it rolls a hand's breadth.
- `magazine` is an empty one on the floor: a thin steel box that lands on a corner, falls over, and slides to a stop. Water swallows all of that.

## make/hits.ts

What a bullet meets, and what it did. A miss is dry and has a material. Flesh is a wet slap in the middle, the head a bright bone crack over it, a kill drops the floor away underneath: three places on the scale, so eyes shut still works.

- A whole shell in a wall is one dull blow that shakes it, a crunch of what gives way, and no single crumb to be told from the next.
- Wet meat is a slap around 300 to 900 Hz, with hardly anything high in it. Bone is two cracks a hair apart, bright, with the shell ringing for a moment.
- The kill is a drop you feel, a gulp of water let go, and no more. It has a short reply, pitched down from the first hit, because the falling bass alone disappears on a phone.
- The mark on top for the head is a cracked bell under the bone, falling a little.

## make/music.ts

Hardly music: loops of different length that never line up the same way twice, faded by how bad it is and by how far the tide has come. The notes are D, a flat second that beats against it, and a fifth, A. The horn stands on F, the third between them, so that it belongs. The two motifs are D and A, once climbing out of the water, once going under.

- A held note comes back to where it began after `sec`, wobble and all, so that the loop needs no seam. A note that goes on over the end of a loop is added into its start.
- Near: a bowed plate, a flat second that rubs. Many of them: a slow tread that will not settle on a beat.
- As the tide wears on there is one low note after another, each leaning into the next, D with the horn's F in it now and then. `gap` is the time between two.
- Nearly over, and that is the worst of it: A and the half step above, high up and hardly there. Nearly gone: glass, very high, and thin.
- The tide comes with a fifth out of the low note, and the half step above it that should not be there. At the end of the shift the same notes go the other way, slower, and the last one goes under.

## make/place.ts

- The wind is only the air. What it does with the gaps in the wall is played live, so that it never repeats.
- Rain is thousands of drops on a tin roof, each one a tick with the sheet under it. Right under the roof it is big drops, the sheet that drums under them, and the patter of it. From 250 Hz to 1.5 kHz that leaves room for the voices of the drowned.
- The lamps are fifty times a second, and all that rattles with it.
- Thunder close by: the air tears in a row of small cracks that run together, and breaks, and what is left of it rolls away as thunder does.
- The buoy has four clappers and a cracked bronze, struck when the swell says so.
- Ice lets go somewhere in the wall of the cold store. The high of the crack runs ahead of the low, as it does in a sheet. After the first one up to seven follow, the last of them 1.88 s in at the latest.
- The sounds of single rooms: in the packing hall a chain over the tables whose hook touches the next one, and a sheet of the roof that the wind lifts. In the cold store the ice, and what hangs there and knocks against its neighbour, frozen hard. In the boiler house a valve that lifts, lets some steam go and sits down again, and water that hammers in a pipe and runs away along it. On the slipway a mooring rope that takes the weight of a boat, a halyard that beats against its mast as long as the gust lasts, and a wave that slaps the boards from below.
- The harbour horn is compressed air through a slotted piston: it grunts, holds a rough low note, and falls off the end. It is heard across water, and the sea wall and the hill give it back.
- Slack water: the sea lets its breath go, the last of it runs out between stones, and it is quiet. Fog is told then by another ship, very far out, that calls twice and gets no answer. A rush is told by the sea that is drawn out over stones, much too fast, while chains go slack all along the quay.

## make/rooms.ts

The four rooms as an ear knows them: one answer to a clap for the reverb, and one long tail for guns, which are so loud that they wake the whole building and, on the slipway, the far side of the water.

- `floor` has tiles and steel tables: bright, a flutter between hard walls. `cold` is full of hanging fish and frost, which swallow everything. `slip` is a tin roof over water with one end missing: thin, with a gap, then the sea wall.
- `boiler` has pipes, a gantry and a furnace: long, brown, and the iron answers. It rings between the notes of the horn and the music (73, 87, 110, 131, 147, 220, 233 Hz), never on one: a note held for seconds would swell up in it by 20 dB.
- `gunTail`: each room has a floor under it. The air in it is pushed once and gives way slowly. The hall is twenty-four metres of tiles under a tin roof: the bright part is gone soon, the rest stands in the hall for two seconds, and the far wall gives one slap back. Out over the water come the roof first, then the harbour wall, then the hill behind the town, each later and darker.

## make/self.ts

- `boot`: `i` is the foot, and no two of the same five come down alike.
- A blow is nails through a coat, and the air knocked out. It is no voice of anyone in particular.
- The heart is two valves a beat. The second is the smaller.

## make/slow.ts

- The shot of slow motion is long and deep: a push that sinks for a second and a half, a crack with hardly any edge left, and the hull that takes it. What lies above 120 Hz is all that a small speaker gives of it.
- Under water there is hardly more than pressure, and now and then something that rises. On the way back it runs off, and the air is there again.

## make/things

The things in the cannery: planks and nails, shutters, the freezer door, the crane, tins, brass tokens.

### make/things/planks.ts

- `plankHand` is a wet hand that takes hold of a plank: the palm lands, and the fingers come down behind it, one after the other.
- `plankCreak` is a plank that gives under one heave, as long as the heave is. With `bad` 0 it groans along the grain, with 1 the nails squeal as they come, with 2 it splits. Something inside lets go, but not yet all of it.
- `plankTear`: a plank comes off. It cracks, wood tears along the grain, the nails squeal out and it clatters down. The heaves before it are `plankCreak`.
- `lastPlank` is the last one of a window. All of it gives at once, under more weight than any before, and tears along the whole window: the grain lets go from one end to the other. The stumps come down after it, the sea comes over the sill, and the wind stands in the hole.
- `hammer` is two blows that send the nail home, the second higher and harder. `step` tunes both a little, and `src/sound/index.ts` bends the pitch by how many boards hang.

### make/things/doors.ts

- `shutter` is the bolt, then slats running up over the drum, faster, and the stop.
- `freezer` is a long lever. The seal lets go with a kiss, air falls out, the weight swings and settles.
- `netGate` is a ratchet, wet rope, corks and rings, and it falls slack.

### make/things/counter.ts

- `tokens` are brass: one is a tick, more of them pour. `pay` is brass pushed over a counter and swept into a drawer. `refused` is a drawer that is locked, tried twice. `unhook` is a tool that comes off its hook.
- `overhaul` is a gun on the bench: the bolt comes out, a brass ring for each level is driven on with two blows of a mallet, oil, and the bolt goes home. As a ring gets tight it sounds higher and shorter: it is no loose ring any more. The brass sings under tension, then locks into a chord when the bolt meets the frame. The lock stays in time with the hands, even after all three pairs of taps.
- `ringing` is what the rings of an overhauled gun do after a shot.

### make/things/tins.ts

- `MEAL` is when what of an odd tin is heard, in seconds after the sale, as one sees it (`EAT` in `src/stations/meal.ts`). `test/sound/recipes.test.ts` holds the two together.
- `tin`: the locker springs open and the tin leaps into the hand, the lid comes off in two pulls, the air goes in, it is eaten, and the empty one lands on the floor. It is empty and light then: hardly any body, all of it rim. It rolls a little and lies still.
- `tinLost`: a tin's strength leaves you.

### make/things/crane.ts

- `hoist` is the crane at work, two seconds that go round: motor, teeth, links over the drum.
- `crateUp`: the crate breaks the surface, a heavy pull with water off all four sides. `crateJack`: the jacks take hold of the lid, a ratchet of five teeth, and the wood under it gives a little. `crateKnock`: something in there wants out, a fist on thick wet planks, heard through them.
- `crateLid` goes over on hinges that have been under water, then all of it lands on its back. There are 0.48 s from one to the other.
- `crateFind` is one more find that comes up and sinks back: a tick, so that you hear them get slower.
- `crateGreat` is what no wall sells: the ship's bell under the hoist, struck twice, and the water thrown off. It is to be heard across the hall. `crateGood` is one short stroke. `cratePoor` is wet, flat, and full of weed. `crateSunk` is only something drowned: it sighs, and goes back down.
- `rail` is the trolley on its rail with somebody in the net: wheels, joints, a rope that turns, water that drips off him. It goes round.

### make/things/pickups.ts

- `glint` is small and glowing: a wet finger on a glass rim. `lure` is the same glass, three seconds that go round, for as long as it lies there.
- `pickup` takes the id of a pickup. For Dead Calm the sea breathes in, everything stops, and then they fall.

## measure.ts

How loud a sound is to an ear, and how high it really peaks. The mix is set in these numbers, not by hand: see `cues.ts`.

- `weigh` is the K weighting of ITU-R BS.1770 for any sample rate: a head, and an ear that is dull below 100 Hz.
- `loudest` takes a short window, because most sounds here are over before the usual 400 ms. What is shorter still counts as if silence followed, on purpose: an ear sums over about 200 ms, so a click of 20 ms is fainter than a tone of the same strength, and the levels in `cues.ts` are set for that.
- `average` is the whole of it, without the gate.
- `truePeak` is what a converter makes of it between the samples, in dB, four times oversampled. It skips stretches that cannot matter.

## mixer.ts

Every sound goes source, strip (level, dullness, place), bus, the ear (`self` and `music` go past it), limiter, volume. Strips are made once and lent out, so that a long night does not pile up nodes. Only the source itself is new for each sound, because Web Audio wants it so, and it is let go when it ends.

- `fade` is the same sum the panner does.
- `starts` is when a source starts, and `pitch` the one it has at full speed: 0 once it has been told to stop.
- The heart in your chest and the music are no part of the world: slow motion leaves them as they are.
- `ceiling` is a curve that is straight until `knee` and then bends over, and never gives more than `top`. At four times the rate it also bends what bulges between two samples: 1 dB less peak, just as loud.
- `dip` is what a loud thing pushes down, one per bus, apart from the level of the bus itself. `hole` is closed for as long as a freeze frame stands. `at` is where the ear is: the panners get it from the listener, the voice limits from here. `slow` is how much slower the world turns than it should, and only `tape` changes it. `played` and `dropped` are counted for the tests.
- `PRE`: the compressor turns itself up to make up for what it takes away, by a sum in the standard, 4.7 dB here. This takes it back and 4 dB more, so that one shot stays clear of the limit and only a fight leans on it.
- `setRoom`: the old room rings out while the new one opens. Working out a room takes some milliseconds, so `tidy` builds the next one before it is needed, one at a time, once a frame, and takes those that have rung out off the desk. Unlike everything else on the desk, a room has to come at the rate of the card, and cards differ (44100, 48000).
- `take` is never the same twice running. `soon` marks the time if it is not too soon.
- `tape` is slow motion, as on a tape that somebody holds: whatever sounds in the world goes to `k` times its pitch, and so does what starts from now on. `tau` is as in `setTargetAtTime`. A sound then ends later or sooner, and its strip must not be lent out before that: the time worked out in `later` is never too early, also when one ramp runs into another.
- `play`: `at` null is at the ear itself, `more` is in dB, `rate` bends the pitch, `cut` dulls it (Hz). It gives null when a sound is not made yet, too soon, too far to be heard, or when louder ones have all the voices.
- `lend`: when as many sound as may, the one that matters least makes room, if it matters less than this. It fades where it is, and the new sound gets a spare strip, so that nothing is cut off or moved while it is heard. What has nearly ended counts for less. The fade takes 10 ms, less than a frame, so eight may be taken over in one frame. A ninth is left out, on purpose: nobody hears it among the other 44, and the worst scene of `dev/sound.ts` never gets there.
- `duck` pushes a bus down for a while, for something that must be heard over it. Three at once are enough: a scream, a blast and the shots. The deepest of those that last counts, so that a shot does not end what a scream or a blast has asked for: when the deeper one is over, the bus goes back to the longer one. `unduck`: a new run does not begin under what the last one had asked for.

## opening.ts

The opening shot of a run: out in the storm, thunder over the sea, the horn, and with the camera into the hum of the hall. The thunder waits for the stroke that world draws. The ear itself stays with the player all the time. This only says how far outside it feels, see `frame` in `air.ts`, and plays the two sounds. Any press ends the shot, and then the hall has to be there at once.

- `WHEN` is where in the shot, 0 to 1. The camera goes over the sea, from 0.4 on along the windows, and at 0.7 it cuts to the floor of the hall (`world.shots`, docs/MAP.md). `shore` and `wall`: the building comes between. `in` and `hall`: the storm closes, a little ahead of the cut. `dark` and `lit`: the lamps come up.
- `LEE` is what is left of the storm along the windows. It is over a half, or the room of the ear would change there already, see `index.ts`.
- `ROLLS` is the time from the stroke over the cannery to its thunder. The camera is close to it.
- Behind a wall the horn has nothing above `BEHIND` (Hz), as in `there` of `index.ts`. It is softer by `SOFTER` than when a tide comes in.
- `QUICK` is the time in which the beds go over quickly: when the shot begins, and when it ends too early. They take their time otherwise, and would be late for both.
- `strike` gives back whether it was a stroke during the shot. Without the shot it is not for here.
- The shot is gone in the frame in which its time was up, or somebody has pressed something. `src/fx` moves `k` by the same `dt`, so this tells the two apart to the frame: whatever had more than this frame left was cut. 1e-4 is a part of the shot and not of a second, for the rounding: half a millisecond of a shot of 5 s.
- `dark` is never quite 0: as long as the shot lasts, `frame` in `air.ts` holds back what the rooms do by themselves.
- At its end the shot leaves the hall as it is, and the horn rings out, but not into the one of the first tide. Broken off, all of it has to go at once.

## planks.ts

The drowned at the planks: fingers that close round the wood, and a creak with every heave, worse from one to the next. Nothing is guessed. The stations say where each hand lies, and the hand moves with the plank, so its speed is the heave (see `PULL` in `src/stations/boards.ts`).

- `HEAVE`: `speed` is the m/s at which the wood gives. `again` is the time from one heave to the next, at least. `bad` is how far off the wall a plank has been when it squeals and when it splits.
- The second hand is softer by `SECOND`. Further off than `FAR` nobody hears any of it.
- In `Hold`, `has` says which hands hold, one bit each. `was` and `from` are where each of them was a step ago and where it took hold. `off` is how far the plank has been from there.
- A hand slides on the wood as well, to make room for the other one, so what goes along the plank does not count.
- When a hand has arrived and no other was there, this is another plank, and that one begins from the start.

## slowmo.ts

The world is pulled down in pitch and closes up, a heart and water stay, and when the time scale rises again it opens, just before full speed is back. A freeze frame is a hole in the sound, with the hit after it. It follows what the picture does, `fx.timeScale` and a `ctx.now` that stands still, and knows no setting: with the slow motion off the time scale stays at 1, and nothing of this is heard.

- `DEEP` is how far the world is pulled down, more than half an octave. The time scale itself, a third, would only leave rumble. `SHUT` is how far the filter of the ear is shut, on the scale of `index.ts`: about 1100 Hz. The voices of the drowned are still below that.
- `TIMES`: to go in and to open (as in `setTargetAtTime`), the longest hole, and how long after a moment `src/fx` may take to show it.
- `BACK` is what steps back meanwhile. The drowned hardly do: the player is still in the fight and has to hear who comes.
- The time scale has turned round when it has moved `TURN` the other way. From `NEAR` on the ear is open, whatever the way back looks like.
- `rest`: `src/fx` goes `x * x * (3 - 2 * x)` on the way back. This asks which x that was, and gives the seconds until full speed.
- `edge` is the lowest time scale while it is slow and the highest while it is not. `rising` is the time since it was last at that lowest. `waits` is the time in which a moment may still be shown, and `fresh` says that it came with the steps of this very frame.
- `frame`: `dt` is real seconds, `now` the time of the simulation, `scale` the one of `src/fx`. `fights`: the player is up and in play. `tide`: it is on, and so is the music that climbs with it, which steps back like the rest. In slack water that music is silent already, and what is left on its bus are the sounds that tell of a tide. The slow motion there is the one for its end, so they keep their level.
- A shot from outside comes back slowly. The ear opens with the end of the way, not at its beginning. It shuts for one who is down as well, and only the heart and the water are for the living.
- `hit`: `src/fx` begins in the frame of the event, before this part has its turn. If the time does not get slower with that very frame, it has refused the moment, and nothing may be made of it: in a slow motion that is on already the clock stands still for two frames out of three.

## tape.ts

What was recorded and not made: short cuts of real guns from `public/sound/guns.bin`, written by `tools/sound/tape.py`. The head of that script says where they come from, and what each is stands under Tools below. It is plain arithmetic, so the worker, node and a test read it alike. Without the file every recipe does without it.

- All cuts are at `TAPE_RATE`. `at` in a `Cut` is, for a part of a gun at work, the middle of its loudest 2 ms, where metal meets metal. For a shot it is 0, and for a cut of the saw as well, which `engine.py` adds to the file that `tape.py` wrote.
- `read` throws if this is not such a file: every name has at least one cut, and every cut a whole place, a length and a step that exist, lies inside the file and has its loudest sample inside itself. `insert` takes a file that cannot be read for none. `insert(null)` takes the tape out.
- A cut with `step` below 0 has 8 bits a sample, the cube root of it. The others have 4 bits a sample, IMA ADPCM: how far to go from the last one, in steps that grow and shrink with the sound.
- `cut` gives the recorded cuts of a name in turn. Never change what it gives: it belongs to everybody.

## Tests

- `card.ts` and `room.ts` are no tests. `card.ts` is a sound card that only takes notes of what is made on it, when, and how much of it at once, with a bank of empty sounds. `room.ts` puts the desk on that card in an empty room.
- `air.test.ts`: in front of you the rain steps back a little. Behind you hardly anything of it is left, and the music goes too.
- `bank.test.ts` has the bank without a worker, as in a frame that refuses them.
- `blades.test.ts` runs against a sound card that only takes notes.
- `browser.test.ts` plays the whole desk through an `OfflineAudioContext` in a real browser: this is what would reach the loudspeaker. One shot every nine frames at 60 Hz is the pistol's limit of 400 rpm. Two shots are compared from the moment of one to the moment of the next, lined up as well as they can be within 2 ms. The same call from both sides is measured without the building: how much lies over 5 kHz, against 700 Hz to 1.5 kHz.
- `crane.test.ts` holds the crane by ear against the crane by eye.
- `crowd.test.ts`: when the crowd is told of the steps of one of two crawlers, that one is not heard twice, the other still is, and the first is again once nobody tells. One that runs does not breathe through its own shout. A foot that comes down again ends what is left of its own last step, so none of them is lost sight of. Another one, 64 ids later, runs beside it and keeps its own count.
- `hands.test.ts`: between the first bounce and the second a grating still rings, and stone does not. No two gestures are the same, not only by name but laid over each other.
- `index.test.ts`: the desk leans every shot by dice of its own, 1.2 dB to the crack for each dB off the body. That is taken out again when the magazine is heard to run out, so that what is left is the magazine alone.
- `late.test.ts`: an automatic gun is heard as the burst it is: five rounds, four sixtieths of a second apart.
- `legs.test.ts` does it as the zombies do: the hit is told first, and then the leg comes off, or does not.
- `opening.test.ts` has the place of the stroke of lightning from `FIRST_STROKE` of the world.
- `planks.test.ts` moves a hand as a walker does: out in a tenth of a second, and halfway back in the rest of 0.6 s.
- `recipes.test.ts` makes every sound in node, once on the recorded guns, and the guns once more as they are where the file did not come. The whole shot is measured as it is played, all layers at their level. The submachine gun is light on purpose: seventy milliseconds apart, a low layer would cover the feet of the drowned. For the pistol both the sub-bass and the bright edge are left out, as it fires again after 150 ms. The moments of the hands on the screen are in ms after the event, and the winder of the harpoon has five alike. A hit counts when 4 ms rise to a third of the loudest, at least 25 ms after the last. A sound is over when 20 ms of it are 40 dB under the loudest 20 ms, for good. On the wave there is nothing from 150 to 320 Hz as strong as the gulps, and nothing of them outside of 1.1 to 1.45 s.
- `slowmo.test.ts` has a dial that really turns, worked out from what it was told, so that a sound can be followed to its end. The loops of the place go with the slow motion and those of the music keep their pitch.
- `storm.test.ts`: in a run thunder follows a stroke that one could see, and never comes without one.

## Tools

- `bands.ts` holds thirds of an octave from 25 Hz to 16 kHz, tenth of a second by tenth: `e[band][t]` is the mean square. The windows overlap, so that nothing between two of them is lost.
- `browser.ts` opens the sound desk (`dev/sound.html`) in a real browser, for the test and for `render.ts`. `CHROME=/path` picks the browser.
- `engine.py` puts the engine of the saw into `public/sound/guns.bin`. Its head says how to run it and where the recordings come from.
  - `CUTS` has for each name the recording, the second it starts at, how many seconds, and whether it runs on. What runs on goes through `cut` and comes round in the game.
  - `track`: what is under 38 Hz is wind, and the hand on the microphone.
  - `even` gives the same loudness from beginning to end, or one hears it come round.
  - `pitch` is strokes a second, found by how much the sound resembles itself a little later.
- `game.ts` measures the mix in the whole game. Run `npm run build` first, then `node tools/sound/game.ts [folder] [seconds, 90] [tide, 3] [seed, 1]`. The pilot plays the built game without a picture. When the tide has come, the game gets an offline card in place of the real one. It writes `game.wav` and says how loud it was in each zone and on each bus, how high it peaked, what was heard and how often, and what the sound costs a frame: its own step and frame, and whatever the events of other parts make it play. After the end of a run only the end screen goes on: that is no cheap frame, and nobody is near. Levels are taken over half seconds and seconds, so things are counted in the middle of them. A sound is heard as soon as it stands out in one band, whatever rumbles below it. So for every half second it takes the most by which the bus of the drowned is over all the others together, in any third of an octave and any tenth of a second. A second counts as busy when the gun bus is over -30 LUFS in it.
- `listen.ts` listens to seven moments of the built game the way a person would. Run `npm run build` first, then `node tools/sound/listen.ts [folder] [moment ...]` with the moments opening, quiet, fight, slow, crane, late and death. Each is written to a WAV, with how loud it is, how high it peaks, how the weight is spread, what sticks out between 2 and 5 kHz and who makes it, and how much of the time each bus can be heard over all the others.
  - Opening: the shot from 1 s to 6 s, with the stroke 0.6 s after it has begun, as `FIRST_STROKE` of the world has it. The same from 13 s on, broken off at 15 s, and at 21 s a tide to compare it with.
  - Slow: if rules has nothing for twelve seconds, the next kill is worth it. Only `frame()` goes through the clock of the game, with its hit stop and its slow motion.
  - Crane: a pull watched from in front of it, then the four ways it can end, told by hand, the last one with the move after it. Late: three overhauls, a plank and the last plank, what they learn in four slack waters, and a horn to compare it with.
  - Sharp is a tenth of a second in which one third of an octave from 2 to 5 kHz is well over both its neighbours and carries the moment. Bright is one in which 2 to 5 kHz outweighs everything below. Thin is one with a gun in it and hardly anything under 200 Hz. Over 0 dB an ear has a bus. It says whether the whole bus stands out when a sound begins, not whether that sound does.
- `recorder.ts` opens the built game for the two above. Without a card until the recording starts, the game does as if the browser had none. Beside the two channels that a player hears, the offline card has one for each bus after its ducking. The functions of it run in the page, so they can use nothing else of the file.
- `render.ts` writes sounds to files: `node tools/sound/render.ts <folder> [name ...]`. A name is a scene of `dev/sound.ts`, a cue of `src/sound/cues.ts`, or the start of one with a star, such as `"voice.*"`. Without a name it takes every scene. It also draws one picture with waveform and spectrum for all of them. A name that means nothing is a mistake, not an empty job.
- `rings.ts` shows what an overhaul does to the sound of a gun: each without rings and with one to three, the same burst in all four rooms. The scenes fire by themselves, and all that the sound reads from the slot is which gun it is and its level.
- `soak.ts` is a long night in a short time: `node tools/sound/soak.ts [minutes, 10]`. The worst scene goes through an offline card at a low rate, and the audio nodes that the browser really holds are counted minute by minute. It cleans up a little later than it is told to, so the least of five counts in a row is taken. It fails when the last minute holds over 5 % more than the first one did. It says nothing about the level: that needs the real rate, see `test/sound/browser.test.ts`. The page waits while it is counted.
- `tape.py` cuts the recorded guns into `public/sound/guns.bin`. Its head says how to run it, where the recordings come from and how the file is laid out.
  - `SHOTS` has for each shot the track, which shot in it, and the channel. `near` is the microphone at the muzzle: the pressure wave and what the gun itself does in the next milliseconds. `back` is the pair behind the shooter: the same shot as it leans on the air around it.
  - The guns in `SHOTS` are a Colt 1911 in .45 (`sidearm`), a Winchester Model 12 in 12 gauge (`pump`), an SKS in 7.62 x 39 (`carbine`), a Carl Gustaf m/45 in 9 mm, which fires from an open bolt (`smg`), a Winchester 1894 in .32 Special (`lever`) and a Springfield 1917 in .30-06 (`lmg`).
  - `PARTS` has for each part of a gun at work the track, the second it starts at, and how many seconds. Its loudest moment is noted with it, so that a recipe can put that where the hands are.
  - Some parts are from other guns than the shots: the magazine of the carbine is that of an AR-15, the parts of the `lmg` are from an AK-47, those of the harpoon are the bolt of a Mosin-Nagant, and those of the flare gun are the cylinder of a small revolver and a shell in a chamber.
  - `Remote` is a file at a web address, read where it is asked for, so the ZIP of 3.3 GB is never fetched as a whole.
  - `fetch` keeps a track under another name until all of it is there. One that was cut off must not be taken for a whole one the next time.
  - `track`: what is under 45 Hz is wind and hands on the microphone.
  - `envelope` is how loud it is from moment to moment: up at once, down in `fall` seconds.
  - `lift`: a gun is over in five milliseconds and 60 dB louder than what follows. `by`, 0 to 1, brings up what follows, as an ear that was hit does.
  - `shot`: behind the shooter it is an open field. Nothing comes back for a tenth of a second, and then the trees do. In a building nobody hears such a gap, so it is cut out.
  - `pack` is IMA ADPCM, 4 bits a sample. The first step is chosen for the first milliseconds, so that a bang does not begin with the coder catching up, but small enough that it begins near nothing.
  - `main`: the blasts and the metal are nearly all edge, so they get 8 bits. What rolls away behind the shooter does with 4.
- `wav.ts`: `wav` writes 16 bit, any number of channels. `pack` runs in the page and turns samples into text, and `floats` turns them back.
