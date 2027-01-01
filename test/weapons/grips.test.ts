import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { STEP } from '../../src/contract.ts'
import { HELDS } from '../../src/weapons/grips.ts'
import { GUNS } from '../../src/weapons/table.ts'
import { play, reload, pause, IDS, WAYS } from './handled.ts'
import { overlaps } from './overlap.ts'
import { metal } from './surface.ts'
import { V } from './vector.ts'

afterEach(pause)

it('holds each round and detachable magazine between a thumb and at least two fingers', async () => {
  const p = await play('sidearm', 5)
  for (const [id, take] of [
    ['sidearm', 'mag'],
    ['carbine', 'mag'],
    ['smg', 'gun'],
    ['lmg', 'box'],
    ['pump', 'shell'],
    ['pump', 'pair'],
    ['lever', 'shell'],
    ['flare', 'shell'],
    ['harpoon', 'spear'],
  ] as const) {
    const fit = p.look.known.get(id)!.told[`left ${take}`]
    expect(fit.touches[4], `${id} thumb`).toBe(true)
    expect(fit.touches.slice(0, 4).filter(Boolean).length, `${id} fingers`).toBeGreaterThanOrEqual(2)
  }
})

it('knows a place deep in thick metal from one outside', () => {
  const block = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.14)),
    hull = new THREE.Group(),
    far = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01))
  far.position.set(0.3, 0, 0)
  hull.add(block, far)
  hull.updateMatrixWorld(true)
  const out = metal(hull, new Set())
  expect(out(V(0.002, 0.001, 0.003)) * 1000).toBeCloseTo(-49, 0)
  expect(out(V(0, 0.047, 0)) * 1000).toBeCloseTo(-3, 1)
  expect(out(V(0.17, 0.001, 0.001))).toBeGreaterThan(0.1)
  expect(out(V(0.062, 0, 0)) * 1000).toBeCloseTo(2, 1)
})

describe('the arms on the guns', () => {
  it('lay every finger that touches a gun on its metal and none of them into it', async () => {
    const p = await play('sidearm', 5)
    for (const id of IDS)
      for (const [name, f] of Object.entries(p.look.known.get(id)!.told)) {
        const say = `${id} ${name} ${f.gaps.map(g => (g * 1000).toFixed(1)).join()}`
        if (process.env.TELL) console.log(say, f.touches)
        expect(Math.min(...f.gaps), say).toBeGreaterThan(-0.003)
        expect(f.touches.filter(Boolean).length, say).toBeGreaterThanOrEqual(3)
      }
  })
  it.each(IDS)(
    '%s: closes the three lower fingers of the right hand around the grip, and not around what stands in front of it',
    async id => {
      const p = await play(id, 1),
        root = p.model.root,
        m = p.look.reach.arms.right.mesh,
        front = HELDS[id].right.gun.trigger![2] + (id === 'lever' ? -0.08 : 0.0165),
        grip: THREE.Triangle[] = [],
        v = V(),
        on = V(),
        S = ['X', 'Y', 'Z', 'W'] as const

      p.ctx.scene.updateMatrixWorld(true)
      const back = root.matrixWorld.clone().invert(),
        ix = m.geometry.getAttribute('skinIndex'),
        w = m.geometry.getAttribute('skinWeight')
      p.model.metal.traverse(o => {
        const x = o as THREE.Mesh
        if (!x.isMesh) return
        const at = x.geometry.getAttribute('position'),
          n = x.geometry.index!,
          to = back.clone().multiply(x.matrixWorld)
        for (let i = 0; i < n.count; i += 3) {
          const q = [0, 1, 2].map(k =>
              V()
                .fromBufferAttribute(at, n.getX(i + k))
                .applyMatrix4(to),
            ) as [THREE.Vector3, THREE.Vector3, THREE.Vector3],
            t = new THREE.Triangle(...q)
          if (
            Math.min(...q.map(c => c.z)) > front &&
            Math.min(...q.map(c => c.y)) < (id === 'lever' ? 0 : -0.015) &&
            t.getArea() > 1e-10
          )
            grip.push(t)
        }
      })
      m.skeleton.update()
      const far = ['middle3_R', 'ring3_R', 'little3_R'].map(bone => {
        let sum = 0,
          n = 0
        for (let i = 0; i < ix.count; i += 3)
          if (S.some(k => m.skeleton.bones[ix[`get${k}`](i)].name === bone && w[`get${k}`](i) > 0.9)) {
            m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).applyMatrix4(back)
            let d = Infinity
            for (const t of grip) d = Math.min(d, t.closestPointToPoint(v, on).distanceTo(v))
            sum += d
            n++
          }
        return (sum / n) * 1000
      })

      if (process.env.TELL) console.log(id, 'tips', far.map(d => d.toFixed(1)).join(' '))
      for (const [i, d] of far.entries())
        expect(d, `finger ${i} of ${far.map(d => d.toFixed(1)).join(' ')}`).toBeLessThan(13)
    },
  )
})

it.each(IDS)(
  '%s: both hands clear the metal on every frame of a reload interrupted by the trigger or sights',
  async id => {
    const g = await play(id, 0),
      { keys, w } = g,
      r = GUNS[id].feel.reload,
      { look, worst } = overlaps(true)
    for (const ticks of [1, 3]) {
      keys.clear()
      w.reset()
      if (id !== 'sidearm') w.give(id)
      for (let i = 0; i < 60; i++) g.step()
      const quick = ticks === 3,
        slot = w.slots[w.active]!
      if (quick) w.setPerks(new Set(['quickhands']))
      slot.mag = quick ? 0 : Math.min(2, w.stats[id].mag - 1)
      slot.reserve = 60

      const aim = r.kind === 'mag' && quick
      const at =
        r.kind === 'single'
          ? r.open + r.each * (quick ? 1.55 : 0.55)
          : quick || !slot.mag
            ? r.in + r.rack + 0.01
            : id === 'sidearm'
              ? r.out * 0.8
              : r.in + 0.01
      const stop = Math.ceil(at / STEP / (quick ? 1.45 : 1))
      keys.tap('reload')
      const finish = id === 'pump' && r.kind === 'single' ? Math.ceil((r.each + r.close) / STEP) : 0
      for (let i = 0; i < stop + finish + 18; i++) {
        if (i === stop) {
          if (aim) keys.press('aim')
          else keys.tap('fire')
        }
        const draw = (i + 1) % ticks === 0
        g.step(draw ? ticks : 0)
        if (draw && i >= stop) await look(g, (i - stop) * STEP)
      }
      expect(w.reloading).toBe(0)
      expect(
        [...worst.values()].map(w => w.say),
        ticks + ' ticks',
      ).toEqual([])
    }
  },
  60000,
)

it.each(WAYS)(
  '%s, empty %s, level %i: no hand goes through the metal in any frame, nor through the other',
  async (id, empty, level) => {
    const { look, worst } = overlaps(id === 'pump' || id === 'sidearm')
    await reload(id, empty, level, look, 2)
    if (process.env.TELL)
      console.log(id, empty, level, [...worst.values()].map(w => `${w.say}, ${w.frames} looks`).join('\n'))
    expect([...worst.values()].map(w => w.say)).toEqual([])
  },
  90000,
)

it.each(IDS.filter(id => GUNS[id].feel.jam))(
  '%s: and in none while a jam is racked',
  async id => {
    const { look, worst } = overlaps(),
      g = await play(id, 5),
      slot = g.slot
    slot.jam = 'felt'
    g.keys.tap('fire')
    let near = 9,
      far = -9
    for (let i = 0; i < 50; i++) {
      g.step()
      await look(g, i * STEP)
      const z = g.model.parts.get('bolt')!.node.position.z
      near = Math.min(near, z)
      far = Math.max(far, z)
    }
    if (process.env.TELL) console.log(id, 'jam', [...worst.values()].map(w => `${w.say}, ${w.frames} looks`).join('\n'))
    expect(slot.jam).toBeUndefined()
    expect(far - near).toBeGreaterThan(0.03)
    expect([...worst.values()].map(w => w.say)).toEqual([])
  },
  90000,
)
