import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { STEP, type ZombieHit } from '../../src/contract.ts'
import { type Doing, Face, SHAPES } from '../../src/zombies/face.ts'
import { facesOf } from '../../src/zombies/files.ts'
import { B, BONES } from '../../src/zombies/motion.ts'
import { FEEL } from '../../src/zombies/tuning.ts'
import { ACROSS } from '../../src/zombies/view.ts'
import { stage } from './stage.ts'

const at = Object.fromEntries(SHAPES.map((n, i) => [n, i])) as Record<(typeof SHAPES)[number], number>
const calm: Doing = { alive: true, attack: false, stare: false, hurt: false, feign: false, pace: 0 }
/** One alone. tell: what happens to it at which second. */
function watch(
  seed: number,
  seconds: number,
  d: Partial<Doing> = {},
  tell: [number, (f: Face) => void][] = [],
  gaze = new Float32Array(2),
) {
  const f = new Face(),
    out: { t: number; w: number[]; jaw: number }[] = []
  f.reset(seed)
  for (let i = 0; i < seconds / STEP; i++) {
    const t = i * STEP
    for (const [when, what] of tell) if (t >= when && t - STEP < when) what(f)
    f.step({ seed, gaze }, { ...calm, ...d }, t, STEP)
    out.push({ t, w: [...f.now], jaw: f.jaw })
  }
  return out
}
const seeds = [0.03, 0.18, 0.31, 0.52, 0.77, 0.94]

describe('the face', () => {
  it('stays within its limits, and nothing in it jumps', () => {
    const all = [{}, { attack: true }, { stare: true }, { hurt: true }, { feign: true }, { pace: 1 }, { alive: false }]
    for (const seed of seeds)
      for (const d of all) {
        const run = watch(
          seed,
          20,
          d,
          [
            [2, f => f.say('scream')],
            [6, f => f.say('attack')],
            [6.5, f => f.bite()],
            [9, f => f.say('hurt')],
            [12, f => f.say('chase')],
            [15, f => f.say('idle')],
          ],
          new Float32Array([0.4, -0.35]),
        )
        let low = 0,
          high = 0,
          lips = 0,
          open = 0,
          shut = 0,
          jump = 0,
          snap = 0
        for (let i = 0; i < run.length; i++) {
          const { w, jaw } = run[i],
            b = run[Math.max(0, i - 1)]
          low = Math.min(low, ...w)
          high = Math.max(high, ...w)
          lips = Math.max(lips, w[at.rage] + w[at.scream] + w[at.pain])
          open = Math.max(open, jaw)
          shut = Math.min(shut, jaw)
          snap = Math.max(snap, Math.abs(jaw - b.jaw))
          for (let k = 0; k < w.length; k++) jump = Math.max(jump, Math.abs(w[k] - b.w[k]))
        }
        expect(low).toBe(0)
        expect(high).toBeLessThanOrEqual(1)
        expect(lips).toBeLessThanOrEqual(FEEL.lips + 1e-6)
        expect(open).toBeLessThanOrEqual(FEEL.most + 1e-6)
        expect(shut).toBeGreaterThanOrEqual(FEEL.shut - 1e-6)
        expect(jump).toBeLessThan(FEEL.lids * STEP + 0.08)
        expect(snap).toBeLessThanOrEqual(FEEL.snap * STEP + 1e-6)
      }
  })

  it('opens wide for a scream, after the breath that comes first, and shuts it for the bite', () => {
    for (const seed of seeds) {
      const run = watch(seed, 4, {}, [[1, f => f.say('scream')]]),
        high = Math.max(...run.map(r => r.jaw)),
        peak = run.find(r => r.jaw === high)!
      expect(high).toBeGreaterThan(0.5)
      expect(peak.t).toBeGreaterThan(1.3)
      expect(Math.max(...run.filter(r => r.t < 1.3).map(r => r.jaw))).toBeLessThan(0.45)
      expect(Math.max(...run.map(r => r.w[at.scream]))).toBeGreaterThan(0.7)
      expect(run[run.length - 1].jaw).toBeLessThan(0.3)
      const blow = watch(seed, 2, { attack: true }, [
        [0.5, f => f.say('attack')],
        [0.85, f => f.bite()],
      ])
      expect(blow.find(r => r.t >= 0.8)!.jaw).toBeGreaterThan(0.35)
      expect(Math.min(...blow.filter(r => r.t > 0.85 && r.t < 1.02).map(r => r.jaw))).toBeLessThan(0.02)
    }
  })

  it('a shot shows in the face of one that walks on, and is gone again soon', () => {
    for (const seed of seeds) {
      const run = watch(seed, 2, {}, [[1, f => f.wince()]]),
        most = (a: number, b: number, k: number) => Math.max(...run.filter(r => r.t >= a && r.t < b).map(r => r.w[k]))
      expect(most(0, 1, at.pain)).toBe(0)
      expect(most(1, 1.3, at.pain)).toBeGreaterThan(0.5)
      expect(most(1, 1.3, at.lidL)).toBeGreaterThan(0.4)
      expect(most(1.6, 2, at.pain)).toBe(0)
    }
  })

  it('a scream is not cut short by a lesser voice, but by pain it is', () => {
    const loud = (then: 'chase' | 'hurt') => {
      const f = new Face()
      f.reset(0.4)
      for (let i = 0; i < 0.9 / STEP; i++) {
        if (i === 0) f.say('scream')
        if (i === Math.round(0.6 / STEP)) f.say(then)
        f.step({ seed: 0.4, gaze: new Float32Array(2) }, calm, i * STEP, STEP)
      }
      return f.now[at.scream]
    }
    expect(loud('chase')).toBeGreaterThan(0.7)
    expect(loud('hurt')).toBeLessThan(0.4)
  })

  it('lids close rarely, one after the other, and go down with the eyes', () => {
    let apart = 0
    for (const seed of seeds) {
      const run = watch(seed, 60),
        shut = (k: number) => run.filter((r, i) => i > 0 && r.w[k] > 0.8 && run[i - 1].w[k] <= 0.8).map(r => r.t),
        l = shut(at.lidL),
        r = shut(at.lidR)
      expect(l.length).toBeGreaterThanOrEqual(4)
      expect(l.length).toBeLessThanOrEqual(12)
      expect(Math.abs(l.length - r.length)).toBeLessThanOrEqual(1)
      if (r[0] - l[0] > STEP * 1.5) apart++
      const low = watch(seed, 2, {}, [], new Float32Array([0, -0.35])),
        level = watch(seed, 2)
      expect(low[60].w[at.lidL]).toBeGreaterThan(level[60].w[at.lidL] + 0.2)
      expect(Math.max(...watch(seed, 30, { stare: true }).map(x => x.w[at.lidL]))).toBeLessThan(0.3) // who stares does not blink
    }
    expect(apart).toBeGreaterThanOrEqual(5)
  })

  it('no two are in step', () => {
    const runs = seeds.map(s => watch(s, 30)),
      like = (a: number[], b: number[]) => {
        const m = (x: number[]) => x.reduce((p, q) => p + q, 0) / x.length,
          A = m(a),
          B_ = m(b)
        let ab = 0,
          aa = 0,
          bb = 0
        a.forEach((x, i) => {
          ab += (x - A) * (b[i] - B_)
          aa += (x - A) ** 2
          bb += (b[i] - B_) ** 2
        })
        return ab / Math.sqrt(aa * bb)
      }
    const first = runs.map(r => r.find(x => x.w[at.lidL] > 0.8)!.t)
    expect(new Set(first.map(t => t.toFixed(1))).size).toBeGreaterThanOrEqual(5)
    let most = 0
    for (let i = 0; i < runs.length; i++)
      for (let j = 0; j < i; j++)
        most = Math.max(
          most,
          like(
            runs[i].map(r => r.w[at.crooked]),
            runs[j].map(r => r.w[at.crooked]),
          ),
        )
    expect(most).toBeLessThan(0.8)
  })

  it('the dead go slack: the jaw falls open, the lids hang and never move again', () => {
    for (const seed of seeds) {
      const end = watch(seed, 40, { alive: false }),
        late = end.filter(r => r.t > 1.5),
        a = late[0]
      expect(a.jaw).toBeGreaterThan(FEEL.drop[0] - 0.01)
      for (const r of late) {
        expect(r.w).toEqual(a.w)
        expect(r.jaw).toBe(a.jaw)
      }
      for (const k of ['wide', 'rage', 'scream', 'pain', 'breath', 'crooked'] as const) expect(a.w[at[k]]).toBe(0)
      expect(Math.max(...end.slice(0, 30).map(r => r.w[at.pain]))).toBeGreaterThan(0.5) // but first it hurts
    }
    expect(
      new Set(
        seeds.map(s =>
          watch(s, 3, { alive: false })
            .at(-1)!
            .w.slice(0, 2)
            .map(x => x.toFixed(1))
            .join(),
        ),
      ).size,
    ).toBeGreaterThanOrEqual(4)
  })
})

describe('faces in a run', () => {
  const run = (seed: number) => {
    const s = stage({ seed, boards: 0, walk: true })
    s.player.health = 1e9
    for (const [i, w] of s.world.windows.slice(0, 4).entries())
      s.spawn(w.id, (['walk', 'run', 'sprint', 'walk'] as const)[i], 300)
    const heads: number[] = [],
      jaws: number[] = []
    s.run(24, () => {
      for (const z of s.sim.list) {
        heads.push(z.position.x, z.position.z, z.wp[B.head * 3 + 1])
        const q = z.wq,
          h = B.head * 4,
          j = B.jaw * 4
        jaws.push(
          2 *
            Math.acos(
              Math.min(1, Math.abs(q[h] * q[j] + q[h + 1] * q[j + 1] + q[h + 2] * q[j + 2] + q[h + 3] * q[j + 3])),
            ),
        )
      }
    })
    return { heads, jaws, log: s.log }
  }
  it('take nothing from the dice: with and without them a run is the same', () => {
    const a = run(11),
      stop = [
        vi.spyOn(Face.prototype, 'step').mockImplementation(() => {}),
        vi.spyOn(Face.prototype, 'say').mockImplementation(() => {}),
        vi.spyOn(Face.prototype, 'bite').mockImplementation(() => {}),
      ]
    const b = run(11)
    for (const s of stop) s.mockRestore()
    expect(a.heads.length).toBeGreaterThan(3000)
    expect(a.heads).toEqual(b.heads)
    expect(a.log).toEqual(b.log)
    expect(a.jaws).not.toEqual(b.jaws)
  })
  it('shot dead in a scream, or where it lay still already, it lets its jaw fall, and no further than that', () => {
    const at = new THREE.Vector3(),
      dir = new THREE.Vector3(0, 0, 1)
    for (const lying of [false, true]) {
      const s = stage({ seed: 4, boards: 0 })
      s.player.health = 1e9
      for (const w of s.world.windows.slice(0, 5)) s.spawn(w.id, 'run', 300) // one plays dead only among others
      const z = s.sim.list[0],
        jaw = () => {
          const q = z.wq,
            h = B.head * 4,
            j = B.jaw * 4
          return (
            2 *
            Math.acos(
              Math.min(1, Math.abs(q[h] * q[j] + q[h + 1] * q[j + 1] + q[h + 2] * q[j + 2] + q[h + 3] * q[j + 3])),
            )
          )
        }
      const hit = (much: number, push: number) =>
        s.sim.damage(
          {
            id: z.id,
            part: 'torso',
            distance: 1,
            point: at.set(z.wp[9], z.wp[10], z.wp[11]),
            normal: dir,
          } as ZombieHit,
          much,
          { dir, push, weapon: 'sidearm', by: 'gun' },
        )
      for (let i = 0; i < 900 && z.state !== 'chase'; i++) s.step()
      expect(z.state).toBe('chase')
      if (lying) {
        hit(10, 12)
        z.feign = 1
        z.until = 60
        s.player.position.set(0, 0, 60)
        for (let i = 0; i < 360 && !z.fall.asleep; i++) s.step()
        expect(z.fall.asleep).toBe(true)
      } else {
        z.face.say('scream')
        s.run(0.8)
        expect(jaw()).toBeGreaterThan(0.6)
      }
      hit(9999, 0.2)
      expect(z.alive).toBe(false)
      s.run(3)
      expect(z.fall.asleep).toBe(true)
      expect(jaw()).toBeCloseTo(z.face.jaw, 2)
      expect(jaw()).toBeGreaterThan(FEEL.drop[0] - 0.01)
      expect(jaw()).toBeLessThan(FEEL.drop[1] + 0.01)
    }
  })
  it('the jaw of the skeleton moves, for everyone', () => {
    const { jaws } = run(5)
    expect(Math.max(...jaws)).toBeGreaterThan(0.5)
    expect(Math.min(...jaws)).toBeLessThan(0.1)
  })
})

describe('the shapes in the file', () => {
  const file = readFileSync('public/zombies/close.glb'),
    n = file.readUInt32LE(12),
    start = 28 + n
  interface Sparse {
    count: number
    indices: { bufferView: number }
    values: { bufferView: number }
  }
  const g = JSON.parse(file.toString('utf8', 20, 20 + n)) as {
    meshes: {
      name: string
      primitives: {
        attributes: Record<string, number>
        indices: number
        targets?: { POSITION: number; NORMAL: number }[]
      }[]
    }[]
    accessors: { bufferView?: number; count: number; sparse?: Sparse }[]
    bufferViews: { byteOffset: number; byteLength: number }[]
  }
  const bytes = (v: number) => {
    const { byteOffset, byteLength } = g.bufferViews[v]
    return file.subarray(start + byteOffset, start + byteOffset + byteLength)
  }
  const near = Array.from({ length: 6 }, (_, b) => g.meshes.find(m => m.name === `close${b}_near`)!.primitives[0])
  const moved = (k: number) => {
    const s = g.accessors[k].sparse!,
      i = bytes(s.indices.bufferView),
      v = bytes(s.values.bufferView)
    return Array.from({ length: s.count }, (_, q) => ({
      at: i.readUInt16LE(q * 2),
      by: [0, 1, 2].map(c => v.readInt16LE(q * 6 + c * 2) / 32767),
    }))
  }

  it('every body has all of them, and each moves something, by no more than three centimetres', () => {
    for (const p of near) {
      expect(p.targets).toHaveLength(SHAPES.length)
      for (const t of p.targets!) {
        const far = moved(t.POSITION).map(m => Math.hypot(...m.by))
        expect(far.length).toBeGreaterThan(80)
        expect(Math.max(...far)).toBeGreaterThan(0.003)
        expect(Math.max(...far)).toBeLessThan(0.03)
      }
    }
  })
  it('the corners that move come first, and none of them lies along the cut, on the teeth or in an eye', () => {
    for (const p of near) {
      const P = bytes(g.accessors[p.attributes.POSITION].bufferView!),
        J = bytes(g.accessors[p.attributes.JOINTS_0].bufferView!),
        W = bytes(g.accessors[p.attributes.WEIGHTS_0].bufferView!),
        at = new Set(p.targets!.flatMap(t => moved(t.POSITION).map(m => m.at)))
      expect(Math.max(...at)).toBeLessThan(at.size * 1.6)
      expect(Math.max(...at)).toBeLessThan(9000)
      const far = g.meshes.find(
          m =>
            m.primitives[0].attributes !== p.attributes &&
            m.name === g.meshes.find(x => x.primitives[0] === p)!.name.replace('near', 'far'),
        )!.primitives[0],
        F = bytes(g.accessors[far.attributes.POSITION].bufferView!),
        key = (b: Buffer, i: number) => [0, 4, 8].map(o => Math.round(b.readFloatLE(i * 12 + o) * 1e5)).join(),
        rim = new Set(Array.from({ length: F.length / 12 }, (_, i) => key(F, i)))
      for (const i of at) {
        expect(rim.has(key(P, i))).toBe(false)
        let limb = 0
        for (let q = 0; q < 4; q++) {
          const j = J[i * 4 + q]
          if (W[i * 4 + q] > 0 && ((j >= B.armL && j <= B.handL) || (j >= B.armR && j < BONES))) limb++
        }
        expect(limb).toBe(0) // from the right arm on the skeleton has only limbs: arm, legs and all fingers
      }
    }
  })
  it('normals are halved in the file: only what is doubled again leaves a normal of length 1', () => {
    let doubled = 0,
      plain = 0,
      count = 0
    for (const p of near) {
      const N = bytes(g.accessors[p.attributes.NORMAL].bufferView!)
      for (const t of p.targets!) {
        const s = g.accessors[t.NORMAL].sparse!,
          i = bytes(s.indices.bufferView),
          v = bytes(s.values.bufferView),
          wide = v.length / s.count
        for (let q = 0; q < s.count; q++) {
          const by = [0, 1, 2].map(c => v.readInt8(q * wide + c) / 127),
            at = i.readUInt16LE(q * 2)
          if (Math.hypot(...by) < 0.3) continue
          const long = (k: number) =>
            Math.abs(Math.hypot(...by.map((x, c) => N.readInt8(at * 4 + c) / 127 + x * k)) - 1)
          doubled += long(2)
          plain += long(1)
          count++
        }
      }
    }
    expect(count).toBeGreaterThan(500)
    expect(doubled / count).toBeLessThan(0.08)
    expect(plain / count).toBeGreaterThan((doubled / count) * 1.5)
  })
  it('a file without shapes gives a face that does not move', () => {
    expect(facesOf(new THREE.BufferGeometry())).toBeUndefined()
  })
  it('they go into the texture where the shader looks for them', () => {
    const geometry = new THREE.BufferGeometry(),
      n = ACROSS + 9,
      some = (k: number, half: number) => {
        const a = new Float32Array(n * 3)
        a[(ACROSS + 3) * 3 + 1] = (k + 1) / 64 / half
        return new THREE.BufferAttribute(a, 3)
      }
    geometry.morphAttributes = { position: SHAPES.map((_, k) => some(k, 1)), normal: SHAPES.map((_, k) => some(k, 2)) }
    const { map, count } = facesOf(geometry)!,
      d = map.image.data as Uint16Array
    expect(count).toBe(ACROSS + 4)
    expect(geometry.morphAttributes).toEqual({})
    expect(facesOf(geometry)!.map).toBe(map) // the same file, read again from what the game keeps
    expect(map.image.width).toBe(ACROSS * 2)
    expect(map.image.height).toBe(2 * SHAPES.length)
    for (let k = 0; k < SHAPES.length; k++)
      for (const normal of [0, 1])
        expect(
          THREE.DataUtils.fromHalfFloat(d[((SHAPES.length + k) * ACROSS * 2 + 3 * 2 + normal) * 4 + 1]),
        ).toBeCloseTo((k + 1) / 64, 3)
  })
  it('the tool makes them in the order that the game reads', () => {
    const list = readFileSync('tools/zombies/bodies_list.py', 'utf8')
    expect(
      [
        ...list
          .slice(list.indexOf('SHAPES = {'), list.indexOf('\n}\n', list.indexOf('SHAPES = {')))
          .matchAll(/'(\w+)': \[/g),
      ].map(m => m[1]),
    ).toEqual([...SHAPES])
  })
})
