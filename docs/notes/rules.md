# Notes on the rules

What the code of `src/rules/`, `test/rules/` and `tools/rules/` cannot say by itself: reasons, units, traps and measured numbers.

The rules are numbers only. Nothing here makes a mesh, and everything runs in node.

## src/rules/index.ts

- **The world arrives late.** The world fills its lists in `init`, so the rules do not read windows and doors in their own `init`, but at the first reset, frame or step that finds them.
- **Alive.** With Second Wind a player counts as not alive for a while before getting up again. The run is over only when that time has passed.
- **`armed`.** True while use is held since a press that has not bought anything yet. A key that is held and not pressed never buys: a second press for rounds must not spend thousands. Nobody buys anything on the floor, because getting up again counts as alive with no health.
- **`tidying`.** True while the rules themselves put bodies down. Nobody earns scrip for those.
- **Foreman's key.** It opens one door and then services the guns. Once the route is open, or when the last key went unused, the player only gets the ammunition. That waits until the shot has finished, because the gun that fired is still being emptied.
- **`service`.** The first overhaul of one gun is free. The gun in hand comes first, then the other slot, which may be a gun carried behind a cleaver.
- **Dead Calm.** It is luck and no deed, so it pays little, but it may end a tide.
- **Last of a special tide.** Unless Dead Calm put it down, it leaves something. When it fell outside, the find lies inside the nearest window.
- **`findZones`.** Every zone that can be reached from the start through open doors.
- **`water`, `ebb`.** Planks nailed up after a tide has ended already count for the next tide. In slack water `rules.special` is about the next tide, so a run that ends then did not end in a special one.
- **`stuck`.** When nothing happens any more, whoever is up hangs somewhere and goes back into the sea, unpaid. The last one may be led around for longer. Somebody who fell out of the world goes at once, because nobody can find them. Bodies that are not in the list, or that damage does not reach, are not waited for either.
- **`hit`.** One shot is one hit on a body, however many pellets land.
- **`ammoOf`, `bare`.** A blade has no rounds to sell.
- **`workOn`.** What the next level of an owned gun costs. 0 means that there is none, or that the weapons part cannot do it.
- **`askedAt`.** -1 means that nothing is for sale. The prompt, `asks` and the purse all use this one price. Only where nothing is for sale does the prompt still show a price, or 0 while the crane is at work.
- **`setPrompt`.** It makes a new object only when something has changed, because it runs in every step.
- **`setBusy`.** A nail sets the progress back to zero for a single tick. While more planks are missing the hands stay busy, even if the next picture is drawn on exactly that tick.
- **`buy`.** A gun can be bought off a wall while the crane is at work. Then the crane hands over rounds for it. After a purchase the prompt is written again at once, so that the next press does not read the old one.
- **`starved`.** Both hands hold guns that nobody sells rounds for, and little is left in either.
- **`loseTins`.** As soon as Second Wind takes over it is used up, and all other tins are gone with it.
- **`plank`.** Plank 0 hangs lowest.

## src/rules/combo.ts

- It only tells what happened. Effects, interface and sound decide what to do with it. There is no chance and no setting in here, so a run stays the same whatever they do.
- **`kill`.** Kills arrive before the rules take their step, so the time of a combo may have run out in this very step.
- **`near`.** At arm's length, whatever part of the body was hit.
- **`ORDER`.** When several moments fall together, the first kind in this list is the one that counts.
- **`safe`.** Nobody at all is up, not even somebody the tide does not know, nobody comes for a while, and the player is not on the floor.
- **`Water.slack`.** Seconds until the next tide. It is 0 while a tide is on, so that nothing counts as safe then.
- **`last`.** Called when nobody of the tide is left, whatever put the last one down, except the rules themselves. `kill` is only for those the player has put down.

## src/rules/crane.ts

- It decides what comes out of the sea and when. `index.ts` takes the money and hands over the weapon.
- **`spot`.** Null when the world has no place for a crane.
- When the crane brought up a drowned body instead of a weapon, it moves to any other place, each as likely. After a weapon, taken or not, it stays.

## src/rules/director.ts

- It decides when and where the next one comes in. It knows windows and numbers, and nothing of money or doors.
- **`pick`.** A window in an open zone, the nearer the likelier, seldom the same one twice. Four cases change that:
  - Behind a player who has settled, and from all around in fog.
  - A pack of a rush comes in on one side.
  - Once the drowned have learned `sides`, on ordinary tides always on the other side of the last one, if a window there is open.
  - After a refusal the side does not count. Any window that lets one in is right.
- **Weight of the side.** 1 is straight across from the last one, next to nothing is on its side. For a pack it is the other way round.
- **`pause`.** Fog has no bursts: as many come in a minute, one after the other.
- **`reconcile`.** A body can be gone without a `zombie:die`. It must not hold the tide open, so missing in two looks in a row counts as gone.
- **The straggler.** From `STRAGGLER.from` on, the last one of an ordinary tide sets out behind the others. The others are told to run, it is not.
- **Lulls.** Nobody waits out a lull with an empty floor. Special tides keep their own time, because that is what makes them special.
- **Refused spawns.** A refused spawn keeps its place in the tide, the Foreman's as well.

## src/rules/finds.ts

- It knows what the dead still carry, where it lies, and when it is taken or gone. `index.ts` does what it says on it.
- **Counted, not drawn.** The next find comes after a counted number of bodies. With a chance for each body one tide in ten had no find at all, and forty could die between two.
- Where a body falls does not matter for that count. It can only put off the drop: a find that cannot be left there is owed to the next one.
- **`owed`.** Bodies that had something on them which could not be left there, or came too soon after another find. The next ones have it.
- **`help`.** The Full Crate that came in this tide because the rounds ran low and nobody sells any. When a find is owed already, a rescue takes its place and the count to the next one goes on. When none is owed, it takes the place of the next one, and that count starts anew. When it went without being taken, it was no help and another one may come.
- **`under`.** The body may already be out of the list. Then the floor of the player is the best guess.
- **Never the same twice in a row** is only for finds that are drawn. What is left for certain ignores it.

## src/rules/record.ts

- Neither the best runs nor the score for the arcade may ever get in the way of the game.
- In a sandboxed frame even naming `localStorage` may throw. Then the best of this session is all there is.
- **`beat`.** Each number has its own maximum. It returns the same object when nothing was beaten.
- **`report`.** Open Web Arcade puts `window.OWA` into the frame of a game. Anywhere else there is none, and nothing happens. Troubles of the arcade are ignored.

## src/rules/table.ts

Every number of the rules. `docs/DESIGN.md` says where they started.

| Name                        | What it means                                                                                                                                                                                                                                                                                       |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TIDE.first`, `TIDE.slack`  | Seconds before the first tide and after tide n. Short at first, while there is little to buy and nobody was hurt yet.                                                                                                                                                                               |
| `TIDE.health`               | 90 and 55 more a tide up to the ninth, then 9% more each.                                                                                                                                                                                                                                           |
| `TIDE.damage`               | A hit takes a third of a new player, later more.                                                                                                                                                                                                                                                    |
| `TIDE.crowd`                | Most that are up at once. The zombies part has the hard limit.                                                                                                                                                                                                                                      |
| `TIDE.level`                | How high the world is told that the water stands.                                                                                                                                                                                                                                                   |
| `TIDE.rise`, `TIDE.fall`    | How fast the water moves, per second.                                                                                                                                                                                                                                                               |
| `FOREMAN.place`             | He takes a place in the second burst of tide 1. A careful pair of headshots can stop him, and somebody always comes after him.                                                                                                                                                                      |
| `pickGait`                  | Except on a spring tide, what is left over walks, at least one in twenty as long as none crawl. With `low` some crawl instead, whatever else the tide is. In fog nobody comes faster than they can be heard.                                                                                        |
| `BURST`                     | They come close together and leave a lull after each burst. `gap` and `lull` are seconds. With fewer than `few` up, the lull of an ordinary tide is over after `breath`.                                                                                                                            |
| `HABITS`                    | What they learn late in a run, one thing at a time in this order, each for this tide at the earliest. Before a special tide nobody learns anything, so it comes a tide later.                                                                                                                       |
| `LEARN`                     | Planks that go at one pull, the share that crawls in, and the seconds of slack water that are left.                                                                                                                                                                                                 |
| `SETTLED`                   | Who stays within `room` metres for `after` seconds has settled.                                                                                                                                                                                                                                     |
| `CREST`                     | The second half of these tides comes in one go. Between the first door and the first special tide that is the first time it is a lot. `lull` is seconds of quiet before it, `gap` how much closer together, `more` how many more may be up.                                                         |
| `STRAGGLER.from`            | From this tide on the last one of an ordinary tide walks, so that it can be left alive for a breath.                                                                                                                                                                                                |
| `HURRY`                     | The last of a tide run, so that nobody has to look for them. Where all of them walk only the last `early` do, `wait` seconds after the last one came in.                                                                                                                                            |
| `SPECIAL`                   | The first one comes on tide 5 to 7, the next four to six tides later. `sprint` is how many more of a rush sprint. Of those who would run or sprint in fog only a part runs.                                                                                                                         |
| `SPECIAL.pack`              | Packs of a rush: size and gap compared with a burst, and seconds between two.                                                                                                                                                                                                                       |
| `DIRECTOR.near`             | Metres. The weight of a window falls by e every so many.                                                                                                                                                                                                                                            |
| `DIRECTOR.tooNear`          | Metres. A window nearer than this is much less likely, by `tooNearWeight`.                                                                                                                                                                                                                          |
| `DIRECTOR.again`            | The same window twice in a row is this much less likely.                                                                                                                                                                                                                                            |
| `DIRECTOR.floor`            | Another floor counts as so many metres.                                                                                                                                                                                                                                                             |
| `DIRECTOR.retry`, `giveUp`  | Seconds until a refused spawn is tried again, and until the rest of a tide is given up when every one is refused.                                                                                                                                                                                   |
| `DIRECTOR.stuck`            | Seconds without anybody coming in, a plank, a hit, a death or a wound, after which the sea takes back whoever is up.                                                                                                                                                                                |
| `DIRECTOR.roam`, `patience` | The last one is not stuck while it keeps going so many metres. Then it has `patience` seconds.                                                                                                                                                                                                      |
| `DIRECTOR.lost`             | Whoever is this low has fallen out of the world. Nobody comes from deeper than 5.2 m below the floor.                                                                                                                                                                                               |
| `DIRECTOR.getUp`            | Seconds in which a player who is getting up may count as not alive.                                                                                                                                                                                                                                 |
| `LEFT`                      | Planks on the windows when a run starts, one window after the other. The last shift left before it was done.                                                                                                                                                                                        |
| `SCRIP.blade`               | For a kill with a blade that was bought. The knife is short and slow, so nothing pays more than that.                                                                                                                                                                                               |
| `SCRIP.boardsPerTide`       | Most that boards pay for one tide and the slack water before it.                                                                                                                                                                                                                                    |
| `SCRIP.hitsPerBody`         | One body pays for so many hits, so that a weak gun is not worth more than a good one.                                                                                                                                                                                                               |
| `COMBO`                     | Kills in a row. All times are in the time of the simulation.                                                                                                                                                                                                                                        |
| `MOMENT`                    | What earns slow motion or a shot from elsewhere. The effects part decides what it looks like. A combo counts at `first` and then at every ten. `multi` down within `span` seconds is a multi.                                                                                                       |
| `MOMENT.near`, `health`     | A kill this near, in metres, with this much health or less. A blow lands from 1.6 m.                                                                                                                                                                                                                |
| `MOMENT.apart`              | Seconds between two. Slow motion only stretches time, so for the player it is never less.                                                                                                                                                                                                           |
| `MOMENT.keep`               | With so few left the other moments are left out, so that the end of a tide does not go without one because of another shortly before.                                                                                                                                                               |
| `MOMENT.safe`               | Seconds in which nobody may come when the camera leaves the eyes of the player.                                                                                                                                                                                                                     |
| `PRICE`                     | Only used when the weapons part gives no price. `ammo` is the part of the price of the weapon.                                                                                                                                                                                                      |
| `OVERHAUL`                  | Sold at the tool board of an owned gun once its rounds are full. `damage` is times the damage it came with. A gun that is given up takes its levels with it.                                                                                                                                        |
| `USE.reach`, `width`        | Metres from the feet to the nearest point of the thing, and widths for the things that do not say it themselves.                                                                                                                                                                                    |
| `USE.cone`                  | Cosine of the widest angle between the look and the thing, seen from above.                                                                                                                                                                                                                         |
| `USE.height`                | Another floor starts here.                                                                                                                                                                                                                                                                          |
| `USE.aim`, `slack`          | Where the eye looks to see whether something is in the way, above the floor, and how far short of it a wall may be.                                                                                                                                                                                 |
| `USE.fresh`                 | Seconds a look through the world stays true.                                                                                                                                                                                                                                                        |
| `USE.hold`                  | Seconds of holding use.                                                                                                                                                                                                                                                                             |
| `CRANE`                     | Seconds of each stage. `move` is the way to its new place. So many pulls at one spot are safe, then the chance of something drowned grows by `step` up to `most`.                                                                                                                                   |
| `TIN.again`                 | Every Second Wind of a run costs this much more than the one before.                                                                                                                                                                                                                                |
| `TIN.quick`                 | Boarding takes this part of the time with Quick Hands.                                                                                                                                                                                                                                              |
| `FIND.hope`, `FIND.most`    | Finds are spread evenly so that about `hope` turn up, never more than `most`, not counting what the last one of a special tide leaves. Long tides have more: with two on every tide there was only one in two minutes from the eighth on.                                                           |
| `FIND.low`                  | Nobody sells rounds for what the crane brings up. Who carries only such guns, each with less than this part of its rounds, gets a Full Crate from the next one down. One a tide, and another if that one was gone without being taken. It is one of the finds of its tide and does not come on top. |
| `FIND.missing`              | Fresh Boards only turn up when so many planks are missing.                                                                                                                                                                                                                                          |

## src/rules/tale.ts

- It tells what a run was like when it is over. It works on events only and never per step.
- **`AROUND`.** Metres in which the drowned count as being around the player.
- **`blast`.** What goes up hurts whoever fired it in the same moment and from the same place. That is how a blow by the player's own shot is recognised.
- **`hurt`.** Only the blow that takes the last of the health is looked into.

## src/rules/use.ts

- It finds what the player looks at and stands near enough to use. Seen from above, every thing is a line on the floor with a front.
- The point that counts is where the look meets that line, or the end of it that is nearest to the look.
- **`lookedAt`.** The thing of the last step gets 0.05 on top of its score, so the hint does not jump to and fro between two things that are nearly as good.
- A look through `world.ray` stays true for `USE.fresh` seconds.

## Tests

### test/rules/balance.test.ts

- It does not judge the balance. It only sees that a change has not thrown it over: a few runs of each player with wide limits. The real numbers come from `tools/rules/simulate.ts` with 200 seeds.
- A player should have a wall weapon and a door by tide 3, and a tin or two pulls of the crane as well by tide 6.
- The time a walker needs to the player was measured in the browser on 24 December 2026 with 24 walkers: 12.1 s for the fastest tenth, 13.8 s in the median, 15.7 s for 90%.

### test/rules/blades.test.ts

- The cannery of the tests knows only guns, and its balance player has to stay with them. So each blade is tried in the place of the pump.

### test/rules/combo.test.ts

- **`calm`.** A tide in which nobody moves or bites, so that only the test decides who falls when. A late tide has more of them.
- **`row`.** Half a second apart, which is too slow for a multi.
- The drowned and the guns take their step before the rules do. The order matters in "does not take one that falls in the very step in which time has run out".
- Two in a row are told but not paid. Over 12 s lie between two moments when the kills come every 1.3 s.
- With seven left and three down at once four stay. With eight, one more stays.

### test/rules/finds.test.ts

- What the last one of a special tide leaves comes on top of the share of that tide.
- A rescue needs all three: few rounds left, no wall that sells them, and no free hand for a gun from a wall.
- Four shares die in one step. At least three had something, and there are 8 s between two finds.
- Somewhat more than one and a half shares are allowed between two finds, because two seconds of a crowd may die at once.
- What is asked at a spot is what its prompt says there, and whether one can have it follows from that alone. Scrip changes nothing about a price. A purchase does, in the very step.

### test/rules/first.test.ts

- The clock of being stuck starts after both of two drowned are in. One walks to its window and tears the boards off meanwhile.
- The pay for kills in a row comes when the row has ended.
- There has to be something to nail in the room where a run starts.

### test/rules/late.test.ts

- **`came`.** Who came in during each tide, when, how fast, and in which direction from a player who does not move.
- **`across`.** 1 when two directions are opposite, -1 when they are the same. 0 is what comes of chance.
- A habit comes later than planned only because a special tide was in the way, or because the one before it was late.
- An odd number of planks is left when somebody was nailing meanwhile.
- In fog as many come in a minute as in a usual burst with the lull after it.
- One pack of a rush may spread out where a side has few windows. All packs together do not.
- The clock of these tests is a thirtieth of a second.

### test/rules/rhythm.test.ts

- Nobody shoots in the first test, so three are up after the first burst and every lull is a whole one.
- On the first two tides the drowned are shot early. After that the last few are left alone until they hurry.
- Whoever comes out of the sea at the window comes from deep down, but not from as deep as `DIRECTOR.lost`.
- Tide 5 may be a special one, and then it has no crest. Nobody walks in a rush.

### test/rules/tale.test.ts

- Nobody gets to the player in the test of the streak. Only the test itself hurts.

## Tools

### tools/rules/cannery.ts

- A cannery without pictures, for the tests and for the balance. It stands in for world, player, weapons and zombies behind the contract, so that the rules run in node exactly as in the game. Its parts are in `tools/rules/cannery/`.
- The numbers are copied from the real parts, and `tools/rules/README.md` says from which commit: the guns from `src/weapons/table.ts`, how the player heals from `src/player/tune.ts`, the drowned from `src/zombies/tuning.ts`, and what stands in no table there from `src/zombies/sim.ts`.
- **`keep`.** Every event stays in the log. The balance turns it off.
- **`step`** has the order of `src/main.ts`.

### tools/rules/cannery/drowned.ts

- **`GAITS`.** `speed` is metres per second, `board` seconds for one plank, `climb` for the climb, `windup` until a blow lands and `after` from there until it can move on: the mean of its blows.
- **`quicker`, `most`.** Each tide after the first a little quicker, up to this much.
- **`rise`, `look`.** Seconds to come out of the water and to look at the lights: `RISE.seconds` and `RISE.stare` of `src/zombies/tuning.ts`.
- **`way`, `slip`.** Then metres to the window and up the slip. On the map it is 8.3 and 13, from up to 0.8 further out to 0.66 before it, and the last metre goes slower: worth 0.56 more.
- **`stare`, `glance`, `first`, `again`.** All but the walkers stop and stare when they first see somebody. Later each stops for a look now and then: how long, how soon after the window, and how soon again. They come from `hunt` and `chase` in `src/zombies/sim.ts`, not from `RISE.stare`.
- **`start`, `reach`, `atOnce`, `apart`.** A blow starts this near and lands this near. No more than so many swing at once, and never closer together than `apart`.
- **`stagger`, `push`, `steady`.** A hit that takes this share of the health or pushes harder than this makes it stagger, longer for a harder one, and not again at once. One that crawls does not stagger.
- **`down`.** A hit that pushes harder than this, or a blast that takes this share of its health, throws it on the floor, however little it hurts. It lies, then gets up, and can be thrown down again while it does. The seconds were measured in the browser.

### tools/rules/cannery/guns.ts

- Spread and recoil are not copied and nothing here reads them: the contract wants the fields. Whether a shot hits is up to the skill of the simulated player and the distance, see `shoot` in `tools/rules/player.ts`.
- **`FEEL`.** `push` is how hard a hit pushes: above `DROWNED.push` it makes them stagger however little it hurts. `far` is the share of the damage left at twice the range, `through` after each body. `raise` and `lower` are the seconds to raise the gun and to put it away.
- **`QUICK`.** With Quick Hands a reload is this much faster.
- **`BLAST`.** What goes off where it lands.

### tools/rules/cannery/hands.ts

- **`Play`.** What the player does. Tests and simulated players write here.

### tools/rules/cannery/map.ts

- Four rooms round the middle, seen from above, x to the right and z down. They meet at 0, 0.
- Yaw 0 looks along -z.

### tools/rules/cannery/player.ts

- After Second Wind the player is up again: whole, safe for a moment, and with room around.
- Whoever heals is whole `HEAL.wait` and `HEAL.time` after the last hit, however much was gone.
- Nobody walks through a body. What is left of the step goes along it.

### tools/rules/cannery/weapons.ts

- **`times`.** How many times the damage it came with a gun does after its overhauls.

### tools/rules/cannery/world.ts

- **`via`.** The next door on the way through open doors. It searches breadth first from the goal, so the first door found is on the shortest way.
- **`path`.** The doors on the way and then the goal. Unlike the way on the real map it does not begin with where one stands.

### tools/rules/cannery/zombies.ts

- They climb through a window one at a time. Only the slip has room for more.
- Behind doors that are all shut there is no way: one waits there, and does not strike through a wall.
- It stops to stare, but not in a doorway, and not when somebody is close.
- It goes through a door for good: past its line, so that the next room is where it stands.
- They keep each other at arm's length. A pair a step is enough for that.

### tools/rules/player.ts

- A simulated player that knows what a person in its place could know. It buys by pressing use in front of a thing, so the rules can refuse it like anybody else.
- **`Skill`:**
  - `react`: seconds until it answers to something new, and between two changes of direction.
  - `hit`: chance that a shot at 6 m lands. `far`: metres beyond those 6 at which that has halved. `head`: share of hits that are heads.
  - `click`: trigger pulls a second with a gun that is not automatic.
  - `give`: metres at which it starts to give way. `hear`: metres in which it hears somebody behind it.
  - `lead`: 0 walks straight back, 1 sees a second ahead where there will be room.
  - `bump`: how often a second it bumps into something while it gives way, and stands still for half a second. The rooms here are empty and the real ones are not. Only who is in a hurry bumps into things.
  - `boards`: nails boards in slack water. `keep`: scrip it keeps for rounds before it buys anything else.
  - `wish`: what it saves for, in this order. `overhaul` means the best gun that hangs on a tool board, up to this level.
  - `only`: ways of playing that a person might find and stick to.
- **`next`.** An overhaul that was passed over is still wanted: its board was behind a door, or another gun is the best one by now. Two good guns are enough. Whoever got up from Second Wind has lost the tins and buys them again.
- **`worth`.** What a gun is good for: how much it does in a second with its reloads, and before it is empty. `mine` is the same for a gun it carries, with its overhauls.
- **`known`.** Four numbers for each of the drowned it knows about: where they are from here (x, z), how far, how fast.
- **`threat`.** How bad it is to be at x, z in so many seconds when all of them come towards where the player is now.
- **`steer`.** It looks a step ahead, and who thinks ahead also a second ahead. A goal pulls a little.
- **`target`.** One that is still in the window can wait, but is no further away for that.
- **`step`.** Low on rounds there is no waiting for a quiet moment. Nobody waits for the crane, or for a key to be held, with one of them at arm's length. A press takes no time and is done in passing.
- A way may begin with the player's own place, as on the real map. That point is skipped.
- **`front`.** A door can be opened from both sides. It takes the side that faces the player, or the other one when there is no way to it.

### tools/rules/simulate.ts

- `node tools/rules/simulate.ts [--seeds 200] [--only decent] [--runs] [--write]`
- `--runs` prints what was bought in the first six runs of each player. `--write` puts the table into `tools/rules/README.md`. The same seeds give the same table.
- **`LAST`.** A run is stopped as soon as it comes to this tide.
- **`Run`.** `earned[n]` is all scrip until the start of tide n, the 500 at the start with it. `at[n]` is when tide n started, `hurt[n]` the damage taken in it.
- **`summary`.** A median is NaN when nobody got that far.
- The marks in the README are looked for before the long run and not after it.

### tools/rules/compare.ts

- It puts core's pilot in the real game beside the simulated decent player.
- `npm run build && node tools/pilot.ts --honest --tides 30 --seeds 1,2,3,4 --json real-1.json`
- `node tools/rules/compare.ts real-1.json real-2.json [--write]`
- `--honest` matters: without it the pilot cannot die. `--write` puts the table into `tools/rules/README.md`.
- **`Played`.** Lists are by tide, [1] is the first.
- **`pilotRuns`.** A run that ran out of time says nothing about where it would have ended, so only runs that ended by dying count.
