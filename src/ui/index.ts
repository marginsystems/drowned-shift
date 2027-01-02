import type { Ctx, Screen, Ui } from '../contract.ts'
import { toggler } from './dom.ts'
import { createFilm } from './film.ts'
import { createHud } from './hud.ts'
import { createMenus } from './menus.ts'
import { createModel } from './model.ts'
import { load, save } from './store.ts'
import { createTeacher, readLearned } from './teach.ts'
import { createTouch } from './touch.ts'
import { readPast } from './words.ts'
import './style.css'

export function createUi(ctx: Ctx): Ui {
  const none = () => {},
    host = document.querySelector<HTMLElement>('#ui')!
  const on: Ui['on'] = { play: none, resume: none, restart: none, quit: none }
  const model = createModel(ctx, readPast(load('last')), run => save('last', run)),
    learned = readLearned(load('learned'))
  const teacher = createTeacher(ctx, learned, () => save('learned', [...learned]), model.news)
  let screen: Screen = 'loading'
  const ui: Ui = {
    on,
    async init() {},
    reset() {
      model.clear()
      teacher.clear()
    },
    step() {},
    frame(dt) {
      if (screen === 'play') {
        model.update(dt)
        away(model.hud.away)
        slow(model.hud.slow)
        film.frame()
        if (!model.hud.away) teacher.update(dt)
        hud.draw(dt)
        touch.frame()
      }
      menus.frame(dt)
    },
    setProgress(done, label) {
      menus.progress(done, label)
    },
    show(next) {
      if (next !== 'play') touch.letGo()
      screen = next
      host.dataset.screen = next
      menus.show(next)
    },
    dispose() {
      menus.dispose()
    },
  }
  const away = toggler(host, 'away'),
    slow = toggler(host, 'slow'),
    film = createFilm(ctx)
  const hud = createHud(ctx, model, teacher),
    menus = createMenus(ctx, model, ui, () => teacher.forget()),
    touch = createTouch(ctx, () => screen === 'play')
  host.dataset.screen = 'loading'
  host.append(touch.root, hud.root, film.root, menus.root)
  return ui
}
