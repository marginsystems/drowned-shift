// late.mjs <dist> <out> [group,...] [seconds]: a first visit where the files of one part come late, on high. Every start has to give no error and the same picture as a start with no part late.
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { readdirSync, mkdirSync, writeFileSync } from 'node:fs'; import { join } from 'node:path'
import { launch, watch } from '../browser.mjs'
const [dist, out, only, late = '4'] = process.argv.slice(2); mkdirSync(out, { recursive: true })
const parts = readdirSync(dist, { withFileTypes: true }).filter(d => d.isDirectory() && d.name !== 'assets').map(d => d.name)
const groups = ['none', ...parts, ...parts.map(p => 'all but ' + p)].filter(g => !only || only.split(',').includes(g))
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', webp: 'image/webp', jpg: 'image/jpeg' }
const slow = (group, part) => part && parts.includes(part) && (group.startsWith('all but ') ? part !== group.slice(8) : part === group)
const server = http.createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x'), [, i, ...rest] = u.pathname.split('/'), path = rest.join('/') || 'index.html', group = groups[+i]
  if (!group) { r.writeHead(404); return r.end() }
  if (slow(group, rest[0])) await new Promise(f => setTimeout(f, Number(late) * 1000))
  try { const b = await readFile(join(dist, path)); r.writeHead(200, { 'Content-Type': types[path.split('.').pop()] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(b) } catch { r.writeHead(404); r.end() }
}); await new Promise(f => server.listen(0, f)); const port = server.address().port
let failed = 0; const base = {}
async function visit(i) {
  const group = groups[i], bad = [], browser = await launch(), page = await browser.newPage({ viewport: { width: 640, height: 400 } }); watch(page, bad); page.setDefaultTimeout(240000)
  try {
    await page.addInitScript(() => localStorage.setItem('drowned-shift', JSON.stringify({ quality: 'high' })))
    const began = Date.now(); await page.goto(`http://localhost:${port}/${i}/?check`); await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { polling: 200 }); const menu = ((Date.now() - began) / 1000).toFixed(0)
    const r = await page.evaluate(() => {
      const s = __shift, c = s.ctx, urls = {}; s.hold(); s.start(5); c.rules.step = () => {}
      s.input.bot = { move: { x: 0, y: 0 }, held: new Set(), tap: new Set(), yaw: 0, pitch: 0 }
      for (const gun of Object.keys(c.weapons.stats)) { if (c.weapons.current !== gun) c.weapons.give(gun); s.run(1.5); for (let k = 0; k < 3; k++) s.draw(1 / 60); urls[gun] = c.renderer.domElement.toDataURL('image/png') }
      const small = u => new Promise(f => { const m = new Image(); m.onload = () => { const v = document.createElement('canvas'); v.width = 160; v.height = 100; const x = v.getContext('2d'); x.drawImage(m, 0, 0, 160, 100); f([...x.getImageData(0, 0, 160, 100).data].filter((_, i) => i % 4 < 3)) }; m.src = u })
      return Promise.all(Object.entries(urls).map(async ([g, u]) => [g, u, await small(u)]))
    })
    const gl = await page.evaluate(() => __shift.ctx.renderer.info.programs.filter(p => p.diagnostics && !p.diagnostics.runnable).map(p => p.name))
    const off = []
    for (const [g, url, small] of r) { if (group === 'none') base[g] = small; else if (base[g]) { let n = 0; for (let k = 0; k < small.length; k += 3) if (Math.abs(small[k] - base[g][k]) + Math.abs(small[k + 1] - base[g][k + 1]) + Math.abs(small[k + 2] - base[g][k + 2]) > 45) n++; if (n > 160) off.push(`${g} ${(n / 160).toFixed(0)} %`) } if (g === r[0][0] || off.at(-1)?.startsWith(g + ' ')) writeFileSync(`${out}/${group.replaceAll(' ', '-')}-${g}.png`, Buffer.from(url.split(',')[1], 'base64')) }
    const ok = !bad.length && !gl.length && !off.length && r.length >= 8; if (!ok) failed++
    console.log(`${ok ? 'ok ' : 'NOT'} late: ${group.padEnd(20)} menu after ${menu} s, ${r.length} guns, errors ${bad.length}, broken shaders ${gl.length}${off.length ? ', picture differs: ' + off.join(', ') : ''}${bad.length ? '\n    ' + [...new Set(bad.map(b => b.replace(/\s+/g, ' ').slice(0, 260)))].slice(0, 3).join('\n    ') : ''}`)
  } catch (e) { failed++; console.log(`NOT late: ${group} ${e.message.slice(0, 300)}`) } finally { await browser.close() }
}
if (groups[0] === 'none') await visit(0)
const next = groups.map((_, i) => i).filter(i => groups[i] !== 'none'); await Promise.all(Array.from({ length: Number(process.env.PAGES ?? 2) }, async () => { while (next.length) await visit(next.shift()) }))
server.close(); console.log(failed ? `${failed} of ${groups.length} starts failed` : `all ${groups.length} starts fine`); process.exit(failed ? 1 : 0)
