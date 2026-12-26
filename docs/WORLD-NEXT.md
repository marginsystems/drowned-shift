# The map: where the work stopped, and how it goes on

Written on 26 December 2026. This file is only on the branch `claude/upbeat-lamport-1yc6tn`. That branch holds unfinished work and pictures (`pictures/world/`). **It is not meant to land as it is:** take what is finished over into pull requests of their own.

Order: 1. reflections, 2. the ten cheapest places, 3. finer baked light, 4. issue 571. All that changes the picture stays a draft until the release session writes "pinned" in issue 542. The world may take 22 MB in the build. The light through the windows stays as it is: the owner likes it.

## 1. Reflections: draft pull request 605, issue 584

Branch `claude/world-rooms-that-shine`. What is done, what is not and the next steps are in the description of 605. This branch has the same reflections, with part 2 on top.

Views used for the pictures (`name:x,y,z,yaw,pitch`), in a build at 1440 x 900 on high:

```
table:-6,1.5,-6.4,0,-0.62
tablew:-16,1.5,-6.4,0.5,-0.55
floor:-11,1.65,-1.2,0,-0.3
tins:-1.1,1.55,-12.5,-1.57,-0.3
pane:-6,1.65,-15.6,0.25,0.25
trough:-19.8,1.6,-13.2,1.4,-0.45
boiler:10.6,1.65,16.2,0.35,0
tank:19.7,1.65,14.6,0.75,0
nook:-0.4,1.6,3.6,-1.4,-0.35
boat:14.6,1.65,-3,-0.5,-0.15
winch:12.2,1.6,-0.2,1.5,-0.35
cold:-17.2,1.65,9.6,-1.2,-0.15
wallw:-20.6,1.65,-3,0.35,0.05
wallfloor:-11.2,1.65,-10.4,-0.3,-0.45
drum:-19.2,1.5,-13.6,0.9,-0.35
coldwall:-20.8,1.6,8.5,2.9,-0.05
tins2:-1.2,1.4,-14.2,-2.0,-0.1
```

`node tools/world/look.mjs . out 5315 high 1440x900 "name:x,y,z,yaw,pitch;..."` takes them from `dist`. `GUN=1` keeps the gun in the picture.

## 2. The ten cheapest places

### The ten places that look cheapest from 1 to 2 m

Seen at 1440 x 900, high, in the build of e4ae654. View = `x,y,z,yaw,pitch` for `tools/world/look.mjs`.

1. **Work tables, packing hall.** "Steel" is the layer of dirty concrete; the same on racks and the small cabinet. `p-table -6,1.65,-6.6,0,-0.6` · `p-table2 -14,1.65,-6.8,0.6,-0.65` · `p-under -16.5,1.2,-2.2,0.3,-0.35`
2. **Green tank, boiler house.** A smooth plastic tube. `b-tank 19.7,1.65,14.6,0.75,0`
3. **Cabinets.** Plain boxes, one of concrete and one of flat green. `p-wall -13,1.65,-0.2,3.14,0`
4. **Winch.** The wheel is a disc with a hole like a black cone and a white hub. `s-winch 11.8,1.6,0.9,0.9,-0.4`
5. **Net heap, slipway.** A green blob made of the wood scan. `s-nets 4.8,1.65,-7.8,1.57,-0.4`
6. **Cold store.** Walls of blurry concrete, ice blocks that are concrete cubes. `c-wall -20.8,1.65,6,1.57,-0.05` · `c-box -6.4,1.65,15.6,-2.5,-0.35` · `c-ice -19.6,1.65,15.4,2.5,-0.45`
7. **Boat.** A smooth hull without strakes or wear. `s-boat 15.2,1.65,-7,-1.57,-0.25` · `s-keel 14.8,1.4,-4,-0.9,-0.3`
8. **Boilers.** One rust pattern over everything, no plates, no rivets. `b-side 10.65,1.65,12,1.57,-0.1` · `b-fire 7.9,1.65,15.2,0,-0.15`
9. **Coal sacks.** Lumps like pumpkins. `b-sacks -2.2,1.65,14.7,2.8,-0.45`
10. **Gantry tread and washing trough.** Yellow-green carpet that repeats; tiles on edges as thin as paper. `b-gantry 10,4.85,9.1,1.57,-0.4` · `b-stairs 19.6,1.65,15,-1.2,0.1` · `p-trough -20.3,1.65,-13.3,1.57,-0.4`

Not in the ten, seen on the way:
- Shutters and freezer door repeat the same orange patches in rows. `s-shutter 3.6,1.65,-2.6,1.57,0` · `p-freezer -17.2,1.65,-0.7,3.14,-0.05`. What one sees there is drawn by `src/stations/doors.ts`, so it belongs to the part stations.
- Clean blue drums that look like plastic: `p-barrel -20,1.65,-14.6,0.9,-0.55` · `s-drums 20,1.65,-14.6,-0.8,-0.4`. Low-poly buoy: `s-wall 3.6,1.65,-13,1.57,0`.

### State

"Seen" means that somebody looked at a picture of the built game. The first try is in `pictures/world/near-first-1.jpg` to `-5.jpg` (left before, right after, without the new reflections), the shapes in `near-geometry.jpg`, tank and cold store as this branch draws them in `near-second.jpg`.

| Place | Material and shader | Shape in `tools/world/cannery.py`, not in `cannery.bin` until the next bake |
| --- | --- | --- |
| 1 tables | bare steel, comes with 605, seen | rolled edge: not seen |
| 2 tank | enamel with chips and rust seen, better; narrower rust runs since then: seen, good | plates, seams, rivets, manhole, tap: not seen |
| 3 cabinets | enamel seen, rust too strong; less of it since: not seen | body, door, hinges, roof: not seen |
| 4 winch | nothing | wheel with spokes and teeth: seen in a preview, good |
| 5 nets | weave seen, better | folds, mesh, headline with floats: seen in a preview, good |
| 6 cold store | first try thrown out; white enamel: seen on the west wall, good, and it shows the lamp; the scan of ice: not seen | ice with broken edges: not seen |
| 7 boat | worn enamel seen, better | lapped planks: seen in a preview, good |
| 8 boilers | repeats broken up, seen; a hard line at half height got worse, the fix for it: not seen | plates, seams, rivets: not seen |
| 9 sacks | sacking seen | real sacks with tied necks: seen in a preview, good, but dark there |
| 10 gantry, trough | grey tread seen; evened out and rusted since: not seen | rolled rim of the trough: not seen |

The textures are WebP now: 8.16 MB instead of 11.48, with three more scans (`enamel`, `sacking`, `ice`; their rows are in `ASSETS.md`). `public/world/cannery.bin` here names the new scans and has the old shapes. The new shapes add about 12 % more points, about 1.4 MB by estimate.

**Next:** look at the other shapes (`build.py ... --samples 16 --view "out.png@x,y,z,yaw,pitch"`), compare the materials with 605 at the views above (brightness within 3 %, or shots flash more), then the bake. `tsc` and `vite build` pass here and the two views of `near-second.jpg` show no shader error. No tests and no `npm run check` have been run on this part, so expect that some fail: the pictures of the rooms are older than the map here.

## 3. Finer baked light and contact

Not begun. One bake for this and for the shapes of part 2, about 20 minutes on four cores:

```bash
node --experimental-strip-types tools/world/export-layout.mjs layout.json
python tools/world/build.py layout.json scans public/world --size 2048 --samples 96 --keep raw
node tools/world/rooms.mjs
```

- `scans` are the folders named in `tools/world/surfaces.json`, fetched with `fetch_scan.py` of the photogrammetry skill and `tools/world/fetch_ambient.py`.
- Add the end plate of the crane's casing to `guests` in `build.py`, in the branch for `far`: `box(x - far - 0.01, x - far + 0.01, top - h, top, -0.48, 0.48)`.
- `src/fx` gets contact shadows of its own (about 0.4 m, half resolution, from the core session). Look at both together, or the corners get too dark. Darker walls open the eye in `src/fx/frame.ts` and make shots flash more: measure with `tools/flashes.mjs --size 768x480`.

## 4. Issue 571: the flare lights the boiler as a hard band

Not begun. The boiler is a cylinder of flat strips with one normal each. The plates of part 2 change that shape, so look first whether it is still there after the bake; if so, give the strips smooth normals.
