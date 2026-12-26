# The gun workshop

From a downloaded model to `public/weapons/<gun>.glb`, without Blender. It runs in about a minute. `gullscare.py` is the pattern: copy it and change it.

```bash
python3 -m venv .venv && .venv/bin/pip install numpy scipy pillow brotli
.venv/bin/python -B tools/weapons/models/gullscare.py <folder with the raw models> /tmp/pump.glb
node tools/weapons/models/look.mjs /tmp/pump.glb /tmp/shots
```

1. **Take it apart.** `read()` gives the triangles by material in the space of the file, `loose()` numbers the pieces that do not touch, the largest first. Print their boxes once, give them names, then scale and move them so that trigger, grip and foregrip lie where the old file has them. `mesh.pick(mask)` cuts a part free. `lathe()` makes round things: a bore, a chamber, a cartridge. Pieces nobody sees can be made small on the sheet, and new ones get their room.
2. **Know every dot.** `Sheet(mesh)` tells for each of the 4096 x 4096 dots its place in metres (`pos`), its direction (`nor`) and its piece (`part`). Everything after that is a mask made from those. `edges()` and `near()` find worn edges, `field()` is chance without seams. It needs a sheet on which no place is used twice: check that first, and give a mirrored half its own room if you want to write on it.
3. **Wipe the real maker out.** `paint.wipe(x0, y0, x1, y1, from_x, from_y)` puts a clean piece of the sheet over a mark in all maps at once, the normal map too. Look at the insides as well: the Gullscare had the name baked on the inside of its barrel.
4. **Cut the emblem.** `engrave.Plate` is a field of heights in millimetres: `sink`, `engrave`, `stroke`, `feather`, `lump`, `rope`, `punch`, `text`. Draw in `emblems.py`, look at it with `python emblems.py out.png <name>`, and lay it on with `lay()` as in `gullscare.py`. Heights in metres go through `paint.cut()` into the normals. No spread eagle, nothing that looks like a coat of arms.
5. **Write.** `write()` makes 2048 WebP pictures and packs the shapes with meshopt (`pack.mjs`). The game reads that. A plain `GLTFLoader` needs `setMeshoptDecoder`.

The finishes (blued steel, bare steel, rust, soot, oil, walnut, brass) are at the top of `gullscare.py` as numbers. Take the same ones, so that all guns look as if they hung in the same cannery.
