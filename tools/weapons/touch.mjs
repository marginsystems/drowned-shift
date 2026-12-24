// Do the hands touch what they move? node tools/weapons/touch.mjs [--all] [weapon ...]. dev/player.html, no pictures.
// Steps through a whole reload from empty. Whenever a part that a hand carries is on its way, the gap between the two is measured:
// the smallest distance from a point of a hand to a point of the part, in millimetres, with l or r for the hand. A row shows fourteen
// moments of each part as step:gap, or every one with --all. An empty case or flare that flies out by itself has no hand near it, and that is right.
import { createServer } from 'vite'
import { launch, watch } from '../browser.mjs'
const all = process.argv.includes('--all'), only = process.argv.slice(2).filter(a => a !== '--all'), server = await createServer({ server: { port: 5223 }, logLevel: 'error' }); await server.listen()
const browser = await launch(), bad = []
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 200 } }); watch(page, bad)
  await page.goto(server.resolvedUrls.local[0] + 'dev/player.html?hold'); await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 60000 })
  for (const id of only.length ? only : await page.evaluate(() => Object.keys(window.dev.ctx.weapons.stats))) {
    console.log(await page.evaluate(([id, whole]) => {
      const { dev } = window, w = dev.ctx.weapons, all = Math.round(w.stats[id].reload * 60) + 30
      dev.keys.clear(); dev.ctx.player.reset(); w.reset(); w.give(id); dev.run(150)
      const arm = dev.ctx.scene.getObjectByName('gun in hand').children[0], gun = arm.children.find(c => c.visible), V = arm.position.constructor
      const find = n => { for (const c of gun.children) { const f = c.getObjectByName(n); if (f) return f } }
      const points = (node, most) => { const out = [], v = new V(); node?.traverse(o => { if (!o.isMesh) return; const at = o.geometry.attributes.position, by = Math.max(1, Math.floor(at.count / most)); const m = o.matrixWorld.clone().premultiply(node.matrixWorld.clone().invert()); for (let i = 0; i < at.count; i += by) out.push(v.fromBufferAttribute(at, i).applyMatrix4(m).clone()) }); return out }
      gun.updateWorldMatrix(true, true)
      const parts = ['mag', 'round', 'shell', 'bolt', 'lever', 'pump', 'cover'].map(n => [n, find(n)]).filter(p => p[1]).map(([n, node]) => ({ n, node, rest: node.position.clone(), turn: node.rotation.x, was: node.position.clone(), pts: points(node, 700) }))
      const hands = ['left', 'right'].map(n => ({ n, node: find(n) })).filter(h => h.node).map(h => ({ ...h, pts: points(h.node, 1500) })), a = new V(), b = new V()
      const s = w.slots[w.active]; s.mag = 0; dev.keys.tap('reload'); const trail = {}
      for (let i = 0; i < all; i++) {
        dev.advance(1 / 60, false); gun.updateWorldMatrix(true, true)
        for (const p of parts) {
          const move = p.node.position.distanceTo(p.was) + Math.abs(p.node.rotation.x - (p.wasX ?? p.turn)) * 0.05; p.was.copy(p.node.position); p.wasX = p.node.rotation.x
          if (!p.node.visible || move < 0.0008) continue
          let best = 9, by = ''
          for (const h of hands) { const m = h.node.matrixWorld.clone().invert().multiply(p.node.matrixWorld), q = p.pts.map(v => v.clone().applyMatrix4(m)); for (const x of h.pts) for (const y of q) { const d = x.distanceToSquared(y); if (d < best) { best = d; by = h.n } } }
          best = Math.sqrt(best) * 1000; (trail[p.n] ??= []).push(`${i}:${best.toFixed(0)}${by[0]}`)
        }
      }
      return id.padEnd(8) + ' ' + Object.entries(trail).map(([n, t]) => `${n} [${t.filter((_, i) => i % Math.ceil(t.length / (whole ? 1e9 : 14)) === 0).join(' ')}]`).join('\n         ')
    }, [id, all]))
  }
  if (bad.length) throw new Error(bad.join('\n'))
} finally { await browser.close(); await server.close() }
