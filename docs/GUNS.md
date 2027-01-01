# What a gun file looks like

One page for whoever makes or changes a gun. The code is in `src/weapons/`, the files are `public/weapons/<id>.glb`, and the tools that make them from a downloaded model are in [tools/weapons/models/](../tools/weapons/models/README.md). A new file must be able to take the place of the old one without a change in the code.

## Space

Metres, real size. The muzzle points along −z, up is y, right is x. The origin is in the grip, where the middle of the right palm lies. The finger is on the trigger at about (0, −0.019, −0.052). The hands are baked for that and don't move: if a finger doesn't lie on the gun, move, scale or bend the gun.

## On the boards and in the crane

There hangs a light copy of at most 4,000 triangles with the maps of the whole gun, from `public/weapons/boards.glb`. When a gun file changes, its shape or its UVs, make that one again, about 45 seconds, and commit both:

```bash
node tools/weapons/boards.ts
```

Without the file the whole gun hangs there.

## Nodes

`gun` is the root. Below it lies one mesh for each part that moves, with its origin where the part turns or rests, and empty nodes for the marks. All meshes share one material. Names are lower case and exact; [`PARTS` in assemble.ts](../src/weapons/assemble.ts) lists them all.

| File | Gun | Parts besides `body`, and what the code does with them | Rests at | `sight` y, z | `muzzle` y, z | `eject` | Left palm |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `sidearm` | Tallyman | The slide (`bolt`) locks at 0.034 and the hand draws it to 0.04148. The support hand catches `mag` at 0.033 below the grip and follows the well along (0, −1, 0.224) | bolt 0, 0.031, −0.055; mag 0, −0.055, 0.014 | 0.0457, 0.0195 | 0.026, −0.1715 | 0.006, 0.034, −0.022 | around the right hand |
| `pump` | Gullscare | `lever` turns +0.34 rad around y. `pump` tips both tubes and the fore-end −0.72 rad around x. `shell` is the single-round template. | lever 0, 0.043, −0.048 • pump 0, 0, −0.207 • shell −0.03, −0.12, −0.08 | 0.0525, −0.160 | 0.0308, −0.650 | 0, 0.0308, −0.132 | under the walnut at y −0.0225, z −0.375. Half width 0.0215 |
| `carbine` | Breakwater | `bolt`: back 0.062, its handle on the right at 0.029, 0.033, −0.066. `mag`: hooked in at the front | bolt 0.02, 0.03, −0.07; mag 0, −0.05, −0.115 | 0.057, −0.020 | 0.026, −0.630 | 0.018, 0.034, −0.080 | y −0.017, z −0.330, half 0.0188 |
| `smg` | Netmender | `bolt`: back 0.060, handle at 0.030, 0.031, −0.080. `mag`: hangs below | bolt 0.02, 0.03, −0.08; mag 0, −0.1, −0.135 | 0.0595, 0.020 | 0.022, −0.400 | 0.022, 0.034, −0.120 | y 0.0035, z −0.270, half 0.0172 |
| `lever` | Longshoreman | `lever`: turns 0.95 rad down around x. `hammer`: turns −0.7. `shell`: into the gate on the right side. `bolt`: back 0.05 when the lever is open, once moves.ts moves it | lever 0, −0.022, −0.075; hammer 0, 0.008, −0.022; shell −0.03, −0.12, −0.06; bolt 0, 0.0365, −0.09 | 0.0613, −0.185 | 0.0365, −0.757 | 0.018, 0.0357, −0.119 | y −0.0165, z −0.300, half 0.019 |
| `lmg` | Foghorn | `bolt`: back 0.075, handle at 0.048, 0.030, −0.080. `mag`: the box, taken from below left. `cover`: the lid, turns 1.15 up around its rear edge | bolt 0.03, 0.03, −0.08; mag −0.05, −0.045, −0.12; cover 0, 0.05, −0.02 | 0.0765, 0.020 | 0.020, −0.735 | 0.028, 0.008, −0.120 | y −0.032, z −0.335, half 0.025 |
| `harpoon` | Gaffer | `round`: the spear, comes in over the muzzle. `bolt`: 0.03 back while loaded | round 0, 0.028, −0.36; bolt 0.028, 0.03, −0.03 | 0.0695, 0 | 0.028, −0.380 | none | y −0.0205, z −0.250, half 0.0225 |
| `flare` | Distress Call | `barrel`: tips 0.95 down around its hinge, with `shell` as its child. `hammer`: turns −0.6 | barrel 0, −0.002, −0.066; in it shell 0, 0.03, 0.002; hammer 0, 0.034, 0.027 | 0.0595, −0.072 | 0.028, −0.225 | optional | around the right hand |

The Gullscare keeps its old file and part name `pump` for save and rig compatibility. [`TWIN`](../src/weapons/gullscare.ts) sets the pivots, travel, and chamber centres for Blender and the game. Both `muzzle` and `eject` mark the centre line of the closed pair. Offset each by ±0.0128 along x for the corresponding barrel. At rest, seat each shell at (±0.0128, 0.0308, −0.1687) in the gun frame before applying the hinge transform. The brass head faces +z and lands flush at z −0.132. Run [the geometry tests](../test/weapons/gullscare.test.ts) on the packed model after changes.

Gullscare fires the left barrel first. One live shell always sits in the right barrel. The two bits in `Slot.spent` track fired cases separately from the round count, including during a swap. Breaking the gun lifts the spent rims with the barrels. The left ejector trips first and the right follows 12–18 ms later at normal speed. Fired cases use a copy of the live mesh with an open mouth and a dented primer. Each case runs straight until its mouth is clear, then tumbles on its own arc. An unfired shell stays seated.

With both chambers empty and two shells available, the hand flicks the rounds in right then left (2.50 s total), or throws both at once (35% chance, 2.06 s). A top-up always throws one. A separate sequence seeded at the start of the run picks the throw once per eligible reload. For a single, the thumb and middle finger support the brass while the index curls over the hull. For a pair, the ring finger gathers a second shell that starts 13 mm behind the first at a 0.25 rad angle. The fingers open in sequence as the wrist flicks. The shells line up in flight before reaching the chambers. The wrist releases at 46% of each stroke and the brass seats at 71%, when the reserve is charged for the landed shells. Pressing fire during a toss finishes that throw, closes the gun and fires once. A switch or a melee attack cancels the pending shot.

At normal speed the opening takes 0.58 s, each shell takes 0.72 s, and closing takes 0.48 s. A top-up takes 1.78 s, two separate single throws take 2.50 s, and one paired throw takes 2.06 s. Each trigger pull fires ten pellets for up to 200 body damage at close range. A fresh tide 9 target takes three such hits, including a reload.

The middle of the front of the trigger, y and z, measured in the file: Tallyman −0.016, −0.0416; Netmender −0.022, −0.0457; Longshoreman −0.022, −0.0480; Gaffer −0.019, −0.0485; Distress Call −0.020, −0.0424; Gullscare −0.030, −0.0348; Breakwater −0.020, −0.0479; Foghorn −0.018, −0.0484.

- **`sight`** is where the eye looks along: on the line of the sights, at the rear one. It may move with the model, a little above all that stands in the way. Nothing may stand between it and the front sight, not even the bolt.
- **What moves shows what was behind it.** Close holes and model what comes into sight: chamber, bolt face, magazine well, feed ramp, the bore with its rifling or, on a shotgun, polished smooth.
- **Cartridges on top of a magazine** are loose pieces whose lowest point lies more than 0.031 above the origin of `mag`. An empty magazine leaves them out ([ammo.ts](../src/weapons/ammo.ts)). Nothing else may lie that high all by itself.
- **The hands** are those of `arms.glb`, not here. What they take in a reload is in [grips.ts](../src/weapons/grips.ts). Rings for an overhauled gun lie at `PLACES` in [overhaul.ts](../src/weapons/overhaul.ts). Both belong to the code: if a new model needs other numbers, write them into the pull request.

## What cuts

The cleaver, machete and saw lie in a slot like a gun and hang on a board like one, and have no rounds. Their numbers are in [blades.ts](../src/weapons/blades.ts), not in `table.ts`, so that whatever goes through all guns (the crane, the balance player) leaves them alone. `kind` is `'melee'`; with `fuel` the magazine is a tank in hundredths, and the board sells more of it.

| File | Weapon | Parts besides `body` | Right hand | Left hand |
| --- | --- | --- | --- | --- |
| `cleaver` | Dock Cleaver | none. `muzzle` is the tip | around the wood behind the heel | free for balance |
| `machete` | Kelpcutter | none. `muzzle` is the tip | around the handle | free, it goes along for balance |
| `saw` | Keelhauler | `lever`: the throttle. `chain`: a still one for the board and the pictures; `tie` and `cut` are one link and one tooth, and [chain.ts](../src/weapons/chain.ts) lays 120 of them around the bar | the rear handle | the front handle |

- **The blow is a curve of the hand in the space of the eye** ([strokes.ts](../src/weapons/strokes.ts)), and the hits come from the same curve ([machete.ts](../src/weapons/machete.ts)): each body is cut when the edge passes it, in its order. Who changes how it looks changes whom it reaches. The flat of the blade looks 30 to 50 degrees to the eye, at rest and wherever it crosses the picture: seen on its edge it is a thin black line in a dark room. [smear.ts](../src/weapons/smear.ts) draws the last twentieth of a second of the way behind it, by the same curve.
- The Dock Cleaver has no crosshair or centre hit marker. Its three [strokes](../src/weapons/cleaver.ts) sweep 17 samples along the curved [cutting edge](../src/weapons/edge.ts) at intervals of at most 1/360 second. The 52° hand view projects into the world camera, with 1.16 m of reach. Looking down lowers the swing centre by up to 56 cm so the edge can reach a shin or a crawling target. The first visible animated surface under the edge determines the contact, including in portrait and with fewer flashes. An arm or leg separates at the contact plane, a head at the neck. A torso hit cannot remove a limb. The first leg chop on a walker or runner costs at most 60% of full health. A survivor drops into a crawl and can still reach your ankles. Further hits deal full damage. A held swing reverses across the body. The chop from above lands on one target. The hand and sweep share the same clock, including the pause on impact. The 6,856-triangle model retains the full lossless 2K surface maps (12.073 MB). See [credits and source](../ASSETS.md).
- **The saw bites ten times a second** ([saw.ts](../src/weapons/saw.ts)). The numbers of its chain stand twice, in `SAW.chain` and in `keelhauler.py`, and a test compares them. Whoever is on the bar stays there for 0.28 s at least, however weak they are (`SAW.through`): before that no bite kills.
- **Blood on the blade** builds up with each cut and dries ([gore.ts](../src/weapons/gore.ts)). It is a layer in the shader of the weapon, no pictures.
- **The engine** follows `ctx.weapons.motor` in [src/sound/blades.ts](../src/sound/blades.ts): how fast it turns and how hard it has it.
- With "Fewer flashes" neither of them shakes, a blow is a small push, the machete is held lower and has a blow of its own, over with one and back with the next (`simple` in strokes.ts), without a trail and with the left hand down: what it cuts stays the same. Measure it at `rail`, `near` and `table` first. Measure with `--only machete,machete-meat,saw,saw-meat`.

## Budget

- One material with three pictures of 2048: colour, normal, and occlusion, roughness and metal in one. WebP.
- About 1.8 MB for a file, 2 MB at most, 14.5 MB for all eight. Up to 45,000 triangles, and those go to round edges near the eye, to the sights and to what moves.
- The Dock Cleaver is not a gun and is outside these caps: its SimReady model is 12.1 MB, its own allowance in [DESIGN.md](DESIGN.md#size).
- Keep the sheet for what the eye comes close to: receiver, sights, the left side, the top, the rear. The underside and the far end can be small.

## Looks

- No mark of a real maker anywhere: name, model, number, proof mark, emblem, country, on no side and in no picture, the normal map too, insides too.
- One idea per gun that belongs to a cannery on a tidal island, cut or cast or painted, with real depth and worn like the rest. Nothing that looks like a coat of arms, and nothing from another game.
- Steel, wood, brass, rust and paint come from `tools/weapons/models/finish.py`, for all guns the same: they hang on one wall. Wear only where hands, sleeves and holsters touch, and never the same strength all along an edge.

## Check

```bash
node tools/weapons/models/look.ts public/weapons/pump.glb /tmp/shots
node tools/weapons/play.ts /tmp/shots pump
npx vitest run test/weapons
npm run build && node tools/flashes.ts --fewer --only pump
```

The first takes pictures on a bench, from all sides and from close by. The second takes them in the game: hip, aimed, reload. Look at them at full size. With `--fewer`, the setting for fewer flashes, `tools/flashes.ts` must not find more than three flashes in a second, nor more than on `main`. In normal play the full recoil goes over that on purpose, and only the light has to keep to it: `--light`.
