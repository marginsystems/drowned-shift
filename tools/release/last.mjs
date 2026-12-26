// The shot of the last of a tide, in real play: node last.mjs <dist> <out> [seed] [tides] [real|every] [port]
// real: the pilot plays, and every shot the game really shows is drawn four times. every: each kill asks for one, from wherever the pilot stands,
// and the way of the camera is laid against the triangles of the world and not against the game's own rays.
import { createRequire } from 'node:module'; import { mkdirSync, writeFileSync } from 'node:fs'; import http from 'node:http'; import { readFile } from 'node:fs/promises'; import { join } from 'node:path'
const { chromium } = createRequire(import.meta.url)('playwright-core')
const [dist, out, seed = '1', tides = '10', mode = 'real', port = '5688'] = process.argv.slice(2), types = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', webp: 'image/webp' }
mkdirSync(out, { recursive: true })
const server = http.createServer(async (q, r) => { const p = new URL(q.url, 'http://x').pathname; try { const b = await readFile(p.startsWith('/three/') ? join(new URL('../../node_modules/three/build', import.meta.url).pathname, p.slice(7)) : join(dist, p === '/' ? 'index.html' : p)); r.writeHead(200, { 'Content-Type': types[p === '/' ? 'html' : p.split('.').pop()] ?? 'application/octet-stream' }); r.end(b) } catch { r.writeHead(p === '/favicon.ico' ? 204 : 404); r.end() } }).listen(+port)
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 960, height: 600 } }), bad = []; page.setDefaultTimeout(300000)
page.on('pageerror', e => bad.push(String(e))); page.on('console', m => m.type() === 'error' && bad.push(m.text()))
await page.addInitScript(() => localStorage.setItem('drowned-shift', JSON.stringify({ quality: 'high', muted: true, cinematic: true })))
await page.goto(`http://localhost:${port}/?check`); await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { polling: 100, timeout: 300000 })
await page.evaluate(async ([seed, mode]) => {
  const THREE = await import('/three/three.module.js'), s = __shift, c = s.ctx, L = window.L = { shots: [], pics: [], asked: 0, safe: 0, kinds: {} }
  s.hold(); if (c.quality !== 'high') throw Error('not on high')
  let n = 0
  if (mode === 'every') c.bus.on('zombie:die', e => { if (n++ % 3 === 0 && !c.fx.shot) c.bus.emit('moment', { kind: 'last', at: e.point, id: e.id, dir: e.dir, safe: true }) })
  c.bus.on('moment', e => { L.kinds[e.kind] = (L.kinds[e.kind] ?? 0) + 1; if (e.kind === 'last') { L.asked++; if (e.safe) L.safe++; L.at = e.at.clone() } })
  let hurt = 0; c.bus.on('player:hurt', () => hurt++)
  s.start(+seed); s.pilot(true, { help: true, seed: +seed })
  // Everything of the house that hides what is behind it: no glass, no fog, no water, nobody.
  const solid = () => { const all = []; c.scene.traverseVisible(o => { if (!o.isMesh || o.isSkinnedMesh) return; const m = [].concat(o.material); if (m.every(m => m.transparent || m.depthWrite === false || m.blending !== 1)) return; let p = o, who = ''; while (p) { who = (p.name || '') + (who ? '/' + who : ''); p = p.parent } if (/zomb|drown|gun in hand|lamps|sky|sea|water|blood|gib|shell|spark|crowd/i.test(who)) return; o.updateWorldMatrix(true, false); all.push([o, who || o.type]) }); return all }
  const ray = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3(); let house = null
  window.wall = (a, b, less = 0) => { o.copy(a); d.copy(b).sub(a); const far = d.length() - less; if (far < 1e-3) return null; ray.set(o, d.normalize()); ray.near = 0; ray.far = far; ray.layers.enableAll()
    let near = null; for (const [m, who] of house) { const hits = []; try { m.raycast(ray, hits) } catch { continue } for (const h of hits) if (!near || h.distance < near.d) near = { d: h.distance, who } } return near }
  const V = c.camera.position.constructor, pose = () => { c.fx.away(true); const p = c.camera.position.clone(), q = c.camera.quaternion.clone(), f = c.camera.fov; c.fx.away(false); return { p, q, f } }
  let shot = null, marks = [], after = 0
  window.go = (tides, most, pics) => { const t = performance.now()
    while (performance.now() - t < most && s.screen() === 'play' && c.rules.tide <= tides) {
      const want = shot && shot.draw && marks.length && c.fx.shot && c.fx.shot.k >= marks[0], near = shot && shot.draw && shot.n++ % 6 === 0
      const h = c.player.health; hurt = 0; s.frame(1 / 60, !!(want || near))
      if (want) { marks.shift(); L.pics.push([`${String(L.shots.length).padStart(3, '0')}-t${c.rules.tide}-${Math.round((c.fx.shot?.k ?? 1) * 100)}`, c.renderer.domElement.toDataURL('image/jpeg', 0.85)]) }
      const now = c.fx.shot
      if (now && !shot) { shot = { draw: pics && (mode === 'real' || L.shots.length % 12 === 0), n: 0, tide: c.rules.tide, zone: c.world.zoneAt(c.player.position), body: L.at.clone(), eye: c.player.eye(new V()), way: [], hurt: 0, up: 0, seconds: now.seconds, now: c.now }; marks = [0.08, 0.35, 0.65, 0.95] }
      if (shot && now) { const q = pose(); shot.way.push(q); if (c.player.health < h || hurt) shot.hurt++; shot.up = Math.max(shot.up, c.zombies.list.filter(z => z.state !== 'dying' && z.state !== 'gone').length); shot.seconds = now.seconds }
      if (shot && !now) { // over: measure it
        house = solid(); const w = shot.way, hits = [], eye = c.player.eye(new V()), jump = shot.eye.distanceTo(w[0].p), cut = jump > 1.5; let from = cut ? w[0].p : shot.eye, out = 0, step = 0; for (let i = 1; i < w.length; i++) step = Math.max(step, w[i].p.distanceTo(w[i - 1].p))
        for (let i = 0; i < w.length; i += 6) { const p = w[i].p, hit = wall(from, p); if (hit) hits.push(['way', i, +hit.d.toFixed(2), hit.who]); from = p; if (c.world.zoneAt(p) === null) out++
          const look = new V(0, 0, -1).applyQuaternion(w[i].q), to = p.clone().addScaledVector(look, Math.max(0.2, p.distanceTo(shot.body) - 0.8)), h2 = wall(p, to); if (h2 && h2.d < 1) hits.push(['view', i, +h2.d.toFixed(2), h2.who]) }
        L.shots.push({ tide: shot.tide, zone: shot.zone, body: c.world.zoneAt(shot.body), cut, jump: +jump.toFixed(2), step: +step.toFixed(2), pictures: w.length, seconds: shot.seconds, far: +shot.eye.distanceTo(shot.body).toFixed(1), hurt: shot.hurt, up: shot.up, out, hits, back: c.camera.position.distanceTo(eye) < 0.2 }); shot = null; after = 60 }
      else if (after > 0 && !now) { after--; if ((c.player.health < h || hurt) && L.shots.length) L.shots.at(-1).soon = (L.shots.at(-1).soon ?? 0) + 1 }
    }
    const pics2 = L.pics.splice(0); return { tide: c.rules.tide, screen: s.screen(), done: c.rules.tide > tides, shots: L.shots.length, pics: pics2 } }
}, [seed, mode])
const t0 = Date.now(); let r, said = 0
do { r = await page.evaluate(([t, p]) => go(t, 2500, p), [+tides, process.env.PICS !== '0']); for (const [n, d] of r.pics) writeFileSync(join(out, `s${seed}-${n}.jpg`), Buffer.from(d.split(',')[1], 'base64')); if (Date.now() - said > 60000) { said = Date.now(); console.log(`  ${((said - t0) / 1000).toFixed(0)} s: tide ${r.tide}, ${r.shots} shots`) } } while (r.screen === 'play' && !r.done && Date.now() - t0 < 2400000)
const L = await page.evaluate(() => ({ shots: L.shots, asked: L.asked, safe: L.safe, kinds: L.kinds })), S = L.shots; writeFileSync(join(out, `s${seed}-${mode}.json`), JSON.stringify(L, null, 1))
const n = f => S.filter(f).length
console.log(`seed ${seed}, ${mode}: ${r.done ? 'done' : 'BROKE OFF'} at tide ${r.tide}; ${L.asked} asked, ${L.safe} safe, ${S.length} shots (${S.map(s => s.zone).reduce((m, z) => (m[z] = (m[z] ?? 0) + 1, m), {}) && JSON.stringify(S.reduce((m, s) => (m[s.zone] = (m[s.zone] ?? 0) + 1, m), {}))})`)
console.log(`through something: ${n(s => s.hits.some(h => h[0] === 'way'))}; something close in front of it: ${n(s => s.hits.some(h => h[0] === 'view'))}; outside the house: ${n(s => s.out)}; hurt meanwhile: ${n(s => s.hurt)}, in the second after: ${n(s => s.soon)}; somebody up: ${n(s => s.up)}; not back in the eyes: ${n(s => !s.back)}`)
console.log(`cuts: ${S.filter(s => s.cut).map(s => `tide ${s.tide} from ${s.zone} to ${s.body}, ${s.jump} m`).join('; ') || 'none'}; flights ${n(s => !s.cut)}, longest way in one picture ${Math.max(0, ...S.map(s => s.step))} m`)
const who = {}; for (const s of S) for (const h of s.hits) who[h[0] + ' ' + h[3]] = (who[h[0] + ' ' + h[3]] ?? 0) + 1; console.log(Object.entries(who).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `  ${v} × ${k}`).join('\n'))
console.log(bad.length ? 'errors ' + [...new Set(bad)].slice(0, 5).join(' | ') : 'no errors')
await browser.close(); server.close(); process.exit(r.done && !bad.length && !n(s => s.hits.some(h => h[0] === 'way') || s.out || (mode === 'real' && s.hurt) || !s.back) ? 0 : 1)
