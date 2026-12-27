# The release test

What a build of Drowned Shift has to pass before it goes to players. These are only tests: nothing here is in the game. This branch is `main` plus this folder, so a build from here is a build of `main`.

Nothing from the private repository, no build and no list of private files goes into this repository, an issue, a release or a CI artifact. Run everything muted, on the machine you are on.

## Build

```bash
bash tools/release/build.sh <commit>
```

It needs the private motion in `public/local` (see `AGENTS.md`), at the commit you were told. It prints a hash of `dist`. Compare it with the one you were sent before you measure anything. A different hash means a different build: stop and say so.

## One share of the flash runs, on a machine that has never seen this

```bash
git fetch origin claude/stoic-fermat-e7em01 && git worktree add --detach /tmp/release/src FETCH_HEAD
```

```bash
bash /tmp/release/src/tools/release/share.sh <commit> 3/8 <hash> <hash with the private motion> <private commit>
```

The second line takes about two hours. Run it in the background, as a program your session is told about when it ends, or the machine goes to sleep. It builds the commit in a checkout of its own, stops when the hash is another one, and prints the result at the end: send all of that. After a stop the same line goes on where it was. `NOPLAY=1` in front leaves out the part that shares 1 to 4 also play.

## What is played: about 50 minutes

```bash
bash tools/release/play.sh /tmp/release/play
```

| Part | Passed when |
| --- | --- |
| `check` | `npm run check` ends with 0 |
| `pilot` | ten tides in the seeds 1, 2 and 3 on high, no error, nobody stuck, boards, doors, crane, tins and guns all used |
| `last-1`, `last-2`, `last-every` | the shot of the camera for the last of a tide never goes through a wall, no error |
| `same` | ten tides with "Cinematic moments" on and off give the same run |
| `monkey`, `monkey-late` | nonsense on every key, restarts and changed settings: no error, nothing that must hold is broken |

Every log ends with its exit code, and every one has to be 0.

## Flashes: about 14 hours on one machine, so it is dealt out

```bash
bash tools/release/flashes.sh /tmp/release/flashes 3 2/7
```

That is the second of seven shares, with three browsers side by side. All shares take about equally long. With four cores and 16 GB take three, not more: a browser that dies with "Target crashed" ran out of memory. That counts everything: with the played part beside it, four browsers in all. The menu can then take over two minutes, and the pilot needs more than `--wall 2400` for ten tides. A run with 0 scenes may only have got port 5060 or 5061, which Chromium refuses: delete its files and start again. In the lines that `flashes.sh` prints on the way, runs with the tool `many` always say 0 over. Only the block at the end counts. After a stop, start it again with the same folder and it goes on. `ONLY=70-` takes only the runs with that in their name, `LIST=file` only those named in a file.

There are two kinds of runs, by the first letter of the name:

- `F-`: the setting "Fewer flashes" is on, and everything counts.
- `L-`: normal play, and only the light counts: the view holds still and the gun is hidden (`--light`). The edges that jump with the recoil are over the limit there, on purpose, see `docs/STATUS.md`. A gun fires the same light aimed and from the hip, so most of these are from the hip only.

`places.json` holds the places where a gun was ever over the limit, `spots.json` the windows and rooms, `random.json` 1600 places a player can stand at.

`--shake 0` and `--light` on a single run tell whether it is the jolt of the view, the gun in the hand or the light.

Passed when the last line says 0 over and 0 missing. The limit is more than three flashes in one second over a quarter of a window of ten degrees, for light and for saturated red (WCAG 2.3.1). `node tools/release/sum.mjs <folder>` shows the result at any time.

Random places, after the test and not a part of it, as far as time goes:

```bash
cd tools/release && node flashes-many.mjs --dist ../../dist --size 256x160 --spots random.json --only smg --pages 3 --lines /tmp/release/random-smg.lines
```

## The other parts

`load.mjs` (time to the menu against an older build), `late.mjs` (the files of one part come late), `open.mjs` (the opening shot from the menu) and `look.mjs` (pictures of all four rooms, windows, shots, the crane, a tin and the end of a run, to be looked at by eye). The sandboxed frame and the arcade's own check are run by whoever submits, because they need the arcade's own tools.

## Cover pictures

`cover/breakwater-crowd.jpg` and `cover/breakwater-lightning.jpg`: the live version `fec680c` on high at 1920 × 1080, tide 9 at the slipway, with the Breakwater. A pilot played and could not die, the interface was hidden, and nothing in the pictures is edited.
