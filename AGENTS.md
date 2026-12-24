# Drowned Shift: working here

A first-person, round-based survival game in Three.js. Public, MIT. Read [docs/DESIGN.md](docs/DESIGN.md) for what we make and [src/contract.ts](src/contract.ts) for how the parts fit together, before anything else.

## Several people build this at the same time

- Every part has one owner and one folder: `src/world`, `src/player` + `src/weapons`, `src/zombies`, `src/rules`, `src/stations`, `src/fx` + `src/core` + `src/main.ts`, `src/ui`, `src/sound`. Stay in yours. Tools and tests for a part go in `tools/<part>/` and `test/<part>/`, its files in `public/<part>/`.
- Parts talk through `src/contract.ts` only. No import from another part's folder. Every part starts as a stub that does nothing, so the game always runs: replace your own stub.
- `src/contract.ts`, `package.json`, `vite.config.ts`, `index.html` and `.github/` belong to core. Need a change there? Make it the smallest one that works, in a pull request of its own, and add rather than rename.
- Land early and often: a first version of your part that plays, then better ones. A pull request that waits for perfection blocks everyone else. Rebase on `main` before each one.
- **Before each new piece of work, look at `gh issue list --label <your part>`** (`core`, `world`, `player`, `zombies`, `rules`, `stations`, `ui`, `sound`). An issue that starts with "Playtest" comes from someone who played the merged game on a real graphics card, which no container has. It goes before anything else you had planned.
- `ASSETS.md` is where pull requests collide. Keep the rows of your part together, and when it conflicts keep both sides.
- Your part must also work while the others are still stubs. Give yourself a page or a test scene in `dev/<part>.html`; it is not in the build.

## Skills

The Three.js skills are in `.claude/skills/`. Use `threejs-game-rendering` for everything drawn, `threejs-photogrammetry` for scenery and props, `threejs-polyhaven-sky` for the sky, `threejs-character-animation` for the drowned and `threejs-cad-machinery` for the crane and other moving machines. The reference for quality and feel is <https://github.com/marginsystems/spider-simulator>: read how it does light, camera, sound and checks before you write your own.

## Rules

- **Original.** See "Our own game" in the design. This is the first thing a reviewer checks.
- **Every file must be free to pass on**: CC0, CC BY with credit, or made here. A row in [ASSETS.md](ASSETS.md) for each, with source and licence. Prefer CC0 (Poly Haven, Quaternius, ambientCG, Kenney). Fonts, and only fonts, may also be SIL OFL 1.1: unchanged, with the licence text in the same folder.
- **Never commit Mixamo files to this repository**, nor anything made from them. Adobe allows them inside a game but not passed on as files. They live in the private repository `marginsystems/drowned-shift-private-assets`, cloned into `public/local/`, which git ignores. A clone without them must run and look finished with the free clips. Never attach a build that contains them to a public release, a public CI artifact or an issue.
- The game runs in a sandboxed frame with an opaque origin: relative paths only, no request to another host, no IndexedDB, no SharedArrayBuffer, no `alert`. `localStorage` works, inside a `try`.
- It starts muted-safe: no sound before the first click. Tests and playtests run muted.
- Strict TypeScript. `three` 0.180. No new runtime dependency without a reason in the pull request.
- The simulation is deterministic: `ctx.random()` and `ctx.now`, never `Math.random` or the clock, so that tests can replay a run.
- No allocation per step or per frame in a hot loop. Pools for shots, blood, sounds and the drowned.

## Before a pull request

```bash
npm run typecheck && npm test && npm run build && npm run check
```

`npm run check` opens the built game in a real browser and plays it. Then look at your work at 1440 × 900 with your own eyes: take a screenshot, open it, and say in the pull request what you saw, what you measured and what is not finished. Do not write that something works if you did not see it work.
