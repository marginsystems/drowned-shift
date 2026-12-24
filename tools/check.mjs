// Plays the built game in a real browser and fails on any error. Run `npm run build` first. CHROME=/path picks the browser.
// --shots writes a picture of every stage to shots/.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { preview } from 'vite'
import { launch, watch } from './browser.mjs'

const server = await preview({ preview: { port: 5211 }, logLevel: 'warn' }), url = server.resolvedUrls.local[0]
const browser = await launch(), shots = process.argv.includes('--shots')
if (shots) mkdirSync('shots', { recursive: true })
let n = 0
const ok = async (name, page) => { console.log('ok  ' + name); if (shots && page) await page.screenshot({ path: `shots/${String(++n).padStart(2, '0')}-${name.replace(/\W+/g, '-')}.png` }) }
const at = (page, screen) => page.waitForFunction(s => document.body.dataset.screen === s, screen, { timeout: 120000, polling: 50 })
const bad = []

try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  watch(page, bad)
  await page.goto(url + '?check&seed=7'); await at(page, 'menu'); await ok('loads and reaches the menu', page)

  await page.evaluate(() => __shift.ctx.ui.on.play()); await at(page, 'play')
  const from = await page.evaluate(() => __shift.ctx.now)
  await page.waitForFunction(t => __shift.ctx.now > t + 0.5, from, { timeout: 60000 }); await ok('starts a run, and time goes on', page)

  await page.keyboard.down('KeyW')
  await page.waitForFunction(() => __shift.input.move.y === 1, null, { timeout: 5000 })
  await page.keyboard.up('KeyW')
  assert.equal(await page.evaluate(() => __shift.input.move.y), 0); await ok('keys reach the game')

  // The first click catches the mouse, the next one is a shot, and losing the mouse is a pause.
  await page.mouse.click(480, 270); await page.waitForFunction(() => __shift.input.locked, null, { timeout: 10000 })
  await page.evaluate(() => { __shift.hold(); __shift.input.takeLook() }); await page.mouse.move(500, 270); await page.mouse.move(540, 270); await page.mouse.down()
  const [look, fire] = await page.evaluate(() => [__shift.input.takeLook(), __shift.input.held('fire') && __shift.input.pressed('fire')])
  assert.ok(look.yaw < -0.05 && Math.abs(look.pitch) < 0.01, 'a move to the right turns right'); assert.ok(fire)
  await page.mouse.up(); await page.evaluate(() => { __shift.hold(false); document.exitPointerLock() }); await at(page, 'pause')
  await page.evaluate(() => __shift.ctx.ui.on.resume()); await at(page, 'play'); await ok('catches the mouse, and pauses when it gets away')

  await page.keyboard.press('KeyP'); await at(page, 'pause')
  const still = await page.evaluate(async () => { const t = __shift.ctx.now; await new Promise(r => setTimeout(r, 400)); return __shift.ctx.now - t })
  assert.equal(still, 0, 'time goes on in the pause')
  await page.keyboard.press('KeyP'); await at(page, 'play'); await ok('pauses, and time stands still')

  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) })
  await at(page, 'pause'); await page.evaluate(() => { delete document.hidden; __shift.ctx.ui.on.resume() }); await at(page, 'play'); await ok('pauses out of sight')

  await page.evaluate(async () => {
    const canvas = document.querySelector('#world'), x = canvas.getContext('webgl2').getExtension('WEBGL_lose_context'), on = name => new Promise(r => canvas.addEventListener(name, r, { once: true }))
    const gone = on('webglcontextlost'), back = on('webglcontextrestored')
    x.loseContext(); await gone; await new Promise(r => setTimeout(r, 100)); x.restoreContext(); await back
  })
  await at(page, 'pause'); await page.evaluate(() => __shift.ctx.ui.on.resume()); await at(page, 'play')
  await page.waitForTimeout(500); await ok('goes on after a graphics reset', page)

  // The same seed is the same run, to the last digit.
  const twice = await page.evaluate(() => { __shift.hold(); const one = () => { __shift.start(41); __shift.run(20); const c = __shift.ctx; return [c.now, c.random(), ...c.player.position.toArray(), c.rules.tide, c.rules.left, c.zombies.alive] }; const r = [one(), one()]; __shift.hold(false); return r })
  assert.deepEqual(twice[0], twice[1]); await ok('plays the same seed the same way')

  await page.evaluate(() => __shift.ctx.bus.emit('run:over', { tide: 1, kills: 0, headshots: 0, scrip: 0, seconds: 1 })); await at(page, 'over'); await ok('ends a run', page)
  await page.evaluate(() => __shift.ctx.ui.on.restart()); await at(page, 'play')
  await page.evaluate(() => __shift.ctx.ui.on.quit()); await at(page, 'menu'); await ok('starts again, and goes back to the menu')
  await page.close()

  // The arcade shows the game in a frame that has no origin of its own: no store, and every file comes from elsewhere.
  const outer = await browser.newPage({ viewport: { width: 640, height: 360 } })
  watch(outer, bad)
  await outer.route('**/frame.html', r => r.fulfill({ contentType: 'text/html', body: `<link rel="icon" href="data:,"><iframe sandbox="allow-scripts allow-pointer-lock" src="${url}?check" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe>` }))
  await outer.goto(url + 'frame.html')
  const inner = outer.frames().find(f => f !== outer.mainFrame()) ?? await outer.waitForEvent('frameattached')
  await inner.waitForFunction(() => document.body?.dataset.screen === 'menu', null, { timeout: 120000, polling: 50 })
  await inner.evaluate(() => __shift.ctx.ui.on.play()); await inner.waitForFunction(() => document.body.dataset.screen === 'play', null, { timeout: 20000 })
  await ok('runs in a sandboxed frame')
  assert.deepEqual(bad, [])
  console.log('ok  no error in the console')
} catch (e) {
  console.error(bad.join('\n'))
  throw e
} finally { await browser.close(); await server.close() }
