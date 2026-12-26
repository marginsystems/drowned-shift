// node take.mjs <dist> [only] : the five pictures in linear light, before the curve, as float32 rgba
const [,, dist, name, only = ''] = process.argv, root = '/home/user/ds-pilot'; process.chdir(root)
const { preview } = await import(root + '/node_modules/vite/dist/node/index.js'), { launch } = await import(root + '/tools/browser.mjs'), fs = await import('node:fs')
const server = await preview({ build: { outDir: dist }, preview: { port: 5000 + Math.floor(Math.random() * 900) }, logLevel: 'error' }), b = await launch(), page = await b.newPage({ viewport: { width: 1440, height: 900 } }); page.setDefaultTimeout(250000)
page.on('pageerror', e => console.log(String(e))); await page.addInitScript(() => localStorage.setItem('drowned-shift', JSON.stringify({ quality: 'high' }))); await page.goto(server.resolvedUrls.local[0] + '?check'); await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { polling: 100 })
await page.evaluate(() => { const s = __shift, c = s.ctx; s.hold()
  window.stand = (gun, x, y, z, yaw, pitch = 0) => { s.start(5); c.rules.step = () => {}; for (const d of c.world.doors) c.world.setDoor(d.id, true); const bot = s.input.bot = { move: { x: 0, y: 0 }, held: new Set(), tap: new Set(), yaw: 0, pitch: 0 }; if (c.weapons.current !== gun) c.weapons.give(gun); c.player.maxHealth = c.player.health = 1e6; c.player.position.set(x, y, z); s.run(1.5); bot.yaw = yaw - c.player.yaw; bot.pitch = pitch - c.player.pitch; s.run(1 / 60); bot.yaw = bot.pitch = 0; s.run(1); return bot }
  window.settle = (n = 40) => { for (let i = 0; i < n; i++) s.frame(1 / 60, i % 12 === 11); s.frame(0, true) }
  window.give = () => { const get = p => { window.__peek = p; __again(); return c.renderer.domElement.toDataURL('image/png') }; return { url: [get(1), get(0), get(2)] } } })
const all = {
  crates: () => { stand('sidearm', -20, 0, -4, 1.2, -0.3); settle(); return give() },
  boilers: () => { stand('pump', 9, 0, 9, 0.6, -0.15); settle(); return give() },
  quay: () => { stand('carbine', 17, 0, -9, -1.2, -0.25); settle(); return give() },
  hall: () => { stand('sidearm', -14.2, 0, -2.5, 0.15); settle(); return give() },
  aisle: () => { stand('sidearm', -12, 0, 14, 0.3); settle(); return give() },
  landing: () => { stand('sidearm', 6, 3.2, 1.6, 1.57); settle(); return give() },
  sea: () => { stand('sidearm', 12, 0, -3, 0.4); settle(); return give() },
  outside: () => { const s = __shift; s.input.bot = null; s.start(5, true); for (let i = 0; i < 60; i++) s.frame(1 / 60, i % 10 === 9); s.frame(0, true); return give() },
  gun: () => { const s = __shift, bot = stand('lever', -14.2, 0, -7, 0.9); bot.tap.add('fire'); s.run(1.2); bot.tap.add('reload'); s.run(0.75); settle(6); return give() },
  drowned: () => { const s = __shift, c = s.ctx, bot = stand('sidearm', -15, 0, -9, 0); for (const k of c.rules.boards.keys()) c.rules.boards.set(k, 0)
    const near = [...c.world.windows].sort((a, b) => a.position.distanceTo(c.player.position) - b.position.distanceTo(c.player.position)); for (const w of near.slice(0, 2)) c.zombies.spawn(w, { health: 4000, gait: 'walk', damage: 0 })
    const aim = () => { const l = c.zombies.list.map(z => [z.position.distanceTo(c.player.position), z]).sort((a, b) => a[0] - b[0])[0]; if (!l) return 99; const e = c.player.eye(c.player.position.clone()), q = l[1].position, dx = q.x - e.x, dz = q.z - e.z; let y = Math.atan2(-dx, -dz) - c.player.yaw; y = Math.atan2(Math.sin(y), Math.cos(y)); bot.yaw = y; bot.pitch = Math.atan2(q.y + 1.45 - e.y, Math.hypot(dx, dz)) - c.player.pitch; return l[0] }
    for (let i = 0; i < 3000 && aim() > 1.7; i++) s.run(1 / 60); aim(); s.run(1 / 60); bot.yaw = bot.pitch = 0; for (let i = 0; i < 30; i++) s.draw(i > 26 ? 1 / 60 : 0.001); return give() },
}
for (const [view, f] of Object.entries(all)) { if (only && !only.split(',').includes(view)) continue; const r = await page.evaluate(f); r.url.forEach((u, i) => fs.writeFileSync(`/tmp/claude-0/s/722491611239/scratchpad/tone/${view}-${name}${i}.png`, Buffer.from(u.split(',')[1], 'base64'))); console.log(view) }
await b.close(); await server.close()
