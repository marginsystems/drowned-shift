<h1 align="center">Drowned Shift</h1>

<p align="center"><img src="cover.jpg" alt="First person: ten of the drowned, white-eyed, in oilskins and work clothes or bare-chested, close in from the open sea gate of a dark slipway, and the nearest are lit by a shot"></p>

You are alone on the night shift in a fish cannery on a tidal island. In 1961 a storm tide took the whole shift. Tonight the tide is coming in again, and they are coming in with it to clock on.

Drowned Shift is a source-available, first-person, round-based zombie survival game for the browser, built with **Three.js** and WebGL 2 by AI agents. Hold the cannery for as many tides as you can. There is nothing to install.

> **Warning: flashing lights.** Gunfire, lightning and failing lamps flash in this game. This can set off seizures in people with photosensitive epilepsy. If you feel unwell, stop playing. The switch "Fewer flashes" in the menu and in the settings turns some of them down, not all.

## Try both weapons

Choose **Try cleaver + double barrel** on the main menu. You start with the Dock Cleaver in hand. Switch to the Gullscare with Q, Y on a controller or the arrows on a phone. Fire both barrels and reload to see the break action and shell throws. Practice leaves your records and Arcade score alone.

In a regular shift, turn around at spawn, step up to the board just to your right and sign out the Dock Cleaver for 300 scrip. The Gullscare costs 700 on the right wall past the dock shutter as you face the windows from spawn. If you have two weapons, switch to the one you want to trade in before buying.

## A night at work

Each round is a **tide**. The water rises, the lamps dip, and the drowned climb in at the windows. When the last one is down there are seven to twelve seconds of **slack water** to nail planks, reload and spend, or eighteen before a special tide. Then more of them come, tougher, and from the third tide on some of them run. The very last one usually only walks: let it live, and you have a few minutes more. Now and then a tide is special: one brings **fog**, out of which they come one by one and from all sides, another is a **spring tide**, with fewer of them, in packs, and none of those walks. You are told one tide ahead. From the tenth tide on they also learn, one thing at a time: how to take planks off two at once, to come in at two ends, to crawl, and to leave you less slack water.

- **The Foreman** runs from the very first tide. A bell warns you. When the mist draws in, hit him to break his charge. Kill him for a key and follow the needle to a door. Opening it refills your weapons and gives one unmodified gun its first overhaul for free.
- **Scrip** is the company's own money. A hit pays 10, a kill 50 more, the head 40 on top, the knife 70 on top. A nailed plank pays 10.
- **Combos** are kills in a row, each within three seconds of the last, and less the longer it goes. A brass tag counts them while the water rises over it. When it is under, or when you are hurt, you are paid 10 for each from the third on.
- **Shutters, a freezer door and a net gate** open the rest of the building, and with it a way round.
- **Tool boards** on the walls hold the guns that the workers signed out. Come back for ammunition at half the price.
- **Three of the boards hold blades.** The Dock Cleaver cuts where its edge lands. The Kelpcutter cuts up to three in one sweep, and comes down on one alone when you hold it up first. The Keelhauler is a saw that holds on to whoever it bites, for as long as there is fuel. A blade pays 30 a kill on top.
- **The salvage crane** hauls a crate out of the sea and opens it. It can be anything. Sometimes it is only something drowned.
- **Odd tins** from the canteen lockers change what you can do: Ironbelly, Quick Hands, Sea Legs and Second Wind.
- **What the dead still carry** glows for a while where they fell: a full crate of ammunition, a dead calm, double scrip or fresh boards.

Your time card is punched for every tide. It is also your result.

<p align="center"><img src="docs/pictures/board.jpg" width="49%" alt="A pump gun hangs in its painted outline on a wooden tool board, with a brass price tag. Below it stands: Sign out the Gullscare, 700"> <img src="docs/pictures/card.jpg" width="49%" alt="The end of a run: the word Drowned under water, and a time card with a punch for every tide"></p>

<p align="center"><img src="docs/pictures/tide.jpg" alt="Two moments: water rises through the words Tide 1 while a plank is nailed up, and it has run off below Tide 2 held"></p>

<p align="center"><img src="docs/pictures/combo.jpg" alt="In the cold store a brass tag above the gun counts five in a row, half under water. Beside it the same tag with 4, with 5, and at the end with 11 and 90 scrip"></p>

## Controls

| Action | Keyboard and mouse | Gamepad | Touch |
| --- | --- | --- | --- |
| Walk | WASD or arrow keys | Left stick | Left thumb |
| Look | Mouse | Right stick | Right thumb |
| Shoot | Left button | Right trigger | Big button, drag on it to aim |
| Aim | Right button | Left trigger | The sight |
| Swing the cleaver or machete, or run the saw | Left button | Right trigger | Big button |
| With a cleaver, machete or saw equipped, chop from above or lunge | V, middle button, or hold right and press left | RB, or hold the left trigger and pull the right | The knife |
| Reload | R | X | The magazine |
| Use, hold to nail planks | E or F | LB | The hand |
| Change weapon | Q, 1, 2 or the wheel | Y | The arrows |
| With a gun equipped, use the gutting knife | V or middle button | RB | The knife |
| Run | Hold Shift | Press the left stick | Push the stick past its edge |
| Jump, crouch | Space, C | A, B | |
| Pause | Escape or P | Start | Top right |
| Sound | M | | Top right in the menus |

The game explains itself while you play, one line at a time. Sound, sensitivity, field of view, shake and vibration, blood, fewer flashes, cinematic moments and picture quality are in the settings. "Cinematic moments" is the switch for slow motion and for the camera shots that may start a shift or end a tide.

## Inside the game

| What you see | How it works |
| --- | --- |
| Light that belongs to the place | [Baked in Blender in two sets](src/world/shade.ts), the moon and the lamps, so that the light on the walls dips with its lamp. Whatever moves takes the same light from probes. |
| Drowned that hunt in a crowd | [One search for all of them](src/world/nav.ts): a distance field from the player over a grid of floor points, instead of a path for each. |
| Hits that land where you aim | [Capsules on the bones of the pose that is drawn](src/zombies/hits.ts), not on a box around the body. |
| Many bodies, few draw calls | [Every bone is a few texels](src/zombies/view/palette.ts), so one call draws a whole body type. A bone of size zero takes a limb off. |
| Guns with weight | [Springs that are solved exactly](src/player/spring.ts), so the kick is the same at 30 and at 144 frames a second. The [hands and the action](src/weapons/moves.ts) follow the state of the gun and cannot say anything else. |
| Planks that crack and tumble | [All planks of a window are one mesh](src/stations/boards/window.ts) that is bent in code. |
| Signs, tags and labels | [Lettering made for this game](src/stations/letters.ts): strokes of a flat brush, no font file. |
| Smoke, sparks and splinters | [Written once when they are born](src/fx/particles.ts). After that the graphics card works out where they are. |
| A picture that keeps up | [Sharpness goes down only when that makes the game run better](src/fx/pace.ts), and comes back when things are calm. |
| Sound | [Made in the browser](src/sound/cues.ts), nearly all of it. Only the sounds of the guns and the engine of the saw start from [recordings](ASSETS.md#sound). The [nearest eight drowned have a throat of their own](src/sound/crowd.ts) that moves with them. |
| Rules you can test | [Tides, scrip, doors and boards](src/rules/index.ts) are numbers without a picture and run in Node. [The same seed is the same night](src/core/random.ts). |
| The interface | The water is its clock: it rises while the game loads, stands in the title of the [menu](src/ui/menus.ts), and closes over everything at the end. What the HUD shows is [read from the game each frame](src/ui/model.ts), never added up from events. |
| Help when you need it | [A line comes when it is useful](src/ui/teach.ts), in the words of the device in your hands, and never again once you have done it. |

The parts only talk through [one file](src/contract.ts), so several people, or several agents, can build them at the same time. [How to work on it](AGENTS.md) says more, and [the design](docs/DESIGN.md) says what we were after.

## Build from source

Use Node.js 22.12 or newer.

```sh
git clone https://github.com/marginsystems/drowned-shift.git
cd drowned-shift
npm ci
npm run dev
```

Then open <http://localhost:5210>.

`npm run check` runs the types, the lint and all tests, which play the rules, the controls, the weapons and the drowned without a browser. `npm run build` writes a static site to `dist/`, and `npm run check:game` opens that build in a real browser, muted, and plays it: start, pause, a lost graphics card, the end of a run, and the sandboxed frame of an arcade. Set `CHROME` if it does not find your browser. `npm run pilot` lets a player made of code play ten tides, `npm run monkey` presses everything at random, and `npm run frames` measures how long a picture takes on your graphics card. Serve `dist/` over HTTP.

## Can a crew reach 50 kills?

Create two generators with [`createDice(1961)`](src/core/random.ts) and call `random()` three times on each. You’ll get the same three numbers. Take an extra draw on one and compare their next rolls. That’s how two players can start with the same seed and have different nights.

For a group challenge, Mergestorm’s [<img src="https://raw.githubusercontent.com/marginsystems/threejs-game-rendering/1911d4541bea120c22763613bbdee72190694b95/docs/game-dev-kits.svg" width="16" height="16" alt=""> Game Dev Kits](https://gamedevkits.com/?via=github#projects) includes a self-hosted server and its source. Up to eight people share a seed and a live scoreboard. Each player defends their own cannery and every kill counts toward the crew’s target of 50. The optional six-game bundle costs $29 once. The solo game and source here are free.

## License

Free for non-commercial use under [CC BY-NC 4.0](LICENSE). **Commercial use needs a paid license: $29.99, [buy it on Game Dev Kits](https://gamedevkits.com/game-license).** Mergestorm, Inc. holds the copyright and sells the commercial license.

Everything published before the commit that added these terms stays under the [MIT license](LICENSE-MIT). Third-party code and assets keep their own terms, listed in [ASSETS.md](ASSETS.md).

## Credits

Made by [Margin Systems](https://github.com/marginsystems), and written by AI agents that worked on it at the same time. Every change is reviewed and landed by [Mergestorm](https://mergestorm.ai/), a cloud software factory for AI agents.

The menu says "Built by Mergestorm". If you make a game of your own out of this one, please keep that line and put your name beside it. The licence does not ask for it, we do.

Every file that was not made for this game is listed in [ASSETS.md](ASSETS.md) with its author and licence, and each of them may be passed on. The walks and runs of the drowned come from [100STYLE](https://doi.org/10.5281/zenodo.8127870) by Ian Mason, Sebastian Starke and Taku Komura ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), cut to loops and fitted to our skeleton. The bodies come from the [MakeHuman](https://static.makehumancommunity.org/) community, more motion from [Mesh2Motion](https://mesh2motion.org/) and [Quaternius](https://quaternius.com/), and the surfaces, scanned things and the sky from [Poly Haven](https://polyhaven.com/), all CC0. The fonts of the interface are under the SIL Open Font License; the texts lie [beside them](public/ui/fonts).
