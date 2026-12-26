// The same run with "Cinematic moments" on and off, frame by frame, with the real rules: node same.mjs <dist> [tides] [seed]
import { createRequire } from 'node:module'; import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { join } from 'node:path'
const { chromium } = createRequire(import.meta.url)('playwright-core')
const [dist, tides = '10', seed = '1'] = process.argv.slice(2), types = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', webp: 'image/webp' }
const server = http.createServer(async (q, r) => { const p = new URL(q.url, 'http://x').pathname; try { const b = await readFile(join(dist, p === '/' ? 'index.html' : p)); r.writeHead(200, { 'Content-Type': types[p === '/' ? 'html' : p.split('.').pop()] ?? 'application/octet-stream' }); r.end(b) } catch { r.writeHead(p === '/favicon.ico' ? 204 : 404); r.end() } }).listen(5677)
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const bad = []
async function play(cinematic, shut = []) {
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } }); page.setDefaultTimeout(180000)
  page.on('pageerror', e => bad.push(String(e))); page.on('console', m => m.type() === 'error' && bad.push(m.text()))
  await page.goto('http://localhost:5677/?check=blind'); await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { polling: 50, timeout: 180000 })
  await page.evaluate(([cinematic, seed, closed]) => {
    const s = __shift, c = s.ctx, step = c.rules.step, T = window.T = { sum: [], steps: 0, frames: 0, slow: 0, shot: 0, hurt: 0, kinds: {}, shots: {}, combos: 0, frozen: 0, longest: 0, shut: [] }
    // In a shot no press counts, and the pilot presses all the time: the run without them has the keys taken away in the same steps, as in tools/check.mjs.
    const walk = c.player.step, no = new Set(closed), was = new Set()
    c.player.step = dt => { if (cinematic) { if (c.fx.shot && !was.has(T.steps)) { was.add(T.steps); T.shut.push(T.steps) } } else c.fx.shot = no.has(T.steps) ? { kind: 'last', seconds: 1, k: 0 } : null; walk.call(c.player, dt) }
    s.hold(); c.settings.quality = 'high'; c.settings.muted = true; c.settings.cinematic = cinematic
    const all = () => [c.now, c.rules.tide, c.rules.scrip, c.rules.left, c.player.health, c.player.yaw, c.player.pitch, ...c.player.position.toArray(), c.weapons.slots[c.weapons.active]?.mag, ...c.zombies.list.flatMap(z => [z.id, z.state, z.position.x, z.position.z])]
    c.rules.step = dt => { step.call(c.rules, dt); if (++T.steps % 600 === 0) T.sum.push(JSON.stringify(all())) }
    c.bus.on('moment', e => { T.kinds[e.kind] = (T.kinds[e.kind] ?? 0) + 1 }); c.bus.on('combo', () => T.combos++)
    s.start(+seed); s.pilot(true, { help: true, seed: +seed })
  }, [cinematic, seed, shut])
  let r; const t0 = Date.now()
  do r = await page.evaluate(tides => { const s = __shift, c = s.ctx, T = window.T, t = performance.now()
    while (performance.now() - t < 1500 && s.screen() === 'play' && c.rules.tide <= tides) {
      const h = c.player.health, was = T.steps; s.frame(1 / 60, false); T.frames++
      if (c.fx.timeScale < 0.9) { T.slow++; T.run = (T.run ?? 0) + 1; T.longest = Math.max(T.longest, T.run) } else T.run = 0
      if (T.steps === was) T.frozen++
      if (c.fx.shot && c.settings.cinematic) { T.shot++; T.shots[c.fx.shot.kind] = (T.shots[c.fx.shot.kind] ?? 0) + 1; if (c.player.health < h) T.hurt++ }
    }
    return { tide: c.rules.tide, screen: s.screen(), now: c.now, done: c.rules.tide > tides, scrip: c.rules.scrip } }, +tides)
  while (r.screen === 'play' && !r.done && Date.now() - t0 < 1500000)
  const T = await page.evaluate(() => ({ ...window.T, last: __shift.ctx.random() })); await page.close(); return { ...r, ...T }
}
const on = await play(true), off = await play(false, on.shut)
const show = (n, r) => console.log(`${n}: ${r.done ? 'done' : 'BROKE OFF'} at tide ${r.tide}, ${r.now.toFixed(0)} s, ${r.scrip} scrip, ${r.steps} steps, ${r.frames} pictures; moments asked ${JSON.stringify(r.kinds)}, combos ${r.combos}, slow ${r.slow} pictures (longest ${r.longest}), shots ${JSON.stringify(r.shots)} for ${r.shut.length} steps, hurt while the camera is away ${r.hurt}`)
show('on ', on); show('off', off)
const n = Math.min(on.sum.length, off.sum.length); let first = -1; for (let i = 0; i < n; i++) if (on.sum[i] !== off.sum[i]) { first = i; break }
const same = first < 0 && on.sum.length === off.sum.length && on.last === off.last
console.log(same ? `the same run, compared at ${n} points` : `NOT THE SAME from point ${first} of ${n} (every 10 s)`); console.log(bad.length ? 'errors ' + bad.slice(0, 5).join(' | ') : 'no errors')
await browser.close(); server.close(); process.exit(same && !bad.length && on.done && off.done && !on.hurt ? 0 : 1)
