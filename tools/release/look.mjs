// Pictures of the built game on high, as a player sees it. node look.mjs <dist> <out> [name,name] [pages]
import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs'; import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { join } from 'node:path'
const { chromium } = createRequire(import.meta.url)('playwright-core')
const [dist, out, only = '', pages = '3', port = '5611'] = process.argv.slice(2); mkdirSync(out, { recursive: true })
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', webp: 'image/webp' }
const server = http.createServer(async (q, r) => { const p = new URL(q.url, 'http://x').pathname; try { const b = await readFile(join(dist, p === '/' ? 'index.html' : p)); r.writeHead(200, { 'Content-Type': types[p === '/' ? 'html' : p.split('.').pop()] ?? 'application/octet-stream' }); r.end(b) } catch { r.writeHead(p === '/favicon.ico' ? 204 : 404); r.end() } }).listen(Number(port))
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
// Every scene gets s: helpers in the page. Real rules, real buttons, on high.
const scenes = {
  'opens-dock-shutter-0.6': async s => { if ('dock-shutter' === 'boiler-shutter') s.c.rules.earn(1, 'pickup'); s.pay('dock-shutter', 1.4); s.at('dock-shutter', 2.6, 0.5, 1.4); s.g.run(0.6, 60) },
  'opens-dock-shutter-1.4': async s => { if ('dock-shutter' === 'boiler-shutter') s.c.rules.earn(1, 'pickup'); s.pay('dock-shutter', 1.4); s.at('dock-shutter', 2.6, 0.5, 1.4); s.g.run(1.4, 60) },
  'opens-dock-shutter-2.5': async s => { if ('dock-shutter' === 'boiler-shutter') s.c.rules.earn(1, 'pickup'); s.pay('dock-shutter', 1.4); s.at('dock-shutter', 2.6, 0.5, 1.4); s.g.run(2.5, 60) },
  'opens-dock-shutter-5': async s => { if ('dock-shutter' === 'boiler-shutter') s.c.rules.earn(1, 'pickup'); s.pay('dock-shutter', 1.4); s.at('dock-shutter', 2.6, 0.5, 1.4); s.g.run(5, 60) },
  'opens-freezer-door-0.6': async s => { if ('freezer-door' === 'boiler-shutter') s.c.rules.earn(1, 'pickup'); s.pay('freezer-door', 1.4); s.at('freezer-door', 2.6, 0.5, 1.4); s.g.run(0.6, 60) },
  'opens-freezer-door-1.4': async s => { if ('freezer-door' === 'boiler-shutter') s.c.rules.earn(1, 'pickup'); s.pay('freezer-door', 1.4); s.at('freezer-door', 2.6, 0.5, 1.4); s.g.run(1.4, 60) },
  'opens-freezer-door-2.5': async s => { if ('freezer-door' === 'boiler-shutter') s.c.rules.earn(1, 'pickup'); s.pay('freezer-door', 1.4); s.at('freezer-door', 2.6, 0.5, 1.4); s.g.run(2.5, 60) },
  'opens-freezer-door-5': async s => { if ('freezer-door' === 'boiler-shutter') s.c.rules.earn(1, 'pickup'); s.pay('freezer-door', 1.4); s.at('freezer-door', 2.6, 0.5, 1.4); s.g.run(5, 60) },
  'opens-boiler-shutter-0.6': async s => { if ('boiler-shutter' === 'boiler-shutter') s.c.rules.earn(1, 'pickup'); s.pay('boiler-shutter', 1.4); s.at('boiler-shutter', 2.6, 0.5, 1.4); s.g.run(0.6, 60) },
  'opens-boiler-shutter-1.4': async s => { if ('boiler-shutter' === 'boiler-shutter') s.c.rules.earn(1, 'pickup'); s.pay('boiler-shutter', 1.4); s.at('boiler-shutter', 2.6, 0.5, 1.4); s.g.run(1.4, 60) },
  'opens-boiler-shutter-2.5': async s => { if ('boiler-shutter' === 'boiler-shutter') s.c.rules.earn(1, 'pickup'); s.pay('boiler-shutter', 1.4); s.at('boiler-shutter', 2.6, 0.5, 1.4); s.g.run(2.5, 60) },
  'opens-boiler-shutter-5': async s => { if ('boiler-shutter' === 'boiler-shutter') s.c.rules.earn(1, 'pickup'); s.pay('boiler-shutter', 1.4); s.at('boiler-shutter', 2.6, 0.5, 1.4); s.g.run(5, 60) },
  'opens-net-gate-0.6': async s => { if ('net-gate' === 'boiler-shutter') s.c.rules.earn(1, 'pickup'); s.pay('net-gate', 1.4); s.at('net-gate', 2.2, 0.5, 1.4); s.g.run(0.6, 60) },
  'opens-net-gate-1.4': async s => { if ('net-gate' === 'boiler-shutter') s.c.rules.earn(1, 'pickup'); s.pay('net-gate', 1.4); s.at('net-gate', 2.2, 0.5, 1.4); s.g.run(1.4, 60) },
  'opens-net-gate-2.5': async s => { if ('net-gate' === 'boiler-shutter') s.c.rules.earn(1, 'pickup'); s.pay('net-gate', 1.4); s.at('net-gate', 2.2, 0.5, 1.4); s.g.run(2.5, 60) },
  'opens-net-gate-5': async s => { if ('net-gate' === 'boiler-shutter') s.c.rules.earn(1, 'pickup'); s.pay('net-gate', 1.4); s.at('net-gate', 2.2, 0.5, 1.4); s.g.run(5, 60) },
  menu: 'menu',
  'room-packing': async s => { s.stand([-14, 0, -4], [-8, 1.4, -14]); s.run(0.5) },
  'room-packing-back': async s => { s.stand([-6, 0, -13], [-16, 1.2, -4]); s.run(0.5) },
  'room-cold': async s => { s.doors(); s.stand([-13.1, 0, 15.5], [-12, 1.4, 4]); s.run(0.5) },
  'room-boiler': async s => { s.doors(); s.stand([17.5, 0, 15.5], [4, 1.8, 11]); s.run(0.5) },
  'room-slipway': async s => { s.doors(); s.stand([10, 0, -2], [10, 1.2, -20]); s.run(0.5) },
  'room-slipway-landing': async s => { s.doors(); s.stand([4, 3.2, 4], [14, 0.5, -8]); s.run(0.5) },
  'tide-high-packing': async s => { s.stand([-14, 0, -7], [-11, 1.6, -17]); s.c.world.setTide(1); s.real('spawn'); s.run(16); s.stand([-14, 0, -7], [-11, 1.6, -17]); s.run(0.1) },
  'window-drowned': async s => { s.at('window-packing-2', 3, 0.8, 1.6); s.come('window-packing-2', 'walk'); s.come('window-packing-2', 'walk'); s.until(() => s.c.zombies.list.some(z => z.state === 'window'), 40); s.at('window-packing-2', 2.6, 0.7, 1.6); s.run(2.5) },
  'window-drowned-near': async s => { s.at('window-cold-1', 2, 0.4, 1.6); s.doors(); s.come('window-cold-1', 'walk'); s.until(() => s.c.zombies.list.some(z => z.state === 'window'), 40); s.at('window-cold-1', 1.9, 0.3, 1.6); s.run(3) },
  'inside-three': async s => { for (let i = 0; i < 6; i++) s.c.rules.boards.set('window-packing-2', 0); for (let i = 0; i < 4; i++) { s.come('window-packing-2', 'walk'); s.run(1.2) } s.stand([-11, 0, -4], [-11, 1.3, -14]); s.until(() => s.c.zombies.list.filter(z => z.state === 'chase').length >= 3, 40, () => s.stand([-11, 0, -4], [-11, 1.3, -14])); s.run(1.2) },
  'shot-frame': async s => { s.stand([-11, 0, -9], [-11, 1.5, -17]); s.run(0.4); s.press('fire'); s.g.run(1 / 60, 60) },
  'hit-frame': async s => { s.enemy(3.2); s.aim('torso'); s.press('fire'); s.g.run(2 / 60, 60) },
  'headshot-frame': async s => { s.enemy(3, 5); s.aim('head', 1); s.press('fire'); s.g.run(3 / 60, 60) },
  'headshot-after': async s => { s.enemy(3, 5); s.aim('head', 1); s.press('fire'); s.g.run(0.4, 60) },
  'kill-after': async s => { s.enemy(3, 5); s.aim('torso', 1); s.press('fire'); s.g.run(1.2, 60) },
  'pump-kill': async s => { s.c.weapons.give('pump'); s.run(1); s.enemy(2.6, 5); s.aim('torso', 1); s.press('fire'); s.g.run(4 / 60, 60) },
  'crane-lift': async s => { s.doors(); s.pay('crane-dock'); s.run(1.6) },
  'crane-offer': async s => { s.doors(); for (let i = 0; i < 6 && s.stage !== 'offer'; i++) { s.pay('crane-dock'); s.until(() => ['offer', 'sunk'].includes(s.stage), 20, () => s.at('crane-dock', 2.6, 0.7, 1.1)); if (s.stage !== 'offer') s.run(8) } s.at('crane-dock', 2.4, 0.5, 1.1); s.run(0.8) },
  'tin-ask': async s => { s.c.rules.earn(9000, 'pickup'); s.at('tin-secondwind', 1.4, 0.2, 1.2); s.run(0.4) },
  'tin-eat': async s => { s.pay('tin-secondwind'); s.run(1.6) },
  'door-ask': async s => { s.c.rules.earn(9000, 'pickup'); s.at('dock-shutter', 1.8, 0.3, 1.4); s.run(0.4) },
  'door-moving': async s => { s.pay('dock-shutter', 1.4); s.run(1.2) },
  'wall-ask': async s => { s.at('wall-pump', 1.4, 0.2, 1.5); s.run(0.4) },
  'boarding': async s => { s.c.rules.boards.set('window-packing-2', 2); s.at('window-packing-2', 1.2, 0.1, 1.5); s.run(0.4); s.hold('use'); s.run(0.6) },
  'hurt': async s => { s.stand([-11, 0, -6], [-11, 1.4, -14]); s.enemy(1.6); s.c.player.hurt(66, s.c.player.position.clone().add(new s.V(0, 0, -1))); s.run(0.25) },
  'pickup': async s => { s.stand([-11, 0, -6], [-11, 0.4, -9.5]); let n = 0; for (const p of ['fullcrate', 'deadcalm', 'doublescrip', 'boards']) s.c.bus.emit('pickup:drop', { id: 900 + n, pickup: p, at: new s.V(-12.2 + 0.8 * n++, 0, -9), seconds: 30 }); s.run(1) },
  'pause': async s => { s.run(1); s.g.hold(false); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' })) },
  'over': async s => { s.enemy(1.5); s.c.rules.kills; s.c.player.hurt(500, s.c.player.position.clone().add(new s.V(0, 0, -1))); for (let i = 0; i < 12 && s.g.screen() === 'play'; i++) s.g.run(1); s.g.hold(false) },
}
const todo = Object.entries(scenes).filter(([n]) => !only || only.split(',').some(o => n.startsWith(o))), bad = []
async function work() {
  let page, name = ''
  for (let next; (next = todo.shift());) {
    let act; [name, act] = next
    try {
      if (!page) {
        page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
        page.on('pageerror', e => bad.push(name + ': ' + (e.stack ?? e.message))); page.on('console', m => { if (m.type() === 'error') bad.push(name + ': ' + m.text()) })
        await page.addInitScript(() => localStorage.setItem('drowned-shift', JSON.stringify({ quality: 'high', muted: true })))
        await page.goto(`http://localhost:${port}/?check&seed=7`); await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 900000, polling: 50 })
        await page.evaluate(() => { __shift.spawn = __shift.ctx.zombies.spawn; __shift.ctx.bus.on('crate', e => { __shift.stage = e.stage }) })
      }
      const cost = await page.evaluate(async ([act]) => {
        const g = window.__shift, c = g.ctx; if (c.quality !== 'high') throw Error('not on high')
        if (act !== 'menu') {
          const w = c.world, V = c.player.position.constructor, all = [...w.windows, ...w.doors, ...w.wallWeapons, ...w.perks, ...w.crates, w.start], spot = i => all.find(x => x.id === i)
          g.hold(); g.start(7); const bot = c.input.bot = { move: { x: 0, y: 0 }, held: new Set(), tap: new Set(), yaw: 0, pitch: 0 }; c.input.active = true
          const spawn = g.spawn.bind(c.zombies); c.zombies.spawn = () => null; g.stage = ''
          const face = (from, to) => { const dx = to.x - from.x, dy = to.y - from.y - 1.62, dz = to.z - from.z; c.player.yaw = Math.atan2(-dx, -dz); c.player.pitch = Math.atan2(dy, Math.hypot(dx, dz)) }
          const s = { g, c, V, get stage() { return g.stage },
            run: t => t > 1 ? (g.run(t - 0.5, 10), g.run(0.5, 60)) : g.run(t, 60), press: a => bot.tap.add(a).size && bot.held.add(a), hold: a => { bot.tap.add(a); bot.held.add(a) },
            real: () => {}, doors: () => { for (const d of w.doors) { w.setDoor(d.id, true); c.rules.openDoors.add(d.id); c.bus.emit('door:open', { door: d.id, at: d.position }) } s.run(5) },
            open: id => { const d = w.doors.find(d => d.id === id); w.setDoor(id, true); c.rules.openDoors.add(id); c.bus.emit('door:open', { door: id, at: d.position }) },
            stand: (p, l) => { c.player.position.set(...p); c.player.velocity.set(0, 0, 0); face(c.player.position, new V(...l)) },
            at: (id, out, side, look) => { const p = spot(id), f = new V(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); c.player.position.set(p.position.x + f.x * out - f.z * side, p.position.y, p.position.z + f.z * out + f.x * side); c.player.velocity.set(0, 0, 0); face(c.player.position, new V(p.position.x, p.position.y + look, p.position.z)) },
            come: (id, gait, health = 90) => spawn(spot(id), { health, gait, damage: 0 }),
            until: (yes, most, each) => { for (let t = 0; t < most && !yes(); t += 0.25) { each?.(); g.run(0.25, 12) } if (!yes()) throw Error('it did not come to that in ' + most + ' s') },
            // One of them, on the floor of the packing hall, so many metres in front of the eye.
            enemy: (d, health = 90) => { c.rules.boards.set('window-packing-2', 0); s.stand([-11, 0, -5], [-11, 1.4, -14]); s.id = s.come('window-packing-2', 'walk', health); s.until(() => { const z = c.zombies.list.find(z => z.id === s.id); return z && z.state === 'chase' && z.position.z > -14 }, 40, () => s.stand([-11, 0, -5], [-11, 1.4, -14])); const z = c.zombies.list.find(z => z.id === s.id); const p = z.position; const dir = new V(c.player.position.x - p.x, 0, c.player.position.z - p.z).normalize(); c.player.position.copy(p).addScaledVector(dir, d); face(c.player.position, new V(p.x, 1.3, p.z)); s.run(0.05) },
            aim: (part, health) => { const found = [], p = c.player, e = p.eye(new V()), z = c.zombies.list.find(z => z.id === s.id); for (let y = part === 'head' ? 1.95 : 1.4; y > 0.5; y -= 0.02) for (let x = -0.3; x <= 0.3; x += 0.03) { const t = z.position.clone(); const r = new V(-(z.position.z - e.z), 0, z.position.x - e.x).normalize(); t.addScaledVector(r, x); t.y += y; const d = t.sub(e).normalize(), hits = c.zombies.ray(e, d, 20); if (hits[0]?.part === part) found.push(d.clone()) } if (!found.length) throw Error('no way to aim at the ' + part); const m = found.reduce((a, b) => a.add(b), new V()).divideScalar(found.length); const near = found.sort((a, b) => a.distanceTo(m) - b.distanceTo(m))[0]; p.yaw = Math.atan2(-near.x, -near.z); p.pitch = Math.asin(near.y) },
            pay: (id, out = 1.5) => { c.rules.earn(12000, 'pickup'); s.at(id, out, 0.1, 1.2); s.run(0.3); const ask = c.rules.prompt; if (!ask) throw Error('nothing is offered at ' + id); s.hold('use'); s.run(0.1 + (ask.hold ?? 0)); bot.held.clear() } }
          s.run(0.1); await new Promise(r => setTimeout(r, 1300)); s.run(0.4); await (0, eval)(`(${act})`)(s)
        }
        if (g.screen() === 'play') { c.renderer.info.reset(); g.draw(1 / 60) }
        const gl = c.renderer.getContext(); return { screen: g.screen(), calls: c.renderer.info.render.calls, triangles: c.renderer.info.render.triangles, prompt: c.rules.prompt?.label, cost: c.rules.prompt?.cost }
      }, [act.toString()])
      if (['menu', 'pause', 'over'].includes(name)) await page.waitForTimeout(3000); else await page.waitForTimeout(60)
      await page.screenshot({ path: `${out}/${name}.png`, timeout: 600000 }); console.log(name.padEnd(22), JSON.stringify(cost))
    } catch (e) { bad.push(name + ': ' + e.message.split('\n').slice(0, 3).join(' ')); console.log('FAILED', bad.at(-1).slice(0, 300)); await page?.close(); page = null }
  }
  await page?.close()
}
await Promise.all(Array.from({ length: Number(pages) }, work)); await browser.close(); server.close(); server.closeAllConnections()
console.log([...new Set(bad)].join('\n') || 'no errors'); process.exit(bad.length ? 1 : 0)
