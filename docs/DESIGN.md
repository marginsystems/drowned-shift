# Drowned Shift: design

You work the night shift alone in a fish cannery on a tidal island. In 1961 a storm tide took the whole shift. Tonight the tide is coming in again, and they are coming in with it to clock on.

First person, round based, one player. Hold the cannery as long as you can.

## Our own game

The genre is old: waves of the dead, boarded windows, points, doors, a random weapon. Use the genre, never somebody's version of it. No name, map, character, logo, sound, font, weapon name, perk name, machine, interface layout, announcer line or music cue from Call of Duty or any other game, not even as a joke, a comment, a file name or a commit message. No real gun brands. If something reminds you of a particular game, change it.

**Guns and hands may start from ready-made models** under CC0, or under CC BY with credit. We rework them until they belong here: our own names, our own emblems, the wear of the cannery. No maker's mark, model number or proof mark of a real gun stays on one. Each gets its row in [ASSETS.md](../ASSETS.md), with source, licence and what we changed, and whoever made one that is under CC BY is named in the credits of the game too ([src/ui/menus.ts](../src/ui/menus.ts)).

| The genre has | Drowned Shift has |
| --- | --- |
| Rounds | **Tides.** The water outside rises, the lamps dip, the harbour horn sounds. Between tides is **slack water**. |
| Points | **Scrip**, the company's own money, on brass tokens |
| Barricades | Windows boarded with crate planks. The drowned pull them off one at a time, you nail them back |
| Buyable doors | Shutters, a freezer door, a net gate |
| Wall weapons | Hung on the tool boards where the workers signed them out, with a chalk outline |
| Random weapon | **The salvage crane** hauls a crate out of the sea and opens it. Sometimes there is only something drowned in it, and the crane moves |
| Perks | **Odd tins** from the staff canteen lockers, opened with a key and eaten |
| Power-ups | Things the dead still carry: small, glowing, on a time limit |

## Numbers to start from

The owner of each part may tune these after playing. Keep them in one table per part.

- Player: 100 health, back to full 4 s after the last hit. A hit takes 34 at first. Walk 4.2 m/s, sprint 6.4 m/s for 4 s.
- Tide *n* has `min(6 + 4n + floor(n² / 6), 90)` drowned, at most 24 up at once.
- Health `90 + 55(n - 1)` to tide 9, then 9% more each tide. Slack water is 7 s after the first tide and a second more after each, up to 12.
- Ordinary drowned walk on tides 1 and 2. Runners join from 3, most run from 6 and sprinters join from 9. Losing one leg is enough. A survivor falls and crawls after you, even with both legs gone.
- The Foreman takes one regular place each tide. He alone runs on the first two tides. A bell announces him. Mist gathers for 0.86 seconds before he charges. A hit breaks his rush. He has double health up to 280 extra points.
- Kill the Foreman to earn a key. Dead Calm earns none. Follow the needle or choose any other locked door. Opening one with a key costs no scrip, replenishes both slots and gives one unmodified gun its first overhaul, favouring the one in hand. A second key or one earned after all doors are open pays out as ammo instead.
- From 3 on the very last one of a tide sets out behind the others and always walks, so that it can be left alive for a breath. It stays for five minutes as long as it keeps moving. On 4 and 5 the second half comes in one go. Special tides have neither.
- From 10 on they learn, one thing at a time: planks go two at a time (10), each lot comes in at two ends (11), one in eight crawls in (13), slack water is 7 s (15). A tide later when a special tide is in the way.
- Special tides, the first on 5 to 7 and then every four to six: in fog they come without bursts and from all around, half as many run and none sprint. A spring tide has 60% of them, with less health, none walks, in packs that each come from one side.
- Scrip: 10 a hit, 50 more for a kill, 40 more for the head, 70 more for a kill with the knife and 30 more for one with a blade off the wall, 10 a board (at most 60 a tide). Start with 500.
- Combo: each kill within 3 s of the one before, a tenth of a second less with each, never under 1.5 s. Being hurt ends it. It pays 10 for each kill from the third on. A moment of slow motion at 5, 10 and every ten after that, for three down within 0.4 s, for a kill within 2 m with 35 health or less, and for the last of a tide. One in 12 s at most.
- Doors 750 to 1500. Wall weapons 300 to 2200, ammo at half. The Dock Cleaver and Kelpcutter need none, a tank for the Keelhauler is 700. Salvage crane 900. Tins 1500 to 3000.
- Tins: **Ironbelly** (health 200), **Quick Hands** (reload and boarding 45% faster), **Sea Legs** (longer, faster sprint), **Second Wind** (get up once where you fall, then it is used up).
- Found on the dead: **Full Crate** (all ammo), **Dead Calm** (every one of them drops), **Double Scrip** (30 s), **Fresh Boards** (every window nailed up). About two a tide, evenly spread, and more in the long ones: four from tide 12 on. Whoever has shot two guns empty that nobody sells rounds for gets a Full Crate from the next one down, one a tide.

## Feel

The bar is [Spider Simulator](https://github.com/marginsystems/spider-simulator): real light, one calm camera, nothing that jitters, every action answered at once, and sounds made in the browser.

**Gunplay punches.** The shot answers on the frame of the click. The muzzle lights the walls, the gun kicks and recovers, a case tumbles and the report echoes around the room. The Tallyman pauses for 14 ms on contact and 56 ms on a kill. A Foreman kill gets an 85 ms beat with cinematic effects on and fewer flashes off. One stamp shows the payout and the length of the chain. The drowned react to where they are hit. A shoulder turns, a knee gives, a head goes.

**The dead are frightening.** Mostly because of what you cannot see. Dark, wet, backlit in the windows, water running off them. Heard before they are seen: a wet breath behind you is louder than one in front. They are uneven, with a drag, a twitch, a head at the wrong angle, a stare. Fast ones do not start fast: they stop, look, then run. Hands come through between the boards first. No jump scare without a cause in the world.

**Readable.** You always know what hit you and from where, what you can afford, how many boards are left. Nobody dies to something they could not have seen or heard.

## Moments

Now and then the game slows down for something the player did: bullet time, a frozen frame, a short shot from outside. It is a reward, so it stays rare, and it never takes a fight out of the player's hands.

| Moment | When | What one sees |
| --- | --- | --- |
| `combo` | many down in a row | bullet time |
| `multi` | several down at almost the same time | bullet time |
| `close` | a kill at arm's length with little health left | bullet time |
| `last` | the last of a tide goes down | a shot that shows it fall, when it is safe |
| opening | a run starts from the menu, but not one that was started again within a minute | over the storm and into the cannery, ending in the player's eyes |

Rules says when, with the events `combo` and `moment`. What the picture does belongs to fx: `timeScale`, `hitStop` and `shot`. What they promise:

- In bullet time the player keeps full control, and looking around stays as smooth as always.
- In bullet time the picture looks at the one that matters: they and the sights stay sharp, the rest loses some focus, light and colour, but never so much that somebody who comes from the side is missed.
- The camera leaves the player's eyes only when nobody is up and nobody comes for some seconds, or in the opening. 2.5 s at most, the opening 5 s. Any key, any button and any tap ends it at once. Only the keys to walk with do not end the shot of the last: whoever fights taps them all the time, and would never see it. It never goes through a wall: with no free way it stays in the eyes.
- One moment in 12 s of real time at most.
- A moment changes how fast steps are taken, and nothing in them. The same run gives the same result with moments and without. One thing is added in a shot: while the camera is away nothing that is pressed, held or turned counts, so nobody walks blind and the press that ends it costs no round.
- The opening is before the run and not in it: the sea and the rain move, and the first step comes when it is over. So nobody loses time before the first tide.
- The limit for flashes, three in a second, holds here too.
- The player has no body, so a shot never looks at where the player stands.
- `settings.cinematic` turns slow motion and shots off. The short hit stop stays. It starts off where the browser asks for reduced motion.

## Tone

One curve and one grade for everything that is drawn ([src/fx/tone.ts](../src/fx/tone.ts)). A part does not bring its own: it hands over light in the room, linear, and leaves the rest to this.

- **What it should feel like.** Brass lamps against a cold sea, in a room that has been wet for years. Muted, but not grey: one sees at a glance what is copper, what is blood and what is moonlight.
- **Our own curve**, a straight line in stops with a soft bend at both ends and a true black at the bottom. We held it against AgX and ACES on the same five pictures: the packing hall, the cold store, outside at night, a gun close up and a drowned one close up. ACES makes the best poster and the worst game: beside a drowned one, a quarter of the picture is black. AgX is kinder, but its shadows close early, it takes the colour out of the sea and the cold store and turns lamplight green. Ours has a steeper middle than AgX and still leaves less of the picture black: 5 % beside a drowned one, where AgX has 8 and ACES 24.
- **The grade: warm lamps against a cold night.** The blue of the sea, the moon and the cold store comes out. Wood, brick and mustard are held back, so that a room is not one brown. Blood and rust keep their red. The yellow green of the lamps turns to brass, and a trace of the sea lies in every shadow. What is strong already gains less.
- **Black is for what nobody has to see.** A face, a hand or a body against a dark wall stays readable. If a corner is too dark to play in, it needs light, not another curve.
- **The hurt eye and bullet time come first, the tone last.** Both take colour out of the light, and the tone then treats what is left like any other light. So bullet time stays pale.
- **Red is for blood, danger and the one lamp of a room that says so.** So keep it out of large surfaces.

## Coloured lamps

One strong colour in every room, against a cold night. The surfaces stay muted, the colour comes from the lamps, and it falls on everything alike: a wall, a gun, a glove, a face.

| Room | Its lamp |
| --- | --- |
| Packing floor | warm work lamps low over the tables, and a red lamp over the dock shutter that turns once in four seconds while a tide runs, and is dim and still at slack water |
| Cold store | blue-green tubes, and one amber bulb at the freezer door |
| Boiler house | the fire behind the two doors |
| Slipway | the red and the green light of the harbour, that swing a little, and the beam of the lighthouse every twelve seconds |

- What they do to the building is in the bake, with all that the walls throw back. Those that turn, swing or pass by are a set of their own there, and [src/world/signals.ts](../src/world/signals.ts) says where they point. Place, colour and strength stand in `LAMPS` and `SIGNALS` of [src/world/layout.ts](../src/world/layout.ts). A change there needs a new bake.
- What moves gets them live ([src/world/glow.ts](../src/world/glow.ts)), and so does the air. What stands between a lamp and a point keeps its light away, and that is worked out once from the building, and again when a door has opened. The drowned and the gun throw no shadow in this light. The list is [src/world/glows.ts](../src/world/glows.ts), 8 at most. It takes place, colour and strength from the layout and adds how far each reaches.
- The damp air takes their colour ([src/fx/haze.ts](../src/fx/haze.ts)): one sees the beam, and still the room behind it.
- They are light and nothing else. No rule reads them.
- With fewer flashes on the red lamp stands still, the lighthouse stays away, and all of them are weaker and paler (`CALM` in the list and in `signals.ts`): a gun that jumps in a strong red light is a red flash with every shot. The lanterns still swing in the wind, slowly.

## Traces

What happened a moment ago can still be seen.

- **On gun, gloves and sleeves** ([src/fx/soil.ts](../src/fx/soil.ts)): fine drops of blood after a kill close by, more after a torn body or the knife. They are dark and shine, and are dry and dull after about 20 seconds. On the slipway rain makes everything wet, and washes the blood off slowly.
- **On the eye** ([src/fx/spatter.ts](../src/fx/spatter.ts)): a blow leaves blood on the side it came from, as drops with a thickness: dark in the middle, red at the rim, with a light on them. They hang, let go and leave a thin trail. There is no red veil over the picture. The middle, where one aims, stays free.
- **On floors and walls**: stains stay for the whole tide.
- With gore off all of it is water.

## A shot gets an answer

- **A wall** gives dust in its own colour, that first shoots out and then hangs and drifts, stones or splinters with a weight that bounce and stay for 12 to 20 seconds, and a hole with a pale rim. Metal gives sparks and flakes, and no dust.
- **A body** gives blood back towards the one who shoots and more of it out behind, along the shot, and the part that was hit jerks ([src/zombies/sim/flinch.ts](../src/zombies/sim/flinch.ts)). With gore off it is water.
- Dust, smoke and blood take the light of the coloured lamps, of the muzzle and of an explosion, by how far away they are. The baked light they take is one average for each kind of room.
- A fast gun held on one place does not fill the air: the more dust hangs there, the less each shot adds. Its jet stays.

## Where things meet

Feet, crates, machines and fingers sit on what they touch: the last few centimetres before the contact are darker ([src/fx/contact.ts](../src/fx/contact.ts)). It is worked out from the depth of the picture, for everything at once, so no part has to do anything for it, and no part paints such a shadow itself.

- It is short, 60 cm in the room and 4.5 cm on the gun. The large shadows come from the bake and the lamps.
- Direct light hardly minds it. It takes from the light that comes from all around, or a lit floor would look dirty.
- Gun and room do not see each other. The gun never throws a dark rim on the wall behind it.
- Nothing in it changes from picture to picture, so it never crawls.

## The map

The cannery, about 45 by 35 m, two floors in one place. Four zones and one way round, so that a player can lead them in a circle.

1. **Packing floor** (start): long steel tables, a stopped conveyor, three windows on the sea side. Sidearm. Two cheap wall weapons.
2. **Cold store**: rows of hanging fish, frost, breath that shows, one cold blue-green lamp and an amber bulb at the door. Two windows.
3. **Boiler house**: orange light, pipes, a gantry above. Two windows. The way round goes over the gantry.
4. **Slipway**: a covered dock open to the sea at one end, the salvage crane, the storm, a red and a green harbour light. Three windows and the slip itself, where they walk up out of the water.

## Performance

60 frames a second at 1440 × 900 on a laptop with integrated graphics on low, and on any gaming card on high. 24 drowned on screen. Target 60 MB for the base game on a computer plus the Dock Cleaver allowance below, first playable frame within 15 s on a 50 Mbit line.

## Size

The base game has a 60 MB target. The Dock Cleaver has a separate 12.1 MB on top, for the SimReady model with lossless 2048² maps, its licence and attribution. A build that goes over a share fails. The copies for phones are on top as well: nobody loads both a file and its copy. The recorded motion is not in the repository, so only the build that is played online has it. So that no part eats up the room of another, each has its own share: the most its files may take in `dist/` as the build leaves them there, in MB of a million bytes. `npm run build` prints what each takes now, next to these numbers. Who needs more asks for it first, and says who gives it up.

| Part | At most |
| --- | --- |
| World | 24.9 |
| Eight guns | 13.7 |
| Zombies | 9.7 |
| Stations | 2.1 |
| Code and interface | 2.9 |
| Hands | 3 |
| Sound recordings | 1 |
| Knife and the rest of the weapons | 2.6 |
| Recorded motion | 0.5 |
| Dock Cleaver | 12.1 |
| Copies for phones | 15.5 |
| Together | 88 |
