// node last.mjs <dist> <seed> <nth> <out> : the shot of the nth last kill of a run, picture by picture
const [,, dist, seed = '1', nth = '1', out = 'last'] = process.argv, root = '/home/user/ds-fx2'; process.chdir(root)
const { preview } = await import(root + '/node_modules/vite/dist/node/index.js'), { launch } = await import(root + '/tools/browser.mjs'), fs = await import('node:fs')
const server = await preview({ build: { outDir: dist }, preview: { port: 6000 + Math.floor(Math.random() * 900) }, logLevel: 'error' }), b = await launch(), page = await b.newPage({ viewport: { width: 1440, height: 900 } }); page.setDefaultTimeout(560000)
page.on('console', m => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 300)) }); page.on('pageerror', e => console.log(String(e)))
await page.addInitScript(() => localStorage.setItem('drowned-shift', JSON.stringify({ quality: 'high', cinematic: true }))); await page.goto(server.resolvedUrls.local[0] + '?check'); await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { polling: 100 })
const START = process.argv[6] ?? 1e9
const info = await page.evaluate(async ([seed, nth, START]) => {
  const s = __shift, c = s.ctx; s.hold(); s.start(seed); s.pilot(true, { help: true, seed }); window.n = 0; window.was = null
  c.bus.on('moment', e => { if (e.kind === 'last' && ++window.n === nth) window.was = { now: c.now, tide: c.rules.tide, safe: e.safe, id: e.id, far: e.at.distanceTo(c.player.position), at: e.at.toArray(), eye: c.player.eye(e.at.clone()).toArray(), part: 0 } })
  const from = Number(START) ; for (let i = 0; i < 60000 && !window.was; i++) { s.frame(1 / 60, c.now > from && i % 4 === 0); if (i % 600 === 0) await new Promise(r => setTimeout(r)) }
  return window.was
}, [Number(seed), Number(nth), START]); console.log(JSON.stringify(info))
let t = 0; const shots = [0.05, 0.3, 0.55, 0.8, 1.1, 1.5, 2.0, 2.6]
for (const at of shots) {
  const r = await page.evaluate(n => { const s = __shift, c = s.ctx; for (let i = 0; i < n; i++) s.frame(1 / 60, i > n - 3); const z = c.zombies.list.find(z => z.id === window.was.id); return { url: c.renderer.domElement.toDataURL('image/jpeg', 0.9), now: +(c.now - window.was.now).toFixed(3), scale: +c.fx.timeScale.toFixed(2), shot: c.fx.shot && +c.fx.shot.k.toFixed(2), z: z && [z.state, ...z.position.toArray().map(v => +v.toFixed(2))], cam: c.camera.position.toArray().map(v => +v.toFixed(2)) } }, Math.round((at - t) * 60)); t = at
  fs.writeFileSync(`/tmp/claude-0/s/722491611239/scratchpad/shots/out/${out}-${at}.jpg`, Buffer.from(r.url.split(',')[1], 'base64')); delete r.url; console.log(at, JSON.stringify(r)) }
await b.close(); await server.close()
