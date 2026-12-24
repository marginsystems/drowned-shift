# Assets

Every file that was not written for this game, with where it came from. Each one may be passed on.

| File | Source | Author | Licence | Changes |
| --- | --- | --- | --- | --- |
| `.claude/skills/` | [threejs-game-rendering](https://github.com/marginsystems/threejs-game-rendering) | Margin Systems | MIT | none |
| `public/stations/wood.webp`, `wood_b.webp` | [Weathered Planks](https://polyhaven.com/a/weathered_planks), Poly Haven | Dario Barresi, Dimitrios Savva | CC0 | paler and greyer; normal and roughness packed in one file by `tools/stations/textures.py` |
| `public/stations/paint.webp`, `paint_b.webp` | [Rusty Metal 02](https://polyhaven.com/a/rusty_metal_02), Poly Haven | Rob Tuytel | CC0 | the rust alone, with a map of where it comes first, by `tools/stations/textures.py` |
| `public/stations/steel.webp`, `steel_b.webp` | [Rusty Metal 04](https://polyhaven.com/a/rusty_metal_04), Poly Haven | Amal Kumar | CC0 | brighter; normal and roughness packed in one file by `tools/stations/textures.py` |
| `public/stations/sculpt.bin` | Made here: hands, sleeves and a drowned body, modelled as distance functions in `tools/stations/sculpt.py` | Drowned Shift | MIT | no other work went into it |
| `public/ui/fonts/bowlby-one.woff2` | [Bowlby One](https://fontsource.org/fonts/bowlby-one) | Vernon Adams | SIL OFL 1.1 | none, the Latin file as published |
| `public/ui/fonts/plex-condensed-500.woff2`, `plex-condensed-700.woff2` | [IBM Plex Sans Condensed](https://fontsource.org/fonts/ibm-plex-sans-condensed) | IBM | SIL OFL 1.1 | none, the Latin files as published |
| `public/ui/fonts/stardos-stencil.woff2` | [Stardos Stencil](https://fontsource.org/fonts/stardos-stencil) | Vernon Adams | SIL OFL 1.1 | none, the Latin file as published |
| `public/ui/fonts/courier-prime.woff2` | [Courier Prime](https://fontsource.org/fonts/courier-prime) | The Courier Prime Project Authors | SIL OFL 1.1 | none, the Latin file as published |
| `public/weapons/*.glb` | Made for this game from code: shapes, textures and hands, by `tools/weapons/build.py` in Blender. No other source, no real gun or maker | Margin Systems | MIT | |

The build on Open Web Arcade can also contain motion capture from Mixamo (Adobe), which is free to use inside a game but not to pass on as files. It is not in this repository. See [AGENTS.md](AGENTS.md).

## The drowned

| File | Source | Author | Licence | Changes |
| --- | --- | --- | --- | --- |
| `public/zombies/bodies.glb`, `rig.json` | [MakeHuman](https://static.makehumancommunity.org/) base mesh and targets, through MPFB 2.0.18 | MakeHuman Community | CC0 | Aged, dressed, soaked and torn, baked to one atlas a body by `tools/zombies/bodies.py` |
| in `bodies.glb`: eyes, teeth, worksuit, casual suit | [MakeHuman system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) | MakeHuman Community | CC0 | Recoloured |
| in `bodies.glb`: skins | [Skins 02](https://static.makehumancommunity.org/assets/assetpacks/skins02.html) (jartur69, Mindfront), [Skins 03](https://static.makehumancommunity.org/assets/assetpacks/skins03.html) (sohh) | as named | CC0 | Bleached, veined, darkened |
| in `bodies.glb`: sweater, trousers, gloves, boots, cap | [Shirts 01](https://static.makehumancommunity.org/assets/assetpacks/shirts01.html), [Pants 01](https://static.makehumancommunity.org/assets/assetpacks/pants01.html), [Gloves 01](https://static.makehumancommunity.org/assets/assetpacks/gloves01.html), [Shoes 01](https://static.makehumancommunity.org/assets/assetpacks/shoes01.html), [Hats 01](https://static.makehumancommunity.org/assets/assetpacks/hats01.html) (Toigo, Cortu, Scailman, culturalibre, Jujube) | as named | CC0 | Recoloured, worn |
| `public/zombies/clips.bin`, `clips.json`: walks, runs, idles | [100STYLE](https://doi.org/10.5281/zenodo.8127870), motion capture: Zombie, DragLeftLeg, DragRightLeg, LimpLeft, LimpRight, Drunk | Ian Mason, Sebastian Starke, Taku Komura | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Cut to loops, fitted to our skeleton by `tools/zombies/clips.mjs` |
| in `clips.bin`: rise, climb, crawl, blows, hits, falls, sprint, scream | [Mesh2Motion](https://mesh2motion.org/), some of them by [Quaternius](https://quaternius.com/) | Scott Petrovic, Quaternius | CC0 | Cut, fitted to our skeleton by `tools/zombies/clips.mjs` |
