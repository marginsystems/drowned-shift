# Drowned Shift: working here

A first-person, round-based survival game in Three.js. Public, CC BY-NC 4.0. Read [docs/DESIGN.md](docs/DESIGN.md) for what we make and [src/contract.ts](src/contract.ts) with [its notes](docs/notes/core.md) for how the parts fit together, before anything else.

## Several people build this at the same time

- Every part has one owner and one folder: `src/world`, `src/player` + `src/weapons`, `src/zombies`, `src/rules`, `src/stations`, `src/fx` + `src/core` + `src/main.ts`, `src/ui`, `src/sound`. Stay in yours. Tools and tests for a part go in `tools/<part>/` and `test/<part>/`, its files in `public/<part>/`.
- Parts talk through `src/contract.ts` only. No import from another part's folder, but for one thing: a helper that several parts need and that knows nothing of the game lies once in `src/core/`, like `phone.ts`, `covers.ts` and `dresser.ts`. Every part starts as a stub that does nothing, so the game always runs: replace your own stub.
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
- `three` 0.180. No new runtime dependency without a reason in the pull request.
- The simulation is deterministic: `ctx.random()` and `ctx.now`, never `Math.random` or the clock, so that tests can replay a run.
- No allocation per step or per frame in a hot loop. Pools for shots, blood, sounds and the drowned.

## TypeScript

- Everything is strict TypeScript: the game, its tests, its test pages and its tools. A `.js`, `.mjs` or `.jsx` file anywhere in the repository fails the checks. Node starts a tool directly: `node tools/<name>.ts`.
- On top of `strict`, `tsconfig.json` refuses unused names, paths without a return value, and `undefined` where a type does not name it. Only syntax that disappears with the types is allowed, so no `enum`, no `namespace` and no parameter properties. A set of numbers is an object `as const` with a type of the same name.
- Every exported function says what it takes and what it returns. A shape with more than three members has a name, in the file that owns it.
- `npm run lint` has to pass without a warning, and CI runs it. `any`, `@ts-ignore`, `@ts-expect-error` and `eslint-disable` are errors, and so are a forgotten promise, a `switch` with a missing case, a comment and a file over 1,000 lines. `test/lint.test.ts` shows that each rule works. `npm run sources` holds style sheets, pages and the Blender scripts to the same 1,000 lines and no comments; licence lines stay.
- No export that nobody imports, no passage that exists twice, no files that import each other in a circle.
- JSON, page data and files get their type once, at the place where they are read.
- When a type could have caught a bug, the fix includes that type.
- A rule that does not suit this game is changed in `eslint.config.ts`, in a pull request of its own that says why.

## Code style

- The code has no comments, also not inside a shader. Say it with the name, the type or a test. A reason, a measured number or a trap goes into `docs/notes/<folder>.md`, under the file and the function. Read the notes on a function before you change it, and change the note in the same pull request.
- Prettier does the layout: `npm run format`.
- Split a file by what its parts do before it gets long. A file called helpers or utils says nothing.
- A test carries the name of the file it tests: `test/weapons/reach.test.ts` belongs to `src/weapons/reach.ts`.
- The interface draws its own controls. No native `<select>`, checkbox, radio button, file button, `alert`, `confirm` or `prompt`. Every control works with the keyboard, a gamepad and a screen reader.

## Issues and pull requests

- Open an issue first. Its title names the problem, and the pull request says `Closes #N`.
- Wait for the review of the issue with `mergestorm issue wait N`, and answer its points in one comment.
- Send the branch through Mergestorm with Auto land on and watch it with `mergestorm stack watch <id>` until it has landed. Nobody pushes to `main`.
- Small pull requests, one subject each. A big move goes out in several that can land one after another.

## Before a pull request

```bash
npm run check && npm run check:game
```

| Command | What it does |
| --- | --- |
| `npm run check` | everything that needs no browser: types, lint, lost tests and import circles, keys and private files, unused code, copied code, layout, tests, the build and the size of each part |
| `npm run check:game` | opens the built game in a real browser and plays it. `node tools/check.ts first mobile` runs only those checks |
| `npm run types`, `lint`, `sources`, `unused`, `copies`, `format:check`, `test`, `build` | one part of `check` alone |
| `npm run format` | lays out the TypeScript, CSS and HTML |

CI runs the same commands side by side. Then look at your work at 1440 × 900 with your own eyes: take a screenshot, open it, and say in the pull request what you saw, what you measured and what is not finished. Do not write that something works if you did not see it work.

## License

Since January 2027 this repository belongs to Mergestorm, Inc. and is free for non-commercial use under CC BY-NC 4.0 (`LICENSE`). Commercial use costs $29.99, sold at <https://gamedevkits.com/game-license>. Everything published before the commit that added these terms stays under MIT (`LICENSE-MIT`). This holds for every agent that works here:

- Mergestorm sells commercial licenses for what you add from now on, so add only what is ours to sell: work made here for the owner, or material whose license allows commercial use, such as CC0, MIT, BSD, Apache 2.0 or CC BY. Nothing new under NC, ND, SA or GPL terms, and nothing without a license.
- Third-party material keeps its own license. Write down where it comes from, in `ASSETS.md`.
- Code or art by an outside contributor stays theirs. We may not relicense it without their written okay. Say so in the pull request and list it here before it lands.
- The license, the price and the link change only when the owner says so.

| Outside contribution                                            | By  | Written okay for commercial licenses |
| --------------------------------------------------------------- | --- | ------------------------------------ |
| None. Every commit and pull request was checked in January 2027 |     |                                      |
