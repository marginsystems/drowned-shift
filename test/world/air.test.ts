import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { GUN_DEPTH } from '../../src/fx/contact.ts'
import { createAir } from '../../src/world/air.ts'
import { HIGH, MOON, WALL, WINDOW, WINDOWS } from '../../src/world/layout.ts'

describe('the moonlight in the air', () => {
  const air = createAir({}, { value: 0 }),
    g = (air.group.getObjectByName('shafts') as THREE.Mesh).geometry as THREE.InstancedBufferGeometry
  const way = new THREE.Vector3(...MOON).normalize(),
    at = new THREE.Vector3(),
    get = (name: string) => g.getAttribute(name) as THREE.BufferAttribute
  /** Every opening that the moon could shine through: its wall, and its lower corner. */
  const open = [
    ...WINDOWS.filter(w => !w.open).map(w => {
      const x = Math.abs(Math.sin(w.yaw)) < 0.5
      return { x, wall: w.at[x ? 2 : 0], a: w.at[x ? 0 : 2] - w.width / 2, y: WINDOW.sill, top: WINDOW.top }
    }),
    ...HIGH.map(h => ({ x: h.axis === 'x', wall: h.wall, a: h.at - h.w / 2, y: h.y0, top: h.y1 })),
  ]
  it('begins before the planks of a window, or they show where the wall behind them ends, and is still the light of that window', () => {
    const met = new Set<number>()
    for (let i = 0; i < g.instanceCount; i++) {
      at.fromBufferAttribute(get('origin'), i)
      // Back along the light one comes to the corner of one opening.
      const k = open.findIndex(o => {
          const s = ((o.x ? at.z : at.x) - o.wall) / (o.x ? way.z : way.x),
            p = at.clone().addScaledVector(way, -s)
          return s > 0 && Math.abs((o.x ? p.x : p.z) - o.a) < 1e-4 && Math.abs(p.y - o.y) < 1e-4
        }),
        o = open[k]!
      expect(k, `shaft ${i} belongs to no window`).toBeGreaterThanOrEqual(0)
      met.add(k)
      expect(Math.abs((o.x ? at.z : at.x) - o.wall)).toBeGreaterThan(WALL / 2 + 0.05)
      expect(at.y + (o.top - o.y) + way.y * get('strong').getY(i)).toBeCloseTo(0, 4) // its upper edge ends on the floor
    }
    expect(met.size).toBe(g.instanceCount)
    expect(met.size).toBe(open.filter(o => (o.x ? way.z : way.x) * -Math.sign(o.wall) >= 0.2).length)
  })

  it('keeps moonlight behind the hands when the near plane slices the packing window shaft', () => {
    const material = (air.group.getObjectByName('shafts') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>)
      .material
    expect(material.side).toBe(THREE.BackSide) // The exit face covers the whole shaft here.
    expect(material.depthTest).toBe(true)
    expect(material.depthWrite).toBe(false)
    const plain = Number(material.fragmentShader.match(/gl_FragDepth = max\(gl_FragCoord\.z, ([\d.]+)/)?.[1])
    const reversed = Number(material.fragmentShader.match(/gl_FragDepth = min\(gl_FragCoord\.z, ([\d.]+)/)?.[1])
    expect(plain).toBeGreaterThan(GUN_DEPTH)
    expect(1 - reversed).toBeCloseTo(plain)

    // At 1440 × 900 the top face passed through the gun at row 800 and was clipped
    // away by row 850. The ray is parametrised by distance along the camera's -Z.
    const camera = new THREE.PerspectiveCamera(78, 1.6, 0.03, 200)
    camera.rotation.x = -0.2
    const top = WINDOW.top + (way.y / way.z) * 1.2
    const onScreen = (y: number) => {
      const d = new THREE.Vector3(0, (1 - y / 450) * Math.tan((39 * Math.PI) / 180), -1).applyQuaternion(
        camera.quaternion,
      )
      const enter = (1.65 - top) / ((way.y / way.z) * d.z - d.y)
      const clip = (t: number) => new THREE.Vector4(0, 0, -t, 1).applyMatrix4(camera.projectionMatrix)
      const p = clip(enter),
        original = 0.5 + (p.z / p.w) * 0.5
      const exit = (1.2 - 0.26) / -d.z
      expect(exit).toBeGreaterThan(camera.near)
      const back = clip(exit),
        z = (back.z / back.w) * 0.5 + 0.5
      expect(Math.max(plain, z)).toBeGreaterThan(GUN_DEPTH)
      expect(Math.min(reversed, 1 - z)).toBeLessThan(1 - GUN_DEPTH)
      return original
    }
    expect(onScreen(700)).toBeGreaterThan(plain)
    const band = onScreen(800)
    expect(band).toBeGreaterThan(0)
    expect(band).toBeLessThan(GUN_DEPTH)
    expect(onScreen(850)).toBeLessThan(0)

    // The eye is inside. The shaft ends one metre away. A person halfway
    // through the beam must block it, but the far wall must still show it.
    const depth = (t: number) => new THREE.Vector3(0, 0, -t).applyMatrix4(camera.projectionMatrix).z * 0.5 + 0.5
    const dust = Math.max(plain, depth(1)),
      reverseDust = Math.min(reversed, 1 - depth(1))
    expect(dust).toBeGreaterThan(depth(0.5))
    expect(dust).toBeLessThan(depth(2))
    expect(reverseDust).toBeLessThan(1 - depth(0.5))
    expect(reverseDust).toBeGreaterThan(1 - depth(2))
  })

  describe('and the planks', () => {
    const boards = new Map(WINDOWS.filter(w => !w.open).map(w => [w.id, 6])),
      list: { state: string; position: THREE.Vector3 }[] = [],
      ctx = { rules: { boards }, zombies: { list } } as unknown as Ctx
    const gaps = get('gaps'),
      low = [...Array(g.instanceCount).keys()].filter(i => gaps.getX(i) > 0),
      run = () => {
        for (let i = 0; i < 90; i++) air.frame(1 / 60, ctx)
      }
    const near = (id: string) => {
      const w = WINDOWS.find(q => q.id === id)!
      return low.find(i => {
        at.fromBufferAttribute(get('origin'), i)
        return Math.hypot(at.x - w.at[0], at.z - w.at[2]) < 1.6
      })!
    }
    it('hang in the light of the five low windows the moon looks into, and in no other', () => {
      expect(low.length).toBe(5)
      expect(g.instanceCount).toBe(10)
      run()
      for (let i = 0; i < 10; i++) if (!low.includes(i)) expect(gaps.getY(i), 'a high pane is glass').toBe(0)
      for (const id of [
        'window-packing-1',
        'window-packing-2',
        'window-packing-3',
        'window-cold-1',
        'window-slipway-3',
      ])
        expect(near(id), id).toBeGreaterThanOrEqual(0)
    })
    it('are as many as rules says, and nothing goes to the graphics card while nothing changes', () => {
      run()
      for (const i of low) expect(gaps.getY(i)).toBe(6)
      const before = gaps.version
      run()
      expect(gaps.version).toBe(before)
      boards.set('window-packing-2', 1)
      air.frame(1 / 60, ctx)
      const i = near('window-packing-2')
      expect(gaps.getY(i)).toBeGreaterThan(5)
      expect(gaps.version).toBeGreaterThan(before)
      run()
      expect(gaps.getY(i)).toBe(1)
      expect(gaps.getY(near('window-packing-1'))).toBe(6)
    })
    it('each take light away from the whole, though there is more of it in every gap that is left', () => {
      const i = near('window-packing-3'),
        whole: number[] = [],
        gap: number[] = [],
        pane = [...Array(10).keys()].find(k => !low.includes(k))!,
        was = get('strong').getX(pane)
      for (let n = 0; n <= 6; n++) {
        boards.set('window-packing-3', n)
        run()
        expect(gaps.getY(i)).toBe(n)
        gap.push(get('strong').getX(i))
        whole.push(get('strong').getX(i) * (1 - (0.82 * n) / 6))
      }
      for (let n = 1; n <= 6; n++) {
        expect(whole[n]!, `${n} planks`).toBeLessThan(whole[n - 1]!)
        expect(gap[n]!).toBeGreaterThan(gap[n - 1]!)
      }
      expect(get('strong').getX(pane)).toBe(was)
    })
    it('let whoever stands before the window take his part of the light, and nobody who is in the room or far out', () => {
      const w = WINDOWS.find(q => q.id === 'window-packing-2')!,
        i = near(w.id),
        one = { state: 'outside', position: new THREE.Vector3(w.at[0], 0, w.at[2] - 0.6) }
      list.push(one)
      run()
      expect(gaps.getW(i)).toBeGreaterThan(0.9)
      expect(gaps.getZ(i)).toBeGreaterThan(0.5)
      expect(gaps.getZ(i)).toBeLessThan(0.9)
      expect(gaps.getW(near('window-packing-1'))).toBe(0)
      one.position.z = w.at[2] - 4
      run()
      expect(gaps.getW(i)).toBe(0)
      one.position.z = w.at[2] + 0.2
      one.state = 'chase'
      run()
      expect(gaps.getW(i)).toBe(0)
    })
  })
})
