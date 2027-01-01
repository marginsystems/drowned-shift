# Notes on the tools

What the files directly in `tools/` cannot say by themselves: how to run them, reasons, traps and measured numbers. The tools in `tools/world/` are in [world.md](world.md), and each other folder has its notes with its part.

Most of them play the built game, so run `npm run build` first. Lengths are metres, times are seconds and angles are radians unless a line says otherwise.

## tools/arg.ts

`arg` gives the word after a flag on the command line, or what to take when the flag is not there.

## tools/browser.ts

- **`launch`.** Opens a muted browser without a graphics card. `tools/frames.ts` opens its own, except with `--software`. `CHROME` in the environment names another one.
- **`watch`.** Collects everything that went wrong on a page into `bad`. Without a graphics card a page waits for the pictures of the others while it opens, so it has 240 s for that.
- **`guard`.** Notices code that never comes back. A page in an endless loop answers nothing, so this looks in through the debugger: it says which part it is, shows the code it goes round in, and ends it. It is for pages with `window.__shift`. Call it before the page is opened.
  - It never goes by how long a step has taken: the clock runs on while the page is paused, and a busy machine answers late.
  - A page that is held gives no part its turn and is well all the same. `__beat` goes on as long as nothing keeps the page.
  - It is stuck when the page is still in the very same call, or in something beside the steps while no part gets its turn any more.
  - The report comes with or without the code. `Debugger.resume` answers only after the page goes on, and it fails when the page has been closed or is on its way to another one.
  - The next look is timed from the end of this one, so that the page has that long to get on.

## tools/flashes.ts

Does the picture flash more than people with photosensitive epilepsy can take? The tool plays what flashes in the built game, draws every sixtieth of a second of it (every thirtieth where nothing is faster) and counts.

`node tools/flashes.ts [--only storm,power,stutter,blast,last,opening,smg,...] [--at slip,...] [--fewer] [--shake 1] [--light] [--moment] [--size 256x160] [--dist dir] [--json file]`

### What counts as a flash

- As WCAG 2.3.1 says, a flash is a pair of opposing changes of 0.1 or more in relative luminance, the darker of the two under 0.8. There may be no more than three in any second, unless they cover less than a quarter of every 10 degrees of the view. That is a window of 341 by 256 points in a view of 1024 by 768, a third of the view across and a third of it down, whatever its shape.
- Saturated red counts on its own. WCAG 2.0 and 2.1 ask for a pair of changes of more than 20 in (R - G - B) x 320, with one side of them at least four fifths red. The tool counts a change from 20 on, and a side as red above four fifths. R, G and B are the linear values. The current text has another formula, by the distance of the two colours, which this does not count.
- Bright edges that jump with the view, or on the gun in the hand, count too. What the interface draws over the picture is not looked at.

### Flags

- `--fewer` switches the setting for fewer flashes on. `--shake` is the setting for camera shake.
- `--light` holds the view and the zoom of the sights still and hides the gun, so that what is left is light.
- `--moment` starts bullet time with the first shot of a gun.
- Two things must be within the limit: normal play with `--light`, and `--fewer` with everything counted. Normal play has the full recoil, and the edges that jump with it are over the limit on purpose, so without either of the two flags a gun may fail here. The exit code is 1 when something is over the limit.
- A small picture runs patches of light and dark into each other and can miss a flash: next to the boiler take `--size 768x480` as well. Measure again whenever a room gets darker, since the same light counts for more there.

### Scenes

- `last` is the shot of the camera for the last of a tide, with the way there and the cut back.
- `opening` is the shot before a run, with its cuts. It knows no place: it ends where a run begins, which is in the hall, so it is listed there.
- `smg` is from the hip and `smg-aimed` through the sights. `sidearm-tapped` shoots just twice a second, so that every shot lights the room.
- Machete and saw are swung and run in the air or into whatever is within reach. With `-meat` somebody stands there and is cut.
- `-wet` is long enough in the rain that the gun shines. `-tide` lasts a whole turn of the red lamp, with 1/60 s between two pictures.

### Places

- An `At` is the start of a name of the map, or x, z, the yaw and the height of the floor.
- `start` is where every game starts. `table` is at a pale table under a lamp and `wall` close beside pale tiles in the dark. `hall`, `cold`, `boiler` and `slip` are the four rooms. `pale` is right under a lamp of the cold store with a pale wall ahead, where the gun in the hand shows most.
- In the boiler house one place is close to rust that a shot lights up. Another has metal right in front of the eye, where the gun is held back and every hit glows.
- `rail` is at a railing of the slipway, where the gun is held back with the light of the window on it. The ways to the sea are where the storm is brightest.
- `near` and `step` are 0.86 m and 1.56 m from the wall behind `post`, the darkest there is, where a fast gun lights all one sees.

### How it works

- **`counter`** runs in the page. It counts the changes of every point and keeps the worst second. In one kind of change, `far` is how far a point has to go, and the marks are what one side of a change needs: dark enough, or red enough. `share[k]` is for k flashes in a second, that is 2 k changes, and `share[0]` is not used. It looks for the largest share of a window in which every point has at least so many changes.
- Every place has a browser of its own, because the pages of one share one thread that draws.
- `scene` gets a scene ready and says how many pictures it takes, 0 when it does not happen here. `begin` lets it go. `bleed` is called for each picture of `blood`.
- With `--light` the view is held still through the sights as well, or every edge moves as the view goes in and out.
- It runs to a moment and back, since the same seed and the same steps always play the same. The parts get a frame before that, or the lamps near the eye are still those of the menu.
- For lightning it goes from the dark to the flash itself and not to one of its echoes. The first step of it is six times as bright as the moon. With the setting on it rises slowly, to one and a half times the moon.
- For the coloured lamps it plays two turns of the red one, of four seconds each. Without a gun two pictures are 1/30 s apart, because `run` takes one step and `draw` the next, see `slow`.
- The light of a blast takes 1.1 s to go. Somebody who is not there falls 4 to 8 m away, the way with the most room.
- `blood` is fifteen hits a second into bodies at arm's length, and three of them fall in a second, where one sees the floor.
- With `-meat` somebody who is not there stands at arm's length and never moves. The blade does all it does to one, and every tenth cut is the end of it.
- With a gun that fires far, the next round goes into a room that still burns.
- An eye under the floor, or pushed out of a wall, would look at something nobody sees, so the tool stops with an error there.
- The eye gets used to the place first. It has to see the dark before the light, or it misses half of the flash.
- The picture takes a step as well, so without a gun it is two steps. The points are read before the page gets a turn, because the browser wipes the picture then.
- `last` does not happen where no way was free for the camera.
- The first number of a line printed at the end is how many flashes a quarter of a window gets in the worst second. The percentages are how much of the window gets one, and more than three.

## tools/frames.ts

How long a picture takes on the graphics card of this machine. Plug a laptop in and leave the window in front.

`node tools/frames.ts [--size 1440x900] [--sharp 1] [--quality high,low] [--play 60] [--software] [--json file]`

- First come still scenes. Each picture is waited for until the card has really drawn it, so the time is that of the game and the card one after the other, and a little more than in play. Reading a point of the canvas waits until the card is done with everything before it.
- Then the pilot plays for `--play` seconds of real time, and every picture that comes late is counted.
- `--sharp` is the number of points of the canvas for each point of the window: 2 on most laptops of Apple. `--software` tries the tool out on a machine without a card.
- The crowd is two dozen. The boards are gone, or the drowned would stand outside and hardly be seen, and after half a minute most are in the rooms.
- The quality stays as it is once it is set.

## tools/mobile.ts

Checks a phone (430 x 739, touch, `pointer: coarse`): the size of the download, the memory on the graphics card and of the scripts, the upright interface, the lazy loading of weapons and the clean-up on `pagehide`. Alone it runs as `node tools/mobile.ts [--shots]`.

- In `BUDGET` the download before the menu appears is in decimal megabytes (1e6). The memory of textures, renderbuffers and geometry on WebGL2 and the JS heap in use are in MiB (1,048,576).
- `trackGpu` is put into the page before it loads and follows textures (plain and compressed), renderbuffers and buffers. Compressed formats take 0.5 bytes per texel at 4 bits per pixel and 1 at 8: DXT1 and BC1, DXT3, DXT5, BC2 and BC3, BPTC and BC7, ETC2 RGB8, ETC2 RGBA8 and ASTC 4x4.
- A response that was broken off is not counted.
- On `pagehide` with `persisted` true (the back-forward cache) WebGL has to stay alive. With `persisted` false it has to be released.

## tools/monkey.ts

Plays the built game as nobody would: every key at random, pauses, new starts, other settings in the middle of a shot. After each half second it looks at everything that must hold whatever happens, and says what did not.

`node tools/monkey.ts [--seeds 1,2,3] [--seconds 600] [--late]`

- With `--late` there are no new starts. The pilot plays 40 seconds of each minute, so that the nonsense gets to the later tides, and there is scrip so that it can buy.
- `play` runs in the page. It has its own dice, so that a seed always presses the same keys.
- Nobody may ever be on the other side of the walls of the map, with a little to spare. The sea bed, where some of the drowned come from, is 3.2 m down. Only those who are still on their way through the water, or lie dead in it, may be further out.

## tools/pilot.ts

Lets the pilot play the built game in several seeds at once, without drawing, and says what went wrong.

`node tools/pilot.ts [--tides 10] [--seeds 1,2,3] [--wall 600] [--honest] [--shots] [--loud] [--json file]`

- `--wall` is the most seconds it may take here. `--loud` says how far every seed is.
- A blow that would end the run is called off and counted, so that every run gets to the last tide. `--honest` lets the pilot die, and says in which tide. Such a run may end early: that is what it is for. Anything else has to get to the last tide.
- It plays on high quality, whatever this browser would choose: the effects are the ones a graphics card gets.
- `tour` walks to every place of the map, with nobody there. `survey` asks, with all doors open, whether there is a way to every place of the map from the start, and from every way in to the start.
- A run that breaks off is told about like the others, and does not take them with it.

## tools/shoot-fx.ts

Pictures of every effect in the test room, in `shots/`. It uses the dev server. `Room` is what `dev/fx.ts` leaves on its window.

## tools/size.ts

Says after a build how large each part is, next to what [DESIGN.md](../DESIGN.md) allows it under "Size". It only says so and fails nothing.

- `PARTS`: which files of `dist/` belong to which row of the table. The first that fits counts.
- `budgets` reads the rows of the table, as megabytes by name. `sizes` takes files as [path in `dist/`, bytes] and gives rows of name, megabytes and budget, the largest first, and the sum at the end.

## vite.config.ts

- What a clone of the private files holds besides the files the game reads may never be in a build, see [AGENTS.md](../../AGENTS.md).
- Numbers and models shrink to half when they are packed, and servers do not pack them by themselves. `src/core/packed.ts` unpacks them.
- The sizes of the files in `public/` go into the build, so that the loading bar can tell the truth. In a build some of them are packed.
- `public/local/manifest.json` is a list, an object by name, or either of them under "files". Without the file there are no names.
- The game also runs in a frame without an origin of its own, and there every file is a request from elsewhere. That is why the server allows every origin.
- Long simulations in the tests share the processor with everything else that runs, so they get more time.
- `test/breathe.ts` gives a test file a turn of the event loop after every test. Without it a file that computes for a minute never answers vitest, which then fails the whole run with `Timeout calling "onTaskUpdate"` although every test has passed.
