// node film.mjs out.png "setup js" "js per frame" frames cols w h [query]
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const { chromium } = createRequire('/home/user/drowned-shift/')('playwright-core')
const [out, setup, each, n, cols, w, h, query = '', X = 480, Y = 200] = process.argv.slice(2)
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: +w, height: +h } }); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('CON', m.text().slice(0, 600)) }); p.on('pageerror', e => console.log('ERR', e.message))
if (process.env.FREE) await p.route('**/local/**', r => r.fulfill({ status: 404, body: '' }));
await p.goto((process.env.URL ?? 'http://localhost:5210/') + '?check' + (/seed=/.test(query) ? '' : '&seed=7') + query); await p.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 100000 })
const run = js => p.evaluate(async js => { const s = window.__shift, c = s.ctx; return await (new (Object.getPrototypeOf(async function () {}).constructor)('s', 'c', 'G', js))(s, c, (window.G ??= {})) }, js)
await p.evaluate(() => { const s = window.__shift; s.hold(); s.start(+new URLSearchParams(location.search).get('seed')) }); console.log(JSON.stringify(await run(setup)))
await p.addStyleTag({ content: 'body *:not(canvas):not(:has(canvas)) { visibility: hidden !important }' }); const shots = []; for (let i = 0; i < +n; i++) { const r = await run(each); if (r) console.log(i, JSON.stringify(r)); await p.evaluate(() => window.__shift.draw(0)); shots.push((await p.screenshot({ clip: { x: 0, y: 0, width: +w, height: +h } })).toString('base64')) }
await b.close(); const { mkdtempSync } = await import('node:fs'), { execFileSync } = await import('node:child_process'), dir = mkdtempSync('/tmp/claude-0/s/404393145752/scratchpad/fr_'); shots.forEach((x, i) => writeFileSync(`${dir}/${i}.png`, Buffer.from(x, 'base64')))
execFileSync('python3', ['-c', `import sys
from PIL import Image
d, n, cols, w, h, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]), sys.argv[6]
o = Image.new('RGB', (w * cols, h * ((n + cols - 1) // cols)))
for i in range(n): o.paste(Image.open(f'{d}/{i}.png').convert('RGB'), (i % cols * w, i // cols * h))
o.save(out)`, dir, String(shots.length), cols, w, h, out]); execFileSync('rm', ['-r', dir])
