// The interface: what is on the screen besides the world. model.ts knows what is true, hud.ts and menus.ts draw it.
import type { Ctx, Screen, Ui } from '../contract.ts'
import { createHud } from './hud.ts'
import { createMenus } from './menus.ts'
import { createModel } from './model.ts'
import './style.css'

export function createUi(ctx: Ctx): Ui {
  const none = () => {}, host = document.querySelector<HTMLElement>('#ui')!
  const on: Ui['on'] = { play: none, resume: none, restart: none, quit: none }
  const model = createModel(ctx)
  let screen: Screen = 'loading'
  const ui: Ui = {
    on,
    async init() {},
    reset() { model.clear() },
    step() {},
    frame(dt) {
      if (screen === 'play') { model.update(dt); hud.draw(dt) }
      menus.frame(dt)
    },
    setProgress(done, label) { menus.progress(done, label) },
    show(next) { screen = next; host.dataset.screen = next; menus.show(next) },
  }
  const hud = createHud(ctx, model), menus = createMenus(ctx, model, ui)
  host.dataset.screen = 'loading'
  host.append(hud.root, menus.root)
  return ui
}
