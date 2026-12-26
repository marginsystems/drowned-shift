# How the pictures here were made

Rough tools, not part of the game. The paths inside point at a scratch folder of one machine: change them first. They drive a built game with `?check` in a muted browser. Run one browser at a time, or the machine runs out of memory.

- `tone/take.mjs <dist>`: seven views in linear light, before any tone, as `<view>.f32`.
- `tone/raw.mts <tone.ts> <name> <views>`: puts a `tone.ts` over those views without a browser. The quick way to try a curve.
- `tone/sheet2.py`: `rounds.jpg` and the pairs, with the share of the picture darker than 8 of 255. `lab.py` and `own.py` hold AgX, ACES and the first tries.
- `tone/pic.mjs <dist> <name> <views>`: the views as the game draws them, 1440 x 900 on high.
- `tone/dark.mjs <dist> <name>`: a drowned one three metres away in the darkest places. It has not run through yet.
- `tone/peek.py`, `tone/peek.mjs`, `tone/crops.py`: contact shadows off, on and alone. `peek.py` changes a scratch copy of `src/fx/frame.ts` for it: never commit that.
- `tone/fl-tone.sh`: the flash measurement before and after. `tone/flashes-main.txt` in the folder above is what `main` gave.
- `shots/`: film strips of the camera moments.
