import * as THREE from 'three'
import { afterEach, describe, expect, it } from 'vitest'
import { play, reload, pause, type Handled } from '../handled.ts'
import { V } from '../vector.ts'

afterEach(pause)

function told() {
  const was = new Map<string, number[]>(),
    all: Record<string, number> = { cover: 0, mag: 0, bolt: 0 },
    seen = { ...all },
    v = V(),
    eye = new THREE.Matrix4()
  let low = 0
  const inside = (at: THREE.Vector3) => {
    at.applyMatrix4(eye)
    return at.z < -0.02 && at.y / -at.z > low
  }

  const skin = (p: Handled) => {
    let there = false
    p.look.reach.root.traverse(o => {
      const m = o as THREE.SkinnedMesh
      if (m.isSkinnedMesh) m.skeleton.update()
      for (let i = 0; m.isSkinnedMesh && !there && i < m.geometry.getAttribute('position').count; i++)
        there = inside(m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld))
    })
    return there
  }
  return {
    all,
    seen,
    skin,
    look(this: void, p: Handled) {
      p.ctx.scene.updateMatrixWorld(true)
      eye.copy(p.ctx.camera.matrixWorld).invert()
      low = -Math.tan(THREE.MathUtils.degToRad(p.ctx.camera.fov / 2))
      let hand: boolean | undefined
      for (const name in all) {
        const o = p.model.parts.get(name)!.node,
          now = [
            ...o.position.toArray().map(x => x * 1000),
            ...[o.rotation.x, o.rotation.y, o.rotation.z].map(THREE.MathUtils.radToDeg),
          ],
          by = Math.max(...now.map((x, i) => Math.abs(x - (was.get(name) ?? now)[i])))
        was.set(name, now)
        all[name] += by
        if (by < 1e-6) continue
        let there = (hand ??= skin(p))
        o.traverse(o => {
          const at = (o as THREE.Mesh).geometry?.getAttribute('position')
          for (let i = 0; at && !there && i < at.count; i++)
            there = inside(v.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld))
        })
        if (there) seen[name] += by
      }
    },
  }
}

describe('the arms on the guns', () => {
  it.each([
    [true, 0, false],
    [false, 0, false],
    [true, 1, false],
    [false, 1, false],
    [true, 0, true],
    [false, 0, true],
  ])(
    'lmg, empty %s, level %i, fewer flashes %s: lid, box and bolt are moved by a hand in the picture, or all of it happens below the picture',
    async (empty, level, calm) => {
      const { all, seen, look } = told()
      await reload('lmg', empty, level, p => {
        p.ctx.settings.fewerFlashes = calm
        look(p)
      })
      if (process.env.TELL) console.log('told', empty, level, calm, JSON.stringify({ all, seen }))
      expect(all.mag, 'the box goes and comes').toBeGreaterThan(300)
      if (empty) expect(all.bolt, 'the bolt is drawn').toBeGreaterThan(100)
      if (calm) {
        for (const name in seen) expect(seen[name], `${name} in sight`).toBeLessThan(0.5)
        return
      }
      expect(seen.cover, 'the lid opens and shuts').toBeGreaterThan(100)
      expect(seen.mag, 'the box goes and comes').toBeGreaterThan(300)
      if (empty) expect(seen.bolt, 'the bolt is drawn').toBeGreaterThan(100)
    },
  )
  it('lmg: an empty box leaves without a belt, and the next one comes with it', async () => {
    let gone = 0,
      back = 0
    await reload('lmg', true, 0, p => {
      const box = p.model.parts.get('mag')!.node
      if (box.position.length() < 0.05) return
      if (p.look.last.left.t < 1.15) {
        gone++
        expect(p.model.spent, 'on the way out').toBe(true)
      } else if (p.look.last.left.t > 1.19) {
        back++
        expect(p.model.spent, 'on the way in').toBe(false)
      }
    })
    expect(gone).toBeGreaterThan(9)
    expect(back).toBeGreaterThan(9)
  })
  it.each([false, true])('lmg, fewer flashes %s: and the same while a jam is racked', async calm => {
    const { all, seen, skin, look } = told(),
      p = await play('lmg', 5),
      slot = p.slot
    slot.jam = 'felt'
    p.ctx.settings.fewerFlashes = calm
    for (let i = 0; i < 30; i++) p.step()
    look(p)
    expect(skin(p), 'at the hip the arms are in sight').toBe(true)
    p.keys.tap('fire')
    for (let i = 0; i < 90; i++) {
      p.step()
      look(p)
    }
    if (process.env.TELL) console.log('told jam', JSON.stringify({ all, seen }))
    expect(slot.jam).toBeUndefined()
    expect(all.bolt, 'the bolt is drawn').toBeGreaterThan(50)
    if (!calm) expect(seen.bolt, 'by a hand in the picture').toBeGreaterThan(50)
    else for (const name in seen) expect(seen[name], `${name} in sight`).toBeLessThan(0.5)
  })
})
