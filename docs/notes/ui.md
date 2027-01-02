# Notes on the interface

What the code of `src/ui/`, `test/ui/` and `tools/ui/` cannot say by itself: reasons, units, traps and measured numbers.

`model.ts` knows what is true, `hud.ts` and `menus.ts` draw it. `combo.ts` and `sight.ts` are what the model and the HUD need beside that.

## src/ui/card.ts

- The time card has one line per tide, punched when it comes in and when it has gone out. The same card slides in while you play and is your result at the end.
- **`draw`.** With `lost` the last tide was not held. The stamp goes on the first free lines, or over the last ones of a full card.

## src/ui/combo.ts

- The tag of a combo is shown from `COMBO.from` on, and its end stands for `COMBO.life` seconds. When nobody says that it is over, it is so `COMBO.late` seconds after its time.
- **Fields of `shown`.** `count` is 0 when there is nothing to show. `left` is 1 just after a kill and 0 when the time is up. `kick` is seconds since the last kill. `paid` is what it brought, whichever of the two is told first, its end or the scrip.
- The time of a combo is the time of the game. Its end goes by what the player has seen, so it waits while the camera is away.

## src/ui/dom.ts

- Every writer remembers what it wrote and leaves the DOM alone while that is the same.
- **`svg`.** Only for markup written in this repository, never for anything else.
- **`styler`.** A style property driven by a number. Changes smaller than `step` are not worth a write.

## src/ui/film.ts

- A shot has the picture for itself: two narrow bars, and in the lower one how to leave it. The style says when they show.
- The opening has a title too, as in a film: where one is, and when.
- **`TITLE`.** How far the opening is when the place is named, when the hour is, and when both go, at 0.64. Fading out takes 0.3 s (in the style), so both are away at 0.7 of the 5 s, when the camera is in the hall.
- Keys to walk with end the opening, but not the shot for the last of a tide. Whoever fights taps them all the time.

## src/ui/foreman.ts

- The needle points through the next opening. It never sends somebody through a wall to a nearer shutter in another room. The way is only searched again when the room changes or a door opens.

## src/ui/hud.ts

- The HUD is built once. After that only what has changed is written.
- **`wheels`.** A mechanical counter: wheels of digits behind a window, which roll to the number.
- **The combo** is a brass tag with the number stamped in. The water rises over it, and when it is under, the time is up.
- **The announcement of a tide** is its number in the letters of the title. The water rises through them when it comes in and runs off when it was held. With thumbs on the screen it stands where the help stands.
- **The line of help.** `{R}` in it is a key.
- **The prompt** shakes its head when a press did nothing. When that was because of the price, the purse says so as well.
- **The gun.** A gun without rounds keeps the last numbers while they fold away.

## src/ui/icons.ts

- All drawings were made for this game. They are 24 by 24 and take the colour of the text around them.
- The brass token has a square hole, so that it can hang on a wire.

## src/ui/index.ts

- Nobody learns anything from a shot, so the teacher stands still while the camera is away.

## src/ui/menus.ts

- The water is the interface's own clock. It rises while the game loads, stands halfway up the title in the menu, runs out when the shift starts and closes over everything at the end.
- **Pads.** A frame may be refused the pads, and then asking for them throws.
- **`CREDITS`.** Who made what is not ours. `ASSETS.md` has every file. The first row about motion has to be there, because its licence asks for the names.
- **Links.** The arcade's frame may open no tab. The page around it may, and `OWA.open` says true when it has passed the address on. Without it, or after a no, the link opens itself. It lets go of the focus, so that whoever comes back stands on a button again: the main one in the menu, Back in the credits.
- **Credits.** The address of a model on Sketchfab can be followed to it. The other addresses are plain text.
- The top left corner belongs to the arcade.
- **The warning about flashes** stands from the first picture on, in the same place while the game loads and in the menu (not in a window up to 300 high), because there is lightning behind the menu already. It is not a part of the loading page, whose content a screen reader leaves out.
- **The switch beside it** is the one of the settings again, where those it is for read about the flashes. It is only in the menu, and only where there is room. Tab goes from the menu to the switch.
- **Long lists** fade out at their lower edge, because a phone shows no scroll bar. Keys and pad move the window along with the focus.
- **Focus.** Coming back, the button that led away has the focus again. The arcade's frame may only take the focus once somebody has clicked into it, so until then nothing asks for it, and the pad means the main button.
- **The end.** A number that beats the last run says what it was then. The record to beat is the one from before this run: the rules have the new one by the time the page opens.
- **Held keys.** Whoever dies while they walk or jump still holds the key when the end comes, and the browser repeats it. It was not pressed on this page, so it does nothing. Otherwise the next run would begin before anybody has seen how this one ended.
- **Escape.** On a page inside the pause it goes back to the pause. Core would take it for the end of the pause.
- **Clicks.** The finger that opened a page lifts over it, and the browser calls that a click on whatever has come to lie there. It is not one. `press.ts` decides which one is meant.
- **`pad`.** Core hears Start and Escape in every screen. The rest of the pad is asked here, once per frame, only in the menus. A button that was already down when the page opened does not count.
- **`progress`.** When everything is here the shaders are still built. Nobody knows how far that is, so there is no number. A word about a failure comes first.

## src/ui/model.ts

- It has no DOM, so that the tests can run it in node.
- Numbers are read from `ctx` on every frame. Events only add what is over in a moment: a mark, an arc, scrip that drifts away, a line of news. So an event that comes twice, late or never cannot leave a wrong number on the screen.
- **The announcement of a tide** has three times: how long it stands, how much longer with something to read, and how long after the last kill it comes.
- **Gains.** Scrip that comes within a short time is one number that grows. With less time a fast gun writes its numbers on top of each other, because they need that long to drift clear.
- **The payout.** The number comes from the payout itself, so a double, a multi or a boosted hit is never guessed from the weapon. One blast is one impression.
- **`createModel`.** `past` is what this computer remembers of the last run. `keep` is called with every run that ends, practice aside.
- **Fields of `hud`:**
  - `down`: on the floor, for good or until Second Wind has done its work. There is nothing to aim at and nothing to buy.
  - `weapon`: null when the hands are empty. `bare`: the weapon needs no rounds. `fuel`: it burns fuel, and `mag` is what is in the tank, of a hundred.
  - `level`: 0 low water to 1 high water. It shows what is left of a tide, or how close the next one is.
  - `slack`: seconds until the next tide, null when nobody has said.
  - `special`: what is special about this tide, or in slack water about the next one or about what they have learned for it. Empty when nothing is.
  - `over`: the run is lost, and the simulation goes on for a moment.
  - `away`: the camera is away from the player's eyes, so nothing of this is to be seen, and what there is to read does not run out meanwhile.
  - `slow`: bullet time. What does not matter now steps back. After the end of a run time stays slow too, and that is not bullet time.
  - `refused`: not possible now, and not because of the price.
  - `call` and the fields beside it: a tide has come in or was held, and below it what goes with that.
- **Marks.** One shot can be a hit and a kill. The stronger mark stays, whichever comes first.
- **Headlines.** They stand where a tide is announced, so they wait for that, and for those that wait already. A headline that has only just come when a tide is announced is said again afterwards.
- **Arcs.** The same attacker again renews its arc and does not pile a second one on top.
- **Names of guns** carry the overhauls: Longshoreman +2. They are asked for on every frame, so each name is put together once.
- **Swaps.** A swing can land and the player can swap back to a gun before the next draw. The hit of the previous gun must not come back after a quick swap.
- **The card** is punched from what the rules say is going on and not from the events.
- **Bullet time** begins and ends at two different thresholds, so that nothing flickers between them.
- **A special tide** is told once when it is known and once when it is here, also on a phone, where there is no room for it beside the gauge.
- **`version`.** It goes up when the card or the result has changed, so that the view need not compare rows.
- **`result`.** The numbers of the run that just ended. Without the event tide, kills, headshots and scrip come from the rules, which still have them. Only the model knows where it was, what was left in the pocket and whether a plank was nailed.

## src/ui/press.ts

- It has no DOM, so that the tests can run it in node.
- A click is dropped only when a page opened while a finger or button was still down. Never ask for a `pointerdown` before a click. On an iPhone Safari holds it back when it still remembers an older touch, or when the end of the last press got lost, and sends the click all the same. Until January 2027 the menu wanted that `pointerdown` and stayed dead on a real iPhone. A missing event may cost one click, never the menu.
- Every finger is followed for itself: one that rests on the screen stays remembered while another one taps. The first finger of a touch (`isPrimary`) says that no other finger is down, so what is left of a lost end goes then. That holds only within one kind of pointer: a touch says nothing about a mouse or a pen that is still held.

## src/ui/settings.ts

- A change is in force and saved the moment it is made. Volume and quality are handed to the parts that need them. The rest is read where it is used.

## src/ui/sight.ts

- **`fewLeft`.** A quarter of the rounds or fewer, or the last one. Never while the magazine is full, as a gun that holds a single round is with that one.
- **`coneRadius`.** Pixels from the middle of the picture to the edge of a cone with this half angle.
- **`bearing`.** 0 is ahead, positive is to the right, from -PI to PI.

## src/ui/store.ts

- A sandboxed page may refuse all of it. Then it lasts as long as the page.
- `load` gives back whatever was kept there. Who asks for it checks it: `words.ts` the last run, `teach.ts` the lessons.

## src/ui/style.css

- The interface of a fish cannery in 1961: enamel plates, brass tokens, a tide staff, a mechanical counter, a time card. In the dark it stays quiet. Only what matters now has its full colour. Sizes hang on the font size of `#ui`.
- It only puts the parts in `src/ui/style/` together. Their order matters: of two rules that weigh the same the later one wins, and `small.css` comes last because it takes back what the others say.

## src/ui/style/film.css

- The layer of the HUD, and the two times it steps back.
- **A shot.** The camera is somewhere else, so nothing of the HUD is to be seen. The thumbs still end it.
- **`.where`.** It is gone in the picture in which the shot is over. The bars may take their time, a name over another place may not.
- **Bullet time (`.slow`).** Health, ammunition, the aim and what to do now stay as they are.

## src/ui/style/aim.css

- **`.mark`.** A ticket punch: two halves for a hit, the whole ring for a head, a ring with four spokes for a kill.

## src/ui/style/gauges.css

- **`.staff`.** The tide staff on the left: a painted gauge, and the sea against it.
- **`.tin`.** Health is a tin. What you lose rolls the lid back on its key.
- **`.gun`.** Stencil, and wheels that turn. With `.bare` it needs no rounds: the wheels go down out of the way, and the name comes to where they were.
- In a small window health gives way to the prompt, and the panel under the gauge is wide and low. In a narrow one with a mouse, whatever is said stands above health and gun, not between them.

## src/ui/style/messages.css

- **`.foreman`.** The bell and the key share a space. The pale line catches up after the hit.
- **`.combo`.** Water rises over a brass tag. The number is stamped in and stays dark, over and under water, so that one look is enough.
- **`.news`, `.call`, `.help`.** What has gone is gone for a screen reader too. The box itself stays, or it would not read out what comes next.
- **`.call`.** A tide comes in or was held. The letters stand twice, and the lower half of the second ones is seen through a window that moves the other way. So the water needs no clipping, only transforms.

## src/ui/style/touch.css

- `--t` is a length, and `--x`, `--y` and `--w` are numbers: not every browser can divide a length by a length.
- With thumbs on the glass the numbers go to the top. The first 56 px belong to the arcade's button.
- The prompt stands between the stick and the buttons. A long one breaks.
- Held upright: health at the top, the gun under the pause button, then a find, and under it whatever is said, one thing at a time beside the tide staff. The prompt stands above the buttons.

## src/ui/style/menus.css

- What all pages share: the water, the title, the buttons, the sound. The water stands where the game is.
- **`.shade`.** While the shaders are built the canvas shows loose parts of everything there is. The menu's picture then comes up out of the dark.
- **`.title`.** It goes from where it stands. On the way to the menu it comes up in its new place when the words of the page before are gone.
- **`.page.on`.** Visible at once, or the page could not take the focus.
- **`.menus.still`.** Applied 750 ms after entering `data-page='none'` (cleared synchronously when leaving) to pause offscreen infinite `.waves` and `.under .title` animations and hide `.air`, `.water`, and `.shade`.

## src/ui/style/flashes.css

- The warning stands beside the buttons, and left of the words that rise with the water while the game loads. On a low screen it is in the lower left corner, on a narrow one over the title.
- Its switch stands below the words, and where there is no height for that beside the heading. A finger's 44 px go upwards there.
- On a small screen its lines stand a little closer, or the last one would push the first one onto the buttons or into the corner of the arcade. On the narrowest and the lowest ones the heading alone says that it flashes.

## src/ui/style/start.css

- The menu itself. **`.maker`**, who built it, is in the lower right corner, with the right edge of the sound above it. In a narrow window the longest shift reaches that far, so there it moves up to the buttons: below the last one, or beside it in a window up to 480 high.

## src/ui/style/end.css

- The pause and the end. The end begins with the water and one word. Then it says what happened, then the numbers come one by one, and the stamp is last. The button works from the first picture on.

## src/ui/style/settings.css

- The pages that stand under water: settings, controls and credits.

## src/ui/style/small.css

- While the game loads the water starts above the warning, or the words that rise with it would begin in it.
- Up to 480 px there is no height for a third line below a number, so what it was stands beside it, and on the lowest screens not at all.
- Up to 300 px the buttons leave no room. The whole warning stands while the game loads, and its first line over the title in the menu.
- Upright the title takes the whole width, so the words of the loading stand below it, where the buttons will be.

## src/ui/teach.ts

- Help for the first run: one line at a time, when it is needed, gone once it was done. There is no DOM in here.
- In the words, `{R}` is a key. Each line is written for the device in use.
- **`LAST_FROM`.** From this tide on the last one walks and is waited for, but not on a special tide. See `docs/DESIGN.md`.
- **`once`.** A line that counts as learned once it has been read, done or not. It makes way for what is `urgent`.
- **`brief`.** Its moment is short, so it takes the place of a line that can wait.
- **`ONCE`, `READ`.** How long a line that is said once stands, and after how long it counts as read when something cuts it off.
- **`headline`.** It says something in the middle of the screen, where finds and tins are named too. What it is all about is said there once, in the first quiet second of the first shift.
- **Blades.** With something in the hands that cuts nobody has to be told of a trigger, of sights or of the knife.
- **The order of the lessons** matters: what needs a hand now stands before what can wait.
- **When a line goes.** One that is said once and was read is not said again. Another one comes back later unless it was done.
- **Prompts.** A prompt says what to do here and now. The line waits until it has gone, and one that was done meanwhile is not shown again.

## src/ui/touch.ts

- Two thumbs instead of a mouse. Everything goes into `ctx.input.touch`, and the rest of the game does not know the difference.
- **Turning.** It is measured against the short side of the screen and not the height: the same centimetre of thumb turns as far whichever way the phone is held.
- Two fingers can be on one button. Only the last one lets go of it.
- **`letGo`.** Nothing held means nothing to do: feeding the input would make the device a phone.
- **`capture`.** A pointer made up by a test cannot be captured, and the browser throws.
- The stick comes to the thumb. A second finger on that side only looks.
- Turned upright, the game waits. Whoever goes on upright may.

## src/ui/words.ts

- Everything the interface says about things that other parts own by id.
- **`HABITS`.** Told in the slack water before it first shows.
- **`Tale.spare`, `Tale.planks`.** Scrip that was not spent, and planks that were paid for.
- **`lastTime`.** What a number was the time before, but only where this one is more. Whoever did worse is not told so.
- **`tell`.** How far it went, how it ended, how that compares, and one thing to do better. Every sentence may be empty but the first. Further than last time is good news of its own while the best is still ahead.
- **`money`.** 1240 is 1,240. Not `toLocaleString`, because the numbers must look the same everywhere.
- **`length`.** 14:05 or 1:02:09.
- **`clock`.** What the time clock on the wall prints. The night shift starts at 22:00, and a minute is a minute.

## Tests

### test/ui/fake.ts

- A pretend game: plain numbers, no DOM and no scene.

### test/ui/game.ts

- The pretend game of `fake.ts` with the model on top of it, and short words for what happens in a shift.

### test/ui/model.test.ts

- **`said`, `news`.** The announcement that stands now, and the headline that does.
- Enough scrip and still no: that is not about the price, and must not look like it is possible.
- A find that is taken in the pause before an announcement or while it stands waits: there are never two in one place. A headline that has just come is said again, one that was read is not. One that comes while others wait takes its turn.
- A shot that begins while something stands does not use it up.
- After the end of a run time stays slow, and that is no bullet time.
- The countdown of slack water goes by the time of the game, so it stands still in the pause. An announcement goes by the time of the frames, so bullet time does not slow it.
- **"any order"** lets everything happen that can happen to the HUD, in an order that comes from `createDice` with a fixed seed.

### test/ui/sight.test.ts

- Half of a view of 90 degrees is 45 degrees and half of the height, so a cone of 45 degrees touches the edge.
- 29.347 is tan(0.05) / tan(37.5°) * 450, which is 0.050042 / 0.767327 * 450. Aiming narrows the view, so the same cone is wider in the picture.
- Yaw 0 looks along -Z, and a positive yaw turns left.

### test/ui/style.test.ts

- It reads every part in `src/ui/style/`, and it sees that `style.css` puts each of them in.
- It knows what a stylesheet may not ask of a browser that is a year old. A length divided by a length is a number only in new browsers. In the others the whole rule falls away.

### test/ui/teach.test.ts

- A line whose kill came before anybody could read it is said the next time.
- A kill without aiming and then slack water: the line about aiming would fill all of it.
- The jump back to the start is not a walk, and not a run either.

### test/ui/window.test.ts

- It looks at the shop window: what the arcade reads about the game, and whether the links in the README lead somewhere. The arcade takes no more than 160 letters of summary and 400 of controls.
- The size of a JPEG stands in its first frame header.
- CC BY asks for the names where the work is used, and a player of the arcade never sees `ASSETS.md`.
- Who built the game stands in the menu itself. The page "Credits" is one that hardly anybody opens.

### test/ui/words.test.ts

- Less far than the last time, or just as far, goes without a word. A new best says enough.
- 65.9 s and 65.1 s are both 1:05, so there is nothing to say about them.
- What this computer kept may be anything.

## Tools

### tools/ui/browser.ts

- **`Window.fake`.** The pretend game behind the interface. Only on `dev/ui.html`.
- **`openStage`.** A server and a browser. When the browser does not start, the server is closed again.
- **`playInHigh`.** When the page may not keep the setting, the quality is what this computer can do.

### tools/ui/check.ts

- `node tools/ui/check.ts [step ...]` runs all steps, or only those named. It looks at the interface in a real browser with a pretend game behind it: what stands in the DOM, the keys, and that playing builds nothing. A step is a function in `tools/ui/check/`, and its name is the word for the command line.
- **`alone`.** `pad` and `real` play the real game. It draws with the processor here and leaves all other pages two frames a second, so that a short fade is not over after seconds. They come last, one after the other.

### tools/ui/check/bench.ts

- What every step gets: the browser, the list `bad` of what is wrong, and ways to open a screen and to compare.
- **`Pad`.** A gamepad that the checks can press.
- **`soon`.** Like `same`, for what comes with a transition: a busy machine is given time.

### tools/ui/check/end.ts

- The same end after a worse run: every number that is better says what it was, and the page is never longer than that.
- First the water and the one word, then what happened, then the numbers and the hint. The button has the focus from the start.
- Nothing on the page leaves the screen or lies on something else. Only upright, or in a window under 340 high, does the card go on below.
- The title goes from where it stands. It is not put in the place that it has in the menu.
- Whoever dies holds a key, and the browser repeats it. None of them does anything here before it is pressed again.

### tools/ui/check/film.ts

- A shot has the picture for itself, and afterwards everything is back at once. How long it takes to come back is read from the style, because the clock of a busy machine says nothing about it.
- The opening says where one is and when, and no other shot does. It lies in the picture: inside the edges, between the bars.
- Every fade is brought to its end before the look. At its start a line that should not come is not there either.
- Bullet time: only what does not matter now steps back, and the card of the end never does.

### tools/ui/check/game.ts

- **`pad`.** The game itself with nothing but a gamepad: into the settings, one of them changed, back, a walk, the pause and on. What is held when the menu first looks at the gamepad is no press, so the first press waits for that look. Later nothing has the focus, as in a frame that nobody has clicked into, and A still goes on.
- **`real`.** The game itself, not the pretend one: a phone starts it, walks, pauses, goes on and is turned.

### tools/ui/check/hud.ts

- A minute of play with everything going on: no element may be added or taken away. Only a line of help is made, once, when it is another one, so those are counted apart from the rest.
- When a run starts again, what was said is gone, also for a screen reader, and the places for it are still there.

### tools/ui/check/loading.ts

- **`warm`.** Everything has come and the shaders are built. Nobody knows how far that is, so there is no number, only what is going on.
- **`flashes`.** The warning about flashing lights stands while the game loads and in the menu, in one place, whole, and over nothing else. Only in a window up to 300 high the menu has no room for all of it, and shows its first line.
- The arcade has a button of its own in the top left corner of the game's page.
- How far it is never stands on the title, and behind it nothing shows of what the canvas draws while the shaders are built.
- What a screen reader gets is looked at too, because `innerText` leaves out what is not shown.

### tools/ui/check/menu.ts

- **`keys`.** Each page of its own stands under water, without the title over it, and gives the focus back.
- **`maker`.** Who built the game stands in the menu: inside the window and on nothing else. Where the buttons leave no room for it, it is not there at all. A link starts nothing. In the arcade its script opens it, anywhere else the browser does. Back in the game the main button has the focus, and the keys walk through the buttons only.
- The line fades with its page, and a busy machine draws the frames of that late.

### tools/ui/check/overlaps.ts

- Which boxes of a page lie on each other by more than a pixel. The page only hands over where its parts stand, because a function that runs in the browser cannot use one from here.

### tools/ui/check/pale.ts

- In front of a wall as bright as the door of the freezer: what matters stands out from what is right beside it, measured in the picture.
- First a tide that comes in, then one that was held, and the headline that has waited for it. On a busy machine 2 s may not be enough for the water in the headline, so that and the title are brought to their end.
- Where the water stands in the letters one ink meets the other. That line says nothing about the wall.
- The measure is a mean, and the bright edges of the letters are in it. So the prompt says 5.6, though the ground behind it has a contrast of 14, and without that ground it says 4.2. The limit of 5 lies between the two.

### tools/ui/check/room.ts

- Everything at once with the longest prompt, then a line of help in its place: nothing may lie on something else, on any phone.
- The widest number, with a find and the panel of a special tide beside it. The line about the last one, and then the longest there is, with everything else that stands there while a tide is on.
- One bar at a time, and what somebody buys hangs in the middle of the picture.

### tools/ui/check/still.ts

- Somebody who asked their computer for less motion gets water that stands still. The answer to a press for nothing is a shake, and here only a colour.

### tools/ui/check/thumbs.ts

- Walk, look and shoot at the same time: three fingers.
- A second finger on the trigger, and the first one leaves: still shooting. These fingers are made up, because the browser's own lift together.
- The pause lets go of everything, though the fingers are still there.

### tools/ui/cover.ts

- `node tools/ui/cover.ts [folder] [seed] [tide] [weapon] [how many] [packing or slipway]`
- It makes pictures for `cover.jpg` out of the real game: a pilot stands its ground, and every good moment of the fight is kept. The same words give the same pictures. Choose one by eye and copy it to `cover.jpg`.
- The first tides are not worth a picture, because whoever comes in goes down again at once.
- On the slipway it pays for the shutter like everybody else, and then stands over the slip with the sea in front. The sea has to be in the picture, so it holds its fire until three are in front. Whoever gets too close is shot at once.
- A blow, or a body that bursts close by, leaves drops on the lens for a while. They belong to the game, but in a picture that stands still they look like a mistake.
- It aims at the chest. The arcade writes over the lower half, so the heads have to be above the middle.
- **`moment`.** It plays until a shot hits while several are close in front. It answers how full the picture is, or 0 when the time is over.

### tools/ui/pictures.ts

- `node tools/ui/pictures.ts [folder] [seed] [tide]`
- It makes the pictures of the README out of the real game: a tool board, and the time card after a night that the pilot played.
- **`take`.** What fades in needs a few frames, so each picture is taken three times and the last one stays.

### tools/ui/real.ts

- `node tools/ui/real.ts [folder] [seconds of play]` makes pictures of the interface over the real game.

### tools/ui/shots.ts

- `node tools/ui/shots.ts [folder] [screen...]` makes pictures of every screen of the interface with a pretend game behind it.

### tools/ui/truth.ts

- `node tools/ui/truth.ts [tides] [seeds] [seconds it may take]`
- The pilot plays the real game, and what the HUD writes of scrip, health, tide, drowned left, gun, spare rounds, prompt, tins, finds and special tide is compared with what the game says, twice a second. Then the run ends, the time card has to add up, and a second run has to start clean.
