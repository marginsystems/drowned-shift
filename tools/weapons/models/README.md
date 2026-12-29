# The gun workshop

From a downloaded model to `public/weapons/<gun>.glb`. Run `gullscare.py` from the project root. Its Blender steps run headlessly.

A model that is too coarse for a gun this close to the eye is built anew: `metal.py` has solids with real, rounded edges, turned parts, screws and springs, cut and joined in Blender's kernel (`pip install bpy`, no window). `foghorn.py` is the pattern. Only the proportions, and a piece here and there, come from the model then, and its row in ASSETS.md says so.

```bash
python3.11 -m venv .venv && .venv/bin/pip install 'numpy<2' scipy pillow brotli bpy==4.3.0
.venv/bin/python -B tools/weapons/models/gullscare.py <folder with the raw models> /tmp/pump.glb
node tools/weapons/models/look.mjs /tmp/pump.glb /tmp/shots
```

The Gullscare reads the numeric fields of [`TWIN`](../../../src/weapons/gullscare.ts) directly in `yard.py`. Keep them as literals. Blender mills and bevels the hinged carrier, standing breech, top lever and centred sight rib. The hollow barrels use the original blued steel atlas. `gullscare.py` gives the shell head its own flat UV island so the stamped letters survive a close view down the open action. The source folder below the raw model root is `weapons/pump-gullscare` and contains `scene.gltf`, its binary and `textures/`. After updating `public/weapons/pump.glb`, run `node tools/weapons/boards.mjs` and `npm test -- test/weapons/gullscare.test.ts test/weapons/boards.test.ts`.

What the file must be in the end is in [docs/GUNS.md](../../../docs/GUNS.md).

1. **Take it apart.** `read()` gives the triangles by material (or by node) in the space of the file, `skins()` its pictures, `loose()` numbers the pieces that do not touch, the largest first. Print their boxes once, give them names, then scale and move them. `mesh.pick(mask)` cuts a part free, `lathe()` makes round things such as a bore, a chamber or a cartridge, and `rounder()` splits edges until round things look round.
2. **One sheet.** If the model has several materials, or halves that share a place on the sheet, `relay()` lays every piece out anew on one sheet, larger what gets more `weight`. `shaded()` bakes the shade in the corners for a model that has none, or that got new pieces (needs `pip install bpy`). The Gullscare needed neither.
3. **Know every dot.** `Sheet(mesh)` tells for each of the 4096 x 4096 dots its place in metres (`pos`), its direction (`nor`) and its piece (`part`). Everything after that is a mask made from those.
4. **Wipe the real maker out.** `paint.wipe(x0, y0, x1, y1, from_x, from_y)` puts a clean piece of the sheet over a mark in all maps at once, the normal map too. Look at the insides as well: the Gullscare had the name baked on the inside of its barrel.
5. **Finish it.** `finish.Bench` has steel, wood, brass, paint, rust, soot and wear for all guns of the armoury. Take them as they are; what a gun needs of its own goes into its recipe.
6. **Cut the emblem.** `engrave.Plate` is a field of heights in millimetres: `sink`, `engrave`, `stroke`, `feather`, `lump`, `rope`, `punch`, `text`, and `proof()` for a picture of it. `bench.relief()`, `letters()`, `stencil()` and `carved()` lay it on the gun. No spread eagle, nothing that looks like a coat of arms.
7. **Write.** `write()` makes 2048 WebP pictures and packs the shapes with meshopt (`pack.mjs`). The game reads that. A plain `GLTFLoader` needs `setMeshoptDecoder`.
