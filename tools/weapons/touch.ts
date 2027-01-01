// Do the hands touch what they move? node tools/weapons/touch.ts [--all] [weapon ...]. dev/player.html, no pictures.
// Steps through a whole reload from empty. Whenever a part that a hand carries is on its way, the gap between the two is measured:
// the smallest distance from a point of a hand to a point of the part, in millimetres, with l or r for the hand. A row shows fourteen
// moments of each part as step:gap, or every one with --all. The last row says how long nothing in the picture moves: no point of the gun
// or of a hand by more than 2 pixels a frame at 1440 x 900. An empty case or flare that flies out by itself has no hand near it, and that is right.
import type { BufferGeometry, Material, Mesh, Object3D, Vector3 } from 'three'
import { createServer } from 'vite'
import { launch, watch } from '../browser.ts'
import type { DevWindow } from './dev.d.ts'
declare const window: DevWindow
type Solid = Mesh<BufferGeometry, Material>
type Visit = (o: Object3D) => void
/** A part that a hand carries. */
interface Part {
  n: string
  node: Object3D
  rest: Vector3
  turn: number
  was: Vector3
  wasX?: number
  pts: Vector3[]
}
/** A mesh with its points, and where they were on the screen in the last frame. */
interface Seen {
  o: Solid
  pts: Vector3[]
  at?: Float32Array
  on?: boolean
  fresh?: boolean
}
const all = process.argv.includes('--all'),
  only = process.argv.slice(2).filter(a => a !== '--all'),
  server = await createServer({ server: { port: 5223 }, logLevel: 'error' })
await server.listen()
const browser = await launch(),
  bad: string[] = []
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 200 } })
  watch(page, bad)
  await page.goto(server.resolvedUrls!.local[0] + 'dev/player.html?hold')
  await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 60000 })
  for (const id of only.length ? only : await page.evaluate(() => Object.keys(window.dev.ctx.weapons.stats))) {
    console.log(
      await page.evaluate(
        ([id, whole]) => {
          const { dev } = window,
            w = dev.ctx.weapons,
            all = Math.round(w.stats[id].reload * 60) + 30
          dev.keys.clear()
          dev.ctx.player.reset()
          w.reset()
          w.give(id)
          dev.run(150)
          const arm = dev.ctx.scene.getObjectByName('gun in hand')!.children[0],
            gun = arm.children.find(c => c.visible)!,
            V = arm.position.constructor as typeof Vector3
          const find = (n: string) => {
            for (const c of gun.children) {
              const f = c.getObjectByName(n)
              if (f) return f
            }
            return undefined
          }
          const points = (node: Object3D | undefined, most: number) => {
            const out: Vector3[] = [],
              v = new V()
            node?.traverse(((o: Solid) => {
              if (!o.isMesh) return
              const at = o.geometry.attributes.position,
                by = Math.max(1, Math.floor(at.count / most))
              const m = o.matrixWorld.clone().premultiply(node.matrixWorld.clone().invert())
              for (let i = 0; i < at.count; i += by) out.push(v.fromBufferAttribute(at, i).applyMatrix4(m).clone())
            }) as Visit)
            return out
          }
          gun.updateWorldMatrix(true, true)
          const parts: Part[] = (
            ['mag', 'round', 'shell', 'bolt', 'lever', 'pump', 'cover'].map(n => [n, find(n)]).filter(p => p[1]) as [
              string,
              Object3D,
            ][]
          ).map(([n, node]) => ({
            n,
            node,
            rest: node.position.clone(),
            turn: node.rotation.x,
            was: node.position.clone(),
            pts: points(node, 700),
          }))
          const hands = ['left', 'right', 'pinch']
              .map(n => ({ n, node: find(n) }))
              .filter(h => h.node)
              .map(h => ({ ...h, pts: points(h.node, 1500) })),
            a = new V()
          const s = w.slots[w.active]!
          s.mag = 0
          dev.keys.tap('reload')
          const trail: Record<string, string[]> = {}
          const solid: Seen[] = [],
            grown = 450 / Math.tan((26 / 180) * Math.PI),
            back = dev.ctx.camera.matrixWorldInverse
          gun.traverse(((o: Solid) => {
            if (o.isMesh && !o.material.transparent && o.material.blending !== 2) solid.push({ o, pts: points(o, 160) })
          }) as Visit)
          let still = 0,
            longest = 0,
            total = 0,
            time = 0,
            where = 0,
            jump = 0
          const seen = (o: Object3D | null) => {
            for (; o && o !== gun; o = o.parent) if (!o.visible) return false
            return true
          }
          const stir = () => {
            let most = 0
            dev.ctx.camera.updateMatrixWorld(true)
            for (const m of solid) {
              const was = m.at,
                now = (m.at = new Float32Array(m.pts.length * 2).fill(NaN))
              const on = seen(m.o),
                old = m.on
              m.on = on
              if (on === false && old && /left|pinch/.test(m.o.name + m.o.parent!.name))
                jump = Math.max(jump, was!.filter(v => v === v).length / 2)
              if (!on) continue
              if (old === false && /left|pinch/.test(m.o.name + m.o.parent!.name)) m.fresh = true
              const to = m.o.matrixWorld.clone().premultiply(back)
              m.pts.forEach((v, i) => {
                a.copy(v).applyMatrix4(to)
                if (a.z > -0.03) return
                const x = (a.x / -a.z) * grown,
                  y = (a.y / -a.z) * grown
                if (Math.abs(x) > 720 || Math.abs(y) > 450) return
                now[i * 2] = x
                now[i * 2 + 1] = y
                if (was) {
                  const d = Math.hypot(x - was[i * 2], y - was[i * 2 + 1])
                  if (d > most) most = d
                }
              })
              if (m.fresh) {
                m.fresh = false
                jump = Math.max(jump, now.filter(v => v === v).length / 2)
              }
            }
            return most
          }
          for (let i = 0; i < all; i++) {
            dev.advance(1 / 60, false)
            gun.updateWorldMatrix(true, true)
            if ((w.reloading > 0 && w.reloading < 1) || i < 3) {
              time++
              if (stir() < 2 && i) {
                still++
                total++
                if (still > longest) {
                  longest = still
                  where = i
                }
              } else still = 0
            }
            for (const p of parts) {
              const move = p.node.position.distanceTo(p.was) + Math.abs(p.node.rotation.x - (p.wasX ?? p.turn)) * 0.05
              p.was.copy(p.node.position)
              p.wasX = p.node.rotation.x
              if (!p.node.visible || move < 0.0008) continue
              let best = 9,
                by = ''
              for (const h of hands) {
                if (!h.node!.visible) continue
                const m = h.node!.matrixWorld.clone().invert().multiply(p.node.matrixWorld),
                  q = p.pts.map(v => v.clone().applyMatrix4(m))
                for (const x of h.pts)
                  for (const y of q) {
                    const d = x.distanceToSquared(y)
                    if (d < best) {
                      best = d
                      by = h.n
                    }
                  }
              }
              best = Math.sqrt(best) * 1000
              ;(trail[p.n] ??= []).push(`${i}:${best.toFixed(0)}${by[0]}`)
            }
          }
          const sum = `still   longest ${(longest / 60).toFixed(2)} s, up to step ${where}, in all ${(total / 60).toFixed(2)} s of ${(time / 60).toFixed(2)} s; most points of a hand on screen while the hands change: ${jump} of 160`
          return (
            id.padEnd(8) +
            ' ' +
            Object.entries(trail)
              .map(
                ([n, t]) =>
                  `${n} [${t.filter((_, i) => i % Math.ceil(t.length / (whole ? 1e9 : 14)) === 0).join(' ')}]`,
              )
              .concat(sum)
              .join('\n         ')
          )
        },
        [id, all] as const,
      ),
    )
  }
  if (bad.length) throw new Error(bad.join('\n'))
} finally {
  await browser.close()
  await server.close()
}
