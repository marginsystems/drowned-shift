import assert from 'node:assert/strict'
import type { Page } from 'playwright-core'
import type { Bot } from '../../src/core/input.ts'
import type { CoreFx } from '../../src/fx/index.ts'
import { watch } from '../browser.ts'
import { at, type Game } from './game.ts'

declare global {
  interface Window {
    built: Set<number>
    lampsGoOn(): void
  }
}

async function meter(page: Page, seconds = 1, turn = 0): Promise<number> {
  const stops = await page.evaluate(
    ([seconds, turn]) => {
      const s = __shift,
        half = new Uint16Array(4)
      s.hold()
      s.ctx.player.yaw += turn
      for (let i = 0; i < seconds; i++) s.draw(1)
      s.ctx.renderer.readRenderTargetPixels((s.ctx.fx as CoreFx).seen(), 0, 0, 1, 1, half)
      s.ctx.player.yaw -= turn
      s.hold(false)
      const e = (half[0] >> 10) & 31,
        f = (half[0] & 1023) / 1024
      return (half[0] & 32768 ? -1 : 1) * (e === 31 ? NaN : e ? 2 ** (e - 15) * (1 + f) : 2 ** -14 * f)
    },
    [seconds, turn] as const,
  )
  assert.ok(stops > -11.5 && stops < 1 && stops !== 0, `the light meter reads ${stops} stops`)
  return stops
}

interface Lead {
  kind: string | undefined
  from: number
  took: number
  longest: number
}

export async function screens({ browser, url, bad, shots, ok }: Game): Promise<void> {
  const [width, height] = shots ? [1440, 900] : [480, 270],
    page = await browser.newPage({ viewport: { width, height } })
  const phoneAssets: string[] = []
  page.on('request', r => {
    if (/\/phone\//.test(r.url())) phoneAssets.push(r.url())
  })
  watch(page, bad)
  await page.goto(url + '?check&seed=7')
  const warned = () =>
    page.evaluate(() => [
      document.body.dataset.screen,
      document.querySelector('.flashes')?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        /flashing lights/.test(document.querySelector<HTMLElement>('.flashes')!.innerText),
    ])
  await page.waitForSelector('.flashes')
  assert.deepEqual(await warned(), ['loading', true])
  await at(page, 'menu')
  await ok('loads and reaches the menu', page)
  assert.deepEqual(await warned(), ['menu', true])
  await ok('warns of flashing lights while it loads and in the menu')
  assert.deepEqual(phoneAssets, [], 'desktop must not request phone-only textures')
  await page.evaluate(() => {
    window.built = new Set(__shift.ctx.renderer.info.programs!.map(p => p.id))
  })

  const lead = await page.evaluate(
    () =>
      new Promise<Lead>(done => {
        const { ctx } = __shift,
          began = performance.now()
        let last = began,
          longest = 0
        ctx.ui.on.play()
        const kind = ctx.fx.shot?.kind,
          from = ctx.now
        const tick = () => {
          const now = performance.now()
          longest = Math.max(longest, now - last)
          last = now
          if (ctx.now < 0) requestAnimationFrame(tick)
          else done({ kind, from, took: now - began, longest })
        }
        requestAnimationFrame(tick)
      }),
  )
  assert.deepEqual([lead.kind, lead.from], ['opening', -5], 'a run from the menu begins with the opening shot')
  assert.ok(
    lead.took < 5500 + 2 * lead.longest,
    `the opening took ${Math.round(lead.took)} ms, and its longest picture ${Math.round(lead.longest)} ms`,
  )
  await at(page, 'play')
  assert.deepEqual(await warned(), ['play', false])
  await page.waitForFunction(() => __shift.ctx.now > 0.5, null, { timeout: 120000 })
  assert.equal(await page.evaluate(() => __shift.ctx.fx.shot), null)
  await meter(page)
  await ok('starts a run, and time goes on', page)

  assert.deepEqual(
    await page.evaluate(() => {
      const { scene, world } = __shift.ctx,
        all: string[] = []
      scene.traverseVisible(o => all.push(o.name))
      return world.doors.map(d => all.filter(n => n === 'door:' + d.id).length)
    }),
    [1, 1, 1, 1],
  )
  await ok('has one door in each doorway')

  await page.keyboard.down('KeyW')
  await page.waitForFunction(() => __shift.input.move.y === 1, null, { timeout: 5000 })
  await page.keyboard.up('KeyW')
  assert.equal(await page.evaluate(() => __shift.input.move.y), 0)
  await ok('keys reach the game')

  const { late, silent } = await page.evaluate(() => {
    const s = __shift,
      { weapons, renderer, bus } = s.ctx,
      guns = Object.keys(weapons.stats),
      shot = new Set<string>(),
      off = [bus.on('weapon:fire', e => shot.add(e.weapon)), bus.on('weapon:swing', e => shot.add(e.weapon))],
      bot: Bot = { move: { x: 0, y: 0 }, held: new Set(['fire']), tap: new Set(['fire']), yaw: 0, pitch: 0, think() {} }
    s.hold()
    for (const gun of guns) {
      weapons.give(gun)
      s.run(1.2)
      bot.tap.add('fire')
      s.input.bot = bot
      s.run(0.1)
      const m = weapons.motor
      if (m?.on && m.rev > 0.05) shot.add(m.weapon)
      s.input.bot = null
      s.draw(0.016)
    }
    s.hold(false)
    for (const f of off) f?.()
    return {
      late: renderer.info
        .programs!.filter(p => !window.built.has(p.id))
        .map(p => p.name || (p as { type?: string }).type),
      silent: guns.filter(g => !shot.has(g)),
    }
  })
  assert.deepEqual(silent, [], 'guns that did not shoot')
  assert.deepEqual(late, [], 'shaders that are built during play')
  await ok('builds no shader at the first shot of a gun')
  const full = await page.evaluate(() => {
    const r = __shift.ctx.renderer,
      gl = r.getContext() as WebGL2RenderingContext,
      samplers = new Set<number>([
        gl.SAMPLER_2D,
        gl.SAMPLER_3D,
        gl.SAMPLER_CUBE,
        gl.SAMPLER_2D_ARRAY,
        gl.SAMPLER_2D_SHADOW,
        gl.SAMPLER_CUBE_SHADOW,
        gl.SAMPLER_2D_ARRAY_SHADOW,
        gl.INT_SAMPLER_2D,
        gl.UNSIGNED_INT_SAMPLER_2D,
      ])
    return r.info
      .programs!.map(p => {
        const program = p.program as WebGLProgram
        let n = 0
        for (let i = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number; i--;) {
          const u = gl.getActiveUniform(program, i)!
          if (samplers.has(u.type)) n += u.size
        }
        return [n, p.name] as const
      })
      .sort((a, b) => b[0] - a[0])
      .slice(0, 3)
  })
  assert.ok(full[0][0] > 4 && full[0][0] <= 16, `textures in one shader: ${JSON.stringify(full)}`)
  await ok(`no shader reads more than 16 textures, the fullest ${full[0][0]}`)

  await page.mouse.click(width / 2, height / 2)
  await page.waitForFunction(() => __shift.input.locked, null, { timeout: 10000 })
  await page.evaluate(() => {
    __shift.hold()
    __shift.input.takeLook()
  })
  await page.mouse.move(width / 2 + 20, height / 2)
  await page.mouse.move(width / 2 + 60, height / 2)
  await page.mouse.down()
  const [look, fire] = await page.evaluate(
    () => [__shift.input.takeLook(), __shift.input.held('fire') && __shift.input.pressed('fire')] as const,
  )
  assert.ok(look.yaw < -0.05 && Math.abs(look.pitch) < 0.01, 'a move to the right turns right')
  assert.ok(fire)
  await page.mouse.up()
  await page.evaluate(() => {
    __shift.hold(false)
    document.exitPointerLock()
  })
  await at(page, 'pause')
  await page.evaluate(() => __shift.ctx.ui.on.resume())
  await at(page, 'play')
  await ok('catches the mouse, and pauses when it gets away')

  await page.keyboard.press('KeyP')
  await at(page, 'pause')
  const still = await page.evaluate(async () => {
    const t = __shift.ctx.now
    await new Promise(r => setTimeout(r, 400))
    return __shift.ctx.now - t
  })
  assert.equal(still, 0, 'time goes on in the pause')
  const before = await meter(page, 0)
  assert.equal(await meter(page, 1, 2), before, 'the eye goes on in the pause')
  await page.keyboard.press('KeyP')
  await at(page, 'play')
  await ok('pauses, and time stands still')

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await at(page, 'pause')
  await page.evaluate(() => {
    delete (document as { hidden?: boolean }).hidden
    __shift.ctx.ui.on.resume()
  })
  await at(page, 'play')
  await ok('pauses out of sight')

  await page.evaluate(() => {
    const w = __shift.ctx.world,
      step = w.step.bind(w)
    w.step = () => {}
    window.lampsGoOn = () => {
      w.step = step
    }
  })
  await meter(page, 3)
  await page.evaluate(async () => {
    const canvas = document.querySelector<HTMLCanvasElement>('#world')!,
      x = canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!,
      on = (name: string) => new Promise(r => canvas.addEventListener(name, r, { once: true }))
    const gone = on('webglcontextlost'),
      back = on('webglcontextrestored')
    x.loseContext()
    await gone
    await new Promise(r => setTimeout(r, 100))
    x.restoreContext()
    await back
    while (__shift.lost()) await new Promise(r => setTimeout(r, 20))
  })
  await at(page, 'pause')
  const first = await meter(page)
  await page.evaluate(() => __shift.ctx.ui.on.resume())
  await at(page, 'play')
  const later = await meter(page, 4)
  assert.ok(Math.abs(first - later) < 0.8, `the eye reads ${first} stops after a graphics reset, and ${later} later`)
  await page.evaluate(() => window.lampsGoOn())
  await ok('goes on after a graphics reset, and the light meter too', page)

  const twice = await page.evaluate(() => {
    __shift.hold()
    const one = () => {
      __shift.start(41)
      __shift.run(20)
      const c = __shift.ctx
      return [c.now, c.random(), ...c.player.position.toArray(), c.rules.tide, c.rules.left, c.zombies.alive]
    }
    const r = [one(), one()]
    __shift.hold(false)
    return r
  })
  assert.deepEqual(twice[0], twice[1])
  await ok('plays the same seed the same way')

  await page.evaluate(() => {
    __shift.hold()
    __shift.ctx.bus.emit('run:over', { tide: 1, kills: 0, headshots: 0, scrip: 0, seconds: 1 })
    __shift.run(20)
    __shift.hold(false)
  })
  await at(page, 'over')
  await ok('ends a run', page)
  await page.evaluate(() => __shift.ctx.ui.on.restart())
  await at(page, 'play')
  assert.equal(await page.evaluate(() => __shift.ctx.fx.shot), null, 'who starts again wants to play')
  await page.evaluate(() => __shift.ctx.ui.on.quit())
  await at(page, 'menu')
  await ok('starts again, and goes back to the menu')
  await page.close()
}
