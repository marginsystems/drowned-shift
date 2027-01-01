// Plays the built game in a real browser and fails on any error. Run `npm run build` first. CHROME=/path picks the browser.
// --shots writes a picture of every stage to shots/. Names run only those checks: `node tools/check.ts first mobile`. `light 2/3` looks from every third place.
import assert from 'node:assert/strict'
import { mkdirSync, readdirSync } from 'node:fs'
import type { Page, Request } from 'playwright-core'
import type { Vector3 } from 'three'
import { preview } from 'vite'
import type { Ctx, Screen, WeaponId } from '../src/contract.ts'
import type { Bot } from '../src/core/input.ts'
import type { CoreFx } from '../src/fx/index.ts'
import { guard, launch, watch } from './browser.ts'
import { limits } from './limits.ts'
import { phoneCheck } from './mobile.ts'

interface Run { sum: unknown[][]; steps: number; frames: number; slow: number; shots: number; lost: number; shut: number; last: number }
interface Both { on: Run; off: Run }
type Seen = Record<string, unknown>
declare global {
  interface Window {
    seen: Seen; yes(c: Ctx, r: ReturnType<typeof __shift.report>, seen: Seen): unknown
    built: Set<number>; __built: number
    lampsGoOn(): void
    both(seed: number): Both
  }
}

const server = await preview({ preview: { port: 5211 }, logLevel: 'warn' }), url = server.resolvedUrls!.local[0]
const browser = await launch(), shots = process.argv.includes('--shots')
const asked = process.argv.slice(2).filter(a => a !== '--shots'), [part = 0, parts = 0] = (/^(\d+)\/(\d+)$/.exec(asked.find(a => a.includes('/')) ?? '1/1') ?? []).slice(1).map(Number)
if (part < 1 || part > parts) throw new Error('a part is written like 2/3, from 1/3 to 3/3')
if (shots) mkdirSync('shots', { recursive: true })
let n = 0
const ok = async (name: string, page?: Page) => { console.log('ok  ' + name); if (shots && page) await page.screenshot({ path: `shots/${String(++n).padStart(2, '0')}-${name.replace(/\W+/g, '-')}.png` }) }
const at = (page: Page, screen: Screen) => page.waitForFunction(s => document.body.dataset.screen === s, screen, { timeout: 240000, polling: 50 })
const bad: string[] = []
/** The part of the drowned began as one file that does nothing. As soon as it is more than that, they have to come. */
const drowned = readdirSync('src/zombies').length > 1

/** The pilot plays a whole run, without a picture: a gun from the wall, tide 1, a door, a tin, the crane, death, and once more from the start. */
async function wholeRun() {
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } }), began = performance.now()
  watch(page, bad); await guard(page, bad)
  await page.goto(url + '?check=blind'); await at(page, 'menu')
  const starts = await page.evaluate(() => {
    const { ctx, screen } = __shift, { on } = ctx.ui
    const read = () => [screen(), ctx.practice, ctx.now]
    on.play('practice')
    const first = read()
    on.restart()
    const again = read()
    on.quit()
    return [first, again, read()]
  })
  assert.deepEqual(starts, [['play', true, 0], ['play', true, 0], ['menu', false, 0]], 'practice restarts immediately and ends on quit')
  // Plays on until `done` says so, or gives up after `most` seconds of the game.
  const until = async (done: string, most: number) => {
    await page.evaluate(`void (window.yes = (c, r, seen) => ${done})`)
    return page.evaluate(most => {
      const s = __shift, c = s.ctx, { yes } = window, end = c.now + most
      while (!yes(c, s.report(), window.seen) && c.now < end && s.screen() === 'play') s.run(0.5)
      return { yes: !!yes(c, s.report(), window.seen), now: Math.round(c.now), report: s.report() }
    }, most)
  }
  const must = async (name: string, done: string, most: number) => {
    const r = await until(done, most)
    assert.ok(r.yes, `the pilot did not get to "${name}" in ${most} s: ${JSON.stringify(r.report)}`)
    console.log(`ok  ${name} (${r.now} s into the run)`)
  }
  await page.evaluate(() => {
    const s = __shift, { bus } = s.ctx
    // On high, whatever this browser would choose: nothing is drawn, and the effects are the ones a graphics card gets.
    s.hold(); s.ctx.settings.quality = 'high'; s.ctx.settings.save(); window.seen = {}
    for (const e of ['tide:clear', 'crate', 'door:open'] as const) bus.on(e, x => { window.seen['stage' in x ? 'crate:' + x.stage : e] = x })
    s.start(7); s.pilot(true, { help: true, seed: 7 }); s.run(45)
  })
  const bought = (kind: string) => `r.bought.some(b => b.kind === '${kind}')`
  if (drowned) await must('shoots, and clears tide 1', "seen['tide:clear'] && r.hits > 5", 150); else console.log('--  not checked: tide 1, because src/zombies is still empty')
  // What follows is about the things and not about earning them.
  await page.evaluate(() => __shift.ctx.rules.earn(30000, 'pickup'))
  await must('buys a gun from the wall', bought('weapon'), 120)
  await must('opens a door', `${bought('door')} && seen['door:open']`, 120)
  await must('takes a tin', `${bought('perk')} && c.rules.perks.size > 0`, 300)
  await must('gets something out of the crane', `${bought('crate')} && (seen['crate:taken'] || seen['crate:sunk'])`, 300)
  const wrong = await page.evaluate(() => { const r = __shift.report()!; return { stuck: r.stuck, unreachable: r.unreachable, blocked: r.blocked } })
  assert.deepEqual(wrong, { stuck: [], unreachable: [], blocked: [] })
  if (drowned) {
    // Nobody at the keys any more. A tin may get the player up again.
    const end = await page.evaluate(() => { const s = __shift; s.pilot(false); for (let i = 0; i < 400 && s.screen() === 'play'; i++) s.run(1); return s.screen() })
    assert.equal(end, 'over', 'a player who does nothing dies'); console.log('ok  dies')
  }
  const fresh = await page.evaluate(() => { const s = __shift, c = s.ctx, w = c.weapons; c.ui.on.restart(); s.run(0.1); return { screen: s.screen(), tide: c.rules.tide, scrip: c.rules.scrip, doors: c.rules.openDoors.size, perks: c.rules.perks.size, health: c.player.health, up: c.zombies.alive, guns: w.slots.filter(g => g !== null).map(g => g.id) } })
  assert.deepEqual(fresh, { screen: 'play', tide: 0, scrip: 500, doors: 0, perks: 0, health: 100, up: 0, guns: ['sidearm'] })
  console.log(`ok  starts again from nothing (the whole run took ${Math.round((performance.now() - began) / 1000)} s here)`)
  await page.close()
}

/** Every way to hit and to kill one of the drowned, on high quality: what a graphics card gets, and this browser would never choose. */
async function hits() {
  if (!drowned) return console.log('--  not checked: hits and kills, because src/zombies is still empty')
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
  watch(page, bad); await guard(page, bad)
  await page.goto(url + '?check=blind'); await at(page, 'menu')
  const r = await page.evaluate(() => {
    const s = __shift, c = s.ctx, z = c.zombies, V = c.player.position.constructor as typeof Vector3, seen = { hit: new Set<string>(), die: new Set<string>() }, spawn = z.spawn.bind(z)
    s.hold(); c.settings.quality = 'high'; c.settings.save(); s.start(3); z.spawn = () => null; s.run(1)
    c.bus.on('zombie:hit', e => seen.hit.add(e.part)); c.bus.on('zombie:die', e => seen.die.add(e.by))
    let i = 0
    const one = () => { const id = spawn(c.world.windows[i++ % c.world.windows.length], { health: 100, gait: 'walk', damage: 0 }); s.run(0.2); return z.list.find(v => v.id === id) }
    for (const gore of [true, false]) {
      c.settings.gore = gore; c.settings.save()
      for (const by of ['gun', 'melee'] as const) for (const part of ['head', 'torso', 'arm', 'leg'] as const) {
        const v = one(); if (!v) throw Error('nobody came out of the sea at window ' + (i - 1))
        const hit = { id: v.id, part, point: v.position.clone().add(new V(0, 1.2, 0)), normal: new V(0, 0, 1), distance: 2 }, dir = new V(0, 0, -1), weapon = by === 'gun' ? 'lever' : 'knife'
        z.damage(hit, 20, { weapon, dir, push: 1, by }); s.run(0.2); z.damage(hit, 900, { weapon, dir, push: 3, by }); s.run(0.5)
      }
      const v = one()!; z.blast(v.position.clone().add(new V(0, 1, 0)), 3.4, 900, 'flare'); c.bus.emit('blast', { at: v.position.clone(), radius: 3.4, weapon: 'flare' }); s.run(0.5)
      one(); z.killAll('pickup'); s.run(1)
    }
    return { quality: c.quality, hit: [...seen.hit].sort(), die: [...seen.die].sort(), left: z.alive }
  })
  assert.deepEqual(r, { quality: 'high', hit: ['arm', 'head', 'leg', 'torso'], die: ['blast', 'gun', 'melee', 'pickup'], left: 0 }); console.log('ok  answers every hit and every kill, on high quality')

  // Only what fx throws into the air is drawn, on the frame of the click and one step later.
  // A gun that shoots fast has a small one (`SHOT` in src/fx), so the lever gun has to pass the whole test, and the carbine has to be seen.
  const shoot = (weapon: WeaponId) => page.evaluate(weapon => {
    const s = __shift, c = s.ctx, r = c.renderer, V = c.player.position.constructor as typeof Vector3, air = c.scene.getObjectByName('fx:particles')!; s.start(3); s.run(0.2); s.draw(0)
    const lit = () => {
      const target = (c.fx as CoreFx).target.clone(), size = 64, half = new Uint16Array(size * size * 4); target.setSize(size, size)
      r.setRenderTarget(target); r.setClearColor(0, 0); r.clear(); r.render(air, c.camera); r.readRenderTargetPixels(target, 0, 0, size, size, half); r.setRenderTarget(null); target.dispose()
      let n = 0; for (let i = 0; i < half.length; i += 4) if (half[i] > 0x3c00) n++; return n // brighter than 1
    }
    const before = lit(), eye = c.player.eye(new V()), dir = c.player.look(new V()), muzzle = eye.clone().addScaledVector(dir, 0.6)
    c.bus.emit('weapon:fire', { weapon, origin: eye, dir, muzzle }); s.draw(0); const click = lit()
    s.run(1 / 60); s.draw(0); return { before, click, next: lit() }
  }, weapon)
  const flash = await shoot('lever'), fast = await shoot('carbine')
  assert.ok(flash.before === 0 && flash.click > 12 && flash.click > flash.next * 0.7, `points of the muzzle flash, before, at and after the click: ${JSON.stringify(flash)}`)
  assert.ok(fast.before === 0 && fast.click > 2 && fast.click < flash.click, `the same for a gun that shoots fast: ${JSON.stringify(fast)}`); console.log('ok  shows the flash on the frame of the click')
  await page.close()
}

/** What the eye makes of the picture after so many seconds of drawing, in stops: somewhere between a dark corner and a bright lamp. */
async function meter(page: Page, seconds = 1, turn = 0) {
  const stops = await page.evaluate(([seconds, turn]) => {
    const s = __shift, half = new Uint16Array(4); s.hold(); s.ctx.player.yaw += turn
    for (let i = 0; i < seconds; i++) s.draw(1)
    s.ctx.renderer.readRenderTargetPixels((s.ctx.fx as CoreFx).seen(), 0, 0, 1, 1, half); s.ctx.player.yaw -= turn; s.hold(false)
    const e = (half[0] >> 10) & 31, f = (half[0] & 1023) / 1024
    return (half[0] & 32768 ? -1 : 1) * (e === 31 ? NaN : e ? 2 ** (e - 15) * (1 + f) : 2 ** -14 * f)
  }, [seconds, turn] as const)
  assert.ok(stops > -11.5 && stops < 1 && stops !== 0, `the light meter reads ${stops} stops`)
  return stops
}

/** Screens, keys, the mouse, the pause, a graphics reset and the frame of the arcade. */
async function screens() {
  // Small, because the processor draws it. Only pictures for people are large.
  const [width, height] = shots ? [1440, 900] : [480, 270], page = await browser.newPage({ viewport: { width, height } })
  const phoneAssets: string[] = []
  page.on('request', r => { if (/\/phone\//.test(r.url())) phoneAssets.push(r.url()) })
  watch(page, bad)
  await page.goto(url + '?check&seed=7')
  // There is lightning behind the menu, so the warning has to stand before that.
  const warned = () => page.evaluate(() => [document.body.dataset.screen, document.querySelector('.flashes')?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && /flashing lights/.test(document.querySelector<HTMLElement>('.flashes')!.innerText)])
  await page.waitForSelector('.flashes'); assert.deepEqual(await warned(), ['loading', true])
  await at(page, 'menu'); await ok('loads and reaches the menu', page); assert.deepEqual(await warned(), ['menu', true]); await ok('warns of flashing lights while it loads and in the menu')
  assert.deepEqual(phoneAssets, [], 'desktop must not request phone-only textures')
  await page.evaluate(() => { window.built = new Set(__shift.ctx.renderer.info.programs!.map(p => p.id)) })

  // The opening takes its 5 seconds, however few pictures this machine draws in them.
  const lead = await page.evaluate(() => new Promise<{ kind: string | undefined; from: number; took: number; longest: number }>(done => {
    const { ctx } = __shift, began = performance.now(); let last = began, longest = 0
    ctx.ui.on.play(); const kind = ctx.fx.shot?.kind, from = ctx.now
    const tick = () => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; if (ctx.now < 0) requestAnimationFrame(tick); else done({ kind, from, took: now - began, longest }) }
    requestAnimationFrame(tick)
  }))
  assert.deepEqual([lead.kind, lead.from], ['opening', -5], 'a run from the menu begins with the opening shot'); assert.ok(lead.took < 5500 + 2 * lead.longest, `the opening took ${Math.round(lead.took)} ms, and its longest picture ${Math.round(lead.longest)} ms`)
  await at(page, 'play'); assert.deepEqual(await warned(), ['play', false])
  await page.waitForFunction(() => __shift.ctx.now > 0.5, null, { timeout: 120000 }); assert.equal(await page.evaluate(() => __shift.ctx.fx.shot), null); await meter(page); await ok('starts a run, and time goes on', page)

  // Stations draws the doors. The map has leaves of its own, for its page, with the same names, and they must not stand behind them.
  assert.deepEqual(await page.evaluate(() => { const { scene, world } = __shift.ctx, all: string[] = []; scene.traverseVisible(o => all.push(o.name)); return world.doors.map(d => all.filter(n => n === 'door:' + d.id).length) }), [1, 1, 1, 1])
  await ok('has one door in each doorway')

  await page.keyboard.down('KeyW')
  await page.waitForFunction(() => __shift.input.move.y === 1, null, { timeout: 5000 })
  await page.keyboard.up('KeyW')
  assert.equal(await page.evaluate(() => __shift.input.move.y), 0); await ok('keys reach the game')

  // Shaders are built behind the loading screen, those for shadows too. One that is built during play is a stutter, at the first shot of
  // a gun for instance.
  const { late, silent } = await page.evaluate(() => {
    const s = __shift, { weapons, renderer, bus } = s.ctx, guns = Object.keys(weapons.stats), shot = new Set<string>(), off = [bus.on('weapon:fire', e => shot.add(e.weapon)), bus.on('weapon:swing', e => shot.add(e.weapon))], bot: Bot = { move: { x: 0, y: 0 }, held: new Set(['fire']), tap: new Set(['fire']), yaw: 0, pitch: 0, think() {} }
    s.hold(); for (const gun of guns) { weapons.give(gun); s.run(1.2); bot.tap.add('fire'); s.input.bot = bot; s.run(0.1); const m = weapons.motor; if (m?.on && m.rev > 0.05) shot.add(m.weapon); s.input.bot = null; s.draw(0.016) } // what cuts has a stroke, or an engine that comes up, and no shot
    s.hold(false); for (const f of off) f?.(); return { late: renderer.info.programs!.filter(p => !window.built.has(p.id)).map(p => p.name || (p as { type?: string }).type), silent: guns.filter(g => !shot.has(g)) }
  })
  assert.deepEqual(silent, [], 'guns that did not shoot'); assert.deepEqual(late, [], 'shaders that are built during play'); await ok('builds no shader at the first shot of a gun')
  // Every browser has room for 16 textures in a shader, and some for no more.
  const full = await page.evaluate(() => { const r = __shift.ctx.renderer, gl = r.getContext() as WebGL2RenderingContext, samplers = new Set<number>([gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_CUBE, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_CUBE_SHADOW, gl.SAMPLER_2D_ARRAY_SHADOW, gl.INT_SAMPLER_2D, gl.UNSIGNED_INT_SAMPLER_2D])
    return r.info.programs!.map(p => { const program = p.program as WebGLProgram; let n = 0; for (let i = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number; i--;) { const u = gl.getActiveUniform(program, i)!; if (samplers.has(u.type)) n += u.size } return [n, p.name] as const }).sort((a, b) => b[0] - a[0]).slice(0, 3) })
  assert.ok(full[0][0] > 4 && full[0][0] <= 16, `textures in one shader: ${JSON.stringify(full)}`); await ok(`no shader reads more than 16 textures, the fullest ${full[0][0]}`)

  // The first click catches the mouse, the next one is a shot, and losing the mouse is a pause.
  await page.mouse.click(width / 2, height / 2); await page.waitForFunction(() => __shift.input.locked, null, { timeout: 10000 })
  await page.evaluate(() => { __shift.hold(); __shift.input.takeLook() }); await page.mouse.move(width / 2 + 20, height / 2); await page.mouse.move(width / 2 + 60, height / 2); await page.mouse.down()
  const [look, fire] = await page.evaluate(() => [__shift.input.takeLook(), __shift.input.held('fire') && __shift.input.pressed('fire')] as const)
  assert.ok(look.yaw < -0.05 && Math.abs(look.pitch) < 0.01, 'a move to the right turns right'); assert.ok(fire)
  await page.mouse.up(); await page.evaluate(() => { __shift.hold(false); document.exitPointerLock() }); await at(page, 'pause')
  await page.evaluate(() => __shift.ctx.ui.on.resume()); await at(page, 'play'); await ok('catches the mouse, and pauses when it gets away')

  await page.keyboard.press('KeyP'); await at(page, 'pause')
  const still = await page.evaluate(async () => { const t = __shift.ctx.now; await new Promise(r => setTimeout(r, 400)); return __shift.ctx.now - t })
  assert.equal(still, 0, 'time goes on in the pause')
  const before = await meter(page, 0); assert.equal(await meter(page, 1, 2), before, 'the eye goes on in the pause')
  await page.keyboard.press('KeyP'); await at(page, 'play'); await ok('pauses, and time stands still')

  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
  await at(page, 'pause'); await page.evaluate(() => { delete (document as { hidden?: boolean }).hidden; __shift.ctx.ui.on.resume() }); await at(page, 'play'); await ok('pauses out of sight')

  // The light is read twice, and in between a lamp may flicker or the current may fail. So the lamps stay as they are until then, and
  // come to rest first.
  await page.evaluate(() => { const w = __shift.ctx.world, step = w.step; w.step = () => {}; window.lampsGoOn = () => { w.step = step } }); await meter(page, 3)
  await page.evaluate(async () => {
    const canvas = document.querySelector<HTMLCanvasElement>('#world')!, x = canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!, on = (name: string) => new Promise(r => canvas.addEventListener(name, r, { once: true }))
    const gone = on('webglcontextlost'), back = on('webglcontextrestored')
    x.loseContext(); await gone; await new Promise(r => setTimeout(r, 100)); x.restoreContext(); await back; while (__shift.lost()) await new Promise(r => setTimeout(r, 20))
  })
  // The first picture after it is right, and not on its way from black.
  await at(page, 'pause'); const first = await meter(page); await page.evaluate(() => __shift.ctx.ui.on.resume()); await at(page, 'play')
  const later = await meter(page, 4); assert.ok(Math.abs(first - later) < 0.8, `the eye reads ${first} stops after a graphics reset, and ${later} later`)
  await page.evaluate(() => window.lampsGoOn())
  await ok('goes on after a graphics reset, and the light meter too', page)

  // The same seed is the same run, to the last digit.
  const twice = await page.evaluate(() => { __shift.hold(); const one = () => { __shift.start(41); __shift.run(20); const c = __shift.ctx; return [c.now, c.random(), ...c.player.position.toArray(), c.rules.tide, c.rules.left, c.zombies.alive] }; const r = [one(), one()]; __shift.hold(false); return r })
  assert.deepEqual(twice[0], twice[1]); await ok('plays the same seed the same way')

  // The last seconds are played at once. In real time they take this machine a quarter of a minute.
  await page.evaluate(() => { __shift.hold(); __shift.ctx.bus.emit('run:over', { tide: 1, kills: 0, headshots: 0, scrip: 0, seconds: 1 }); __shift.run(20); __shift.hold(false) }); await at(page, 'over'); await ok('ends a run', page)
  await page.evaluate(() => __shift.ctx.ui.on.restart()); await at(page, 'play'); assert.equal(await page.evaluate(() => __shift.ctx.fx.shot), null, 'who starts again wants to play')
  await page.evaluate(() => __shift.ctx.ui.on.quit()); await at(page, 'menu'); await ok('starts again, and goes back to the menu')
  await page.close()
}

/** Slow motion, frozen frames and shots from outside change when a step is taken and what one sees, and nothing in it: the pilot plays the same seed with them and without, frame by frame.
 *  In a shot no press counts. So the run without them has the keys taken away in the very steps in which the other one was shown from outside.
 *  How often the camera leaves in a run is up to the dice, once or three times. So it goes on with the next seed until there was enough of it, and every run has to be the same. */
async function sameRun() {
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
  watch(page, bad); await guard(page, bad)
  await page.goto(url + '?check=blind'); await at(page, 'menu')
  const runs: Both[] = [], all = (which: keyof Both, what: Exclude<keyof Run, 'sum'>) => runs.reduce((n, r) => n + r[which][what], 0), enough = () => all('on', 'slow') > 60 && all('on', 'shots') > 100 && all('on', 'shut') > 100
  await page.evaluate(() => {
    const s = __shift, c = s.ctx, step = c.rules.step; let sum: unknown[][] = [], steps = 0
    s.hold(); c.settings.quality = 'high'
    const all = () => [c.now, c.player.health, c.player.yaw, c.player.pitch, ...c.player.position.toArray(), c.rules.scrip, c.rules.tide, c.rules.left, c.weapons.slots[c.weapons.active]?.mag, ...c.zombies.list.flatMap(z => [z.id, z.state, z.position.x, z.position.z])]
    c.rules.step = dt => { step.call(c.rules, dt); if (++steps % 120 === 0) sum.push(all()) }
    // Rules is stingy with them, so here every kill is one, and every other one is shown from outside.
    let kills = 0; c.bus.on('zombie:die', e => c.bus.emit('moment', { kind: kills++ % 2 ? 'multi' : 'last', at: e.point, id: e.id, dir: e.dir, safe: true }))
    const eye = c.camera.position.clone(), walk = c.player.step, shut = new Set<number>()
    c.player.step = dt => { if (c.settings.cinematic) { if (c.fx.shot) shut.add(steps) } else c.fx.shot = shut.has(steps) ? { kind: 'last', seconds: 1, k: 0 } : null; walk.call(c.player, dt) }
    const play = (seed: number, cinematic: boolean): Run => {
      c.settings.cinematic = cinematic; sum = []; steps = kills = 0
      s.start(seed); s.pilot(true, { help: true, seed: 7 }); s.run(30)
      let frames = 0, slow = 0, shots = 0, lost = 0; while (steps < 5400 && frames < 9000 && s.screen() === 'play') { s.frame(1 / 60, false); frames++; if (c.fx.timeScale < 0.5) slow++; if (c.fx.shot) shots++; if (c.camera.position.distanceTo(c.player.eye(eye)) > 0.5) lost++ }
      s.pilot(false); return { sum, steps, frames, slow, shots, lost, shut: shut.size, last: c.random() }
    }
    window.both = seed => { shut.clear(); return { on: play(seed, true), off: play(seed, false) } }
  })
  for (let seed = 41; seed < 46 && !enough(); seed++) {
    const run = await page.evaluate(seed => window.both(seed), seed), { on, off } = run, name = `seed ${seed}`; runs.push(run)
    assert.ok(on.frames > off.frames, name); assert.equal(on.lost, 0, `${name}: after each picture the camera is back in the eyes`)
    assert.equal(on.steps, 5400, name); assert.deepEqual(on.sum, off.sum, name); assert.equal(on.last, off.last, name)
  }
  assert.ok(enough(), `in ${runs.length} runs with moments: slow motion in ${all('on', 'slow')} pictures, the camera away in ${all('on', 'shots')} and for ${all('on', 'shut')} steps`)
  assert.deepEqual([all('off', 'slow'), all('off', 'shots')], [0, 0], 'without moments there is no slow motion and no shot')
  await page.close(); console.log(`ok  plays the same run with moments and without (${runs.length} seed${runs.length > 1 ? 's' : ''}, ${all('on', 'frames') - all('off', 'frames')} pictures more, ${all('on', 'shots')} from outside)`)
}

/** The opening shot comes before the run and changes nothing in it, and the press that ends it is no shot. */
async function opening() {
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
  watch(page, bad); await guard(page, bad)
  await page.goto(url + '?check=blind'); await at(page, 'menu')
  const [plain, whole, cut, skipped, paused] = await page.evaluate(() => {
    const s = __shift, c = s.ctx, step = c.rules.step; let sum: unknown[][] = [], steps = 0
    s.hold(); c.settings.quality = 'high'; c.settings.cinematic = true
    c.rules.step = dt => { step.call(c.rules, dt); if (++steps % 120 === 0) sum.push([c.now, c.player.health, c.player.yaw, ...c.player.position.toArray(), c.rules.scrip, c.rules.tide, c.rules.left, c.weapons.slots[c.weapons.active]?.mag, ...c.zombies.list.flatMap(z => [z.id, z.state, z.position.x, z.position.z, z.health])]) }
    const key = (type: string, code: string) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }))
    // In CI this press got lost in 2 of about 150 runs, and nobody knows why (#525). So this writes down what becomes of it.
    const { input } = s, { takeAny, clear } = input; let trace: string[] = []
    input.takeAny = () => { const any = takeAny(); trace.push(`frame took ${any}`); return any }; input.clear = () => { trace.push('cleared'); clear() }
    const how = () => `${s.screen()}, input ${input.active ? 'on' : 'off'}, ${input.waiting ? 'something' : 'nothing'} waits, ${document.hidden ? 'hidden' : 'in sight'}, ${document.hasFocus() ? 'with' : 'without'} focus, shot ${c.fx.shot?.kind ?? 'over'}`
    const play = (open: boolean, press?: number) => {
      sum = []; steps = 0; s.pilot(false); s.start(41, open); const mag = c.weapons.slots[c.weapons.active]!.mag, began = c.now
      let pictures = 0, away = 0, told = 'never pressed'
      while (c.fx.shot) {
        const now = pictures === press; if (now) { trace = [`before: ${how()}`]; document.querySelector('#world')!.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true })); trace.push(`click: ${how()}`); key('keydown', 'Space'); trace.push(`key: ${how()}`) }
        s.frame(1 / 60, false); if (now) told = [...trace, `after: ${how()}`].join('\n  '); pictures++; if (steps && c.fx.shot) away++
      }
      if (!open) s.step() // the first step comes with the end of the opening, and the pilot after it
      const at = c.now, first = steps, full = c.weapons.slots[c.weapons.active]!.mag === mag && !c.weapons.reloading; key('keyup', 'Space')
      s.input.clear(); s.pilot(true, { help: true, seed: 7 }); s.run(90 - at); s.pilot(false)
      return { sum, steps, pictures, began, at, first, away, full, told, last: c.random() }
    }
    const skipped = (code: string) => { s.pilot(false); s.start(41, true); let n = 0; while (c.fx.shot && n < 400) { if (n === 9) key('keydown', code); s.frame(1 / 60, false); n++ } key('keyup', code); return n }
    // The pause ends it too: time stands at 0 behind the menu, and the first step comes after it.
    const paused = () => { s.pilot(false); s.start(41, true); steps = 0; for (let i = 0; i < 30; i++) s.frame(1 / 60, false); const early = c.now; key('keydown', 'KeyP'); key('keyup', 'KeyP'); const r: unknown[] = [early < 0, s.screen(), c.fx.shot]; for (let i = 0; i < 30; i++) s.frame(1 / 60, false); r.push(c.now, steps); s.resume(); s.frame(1 / 60, false); s.frame(1 / 60, false); return [...r, s.screen(), steps > 0] }
    return [play(false), play(true), play(true, 90), ['KeyW', 'Enter', 'KeyZ'].map(skipped), paused()] as const
  })
  assert.equal(plain.pictures, 0); assert.equal(whole.began, -5); assert.ok(Math.abs(whole.pictures - 300) <= 1, `${whole.pictures} pictures`); assert.equal(cut.pictures, 91, `the press at picture 90 ended it after ${cut.pictures}, in Chrome ${browser.version()}:\n  ${cut.told}`); assert.deepEqual(skipped, [10, 10, 10], 'any key ends it, also one that does nothing in the game')
  assert.deepEqual(paused, [true, 'pause', null, 0, 0, 'play', true], 'the pause ends it, and the run begins after the pause')
  for (const o of [whole, cut]) { assert.equal(o.first, 1, 'the first step comes with the end of it'); assert.ok(o.at > 0 && o.at < 0.02); assert.equal(o.away, 0); assert.ok(o.full, 'the press that ends it does nothing else') }
  assert.ok(plain.sum.length > 40); assert.deepEqual(whole.sum, plain.sum); assert.equal(whole.last, plain.last); assert.deepEqual(cut.sum, plain.sum)
  await page.close(); console.log(`ok  plays the opening before the run, and the same run after it (${plain.sum.at(-1)![6]} scrip)`)
}

/** The arcade shows the game in a frame that has no origin of its own: no store, and every file comes from elsewhere. */
async function framed() {
  const outer = await browser.newPage({ viewport: { width: 320, height: 180 } })
  watch(outer, bad)
  await outer.route('**/frame.html', r => r.fulfill({ contentType: 'text/html', body: `<link rel="icon" href="data:,"><iframe sandbox="allow-scripts allow-pointer-lock" src="${url}?check=blind" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe><a href="#">A link of the page around it</a>` }))
  await outer.goto(url + 'frame.html')
  const inner = outer.frames().find(f => f !== outer.mainFrame()) ?? await outer.waitForEvent('frameattached')
  await inner.waitForFunction(() => document.body?.dataset.screen === 'menu', null, { timeout: 240000, polling: 50 })
  await inner.evaluate(() => __shift.ctx.ui.on.play()); await inner.waitForFunction(() => document.body.dataset.screen === 'play', null, { timeout: 20000 })
  await ok('runs in a sandboxed frame')

  // Tab would take the keyboard to the page around it, and the run would go on without anybody at the keys. In a menu it goes on to the next button.
  const has = () => inner.evaluate(() => [document.body.dataset.screen, document.hasFocus()])
  await outer.locator('iframe').focus(); await inner.evaluate(() => window.focus()); assert.deepEqual(await has(), ['play', true])
  await outer.keyboard.press('Tab'); await outer.keyboard.press('Shift+Tab'); assert.deepEqual(await has(), ['play', true], 'Tab takes the keyboard away from the game')
  await outer.keyboard.press('KeyP'); await inner.waitForFunction(() => document.body.dataset.screen === 'pause', null, { timeout: 20000 })
  const at = () => inner.evaluate(() => document.activeElement?.textContent), first = await at(); await outer.keyboard.press('Tab'); assert.notEqual(await at(), first, 'Tab moves the focus in the pause'); await ok('keeps the keyboard when somebody presses Tab')
  await outer.close()
}

/** On a first visit the map comes last, because it is the largest. On this machine every file is there at once, so here it is held back until the rest
 *  has come. A part that counts on the map being there first shows it as an error in the console, most often of a shader, and is not drawn. */
async function late() {
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } }), wrong: string[] = []; watch(page, wrong); await guard(page, wrong)
  // It goes on when nothing else has come for a second and a half, so it does not hang on how fast this machine is.
  let last = performance.now(), held = 0; const map = /\/world\//, rest = (r: Request) => { if (!map.test(r.url())) last = performance.now() }
  page.on('request', rest); page.on('requestfinished', rest)
  await page.route(map, async route => { held++; while (performance.now() - last < 1500) await new Promise(r => setTimeout(r, 100)); await route.fallback() })
  await page.goto(url + '?check'); await at(page, 'menu')
  // Every gun in the hand, and a look all the way round with the drowned in the room.
  const r = await page.evaluate(() => {
    const s = __shift, c = s.ctx, guns = Object.keys(c.weapons.stats).filter(w => w !== 'knife'); s.hold(); s.start(5); s.run(8)
    const bot: Bot = s.input.bot = { move: { x: 0, y: 0 }, held: new Set(), tap: new Set(), yaw: 0, pitch: 0 }
    for (const gun of guns) { c.weapons.give(gun); bot.yaw = Math.PI * 2 / guns.length; s.run(1 / 60); bot.yaw = 0; s.run(1); s.frame(1 / 60, true) }
    return { guns: guns.length, drowned: c.zombies.alive }
  })
  assert.ok(held && r.guns && (r.drowned || !drowned), `${held} files of the map held back, ${r.guns} guns, ${r.drowned} drowned`)
  // Of a shader only its name and the first thing wrong with it: the whole text is long, and comes once for every material.
  assert.deepEqual(wrong.map(e => { const name = /Material Name: (.*)/.exec(e); return name ? `${name[1]}: ${/ERROR: .*/.exec(e)?.[0]}` : e }), [], 'an error when the map comes last')
  await ok('draws every gun and the room when the map comes last', page); await page.close()
}

/** A browser with hardware acceleration turned off gives no WebGL. The page has to say so, and not stay black. */
/** A shader or a picture that is made for the first time in the middle of a fight stops the game for a moment. So here everything happens once, and nothing may be made for it. */
async function first() {
  const page = await browser.newPage({ viewport: { width: 256, height: 160 } }); watch(page, bad); await guard(page, bad)
  await page.addInitScript(() => { localStorage.setItem('drowned-shift', JSON.stringify({ quality: 'high' })); const G = WebGL2RenderingContext.prototype, link = G.linkProgram; window.__built = 0; G.linkProgram = function (p) { window.__built++; link.call(this, p) } })
  await page.goto(url + '?check'); await at(page, 'menu')
  // The close versions of the drowned come after the menu.
  await page.waitForFunction(() => __shift.ctx.scene.getObjectByName('drowned-close'), null, { timeout: 240000, polling: 200 }); await page.waitForLoadState('networkidle')
  await page.evaluate(async () => { const have = () => `${window.__built} ${__shift.ctx.renderer.info.memory.textures}`; for (let was = '', same = 0; same < 4;) { await new Promise(r => setTimeout(r, 500)); const is = have(); same = is === was ? same + 1 : 0; was = is } })
  const r = await page.evaluate(() => {
    const s = __shift, c = s.ctx, made = c.renderer.info.memory, late: string[] = [], eye = () => c.player.eye(c.player.position.clone()); s.hold()
    const bot: Bot = s.input.bot = { move: { x: 0, y: 0 }, held: new Set(), tap: new Set(), yaw: 0, pitch: 0 }; let built = window.__built, pictures = made.textures; const before = built
    const does = (what: string, fn: () => void, frames: number) => { fn(); for (let i = 0; i < frames; i++) { s.run(1 / 20); s.draw() } if (window.__built > built || made.textures > pictures) late.push(`${what}: ${window.__built - built} shaders and ${made.textures - pictures} pictures`); built = window.__built; pictures = made.textures }
    does('a run begins', () => { s.start(5); s.run(1); c.rules.step = () => {} }, 1); does('the doors open', () => { for (const d of c.world.doors) c.world.setDoor(d.id, true) }, 3)
    for (const id of Object.keys(c.weapons.stats)) { does(id, () => c.weapons.give(id), 2); s.run(1); c.zombies.spawn(c.world.windows[0], { health: 1, gait: 'run', damage: 0 }); does(id + ' fires', () => { bot.held.add('fire'); bot.tap.add('fire') }, 3); bot.held.clear() }
    does('a blast', () => c.bus.emit('blast', { at: eye(), radius: 3, weapon: 'pump' }), 2); does('the tide', () => { c.world.setTide(1); s.run(6) }, 2)
    does('a hit', () => c.player.hurt(20, eye().add({ x: 1, y: 0, z: 0 })), 3); does('the end', () => { for (let i = 0; i < 12; i++) c.player.hurt(60, eye().add({ x: 1, y: 0, z: 0 })) }, 4)
    return { before, late }
  })
  assert.deepEqual(r.late, [], 'made for the first time in the middle of play'); assert.ok(r.before > 40)
  await ok(`has everything ready before a run: ${r.before} shaders, and none later`); await page.close()
}
async function refused() {
  // The refusal is an error, and here the right one. So this page has its own list, and nothing else may be on it.
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), wrong: string[] = []; watch(page, wrong)
  await page.addInitScript(() => { type Get = (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) => RenderingContext | null; const all = HTMLCanvasElement.prototype as { getContext: Get }, get = all.getContext; all.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : get.call(this, kind, ...rest) } })
  await page.goto(url); const text = page.getByRole('alert'); await text.waitFor({ timeout: 60000 })
  assert.match(await text.innerText(), /hardware acceleration/)
  assert.equal(await page.evaluate(() => document.body.dataset.failed), 'graphics')
  assert.ok(wrong.length); assert.deepEqual(wrong.filter(e => !/Error creating WebGL context/.test(e)), []); await ok('says so when the browser gives no graphics', page)
  await page.close()
}

/** The heaviest frame and the pictures on the graphics card, against tools/limits.ts. */
async function light() {
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } }); watch(page, bad); await guard(page, bad)
  const r = await limits(page, url, part, parts); await ok(`is light enough: ${r}`); await page.close()
}

/** Mobile touch (430x739, pointer: coarse) stays under Safari's download, graphics and script memory limits. */
async function mobile() {
  const summary = await phoneCheck(browser, url, { shots })
  await ok(summary)
}

// Two lanes at a time: all WebGL checks stay sequential in the first lane so SwiftShader never runs two heavy scenes at once,
// while the second lane runs the headless `?check=blind` / no-WebGL checks alongside them. All go on to their end, so one failure
// never hides another.
const failed: unknown[] = [], turns = async (...list: (() => Promise<void>)[]) => { for (const one of list) await one().catch(e => failed.push(e)) }
const drawing = { screens, late, first, light, mobile }, blind = { refused, wholeRun, sameRun, opening, hits, framed }, names = asked.filter(a => !a.includes('/'))
const known = Object.keys({ ...drawing, ...blind })
for (const name of names) if (!known.includes(name)) throw new Error(`no check is called ${name}. There are ${known.join(', ')}`)
if (parts > 1 && !names.includes('light')) throw new Error('only the check called light comes in parts')
const chosen = (all: Record<string, () => Promise<void>>) => Object.entries(all).filter(([name]) => !names.length || names.includes(name)).map(([, check]) => check)
await Promise.all([turns(...chosen(drawing)), turns(...chosen(blind))])
await browser.close(); await server.close()
for (const e of failed) console.error(e)
if (bad.length) console.error(bad.join('\n')); else console.log('ok  no error in the console')
process.exitCode = failed.length || bad.length ? 1 : 0
