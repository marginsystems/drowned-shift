# Notes on the dev pages

The pages in `dev/` show one part of the game on its own. Start `npm run dev` and open `/dev/<name>.html`. Only the pages are listed here that have something to say beyond their code. None of them is part of the build.

Lengths are metres, times are seconds and angles are radians unless a line says otherwise.

## dev/arms.ts

The arms of `src/weapons/arms.ts` on the real guns, still or in motion.

- `?gun=sidearm` is any gun of `GRIP`.
- `&view=eye` is from the eye of the player, and `aim` from behind the sights. `left`, `right`, `below`, `front` and `top` are close to the grip, or with `&at=left` to the other hand.
- `&trigger=0..1` is the first finger on the trigger, and `&closed=0..1` how far both hands are closed.
- `&pose=` and `&left=` are another pose for the right or the left hand, straight from the file and not fitted. `&alone` is without the left arm.
- `&put=x,y,z,rx,ry,rz` tries another place for the left hand, in millimetres and degrees. `&hold=` is the same for the right one, and `&from=` the grip it begins with.
- `&move`: the gun sways, the finger pulls and, where `GRIP` has a `mag` place, the left hand goes to the magazine and back.

`GRIP` says where each hand holds each gun: the grip points in the space of the gun, for whoever puts the arms into the game. Turns are in degrees around x, y and z.

- `trigger` is the middle of what can be touched of its front. Below the body of the smg only its lower end looks out.
- The right hand is turned around the grip until the first finger lies across the trigger and every finger touches.
- The left hand has the axis of the fore-end. `fit()` moves the hand from there until its palm lies on it. Where there is no fore-end it goes over the right hand (`over`), and its fingers close around that hand as well as the gun.
- On the smg the right hand is rolled a little, so that neither thumb nor fingers stand higher than 59 mm: the sights are at 59.5. The left hand holds the rope around the magazine. On the thin barrel its fingers would reach over the top and hide the front ring.
- The bodies of the lmg and the harpoon are so wide that the thumb has no room beside them. It lies around the grip instead.
- On the pump, the carbine and the lever the fore-end lies near the heel of the hand and not in the middle of it, so that the ends of the fingers stay 6 to 12 mm below the line of the sights.

## dev/fx.ts

Every effect against a test room, while the other parts are stubs. Press the buttons. Of the guns only the rate of fire counts here: it says how much a shot lights the room.

## dev/grips.ts

Every grip of `public/weapons/arms.glb` around the thing it was made for (`tools/weapons/hands/README.md`): `/dev/grips.html?grip=bolt`. The whole picture is what the player sees. The two small ones look at the same hand from its two sides. `&trigger=0..1` and `&closed=0..1` are as on the page of the arms.

The sizes are in millimetres, like the table of the README. `tilt` is the degrees that the foot is swung back. The places are where the grip point is from the eye, and how it is turned, in degrees. What is round can be turned around itself until the arm comes from below.

## dev/guns.ts

A bench to look at a gun file from close by: `/dev/guns.html?file=/weapons/pump.glb`. Drag to turn, and use the wheel to come nearer. `tools/weapons/models/look.ts` takes pictures with it: it looks at a point from a side, with `wide` metres of it across the picture.

## dev/player.ts

A place to try the player and the weapons while the other parts are stubs. Click to play. The keys are the mouse, WASD, shift, ctrl, space, R, V and Q, 1 and 2 for the slots, and 3 to 0 to get a weapon. `tools/weapons/look.ts` drives it for pictures, and holds the clock and moves it by hand for that.

The light and the mark of a shot are only there so that a shot can be seen. `src/fx` does that much better. The page also measures the time from the click to the frame that shows the flash being handed to the screen, and how many frames went by without it.

## dev/sound.ts

A stage without a game: a camera, a crowd that walks in circles, and the real sound part. Buttons play it live. The test and `tools/sound/render.ts` play the same scenes through an `OfflineAudioContext` and measure what comes out.

- A scene is called 60 times a second. Whether there is a shot in a frame is asked at so many a minute and not in whole frames: in whole frames 850 would be 900. Pump and lever are worked by hand, a moment after the shot.
- `mill` moves a crowd that circles you, and it steps, growls and swings. The scenes: nobody there, so what the building does by itself. The worst there is: 24 of them, the heavy gun held down, blows, planks and a blast. One that comes from far in front, passes and stops close behind you. The end of slack water: the hush, the horn, the first of them at the windows. The Gullscare on its own, a shot every 1.5 s, into the open, into concrete, into brick, and into a body that dies of it. Each gun by itself: 1.5 s (90 frames) in every room, with a burst of 0.7 s that starts anew in each.
- The callback after every frame of the offline card may take its time: the card waits.
- `take` is one take of a cue as the desk would play it, for the tools.
- The picture is a waveform over a spectrogram, one row for each sound: 60 dB from black to white, 40 Hz to 16 kHz.

## dev/stations.ts

The stations in a plain hall, without the rest of the game. Click to look round, WASD to walk. The buttons play what rules would do, and a player who holds use at a window is counted as rules would count.

From a script, `stations.at(x, y, z, yaw, pitch)` puts the camera and `stations.play(seconds)` runs the clock without drawing. `draw()` shows where it got to.

## dev/ui.ts

The interface with a pretend game behind it. `?screen=menu|play|pause|over|settings|loading` shows one of its screens, and the tests in `tools/ui` drive it through `window.fake`. `?thumbs` shows the touch controls. The pretend game can take one step with drawing and without waiting, play a run of some tides in no time, show everything the HUD can show at once, count one more in a row or end the row with what it paid, and send the camera away or bring it back.

## dev/world.ts

The map on its own, for its owner: walk with WASD and the mouse, 1 to 4 opens a door, T brings the tide in, N shows the ways and G what is solid.

`?at=x,y,z,yaw,pitch` puts the eye there. `?tide=0..1`, `?open=1` and `?night=1..10` (the tide that has just begun) set the scene, and `?quality=low` the quality. For screenshots use `tools/world/shots.ts`.

## dev/world-dummy.ts

Somebody to look at: a plain figure of a person's size, to judge light, shadow and silhouette by. `tools/world/shots.ts --dummy` uses it.

## dev/world-rooms.ts

Takes the pictures all round that `src/world/rooms.ts` shows in everything that shines. `tools/world/rooms.ts` opens it, not a person.

- The pictures that are about to be taken are black until then: the first round is lit by the bake alone. One round is every place, seen in the light of the bake and in what the last round has put into the texture.
- Then each goes from a cube to an octahedron, blurred as GGX would, in the levels from 512 down, as the game takes them.
- `look(e)`: from -1 to 1, `e` is the octahedron, and what lies beyond is folded back.

## dev/world-solids.ts

The level drawn from `layout.ts` itself, in plain colours with a one-metre grid. It is not all that stops you: boxes with the look `none` are not drawn, and some that are drawn stop only shots (`blocks` is `none`).

## dev/zombies.ts

The drowned on a test level, without the rest of the game. Click to look, WASD to walk, the left button shoots and the right button blasts.

- `?n=12` is how many, `&gait=walk|run|sprint|crawl` how they go, `&boards=0..6` and `&seed=1` what they start from.
- `&skip=20` is the seconds played before the first picture, and `&hold=1` stops after that.
- `&cam=x,y,z,tx,ty,tz` is a fixed camera. With `&follow=1` the camera looks at the first one.
- `&day=1` is bright light, and `&q=low` is low quality.
- `&shoot=head|torso|arm|leg@22.5` fires one shot at that second.

## dev/zombies-clips.ts

A contact sheet: one clip in several moments, or several clips in a row, like `?clips=walk_drag,idle&n=6&body=0&yaw=40`. `?outfits&mix&clips=idle,idle,idle,idle,idle,idle` shows every body in every outfit, and without `mix` one body in all of them. `base` is another set of clips for the same bodies.
