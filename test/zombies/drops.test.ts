// Water that falls off them: where it gathers, how it falls, and that nothing in the run knows of it.
import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { STEP, type Ctx } from '../../src/contract.ts'
import { DROPS, Drops, type Place, PLACES, placesOf, whereIs, type Wet } from '../../src/zombies/drops.ts'
import { B, BONES } from '../../src/zombies/motion.ts'
import { OUTFITS, PIECE, worn } from '../../src/zombies/outfits.ts'
import { createZombies } from '../../src/zombies/index.ts'
import { dir, files, sourceOnOneLine, stage, text } from './stage.ts'

const rig = files().rig
/** The finest version of each body, from the file: what placesOf needs of it. */
const shapes = (() => {
  const file = readFileSync('public/zombies/bodies.glb'),
    n = file.readUInt32LE(12),
    g = JSON.parse(file.toString('utf8', 20, 20 + n)) as {
      meshes: { name: string; primitives: { attributes: Record<string, number> }[] }[]
      accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string }[]
      bufferViews: { byteOffset?: number; byteStride?: number }[]
    }
  return rig.bodies.map((_, b) => {
    const at = g.meshes.find(m => m.name === `body${b}_0`)!.primitives[0].attributes,
      out = new THREE.BufferGeometry()
    for (const [from, to] of [
      ['POSITION', 'position'],
      ['JOINTS_0', 'skinIndex'],
      ['WEIGHTS_0', 'skinWeight'],
      ['_PART', '_part'],
    ] as const) {
      const a = g.accessors[at[from]],
        v = g.bufferViews[a.bufferView],
        width = a.type === 'VEC3' ? 3 : 4,
        size = a.componentType === 5126 ? 4 : a.componentType === 5123 || a.componentType === 5122 ? 2 : 1,
        start = 28 + n + (v.byteOffset ?? 0) + (a.byteOffset ?? 0),
        step = v.byteStride ?? width * size,
        list = new Float32Array(a.count * width)
      for (let i = 0; i < a.count; i++)
        for (let k = 0; k < width; k++) {
          const o = start + i * step + k * size
          list[i * width + k] =
            size === 4
              ? file.readFloatLE(o)
              : size === 2
                ? file.readUInt16LE(o)
                : a.componentType === 5120
                  ? file.readInt8(o)
                  : file.readUInt8(o)
        }
      out.setAttribute(to, new THREE.BufferAttribute(list, width))
    }
    return out
  })
})()
const places = rig.bodies.map((b, i) => placesOf(b, shapes[i]))
/** One that stands as it was built, which the tests move by hand. */
function still(body = 0, id = 1) {
  const wq = new Float32Array(BONES * 4),
    turns = new Float32Array(rig.bodies[body].swings.length * 4)
  for (const q of [wq, turns]) for (let i = 3; i < q.length; i += 4) q[i] = 1
  const z = {
    id,
    body,
    outfit: 0,
    size: 1,
    fade: 0,
    wet: 1,
    position: { y: 0 },
    wq,
    wp: Float32Array.from(rig.bodies[body].rest),
    gone: new Float32Array(BONES),
    swings: { wq: turns },
  } satisfies Wet
  return {
    z,
    go(x: number, y: number, w: number) {
      for (let i = 0; i < BONES; i++) {
        z.wp[i * 3] += x
        z.wp[i * 3 + 1] += y
        z.wp[i * 3 + 2] += w
      }
    },
  }
}
const EYE = { x: 0, y: 1.5, z: 1.2 },
  past = (d: Drops) => {
    do d.frame(0, 1, EYE)
    while (d.mesh.visible)
    return d
  },
  make = () => past(new Drops(rig.bodies, places)) // past the first pictures, in which it draws a point for the shader
/** Runs so many seconds and gives how many hung or fell in the last picture of each step. */
function run(d: Drops, z: Wet[], seconds: number, eye = EYE, from = 0, each?: (now: number) => void) {
  let now = from
  const seen: number[] = []
  for (let i = 0; i < seconds / STEP; i++) {
    now += STEP
    each?.(now)
    d.step(z, now, eye)
    d.frame(now, 1, eye)
    seen.push(d.drawn.length)
  }
  return { now, seen }
}
const near = (a: number[], b: ArrayLike<number>, o = 0) => Math.hypot(a[0] - b[o], a[1] - b[o + 1], a[2] - b[o + 2])

describe('where it gathers', () => {
  it.each(rig.bodies.map((b, i) => [b.name, i] as const))(
    '%s: at every finger, at the chin or the beard, and at the end of all that swings',
    (_n, b) => {
      const body = rig.bodies[b],
        list = places[b],
        on = (j: number) => list.filter(p => p.joint === j).length
      expect(list.length).toBeLessThanOrEqual(PLACES)
      for (const f of [
        B.indexL,
        B.middleL,
        B.ringL,
        B.pinkyL,
        B.thumbL,
        B.indexR,
        B.middleR,
        B.ringR,
        B.pinkyR,
        B.thumbR,
      ])
        expect(on(f + 1)).toBe(1)
      expect(on(B.jaw)).toBe(body.swings.some(s => s.name === 'beard') ? 0 : 1)
      body.swings.forEach((s, k) => {
        const last = !body.swings.some(o => o.on === BONES + k)
        if (last)
          expect([s.name, on(BONES + k)]).toEqual([
            s.name,
            s.hem ? expect.any(Number) : s.name.startsWith('weed') ? expect.any(Number) : 1,
          ])
        else expect([s.name, on(BONES + k)]).toEqual([s.name, 0])
        if (last) expect(on(BONES + k)).toBeGreaterThan(0)
      })
    },
  )

  it('that is the place where the body is drawn: a corner on one joint, turned and moved as view.ts does it', () => {
    const { z } = still(0),
      body = rig.bodies[0],
      build = new Float32Array(BONES).fill(1.1),
      q = new THREE.Quaternion(),
      out = new Float32Array(3)
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5
    for (const list of [z.wq, z.swings.wq])
      for (let i = 0; i < list.length; i += 4) {
        q.set(rnd(), rnd(), rnd(), rnd()).normalize()
        list.set([q.x, q.y, q.z, q.w], i)
      }
    for (let i = 0; i < z.wp.length; i++) z.wp[i] += rnd()
    z.size = 0.95
    const at = (list: Float32Array, i: number) =>
      new THREE.Quaternion(list[i * 4], list[i * 4 + 1], list[i * 4 + 2], list[i * 4 + 3])
    for (const p of places[0]) {
      const g = 0.95 * 1.1,
        chain: number[] = []
      let j = p.joint
      while (j >= BONES) {
        chain.unshift(j - BONES)
        j = body.swings[j - BONES].on
      }
      const rest = new THREE.Vector3().fromArray(body.rest, j * 3),
        to = new THREE.Vector3().fromArray(z.wp, j * 3),
        turn = at(z.wq, j),
        end = new THREE.Vector3().fromArray(p.at, 0)
      let from = rest,
        how = turn
      for (const s of chain) {
        const a = new THREE.Vector3(...(body.swings[s].at as unknown as [number, number, number]))
        to.add(a.clone().sub(from).multiplyScalar(g).applyQuaternion(how))
        from = a
        how = at(z.swings.wq, s)
      }
      to.add(end.sub(from).multiplyScalar(g).applyQuaternion(how))
      whereIs(z, body, build, p, 0, out, 0)
      expect(near([to.x, to.y, to.z], out)).toBeLessThan(1e-5)
    }
  })

  it('none hangs where nothing is: a hand that was shot off, a coat that this outfit does not have', () => {
    const list = (z: Wet) => {
        const d = make(),
          all: number[][] = []
        run(d, [z], 6, EYE, 0, () => all.push(...d.drawn))
        return all
      },
      hand = (a: number[], z: Wet) => near(a, z.wp, B.handL * 3) < 0.25 && a[1] > z.wp[B.handL * 3 + 1] - 0.22
    const whole = still(0).z,
      torn = still(0).z
    for (let j = B.indexL; j <= B.thumbL + 1; j++) torn.gone[j] = 1
    expect(list(whole).filter(a => hand(a, whole)).length).toBeGreaterThan(50)
    expect(list(torn).filter(a => hand(a, torn)).length).toBe(0)
    let tried = 0
    OUTFITS.forEach((of, b) =>
      of.forEach((o, k) => {
        for (const name of o.off) {
          const p = places[b].filter(p => p.piece === PIECE[name])
          if (!p.length) continue
          tried++
          const { z } = still(b)
          z.outfit = k
          const at = new Float32Array(3),
            all = list(z)
          for (const q of p) {
            whereIs(z, rig.bodies[b], worn(b, k).build, q, 0, at, 0)
            expect(all.filter(a => near(a, at) < 0.003).length).toBe(0)
          }
        }
      }),
    )
    expect(tried).toBeGreaterThan(0)
  })
})

/** One place alone, which lets go again and again. */
const lone = (b = 0): [Drops, Place] => {
  const p = places[b].find(p => p.joint === B.pinkyL + 1)!
  return [
    past(
      new Drops(
        rig.bodies,
        rig.bodies.map((_, i) => (i === b ? [{ ...p, at: p.at.slice(0, 3) }] : [])),
      ),
    ),
    p,
  ]
}
const step = (d: Drops, z: Wet, now: number) => {
  d.step([z], now, EYE)
  d.frame(now, 1, EYE)
  return d.drawn
}

describe('whose they are', () => {
  it('leaves nothing of one that had more places when another takes its line', () => {
    const most = places.reduce((a, p, i) => (p.length > places[a].length ? i : a), 0),
      least = places.reduce((a, p, i) => (p.length < places[a].length ? i : a), 0)
    expect(places[most].length).toBeGreaterThan(places[least].length)
    let left = 0
    for (let from = 0; from < 40; from += 1.3) {
      const d = make(),
        one = still(most, 1),
        two = still(least, 2),
        all = run(d, [one.z], 4, EYE, from),
        high = d.drawn.filter(a => a[3] % PLACES >= places[least].length && a[3] < DROPS.near * PLACES).length
      left += high
      two.go(0.5, 0, 0)
      const now = all.now + STEP
      d.step([two.z], now, EYE)
      d.frame(now, 1, EYE)
      expect(d.drawn.filter(a => a[3] < DROPS.near * PLACES && a[3] % PLACES >= places[least].length)).toEqual([])
    }
    expect(left, 'there was something to leave').toBeGreaterThan(3)
  })
})

describe('how it falls', () => {
  it('from its place, with the speed that had, freely, down to the floor and no further', () => {
    const [d] = lone(),
      { z, go } = still(0)
    let now = 0,
      start: number[] | null = null,
      last: number[][] = [],
      t0 = 0,
      falls = 0,
      checked = 0
    const v = [0.6, 0.1, -0.4]
    for (let i = 0; i < 1500; i++) {
      now += STEP
      go(v[0] * STEP, v[1] * STEP, v[2] * STEP)
      if (i % 250 === 249) go(-v[0] * STEP * 250, -v[1] * STEP * 250, -v[2] * STEP * 250) // back to where it began, which no drop may take for speed
      const all = step(d, z, now)
      for (const a of all) expect(a[1]).toBeGreaterThan(0)
      const tip = [0, 1, 2].map(k => z.wp[(B.pinkyL + 1) * 3 + k]),
        away = all.filter(a => near(a, tip) > 0.05)
      if (!away.length) {
        start = null
        continue
      }
      if (!start) {
        start = away[0]
        last = [start]
        t0 = now
        falls++
        continue
      }
      if (i % 250 === 249) {
        start = null
        continue
      }
      const a = away[0],
        t = now - t0
      if (a[1] > start[1]) {
        start = null
        continue
      } // the next one
      // x and z go straight on with the speed of the finger, and from step to step y gains what g gives it.
      expect(Math.abs(a[0] - start[0] - v[0] * t)).toBeLessThan(2e-3)
      expect(Math.abs(a[2] - start[2] - v[2] * t)).toBeLessThan(2e-3)
      last.push(a)
      if (last.length > 2) {
        const [p, q] = last.slice(-3)
        expect(a[1] - 2 * q[1] + p[1]).toBeCloseTo(-DROPS.g * STEP * STEP, 5)
        checked++
      }
    }
    expect(falls).toBeGreaterThan(3)
    expect(checked).toBeGreaterThan(60)
  })

  it('evenly between two steps, at full speed and at a tenth of it: no picture shows a jump', () => {
    for (const slow of [1, 0.1]) {
      const [d] = lone(),
        { z, go } = still(0)
      let now = 0,
        clock = 0,
        was: number[][] = [],
        before: number[][] = [],
        most = 0,
        seen = 0,
        left = 0
      const dt = STEP * 0.7 * slow,
        falls = (a: number[]) => a[3] >= DROPS.near * PLACES
      for (let i = 0; i < 9 / dt; i++) {
        clock += dt
        while (now < clock) {
          now += STEP
          go(0.5 * STEP, 0, 0)
          if (now > 4 && now < 4 + STEP) go(-2, 0, 0)
          d.step([z], now, { x: z.wp[0], y: 1.5, z: 1.2 })
        }
        d.frame(now, (clock - (now - STEP)) / STEP, EYE)
        const all = d.drawn
        // Each with itself in the two pictures before: how far it is from where it would be if it went on as it did, but for the last two millimetres, where it lies on the floor. One that has just let go is the one that hung there: there is only one place.
        const same = (list: number[][], a: number[]) =>
          list.find(o => o[3] === a[3]) ?? (falls(a) ? list.find(o => !falls(o)) : undefined)
        if (clock > 0.1 && Math.abs(clock - 4) > 0.1)
          for (const a of all) {
            const b = same(was, a),
              c = b && same(before, b)
            if (falls(a)) {
              expect(b, 'one that falls hung before').toBeDefined()
              if (!falls(b!)) left++
            }
            if (b && c && a[1] > 0.0021) {
              most = Math.max(most, Math.hypot(...[0, 1, 2].map(k => a[k] - 2 * b[k] + c[k])))
              seen++
            }
          }
        before = was
        was = all
      }
      expect(seen).toBeGreaterThan(100)
      expect(left).toBeGreaterThan(1)
      expect(most).toBeLessThan(DROPS.g * dt * dt + 0.0005) // what falling adds, and half a millimetre for the moment it lets go: a sixth of a drop
    }
  })

  it('grows with the time of the picture: at the start of a step it is as large as at the end of the one before', () => {
    const [d] = lone(),
      { z } = still(0),
      e = d.mesh.instanceMatrix.array,
      size = () => {
        const k = d.drawn.findIndex(a => a[3] < DROPS.near * PLACES)
        return k < 0 ? 0 : Math.hypot(e[k * 16], e[k * 16 + 1], e[k * 16 + 2])
      }
    let now = 0,
      seen = 0,
      grew = 0
    for (let i = 0; i < 900; i++) {
      const was = size(),
        hung = d.drawn.some(a => a[3] < DROPS.near * PLACES)
      now += STEP
      d.step([z], now, EYE)
      d.frame(now, 0, EYE)
      const at = size()
      if (hung && at) {
        expect(Math.abs(at - was)).toBeLessThan(1e-8)
        seen++
      }
      d.frame(now, 0.5, EYE)
      const half = size()
      d.frame(now, 1, EYE)
      const end = size()
      if (at && end > at) {
        expect(half).toBeGreaterThan(at)
        expect(half).toBeLessThanOrEqual(end)
        if (half < end) grew++
      }
    }
    expect(seen).toBeGreaterThan(200)
    expect(grew).toBeGreaterThan(200)
  })

  it('is stretched along its way by what it does in a part of a picture, and round when time stands still', () => {
    const [d] = lone(),
      { z } = still(0),
      e = d.mesh.instanceMatrix.array,
      long = () => {
        let most = 0
        for (let i = 0; i < d.mesh.count; i++)
          most = Math.max(
            most,
            Math.hypot(e[i * 16 + 4], e[i * 16 + 5], e[i * 16 + 6]) /
              Math.hypot(e[i * 16], e[i * 16 + 1], e[i * 16 + 2]),
          )
        return most
      }
    let now = 0,
      far = 0
    for (let i = 0; i < 900 && !far; i++) {
      now += STEP
      step(d, z, now)
      if (long() > 3) far = now
    }
    expect(far).toBeGreaterThan(0)
    d.frame(now, 1, EYE)
    expect(long()).toBeLessThan(1.4) // the same moment again
  })
})

describe('how it is drawn', () => {
  it('as a flat piece that faces the eye, as high as an egg looks from there: its whole length from the side, its thickness from below', () => {
    const [d] = lone(),
      { z } = still(0),
      e = d.mesh.instanceMatrix.array,
      V = THREE.Vector3
    let now = 0
    const seen = new Set<string>()
    for (let i = 0; i < 900; i++) {
      now += STEP
      d.step([z], now, EYE)
      d.frame(now, 1, EYE)
      const all = d.drawn
      if (!all.length) continue
      const at = new V(...(all[0] as [number, number, number]))
      for (const [name, eye] of [
        ['side', new V(1, 0, 0.3)],
        ['below', new V(0, -1, 0)],
        ['slanting', new V(0.5, 0.7, 0.2)],
      ] as const) {
        d.frame(now, 1, at.clone().add(eye))
        const [x, y, w] = [0, 4, 8].map(k => new V().fromArray(e, k)),
          to = eye.clone().normalize()
        expect(Math.abs(x.dot(y)) + Math.abs(y.dot(to)) + Math.abs(x.dot(to))).toBeLessThan(1e-6)
        expect(x.clone().cross(y).dot(to)).toBeGreaterThan(0)
        expect(w.normalize().dot(to)).toBeCloseTo(1, 5)
        if (name === 'below') expect(y.length() / x.length()).toBeCloseTo(1, 2)
        else expect(y.length() / x.length()).toBeGreaterThan(0.99)
        seen.add(name)
      }
    }
    expect(seen.size).toBe(3)
    expect(d.mesh.geometry.index!.count).toBe(6)
  })
})

describe('in the game', () => {
  it.each([
    [false, 1],
    [true, 0],
  ])(
    'no drops of bodies that are not there (a table of clips that holds none: %s), and none on low, even while the game stands still',
    async (cut, meshes) => {
      const s = stage({ boards: 0 }),
        scene = new THREE.Scene(),
        bodies = new THREE.Group(),
        lods = (text('rig.json') as { lods: number }).lods,
        eye = new THREE.PerspectiveCamera(),
        never = () => Promise.reject(new Error('not here')),
        warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      shapes.forEach((g, b) => {
        for (let l = 0; l < lods; l++) {
          const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial())
          m.name = `body${b}_${l}`
          bodies.add(m)
        }
      })
      const bin = readFileSync(new URL('clips.bin', dir)),
        whole = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength),
        assets = {
          json: async (p: string) => (cut && p.endsWith('clips.json') ? {} : text(p.slice(8))),
          binary: async (p: string) => (p.endsWith('.bin') ? whole : never()),
          gltf: async (p: string) => (p.endsWith('bodies.glb') ? { scene: bodies } : never()),
          optional: async () => null,
        }
      const ctx = Object.assign(s.ctx, {
        assets,
        scene,
        camera: eye,
        quality: 'high',
        settings: { gore: true },
        renderer: { capabilities: { getMaxAnisotropy: () => 1 } },
      })
      Object.assign(ctx.world, { light() {} })
      try {
        const z = createZombies(ctx as unknown as Ctx)
        await z.init!()
        expect(warn.mock.calls.some(c => String(c[0]).includes('without their files'))).toBe(cut)
        let n = 0
        scene.traverse(o => {
          if (o.name === 'drowned-drops') n++
        })
        expect(n).toBe(meshes)
        const step = vi.spyOn(Drops.prototype, 'step'),
          frame = vi.spyOn(Drops.prototype, 'frame')
        z.spawn(s.world.windows[0], { health: 100, gait: 'walk', damage: 1 })
        for (let i = 0; i < 30; i++) {
          ctx.now += STEP
          z.step!(STEP)
        }
        expect(step.mock.calls.length).toBe(cut ? 0 : 30)
        step.mockRestore()
        frame.mockRestore()
        if (cut) return
        let some = 0
        const mesh = scene.getObjectByName('drowned-drops') as THREE.InstancedMesh,
          shown = () => (mesh.visible && mesh.instanceMatrix.array[13] > -40 ? mesh.count : 0)
        for (let i = 0; i < 2400 && !some; i++) {
          ctx.now += STEP
          z.step!(STEP)
          const p = z.list[0].position
          eye.position.set(p.x, p.y + 1.5, p.z + 1)
          z.frame!(STEP, 1)
          some = shown()
        }
        expect(some).toBeGreaterThan(0)
        Object.assign(ctx, { quality: 'low' })
        ctx.bus.emit('quality', { quality: 'low' })
        z.frame!(STEP, 1)
        expect(shown()).toBe(0)
        expect(mesh.visible, 'nor a point for the shader').toBe(false)
      } finally {
        warn.mockRestore()
      }
    },
  )
})

describe('what it costs', () => {
  it('nothing of it reaches the run: the same dice, the same steps, with drops and without', () => {
    const go = (wet: boolean) => {
      const s = stage({ seed: 11, walk: true }),
        d = make()
      for (const w of s.world.windows.slice(0, 3)) s.spawn(w.id)
      s.run(12, () => {
        if (wet) {
          d.step(s.sim.all, s.ctx.now, s.player.eye(new THREE.Vector3()))
          d.frame(s.ctx.now, 0.5, EYE)
        }
      })
      return { log: s.log.length, at: s.sim.all.map(z => [...z.wp, ...z.wq, z.mode]), next: s.ctx.random() }
    }
    expect(go(true)).toEqual(go(false))
    const own = readFileSync('src/zombies/drops.ts', 'utf8')
    expect(own).not.toMatch(/Math\.random|\.random\(|performance|Date\./)
  })

  it('none from those that are far, and they come and go small', () => {
    const far = (d: number) => {
      const s = make(),
        { z } = still(0),
        y = z.wp[B.spine3 * 3 + 1]
      let most = 0,
        n = 0
      run(s, [z], 6, { x: z.wp[B.spine3 * 3], y, z: z.wp[B.spine3 * 3 + 2] + d }, 0, () => {
        n += s.drawn.length
        for (let i = 0; i < s.mesh.count; i++)
          most = Math.max(most, Math.hypot(...[0, 1, 2].map(k => s.mesh.instanceMatrix.array[i * 16 + k])))
      })
      return { n, most, drawn: s.mesh.visible }
    }
    expect(far(DROPS.within + 0.05)).toEqual({ n: 0, most: 0, drawn: false })
    expect(far(2).most).toBeGreaterThan(0.002)
    expect(far(2).most).toBeLessThanOrEqual(DROPS.r[1] + 1e-6)
    expect(far(DROPS.within - 0.3).most).toBeLessThan(0.0011)
  })

  it('a crowd takes no more room than was made at the beginning, and each keeps its own drops as others come nearer', () => {
    const d = make(),
      all = Array.from({ length: 24 }, (_, i) => still(i % 6, i + 1))
    all.forEach((a, i) => a.go((i % 6) * 0.3 - 0.8, 0, Math.floor(i / 6) * 0.3 - 0.6))
    const arrays = JSON.stringify(Object.values(d).map(v => (v as { length?: number })?.length)),
      room = d.mesh.instanceMatrix.array.length / 16
    const { seen } = run(
      d,
      all.map(a => a.z),
      8,
      EYE,
      0,
      now => {
        for (const [i, a] of all.entries()) a.go(0, 0, Math.sin(now * 2 + i) * 0.01)
      },
    )
    expect(Math.max(...seen)).toBeLessThanOrEqual(room)
    expect(Math.max(...seen)).toBeGreaterThan(20)
    expect(JSON.stringify(Object.values(d).map(v => (v as { length?: number })?.length))).toBe(arrays)
  })

  it('its shader goes to the graphics card with the first pictures, as a point that nobody sees, and then nothing is drawn until there is a drop', () => {
    const d = new Drops(rig.bodies, places),
      e = d.mesh.instanceMatrix.array
    for (let round = 0; round < 2; round++) {
      let drawn = 0
      for (let i = 0; i < 60; i++) {
        d.frame(i * STEP, 1, EYE)
        if (d.mesh.visible) {
          drawn++
          expect(d.mesh.count).toBe(1)
          for (let k = 0; k < 12; k++) expect(Math.abs(e[k])).toBe(0)
        }
      }
      expect(drawn).toBe(30)
      d.warm(true)
    }
    // What is written goes to the graphics card, or the last drop would still hang there.
    d.warm(true)
    const sent = d.mesh.instanceMatrix.version
    d.frame(8, 1, EYE)
    expect(d.mesh.visible).toBe(true)
    expect(d.mesh.instanceMatrix.version).toBeGreaterThan(sent)
    d.warm(false)
    d.frame(9, 1, EYE)
    expect(d.mesh.visible, 'not on low').toBe(false)
  })

  it('after a reset, and on low quality, there is none', () => {
    const d = make(),
      { z } = still(0),
      { now } = run(d, [z], 9)
    expect(d.mesh.visible).toBe(true)
    d.clear()
    d.frame(now, 1, EYE)
    expect(d.mesh.visible).toBe(false)
    const index = sourceOnOneLine('src/zombies/index.ts')
    expect(index).toMatch(/if \(ctx\.quality === 'low'\) drops\?\.clear\(\) else drops\?\.step\(sim\.all, ctx\.now, /)
    expect(index).toContain('sim.reset() drops?.clear()')
  })
})
