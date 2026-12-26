// node opening.mjs <dist> <out> [times...] : the opening, picture by picture
const [,, dist, out, ...times] = process.argv, root = '/home/user/ds-fx2'; process.chdir(root)
const { preview } = await import(root + '/node_modules/vite/dist/node/index.js'), { launch } = await import(root + '/tools/browser.mjs'), fs = await import('node:fs')
const server = await preview({ build: { outDir: dist }, preview: { port: 6000 + Math.floor(Math.random() * 900) }, logLevel: 'error' }), b = await launch(), page = await b.newPage({ viewport: { width: 1440, height: 900 } }); page.setDefaultTimeout(250000)
page.on('pageerror', e => console.log(String(e))); await page.addInitScript(() => localStorage.setItem('drowned-shift', JSON.stringify({ quality: 'high', cinematic: true }))); await page.goto(server.resolvedUrls.local[0] + '?check'); await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { polling: 100 })
await page.evaluate(() => { const s = __shift; s.hold(); s.input.bot = null; s.start(5, true) }); let t = 0
for (const at of (times.length ? times : ['0.1', '1', '1.9', '2.1', '3.4', '3.6', '4.3', '4.95']).map(Number)) {
  const r = await page.evaluate(n => { const s = __shift, c = s.ctx; for (let i = 0; i < n; i++) s.frame(1 / 60, i > n - 3 || i % 20 === 0); return { url: c.renderer.domElement.toDataURL('image/jpeg', 0.92), shot: c.fx.shot && +c.fx.shot.k.toFixed(2) } }, Math.round((at - t) * 60)); t = at
  fs.writeFileSync(`/tmp/claude-0/s/722491611239/scratchpad/shots/out/${out}-${at}.jpg`, Buffer.from(r.url.split(',')[1], 'base64')); console.log(at, r.shot) }
await b.close(); await server.close()
