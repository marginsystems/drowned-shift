// node set.mjs <dist> <door id | crate id> <out> [player along] [player out] [times…] : the door opens, or the crane finds a harpoon gun, in slack water
const [,, dist, what, out, along = '0.3', far = '1.5', ...times] = process.argv, root = '/home/user/ds-fx2'; process.chdir(root)
const { preview } = await import(root + '/node_modules/vite/dist/node/index.js'), { launch } = await import(root + '/tools/browser.mjs'), fs = await import('node:fs')
const server = await preview({ build: { outDir: dist }, preview: { port: 6000 + Math.floor(Math.random() * 900) }, logLevel: 'error' }), b = await launch(), page = await b.newPage({ viewport: { width: 1440, height: 900 } }); page.setDefaultTimeout(400000)
page.on('pageerror', e => console.log(String(e))); page.on('console', m => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 300)) })
await page.addInitScript(() => localStorage.setItem('drowned-shift', JSON.stringify({ quality: 'high', cinematic: true }))); await page.goto(server.resolvedUrls.local[0] + '?check'); await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { polling: 100 })
const info = await page.evaluate(([what, along, far]) => {
  const s = __shift, c = s.ctx; s.hold(); s.start(5); const door = c.world.doors.find(d => d.id === what), crane = c.world.crates.find(d => d.id === what), at = door ?? crane
  c.rules.step = () => {}; window.V = c.player.position.constructor
  if (crane) for (const d of c.world.doors) { c.rules.openDoors.add(d.id); c.world.setDoor(d.id, true) }
  const f = [-Math.sin(at.yaw), -Math.cos(at.yaw)], side = [-Math.cos(at.yaw), Math.sin(at.yaw)], off = Number(far), al = Number(along)
  c.player.position.set(at.position.x + f[0] * off + side[0] * al, at.position.y, at.position.z + f[1] * off + side[1] * al)
  s.input.bot = { move: { x: 0, y: 0 }, held: new Set(), tap: new Set(), yaw: at.yaw + Math.PI - c.player.yaw, pitch: -0.05 }
  if (crane && what !== 'crane-dock') c.bus.emit('crate', { stage: 'move', at: at.position.clone(), seconds: 4 })
  s.run(1); c.bus.emit('tide:start', { tide: 3 }); s.run(1); c.bus.emit('tide:clear', { tide: 3, slack: 12 }); s.run(0.5)
  for (let i = 0; i < 30; i++) s.frame(1 / 60, i > 27)
  window.go = () => { const e = at.position.clone()
    if (door) { c.rules.openDoors.add(door.id); c.bus.emit('door:open', { door: door.id, at: e }) } else c.bus.emit('crate', { stage: 'lift', at: e, seconds: 2.4 }) }
  window.crane = crane; go(); return { p: c.player.position.toArray(), yaw: c.player.yaw }
}, [what, along, far]); console.log(JSON.stringify(info))
let t = 0
const door = await page.evaluate(() => !window.crane)
if (!door) await page.evaluate(() => { const s = __shift, c = s.ctx, e = crane.position.clone(); for (let i = 0; i < 144; i++) s.frame(1 / 60, false); c.bus.emit('crate', { stage: 'roll', weapon: 'harpoon', at: e, seconds: 3.2 }) })
for (const at of (times.length ? times : door ? ['0.2', '0.5', '0.9', '1.3', '1.8', '2.3', '2.9', '3.3'] : ['2.4', '2.75', '3.1', '3.5', '3.9', '4.4', '5', '5.3']).map(Number)) {
  const r = await page.evaluate(([n, t, isDoor]) => { const s = __shift, c = s.ctx; for (let i = 0; i < n; i++) { if (!isDoor && Math.abs(t + i / 60 - 3.2) < 1 / 120) c.bus.emit('crate', { stage: 'offer', weapon: 'harpoon', at: crane.position.clone(), seconds: 10 }); s.frame(1 / 60, i > n - 3) } const e = c.player.eye(new V()); return { url: c.renderer.domElement.toDataURL('image/jpeg', 0.92), shot: c.fx.shot && [c.fx.shot.kind, +c.fx.shot.k.toFixed(2)], p: c.player.position.toArray().map(v => +v.toFixed(2)) } }, [Math.round((at - t) * 60), t, door]); t = at
  fs.writeFileSync(`/tmp/claude-0/s/722491611239/scratchpad/shots/out/${out}-${at}.jpg`, Buffer.from(r.url.split(',')[1], 'base64')); delete r.url; console.log(at, JSON.stringify(r)) }
await b.close(); await server.close()
