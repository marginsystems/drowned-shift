// What moves by itself: it is the same twice, costs next to nothing and never gets in the way.
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Ctx } from '../../src/contract.ts'
import { PROPS, SLIP, STAIRS, WALL, WATER, WINDOWS, ZONES, slipFloor, zoneOf } from '../../src/world/layout.ts'
import { CHAINS, OUTSIDE, createLife, drips, gait, gust } from '../../src/world/life.ts'
import { grain, type Shared } from '../../src/world/shade.ts'

const STEP = 1 / 60
function setup() {
  const heard = new Map<string, (e: unknown) => void>(),
    camera = new THREE.PerspectiveCamera(),
    list: { position: THREE.Vector3 }[] = []
  const ctx = {
    now: 0,
    camera,
    scene: new THREE.Scene(),
    quality: 'high',
    bus: {
      on: (k: string, f: (e: unknown) => void) => {
        heard.set(k, f)
        return () => {}
      },
      emit() {},
    },
    zombies: { list },
  } as unknown as Ctx
  const shared: Shared = {
      wGrain: { value: grain() },
      wTime: { value: 0 },
      wFlash: { value: 0 },
      wPower: { value: [1, 1, 1, 1].map(() => new THREE.Vector3(1, 1, 1)) },
    },
    life = createLife(ctx, shared)
  let tide = 0
  return {
    ctx,
    life,
    list,
    shared,
    camera,
    tide(level: number) {
      if (level && !tide) heard.get('tide:start')!({})
      tide = level
    },
    /** Stands `far` metres before a window and looks at it. */
    stand(k: number, far = 5) {
      const w = WINDOWS[k]!
      camera.position.set(w.at[0] - Math.sin(w.yaw) * far, 1.65, w.at[2] - Math.cos(w.yaw) * far)
      camera.lookAt(w.at[0], 1.65, w.at[2])
      camera.updateMatrixWorld()
    },
    run(seconds: number, each?: () => void) {
      for (let i = 0; i < seconds * 60; i++) {
        ctx.now += STEP
        life.step(STEP, tide)
        if (i % 6 === 0) {
          const here = zoneOf(camera.position.x, camera.position.z) ?? 'outside'
          life.frame(1, here)
          life.show(() => true)
          each?.()
        }
      }
    },
  }
}

describe('somebody outside', () => {
  const boarded = WINDOWS.map((w, k) => ({ w, k })).filter(q => !q.w.open)
  it('goes past every window that one looks at for long enough, and never comes near the boards', () => {
    for (const { w, k } of boarded) {
      const s = setup()
      let seen = 0,
        off = 0
      s.stand(k)
      s.run(65, () => {
        const p = s.life.passing
        if (!p) return
        seen++
        if (p.window.id !== w.id) off++
        const out = Math.abs(Math.sin(w.yaw)) > 0.5 ? Math.abs(p.at.x - w.at[0]) : Math.abs(p.at.z - w.at[2]),
          along = Math.abs(Math.sin(w.yaw)) > 0.5 ? p.at.z - w.at[2] : p.at.x - w.at[0]
        expect(out).toBeCloseTo(OUTSIDE, 5)
        expect(zoneOf(p.at.x, p.at.z)).toBeNull()
        expect(Math.abs(along)).toBeLessThan(3.5)
      })
      expect(seen, w.id).toBeGreaterThan(50)
      expect(off).toBe(0)
    }
    expect(OUTSIDE - WALL).toBeGreaterThan(1.5) // an arm's length and more from the outer face
  })
  it('comes about once a minute, the same in every run, and not at all where nobody looks', () => {
    const times = () => {
      const s = setup(),
        at: number[] = []
      let was = false
      s.stand(1)
      s.run(300, () => {
        const is = !!s.life.passing
        if (is && !was) at.push(Math.round(s.ctx.now * 10))
        was = is
      })
      return at
    }
    const a = times()
    expect(a).toEqual(times())
    expect(a.length).toBeGreaterThan(3)
    for (let i = 1; i < a.length; i++) {
      expect(a[i]! - a[i - 1]!).toBeGreaterThan(450)
      expect(a[i]! - a[i - 1]!).toBeLessThan(820)
    }
    const s = setup()
    s.stand(1)
    s.camera.rotateY(Math.PI)
    s.camera.updateMatrixWorld()
    let seen = 0
    s.run(120, () => {
      if (s.life.passing) seen++
    })
    expect(seen).toBe(0)
  })
  it('keeps away while one of the drowned is at that window, and is gone at once when one comes', () => {
    const w = WINDOWS[1]!
    for (const at of [w.outside, w.inside, w.at]) {
      // on its way, just climbed in, in the window
      const s = setup()
      s.stand(1)
      const z = { position: new THREE.Vector3(at[0], at[1], at[2]) }
      s.list.push(z)
      let seen = 0
      s.run(120, () => {
        if (s.life.passing) seen++
      })
      expect(seen).toBe(0)
      s.list.length = 0
      s.run(3)
      expect(s.life.passing).not.toBeNull()
      s.list.push(z)
      s.run(0.6)
      expect(s.life.passing).toBeNull()
    }
  })
  it('lurches, stands still in the middle and gets to the end', () => {
    let last = 0,
      still = 0
    for (let t = 0; t <= 9; t += 0.05) {
      const g = gait(t)
      expect(g.way).toBeGreaterThanOrEqual(last - 1e-9)
      if (g.way - last < 1e-6 && t > 3) still++
      last = g.way
    }
    expect(last).toBeGreaterThan(0.95)
    expect(still).toBeGreaterThan(20)
    expect(gait(4.6).look).toBe(1)
    expect(gait(1).look).toBe(0)
    expect(gait(8).look).toBe(0)
  })
})

describe('chains and drops', () => {
  it('hang over everybody, in their room and clear of what stands there, in the hardest gust too', () => {
    let hard = 0
    for (let t = 0; t < 400; t += 0.05) {
      hard = Math.max(hard, gust(t, 1, 100))
      expect(gust(t, 1, 100)).toBeLessThanOrEqual(2.6)
      expect(Math.abs(gust(t + 0.05, 1, 100) - gust(t, 1, 100))).toBeLessThan(0.3)
    }
    for (const [zone, x, y, z, long] of CHAINS) {
      const low = y - long,
        swing = (0.016 + 0.034 * hard) * 1.4 * long
      expect(low, `${zone} ${x}`).toBeGreaterThan(2.2)
      for (const [dx, dz] of [
        [swing, 0],
        [-swing, 0],
        [0, swing],
        [0, -swing],
      ] as const)
        expect(zoneOf(x + dx, z + dz)).toBe(zone)
      for (const p of PROPS)
        if (p.y1 > low)
          expect(
            x > p.x0 - swing && x < p.x1 + swing && z > p.z0 - swing && z < p.z1 + swing,
            `${zone} ${x} ${p.look}`,
          ).toBe(false)
    }
  })
  it('are drawn for the rooms in the picture and for no other', () => {
    const s = setup(),
      mesh = s.life.group.getObjectByName('chains') as THREE.Mesh,
      g = mesh.geometry,
      hang = g.getAttribute('hang'),
      whole = new Map<string, number>()
    const zones = ZONES.map(z => z.id as string),
      drawn = () => {
        const by = new Map<string, number>()
        if (mesh.visible)
          for (let i = 0; i < g.drawRange.count; i++) {
            const v = g.index!.getX(g.drawRange.start + i),
              z = zoneOf(hang.getX(v), hang.getZ(v))!
            by.set(z, (by.get(z) ?? 0) + 1)
          }
        return by
      }
    s.life.show(() => true)
    for (const [z, n] of drawn()) whole.set(z, n)
    expect([...whole.keys()].sort()).toEqual([...zones].sort())
    for (let set = 0; set < 16; set++) {
      // cold store and slipway without the packing floor between them is one of these
      const seen = zones.filter((_, i) => set & (1 << i))
      s.life.show(z => seen.includes(z))
      expect(drawn()).toEqual(
        new Map(
          CHAINS.map(c => c[0] as string)
            .filter(z => seen.includes(z))
            .map(z => [z, whole.get(z)!]),
        ),
      )
    }
  })
  it('drip on open floor, each in the cell whose puddle has the ring', () => {
    const noise = grain().image as unknown as { data: Uint8Array; width: number },
      all = drips(noise)
    expect(all).toEqual(drips(noise))
    for (const z of ZONES) expect(all.filter(d => d.zone === z.id).length, z.id).toBeGreaterThan(3)
    for (const d of all) {
      expect(zoneOf(d.x, d.z)).toBe(d.zone)
      expect(d.top).toBeGreaterThan(d.floor + 2.5)
      if (d.cell) {
        expect(Math.floor(d.x / 1.4)).toBe(d.cell[0])
        expect(Math.floor(d.z / 1.4)).toBe(d.cell[1])
      }
      for (const s of [...PROPS, ...Object.values(STAIRS)])
        expect(d.x > s.x0 && d.x < s.x1 && d.z > s.z0 && d.z < s.z1).toBe(false)
    }
  })
})

describe('the sea', () => {
  it('leaves a line for each of the last four tides, as high as that one stood, and a low one after a high one too', () => {
    const s = setup()
    s.stand(0)
    const marks = ((s.life.group.getObjectByName('strand') as THREE.Mesh).material as THREE.ShaderMaterial).uniforms
        .wMarks!.value as THREE.Vector4,
      high = (level: number) => WATER.calm + (WATER.high - WATER.calm) * level
    const levels = [0.7, 1, 0.6, 0.85, 1, 1, 1, 1]
    for (const [n, level] of levels.entries()) {
      s.tide(level)
      s.run(5)
      s.tide(0)
      s.run(5)
      const last = levels.slice(Math.max(0, n - 3), n + 1).reverse(),
        lines = marks.toArray()
      last.forEach((l, i) => {
        expect(lines[i], `line ${i} after tide ${n + 1}`).toBeLessThanOrEqual(high(l))
        expect(lines[i]).toBeGreaterThan(high(l) - 0.061)
      })
      expect(new Set(lines.slice(0, last.length).map(y => y.toFixed(3))).size).toBe(last.length)
      for (const y of lines.slice(last.length)) expect(y).toBeLessThan(WATER.calm)
    }
  })
  it('rests higher after every tide, but never as far up as people can go, and leaves nothing behind in a new run', () => {
    const s = setup()
    s.stand(0)
    let last = -1
    for (let n = 0; n < 12; n++) {
      s.tide(1)
      s.run(20)
      expect(s.life.creep).toBeCloseTo(0, 9)
      s.tide(0)
      s.run(12)
      expect(s.life.creep).toBeGreaterThanOrEqual(last - 1e-3)
      last = s.life.creep
    }
    expect(last).toBeGreaterThan(0.12)
    expect(WATER.calm + last).toBeLessThan(slipFloor(SLIP.boom) - 0.01)
    s.life.reset()
    expect(s.life.creep).toBe(0)
    expect(s.life.passing).toBeNull()
    s.tide(0)
    s.run(0.1)
    const fresh = setup()
    fresh.stand(0)
    fresh.run(0.1)
    let a = '',
      b = ''
    const state = (g: THREE.Object3D) =>
      JSON.stringify(
        g.children.map(c => [
          c.name,
          c.visible,
          ...Object.entries(((c as THREE.Mesh).material as THREE.ShaderMaterial).uniforms ?? {})
            .filter(([k]) => /wMarks|wSea/.test(k))
            .map(([, u]) => u.value),
        ]),
      )
    a = state(s.life.group)
    b = state(fresh.life.group)
    expect(a).toBe(b)
  })
})

it('costs at most four draw calls and 6,000 triangles, the shadow of the chains included', () => {
  for (const [k, w] of WINDOWS.entries())
    if (!w.open) {
      const s = setup()
      s.stand(k)
      let calls = 0,
        most = 0,
        passed = false
      s.run(65, () => {
        let c = 0,
          t = 0
        passed ||= !!s.life.passing
        for (const o of s.life.group.children)
          if (o.visible) {
            const m = o as THREE.Mesh,
              g = m.geometry,
              n =
                (Math.min(g.index!.count, g.drawRange.count) / 3) *
                ((g as THREE.InstancedBufferGeometry).instanceCount ?? 1),
              twice = m.castShadow ? 2 : 1
            c += twice
            t += n * twice
          }
        calls = Math.max(calls, c)
        most = Math.max(most, t)
      })
      expect(passed).toBe(true)
      expect(calls, w.id).toBeLessThanOrEqual(4)
      expect(most, w.id).toBeLessThan(6000)
    }
})
