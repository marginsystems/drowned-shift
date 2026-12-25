// Does the picture flash more than people with photosensitive epilepsy can take? Plays what flashes in the built game, draws every
// sixtieth of a second of it (every thirtieth where nothing is faster) and counts, as WCAG 2.3.1 says: a flash is a pair of opposing changes of 0.1 or more in relative
// luminance, the darker of the two under 0.8. No more than three in any second, unless they cover less than a quarter of every
// 10 degrees of the view, which is a window of 341 by 256 points in a view of 1024 by 768. Run `npm run build` first.
//   node tools/flashes.mjs [--only storm,power,stutter,blast,smg,...] [--at slip,...] [--fewer] [--shake 1] [--size 256x160] [--dist dir] [--json file]
// --fewer switches the setting for fewer flashes on, --shake is the one for camera shake: with 0 the view stands still when a gun goes off, and
// what is left is light. Bright edges that jump with the view count too. Exit code 1 when something is over the limit.
// It does not look for saturated red, and not at what the interface draws over the picture.
import { writeFileSync } from 'node:fs'
import { preview } from 'vite'
import { launch, watch } from './browser.mjs'

const arg = (name, or) => { const i = process.argv.indexOf('--' + name); return i < 0 ? or : process.argv[i + 1] }
const [width, height] = arg('size', '256x160').split('x').map(Number), fewer = process.argv.includes('--fewer'), shake = Number(arg('shake', 1)), only = arg('only')?.split(','), where = arg('at')?.split(',')
const GUNS = ['smg', 'sidearm', 'lmg', 'carbine', 'pump'], SCENES = ['storm', 'power', 'stutter', 'blast', ...GUNS].filter(s => !only || only.includes(s))
/** Where the player stands: the four rooms, and in front of the ways to the sea, where the storm is brightest. */
const PLACES = Object.entries({ hall: [-15, -11, 0.35], cold: [-12, 14, 0.3], boiler: [10, 7, 2.6], slip: [12, -3, 0.4], window: 'packing', sea: 'slip' }).filter(([n]) => !where || where.includes(n))
if (!SCENES.length || !PLACES.length) { console.error('nothing to look at'); process.exit(1) }

/** Runs in the page. Counts the changes of every point and keeps the worst second. */
function counter(rate) {
  const canvas = __shift.ctx.renderer.domElement, gl = __shift.ctx.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, all = w * h
  const raw = new Uint8Array(all * 4), line = new Float32Array(256), hi = new Float32Array(all).fill(-1), lo = new Float32Array(all).fill(2), way = new Int8Array(all), past = Array.from({ length: rate }, () => new Uint8Array(all)), sum = new Uint8Array(all)
  for (let i = 0; i < 256; i++) { const c = i / 255; line[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
  // WCAG's window is a third of the view across and a third of it down, whatever its shape.
  const ww = Math.round(w * 341 / 1024), wh = Math.round(h * 256 / 768), table = new Uint32Array((w + 1) * (h + 1))
  const worst = (least) => { // the largest share of a window in which every point has at least so many changes
    for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) { if (sum[y * w + x] >= least) row++; table[(y + 1) * (w + 1) + x + 1] = table[y * (w + 1) + x + 1] + row }
    let most = 0; for (let y = 0; y + wh <= h; y += 2) for (let x = 0; x + ww <= w; x += 2) most = Math.max(most, table[(y + wh) * (w + 1) + x + ww] - table[y * (w + 1) + x + ww] - table[(y + wh) * (w + 1) + x] + table[y * (w + 1) + x])
    return most / (ww * wh)
  }
  let n = 0; const result = { share: [0, 0, 0, 0, 0, 0, 0, 0, 0], frames: 0, mean: [] }
  return {
    result, canvas,
    look() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, raw)
      const now = past[n++ % rate]; let mean = 0
      for (let i = 0; i < all; i++) {
        sum[i] -= now[i]; now[i] = 0
        const l = 0.2126 * line[raw[i * 4]] + 0.7152 * line[raw[i * 4 + 1]] + 0.0722 * line[raw[i * 4 + 2]]; mean += l
        // Up and down with a slack of 0.1: a change counts once the light has gone that far from where it last turned.
        if (l > hi[i]) hi[i] = l; if (l < lo[i]) lo[i] = l
        if (way[i] <= 0 && l - lo[i] >= 0.1 && lo[i] < 0.8) { if (n > 1) now[i] = 1; way[i] = 1; hi[i] = l } else if (way[i] >= 0 && hi[i] - l >= 0.1 && l < 0.8) { if (n > 1) now[i] = 1; way[i] = -1; lo[i] = l }
        sum[i] += now[i]
      }
      result.frames++; result.mean.push(mean / all)
      // share[k]: k flashes in a second, that is 2 k changes. share[0] is not used.
      for (let k = 1; k < result.share.length; k++) { const s = worst(k * 2); if (s > result.share[k]) result.share[k] = s; if (!s) break }
    },
  }
}

const server = await preview({ build: { outDir: arg('dist', 'dist') }, preview: { port: 5000 + Math.floor(Math.random() * 900) }, logLevel: 'error' }), bad = [], rows = [], began = performance.now()
// Every place has a browser of its own: the pages of one share one thread that draws.
const visit = async ([place, at]) => {
  const browser = await launch(); try { await look(await browser.newPage({ viewport: { width, height } }), place, at) } finally { await browser.close() }
}
async function look(page, place, at) {
  watch(page, bad); page.setDefaultTimeout(300000)
  await page.addInitScript(o => localStorage.setItem('drowned-shift', JSON.stringify({ quality: 'high', ...o })), { fewerFlashes: fewer, shake })
  await page.goto(server.resolvedUrls.local[0] + '?check'); await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 300000, polling: 100 })
  await page.evaluate(([at, counter, fewer]) => {
    const s = __shift, c = s.ctx, moon = c.scene.getObjectByName('lamps').children.find(l => l.isDirectionalLight), spots = c.scene.getObjectByName('lamps').children.filter(l => l.isSpotLight)
    s.hold(); c.rules.step = () => {}; window.counter = (0, eval)('(' + counter + ')')
    const stand = () => {
      s.start(5); for (const d of c.world.doors) c.world.setDoor(d.id, true)
      let yaw = at[2]
      if (typeof at === 'string') { const w = c.world.windows.find(w => w.zone.startsWith(at) && (at !== 'slip' || w.open)) ?? c.world.windows.find(w => w.open), x = w.inside.x - w.outside.x, z = w.inside.z - w.outside.z, l = Math.hypot(x, z); c.player.position.set(w.inside.x + x / l * 1.2, w.position.y, w.inside.z + z / l * 1.2); yaw = Math.atan2(x, z) } else c.player.position.set(at[0], 0, at[1])
      s.input.bot = window.bot = { move: { x: 0, y: 0 }, held: new Set(), tap: new Set(), yaw, pitch: 0 }
    }
    /** Runs to a moment and back, since the same seed and the same steps always play the same. */
    const until = (tide, found, most, before = 0.1) => { stand(); c.world.setTide(tide); s.run(1); s.draw(0) /* or the lamps near the eye are still those of the menu */; s.run(15); let n = 0; while (!found() && n++ < most * 60) s.run(1 / 60, 60); if (n > most * 60) return false; const t = c.now; stand(); c.world.setTide(tide); s.run(t - before, 20); return true }
    window.scene = name => {
      window.begin = () => {}
      // From the dark to the flash itself, and not to one of its echoes: the first step of it is six times as bright as the moon, or a third brighter with the setting on.
      if (name === 'storm') { let dark = 1e9, was = 1e9; return until(1, () => { const l = moon.intensity, up = l > dark * (fewer ? 1.3 : 4) && was < dark * 1.3; dark = Math.min(dark, l); was = l; return up }, 240, fewer ? 0.8 : 0.1) ? fewer ? 80 : 40 : 0 }
      if (name === 'stutter') { let last = 0, turns = []; return until(1, () => { const l = spots.reduce((a, b) => b.intensity && b.position.distanceTo(c.player.position) < a.position.distanceTo(c.player.position) ? b : a).intensity; if (last && Math.abs(l - last) > last * 0.3) turns.push(c.now); last = l; turns = turns.filter(t => c.now - t < 1); return turns.length >= 4 }, 240, 1.1) ? 66 : 0 }
      stand(); s.run(1.5)
      if (name === 'power') { window.begin = () => c.bus.emit('tide:start', { tide: 1 }); return 104 }
      if (name === 'blast') { const e = c.player.eye(c.player.position.clone()), d = c.player.look(c.player.position.clone()), hit = c.world.ray(e, d, 5); e.addScaledVector(d, hit ? hit.distance - 0.4 : 5); e.y = 0.6; window.begin = () => c.bus.emit('blast', { at: e, radius: 3.4, weapon: 'flare' }); return 100 } // its light takes 1.1 s to go
      if (c.weapons.current !== name) c.weapons.give(name); s.run(1.5); return 72
    }
  }, [at, counter.toString(), fewer])
  for (const scene of SCENES) {
    const r = await page.evaluate(async scene => {
      const s = __shift, frames = window.scene(scene); if (!frames) return null
      const gun = !!s.ctx.weapons.stats[scene], slow = !gun && scene !== 'blast', count = window.counter(slow ? 30 : 60)
      if (!gun && scene !== 'power' && scene !== 'blast') s.draw(0) // the eye gets used to the place first
      for (let i = 0; i < 3; i++) s.draw(0.001)
      count.look(); window.begin() // It has to see the dark before the light, or it misses half of the flash.
      for (let i = 0; i < frames; i++) {
        if (gun) { if (i === 4 || !s.ctx.weapons.stats[scene].auto && i % 8 === 4) { bot.held.add('fire'); bot.tap.add('fire') } else if (!s.ctx.weapons.stats[scene].auto) bot.held.delete('fire') }
        if (slow) s.run(1 / 60, 60); s.draw(1 / 60)
        count.look() // before the page gets a turn: the browser wipes the picture then
        if (i % 10 === 9) await new Promise(r => setTimeout(r))
      }
      bot.held.clear(); return count.result
    }, scene)
    if (!r) { rows.push({ place, scene, missing: true }); continue }
    if (Math.min(...r.mean) === 0) bad.push(`${place}, ${scene}: a picture was black, so this counts for nothing`)
    // How many flashes a quarter of a window gets in the worst second.
    const flashes = r.share.reduce((m, v, k) => k && v >= 0.25 ? k : m, 0)
    if (process.argv.includes('--loud')) console.log(`  ${((performance.now() - began) / 1000).toFixed(0)} s: ${place} ${scene} ${flashes} ${r.share.map(v => Math.round(v * 100)).join(' ')}`)
    rows.push({ place, scene, flashes, one: r.share[1], over: r.share[4], share: r.share, mean: [Math.min(...r.mean), Math.max(...r.mean)], fine: flashes <= 3 })
  }
}
try { const next = [...PLACES]; await Promise.all([0, 1, 2].map(async () => { while (next.length) await visit(next.shift()) })) } finally { await server.close() }

const pc = v => String(Math.round(v * 100)).padStart(4) + ' %'
console.log(`${fewer ? 'fewer flashes, ' : ''}${shake === 1 ? '' : `camera shake ${shake}, `}${width} by ${height}. In the worst second and the worst window of 10 degrees: how many flashes a quarter of it gets (3 at most), and how much of it gets one, and more than three`)
for (const s of SCENES) for (const [p] of PLACES) { const r = rows.find(r => r.scene === s && r.place === p); if (r) console.log(r.missing ? `--   ${s.padEnd(9)}${p.padEnd(8)} did not happen` : `${r.fine ? 'ok ' : 'OVER'} ${s.padEnd(9)}${p.padEnd(8)}${String(r.flashes).padStart(2)}   one ${pc(r.one)}   more than three ${pc(r.over)}   light of the picture ${r.mean.map(m => m.toFixed(3)).join(' to ')}`) }
if (arg('json')) writeFileSync(arg('json'), JSON.stringify(rows, null, 1))
if (bad.length) console.log('errors:\n' + bad.slice(0, 5).join('\n'))
process.exitCode = bad.length || rows.some(r => !r.missing && !r.fine) ? 1 : 0
