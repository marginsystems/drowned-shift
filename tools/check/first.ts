import assert from 'node:assert/strict'
import type { Bot } from '../../src/core/input.ts'
import { guard, watch } from '../browser.ts'
import { at, type Game } from './game.ts'

type Link = (this: WebGL2RenderingContext, program: WebGLProgram) => void
declare global {
  interface Window {
    __built: number
  }
}

export async function first({ browser, url, bad, ok }: Game): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 256, height: 160 } })
  watch(page, bad)
  await guard(page, bad)
  await page.addInitScript(() => {
    localStorage.setItem('drowned-shift', JSON.stringify({ quality: 'high' }))
    const G = WebGL2RenderingContext.prototype as { linkProgram: Link },
      link = G.linkProgram
    window.__built = 0
    G.linkProgram = function (p) {
      window.__built++
      link.call(this, p)
    }
  })
  await page.goto(url + '?check')
  await at(page, 'menu')
  await page.waitForFunction(() => __shift.ctx.scene.getObjectByName('drowned-close'), null, {
    timeout: 240000,
    polling: 200,
  })
  await page.waitForLoadState('networkidle')
  await page.evaluate(async () => {
    const have = () => `${window.__built} ${__shift.ctx.renderer.info.memory.textures}`
    for (let was = '', same = 0; same < 4;) {
      await new Promise(r => setTimeout(r, 500))
      const is = have()
      same = is === was ? same + 1 : 0
      was = is
    }
  })
  const r = await page.evaluate(() => {
    const s = __shift,
      c = s.ctx,
      made = c.renderer.info.memory,
      late: string[] = [],
      eye = () => c.player.eye(c.player.position.clone())
    s.hold()
    const bot: Bot = (s.input.bot = { move: { x: 0, y: 0 }, held: new Set(), tap: new Set(), yaw: 0, pitch: 0 })
    let built = window.__built,
      pictures = made.textures
    const before = built
    const does = (what: string, fn: () => void, frames: number) => {
      fn()
      for (let i = 0; i < frames; i++) {
        s.run(1 / 20)
        s.draw()
      }
      if (window.__built > built || made.textures > pictures)
        late.push(`${what}: ${window.__built - built} shaders and ${made.textures - pictures} pictures`)
      built = window.__built
      pictures = made.textures
    }
    does(
      'a run begins',
      () => {
        s.start(5)
        s.run(1)
        c.rules.step = () => {}
      },
      1,
    )
    does(
      'the doors open',
      () => {
        for (const d of c.world.doors) c.world.setDoor(d.id, true)
      },
      3,
    )
    for (const id of Object.keys(c.weapons.stats)) {
      does(id, () => c.weapons.give(id), 2)
      s.run(1)
      c.zombies.spawn(c.world.windows[0], { health: 1, gait: 'run', damage: 0 })
      does(
        id + ' fires',
        () => {
          bot.held.add('fire')
          bot.tap.add('fire')
        },
        3,
      )
      bot.held.clear()
    }
    does('a blast', () => c.bus.emit('blast', { at: eye(), radius: 3, weapon: 'pump' }), 2)
    does(
      'the tide',
      () => {
        c.world.setTide(1)
        s.run(6)
      },
      2,
    )
    does('a hit', () => c.player.hurt(20, eye().add({ x: 1, y: 0, z: 0 })), 3)
    does(
      'the end',
      () => {
        for (let i = 0; i < 12; i++) c.player.hurt(60, eye().add({ x: 1, y: 0, z: 0 }))
      },
      4,
    )
    return { before, late }
  })
  assert.deepEqual(r.late, [], 'made for the first time in the middle of play')
  assert.ok(r.before > 40)
  await ok(`has everything ready before a run: ${r.before} shaders, and none later`)
  await page.close()
}
