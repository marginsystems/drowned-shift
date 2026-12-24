# The map

Everything here comes from [src/world/layout.ts](../src/world/layout.ts). **Ids never change.** Places may still move by a few decimetres: read them from `ctx.world`, do not copy numbers.

Metres, Y up, floor at `y = 0`, the gantry at `y = 3.2`. North is `-Z`, the sea side. The building is 45.2 by 35.2 m. Walk around in it with `npm run dev` and `/dev/world.html` (WASD, mouse, 1 to 4 open the doors, T brings the tide, N shows the ways).

```text
        sea (north, -Z)
   p1        p2        p3             slip       w3
 +--[]--------[]--------[]--+--------|======|----[]--+
 | PACKING FLOOR            | sealegs|      | dock   |
 |  conveyor    scales      | pump   | slip |  boat  [] w1
 | lever  tables   tables   |        |      |        | lmg
 |        tables   tables   = dock-shutter           [] w2
 |            start         |     winch              |
 | crates      secondwind   | landing, stairs  crane |
 +-=freezer----smg----------+--#net-gate-------------+
 | COLD STORE    crane |iron- | gantry (upstairs)   carbine
 |  fish  fish  fish   |belly |======================|
[] c1  rows of racks   | coal | boiler   boiler tank |
 |                     = boiler-shutter       stairs |
 +----quickhands--[]---+----[]---------------[]------+
                  c2        b1               b2
```

## Zones

| Id | Label | Ceiling |
| --- | --- | --- |
| `packing` | Packing floor | 5.6 |
| `cold` | Cold store | 3.4 |
| `boiler` | Boiler house | 7.5, gantry at 3.2 |
| `slipway` | Slipway | 7.5, landing at 3.2 |

The way round: packing, `freezer-door`, cold store, `boiler-shutter`, boiler house, up the east stairs, over the gantry, `net-gate`, landing, down the stairs, slipway, `dock-shutter`, packing.

## Doors

`position` is the middle of the opening on the floor, in the middle of the wall. `yaw` looks into the first zone. All start closed.

| Id | Joins | Cost | Opening w × h | Runs along |
| --- | --- | --- | --- | --- |
| `freezer-door` | packing, cold | 750 | 2.2 × 2.4 | X |
| `dock-shutter` | packing, slipway | 1000 | 2.8 × 2.8 | Z |
| `boiler-shutter` | cold, boiler | 1250 | 2.4 × 2.6 | Z |
| `net-gate` (upstairs) | boiler, slipway | 1500 | 1.8 × 2.3 | X |

Walls are 0.4 thick. A closed door is a 0.3 thick block in `ray`, `move` and `path` until `setDoor(id, true)`. `reset()` closes them all.

## Windows

1.6 wide, sill 1.0, top 2.4. `position` is on the floor at the inner face of the wall, so boards go on that face. `outside` lies 7.9 m out on the sea bed (`y = -3.2`, under water even at low tide); the ground rises from there to `-0.35` at the wall, so the drowned come up out of the sea and walk straight to the window. `inside` is 1.2 m into the room.

`window-packing-1`, `-2`, `-3` (north) · `window-cold-1` (west), `-2` (south) · `window-boiler-1`, `-2` (south) · `window-slipway-1`, `-2` (east), `-3` (north)

The hole is open for shots. In `move` it is shut both ways: whoever climbs through is moved by its own part, not by `world.move`.

**`slip`** is the last entry of `windows`, with `open: true` and `sill: 0`: never boarded. The ramp is 7 m wide and runs from the dock floor (`z = -5`) into the sea. `path(slip.outside, player)` works, so the drowned simply walk. A floating chain at `z = -11` stops the player on the way out and nobody on the way in.

## Things to use

`position` is on the floor. For wall weapons it is at the face of the wall and the weapon hangs above it at about 1.5 m. For tins and crane spots it is the middle of the footprint. The world keeps that footprint free and solid for people, never for shots. Whatever stands there, stations draws.

| Id | What | Zone | Footprint w × d × h |
| --- | --- | --- | --- |
| `wall-lever`, `wall-pump` | wall weapon | packing | |
| `wall-smg` | wall weapon | cold | |
| `wall-carbine` | wall weapon | boiler | |
| `wall-lmg` | wall weapon | slipway | |
| `tin-secondwind` | tin locker | packing | 0.95 × 0.55 × 1.95 |
| `tin-quickhands` | tin locker | cold | same |
| `tin-ironbelly` | tin locker | boiler, the nook behind the cold store | same |
| `tin-sealegs` | tin locker | slipway, the end of the west dock | same |
| `crane-dock` (first) | crane spot | slipway | 1.9 × 1.2 × 0.5 |
| `crane-cold` | crane spot | cold, only 3.4 m of height | same |
| `crane-boiler` | crane spot | boiler | same |

## How it behaves

- **Everything you can stand on is on a way.** Tables, crates, boilers and railings also block above themselves in `move`, so nobody reaches a place where the drowned cannot follow. There is no drop: the gantry has railings.
- **`move`** climbs steps up to 0.36 m, follows stairs and ramps without leaving the ground, and takes any speed without tunnelling. Gravity is yours: pass it in `delta`. A `delta.y` above 0 lets go of the floor. It returns one shared object: read it before the next call.
- **`ground`** is `'water'` where the sea stands over the floor.
- **`ray`** also meets the sea, as `'water'`. A shot passes under tables and between the bars of a railing.
- **`path`** gives `[]` when a shut door is in the way, and from `outside` of the ten boarded windows: that ground is not on the ways, the line from there to the window is straight and free. The ramp of `slip` is on the ways, down to its `outside`.
- **`setTide(0..1)`** moves the sea from `-1.2` to `-0.15`: at the height of a tide it stands 20 cm deep at the walls and most of the slip is under water.
