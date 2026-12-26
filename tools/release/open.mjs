// The opening shot as a player gets it from the menu: node open.mjs <dist> <out> [port]. Pictures of all of it, any key ends it, the switch turns it off, a phone upright, walls.
import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs'; import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { join } from 'node:path'
const { chromium } = createRequire(import.meta.url)('playwright-core')
const [dist, out, port = '5691'] = process.argv.slice(2), types = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', webp: 'image/webp' }; mkdirSync(out, { recursive: true })
const server = http.createServer(async (q, r) => { const p = new URL(q.url, 'http://x').pathname; try { const b = await readFile(p.startsWith('/three/') ? join(new URL('../../node_modules/three/build', import.meta.url).pathname, p.slice(7)) : join(dist, p === '/' ? 'index.html' : p)); r.writeHead(200, { 'Content-Type': types[p === '/' ? 'html' : p.split('.').pop()] ?? 'application/octet-stream' }); r.end(b) } catch { r.writeHead(p === '/favicon.ico' ? 204 : 404); r.end() } }).listen(+port)
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), bad = [], no = []
const say = (ok, what) => { console.log((ok ? 'ok   ' : 'NOT  ') + what); if (!ok) no.push(what) }
async function open(o = {}, cinematic = true, context = {}) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...o, ...context }); page.setDefaultTimeout(300000)
  page.on('pageerror', e => bad.push(String(e))); page.on('console', m => m.type() === 'error' && bad.push(m.text()))
  await page.addInitScript(c => localStorage.setItem('drowned-shift', JSON.stringify({ quality: 'high', muted: true, ...(c === null ? {} : { cinematic: c }) })), cinematic)
  await page.goto(`http://localhost:${port}/?check&seed=7`); await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { polling: 100, timeout: 300000 })
  await page.evaluate(() => { __shift.hold(); window.step = n => { for (let i = 0; i < n; i++) __shift.frame(1 / 60, i > n - 4) } }); return page
}
const state = p => p.evaluate(() => { const s = __shift, c = s.ctx; return { kind: c.fx.shot?.kind ?? null, k: c.fx.shot?.k ?? null, now: +c.now.toFixed(3), screen: s.screen(), mag: c.weapons.slots[c.weapons.active].mag, away: !!document.querySelector('.away') } })
{ // all of it, in pictures, and nothing of the house in the way
  const page = await open(); await page.evaluate(() => __shift.ctx.ui.on.play()); const a = await state(page); say(a.kind === 'opening' && a.now < 0, `from the menu it begins with the opening, at ${a.now} s`)
  let at = 0; for (const t of [0.1, 0.5, 1.2, 1.9, 2.15, 2.8, 3.4, 3.6, 4, 4.4, 4.8, 4.95, 5.1, 6]) { const n = Math.round(t * 60) - at; at += n; await page.evaluate(n => step(n), n); await page.waitForTimeout(350); await page.screenshot({ path: `${out}/open-${String(Math.round(t * 100)).padStart(3, '0')}.png`, timeout: 120000 }) }
  const b = await state(page); say(b.kind === null && b.now > 0.9 && b.now < 1.1 && !b.away, `after it the run is ${b.now} s old`)
  await page.close()
}
{ // keys, buttons, a tap
  const page = await open(); const ends = async (name, act) => { await page.evaluate(() => { const s = __shift; if (s.screen() === 'pause') s.ctx.ui.on.resume(); s.start(7, true); step(40) }); await page.waitForTimeout(400); const was = await state(page); await act(); await page.evaluate(() => step(1)); const s = await state(page)
    say(was.kind === 'opening' && s.kind === null && s.mag === was.mag, `${name} ends the opening, no round is gone (${s.screen})`) }
  for (const k of ['Space', 'Enter', 'KeyW', 'KeyR', 'KeyZ', 'Digit1', 'Escape', 'Tab', 'ShiftLeft']) await ends(k, () => page.keyboard.press(k))
  await ends('a click', () => page.mouse.click(700, 400)); await ends('the right button', () => page.mouse.click(700, 400, { button: 'right' }))
  await page.evaluate(() => { __shift.start(7, true); step(30) }); await page.mouse.move(300, 300); await page.mouse.move(500, 350); await page.evaluate(() => step(1)); say((await state(page)).kind === 'opening', 'moving the mouse does not end it')
  // The last of a tide: the keys to walk with do not end it, all others do.
  const last = async (name, act, ended) => { await page.evaluate(() => { const s = __shift, c = s.ctx; if (s.screen() === 'pause') c.ui.on.resume(); s.start(5); s.run(1); c.player.position.set(-15, 0, -11); c.player.yaw = -1.2; s.run(0.2); const e = c.player.eye(c.camera.position.clone()), d = c.player.look(c.camera.position.clone()); d.y = 0; e.addScaledVector(d.normalize(), 6); e.y -= 0.2; c.bus.emit('moment', { kind: 'last', at: e, safe: true }); step(45) })
    const was = await state(page); await act(); await page.evaluate(() => step(1)); const s = await state(page); say(was.kind === 'last' && (s.kind === null) === ended && (s.screen === 'pause' || s.mag === was.mag), `last: ${name} ${ended ? 'ends it' : 'does not end it'} (${was.kind} ${was.k?.toFixed(2)} → ${s.kind}, ${s.screen})`); await page.evaluate(() => step(20)) }
  for (const k of ['Space', 'Enter', 'KeyR', 'KeyZ', 'Escape']) await last(k, () => page.keyboard.press(k), true)
  await last('a click', () => page.mouse.click(700, 400), true); await last('KeyW', () => page.keyboard.press('KeyW'), false)
  await page.close()
}
{ // the switch
  const page = await open({}, false); await page.evaluate(() => __shift.ctx.ui.on.play()); const a = await state(page); say(a.kind === null && a.now === 0, `with "Cinematic moments" off the run begins at once (${a.now} s)`)
  const r = await page.evaluate(() => { const s = __shift, c = s.ctx; let shots = 0, slow = 0; c.bus.on('zombie:die', e => c.bus.emit('moment', { kind: 'last', at: e.point, id: e.id, dir: e.dir, safe: true })); s.pilot(true, { help: true, seed: 1 }); let kills = 0; c.bus.on('zombie:die', () => kills++); for (let i = 0; i < 9000 && kills < 8; i++) { s.frame(1 / 60, false); if (c.fx.shot) shots++; if (c.fx.timeScale < 1) slow++ } return { kills, shots, slow } })
  say(r.kills >= 8 && !r.shots && !r.slow, `and in ${r.kills} kills there is no shot and no slow motion (${r.shots}, ${r.slow})`); await page.close()
  const calm = await open({ reducedMotion: 'reduce' }, null); await calm.evaluate(() => __shift.ctx.ui.on.play()); say((await state(calm)).kind === null, 'who asks the browser for less motion gets no opening'); await calm.close()
}
{ // a phone upright
  const page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await page.evaluate(() => __shift.ctx.ui.on.play()); for (const n of [60, 100, 90]) { await page.evaluate(n => step(n), n); await page.waitForTimeout(350); await page.screenshot({ path: `${out}/phone-${n}.png`, timeout: 120000 }) }
  const was = await state(page); await page.touchscreen.tap(200, 400); await page.evaluate(() => step(1)); say(was.kind === 'opening' && (await state(page)).kind === null, 'a tap ends it'); await page.close()
}
console.log(bad.length ? 'errors ' + [...new Set(bad)].slice(0, 5).join(' | ') : 'no errors'); await browser.close(); server.close(); process.exit(bad.length || no.length ? 1 : 0)
