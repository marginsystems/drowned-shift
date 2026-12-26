// How long a build takes to load and to get to its menu, one after the other: node load.mjs <rounds> <dist> <dist> ...
import { createRequire } from 'node:module'; import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { join } from 'node:path'
const { chromium } = createRequire(import.meta.url)('playwright-core')
const [rounds, ...dists] = process.argv.slice(2), types = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', webp: 'image/webp' }, rows = {}
for (let i = 0; i < +rounds; i++) for (const dist of dists) for (const [kind, q, viewport] of [['player', '', { width: 1280, height: 720 }], ['check', '?check=blind', { width: 320, height: 180 }]]) {
  const server = http.createServer(async (q, r) => { const p = new URL(q.url, 'http://x').pathname; try { const b = await readFile(join(dist, p === '/' ? 'index.html' : p)); r.writeHead(200, { 'Content-Type': types[p === '/' ? 'html' : p.split('.').pop()] ?? 'application/octet-stream' }); r.end(b) } catch { r.writeHead(p === '/favicon.ico' ? 204 : 404); r.end() } }).listen(5699)
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), page = await browser.newPage({ viewport }); page.setDefaultTimeout(180000)
  await page.addInitScript(() => localStorage.setItem('drowned-shift', JSON.stringify({ quality: 'high', muted: true })))
  const t = performance.now(), s = () => +((performance.now() - t) / 1000).toFixed(1); await page.goto('http://localhost:5699/' + q, { waitUntil: 'load', timeout: 180000 }); const load = s()
  await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { polling: 100, timeout: 180000 }); const menu = s(); await browser.close(); server.close(); server.closeAllConnections()
  const k = dist.split('/').pop() + ' ' + kind; (rows[k] ??= []).push([load, menu]); console.log(k, 'load', load, 'menu', menu)
}
for (const [k, v] of Object.entries(rows)) { const m = i => v.map(r => r[i]).sort((a, b) => a - b)[v.length >> 1]; console.log(`${k}: middle load ${m(0)} s, menu ${m(1)} s (${v.map(r => r[1]).join(', ')})`) }
