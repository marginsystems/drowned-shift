# Notes on the interface

What the code of `src/ui/`, `test/ui/` and `tools/ui/` cannot say by itself: reasons, units, traps and measured numbers.

`model.ts` knows what is true, `hud.ts` and `menus.ts` draw it.

## src/ui/card.ts

- The time card has one line per tide, punched when it comes in and when it has gone out. The same card slides in while you play and is your result at the end.
- **`draw`.** With `lost` the last tide was not held. The stamp goes on the first free lines, or over the last ones of a full card.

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
- **Clicks.** The finger that opened a page lifts over it, and the browser calls that a click on whatever has come to lie there. It is not one.
- **`pad`.** Core hears Start and Escape in every screen. The rest of the pad is asked here, once per frame, only in the menus. A button that was already down when the page opened does not count.
- **`progress`.** When everything is here the shaders are still built. Nobody knows how far that is, so there is no number. A word about a failure comes first.

## src/ui/model.ts

- It has no DOM, so that the tests can run it in node.
- Numbers are read from `ctx` on every frame. Events only add what is over in a moment: a mark, an arc, scrip that drifts away, a line of news. So an event that comes twice, late or never cannot leave a wrong number on the screen.
- **The announcement of a tide** has three times: how long it stands, how much longer with something to read, and how long after the last kill it comes.
- **The combo** is shown from `COMBO.from` on, and its end stands for some seconds. When nobody says that it is over, it is so a while after its time.
- **Gains.** Scrip that comes within a short time is one number that grows. With less time a fast gun writes its numbers on top of each other, because they need that long to drift clear.
- **The payout.** The number comes from the payout itself, so a double, a multi or a boosted hit is never guessed from the weapon. One blast is one impression.
- **`fewLeft`.** A quarter of the rounds or fewer, or the last one. Never while the magazine is full, as a gun that holds a single round is with that one.
- **`coneRadius`.** Pixels from the middle of the picture to the edge of a cone with this half angle.
- **`bearing`.** 0 is ahead, positive is to the right, from -PI to PI.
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
- **Fields of `combo`.** `count` is 0 when there is nothing to show. `left` is 1 just after a kill and 0 when the time is up. `kick` is seconds since the last kill.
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

## src/ui/settings.ts

- A change is in force and saved the moment it is made. Volume and quality are handed to the parts that need them. The rest is read where it is used.

## src/ui/store.ts

- A sandboxed page may refuse all of it. Then it lasts as long as the page.
- `load` gives back whatever was kept there. Who asks for it checks it: `words.ts` the last run, `teach.ts` the lessons.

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

### test/ui/style.test.ts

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

## Tools

### tools/ui/browser.ts

- **`Window.fake`.** The pretend game behind the interface. Only on `dev/ui.html`.
- **`openStage`.** A server and a browser. When the browser does not start, the server is closed again.
- **`playInHigh`.** When the page may not keep the setting, the quality is what this computer can do.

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
