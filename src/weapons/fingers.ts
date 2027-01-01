import * as THREE from 'three'
import { clamp, ease } from '../player/spring.ts'

export type P = readonly [number, number, number]

export interface Joints {
  at: P
  wrist: P
  way: P
  chains: readonly (readonly P[])[]
}

export interface Grip {
  place: THREE.Vector3
  turn: THREE.Quaternion
  ways: THREE.Vector3[]
}

interface Points {
  count: number
  getX(i: number): number
  getY(i: number): number
  getZ(i: number): number
}

const FINGERS = 5,
  BONES = 3,
  ARM = 1 + FINGERS * BONES,
  WAYS = ARM

const RADII = [
  [0.0108, 0.0101, 0.0092, 0.0083],
  [0.011, 0.0104, 0.0095, 0.0085],
  [0.0107, 0.01, 0.0091, 0.0082],
  [0.0097, 0.0089, 0.0081, 0.0074],
  [0.0152, 0.0124, 0.0116, 0.0098],
]
const vec = (p: P) => new THREE.Vector3(p[0], p[1], p[2])
const soft = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

export const palm = (j: Joints): THREE.Vector3 =>
  j.chains
    .slice(0, 4)
    .reduce((s, c) => s.add(vec(c[0])), new THREE.Vector3())
    .divideScalar(4)
    .add(vec(j.wrist))
    .multiplyScalar(0.5)

export function grip(j: Joints): Grip {
  const place = vec(j.wrist),
    roots = j.chains.slice(0, 4).map(c => vec(c[0]))
  const y = roots
    .reduce((s, r) => s.add(r), new THREE.Vector3())
    .divideScalar(4)
    .sub(place)
    .normalize()
  const x = roots[0].clone().sub(roots[3])
  x.addScaledVector(y, -x.dot(y)).normalize()
  const turn = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)),
    ),
    back = turn.clone().invert()
  const ways = j.chains.flatMap(c =>
    [0, 1, 2].map(i =>
      vec(c[i + 1])
        .sub(vec(c[i]))
        .normalize()
        .applyQuaternion(back),
    ),
  )
  return { place, turn, ways: [...ways, vec(j.way).normalize().applyQuaternion(back)] }
}

export function weigh(at: Points, j: Joints): { index: Uint8Array; weight: Uint8Array } {
  const n = at.count,
    index = new Uint8Array(n * 4),
    weight = new Uint8Array(n * 4),
    w = j.wrist,
    p = [0, 0, 0]

  const way = j.chains
    .slice(0, 4)
    .reduce((s, c) => s.add(vec(c[0])), new THREE.Vector3())
    .divideScalar(4)
    .sub(vec(w))
    .normalize()
    .negate()
    .add(vec(j.way).normalize())
    .normalize()

  const bone = (a: P, b: P, ra: number, rb: number) => {
    const d = vec(b).sub(vec(a)),
      long = d.length()
    d.normalize()
    return [a[0], a[1], a[2], d.x, d.y, d.z, long, ra, rb]
  }
  const all = j.chains.flatMap((c, f) => [0, 1, 2].map(i => bone(c[i], c[i + 1], RADII[f][i], RADII[f][i + 1])))
  const palms = j.chains.map((c, f) =>
    f < 4 ? bone(w, c[0], 0.0128, RADII[f][0] * 1.1) : bone(w, c[0], 0.0138, 0.0152),
  )
  const across = all.map((b, i) => {
    const d = new THREE.Vector3(b[3], b[4], b[5])
    if (i % BONES) {
      const a = all[i - 1]
      d.add(new THREE.Vector3(a[3], a[4], a[5])).normalize()
    }
    return [d.x, d.y, d.z]
  })
  const away = (b: number[]) => {
    const x = p[0] - b[0],
      y = p[1] - b[1],
      z = p[2] - b[2],
      t = clamp(x * b[3] + y * b[4] + z * b[5], 0, b[6]),
      u = t / b[6]
    return Math.hypot(x - b[3] * t, y - b[4] * t, z - b[5] * t) - (b[7] + (b[8] - b[7]) * u)
  }
  const share = [0, 0, 0, 0]
  for (let v = 0; v < n; v++) {
    p[0] = at.getX(v) + j.at[0]
    p[1] = at.getY(v) + j.at[1]
    p[2] = at.getZ(v) + j.at[2]
    const up = soft((p[0] - w[0]) * way.x + (p[1] - w[1]) * way.y + (p[2] - w[2]) * way.z, -0.024, 0.024),
      o = v * 4
    if (up >= 1) {
      index[o] = ARM
      weight[o] = 255
      continue
    }
    let palm = Infinity,
      best = Infinity,
      f = 0
    for (const b of palms) palm = Math.min(palm, away(b))
    for (let i = 0; i < all.length; i++) {
      const e = away(all[i])
      if (e < best) {
        best = e
        f = Math.floor(i / BONES)
      }
    }
    let on = 1
    for (let i = 0; i < BONES; i++) {
      const b = all[f * BONES + i],
        d = across[f * BONES + i],
        s = (p[0] - b[0]) * d[0] + (p[1] - b[1]) * d[1] + (p[2] - b[2]) * d[2],
        wide = b[7] * (i ? 0.62 : 0.95)
      const go = i ? soft(s, -wide, wide) : soft(s, -wide, wide * 1.3) * soft(palm - best, -0.004, 0.003)
      share[i] = on * (1 - go)
      on *= go
    }
    share[3] = on

    const last = up > 0 ? ARM : 3 + f * BONES
    if (up > 0) {
      share[2] += share[3]
      share[3] = share[0] * up
      share[0] -= share[3]
    }
    let left = 255
    for (let i = 3; i >= 0; i--) {
      index[o + i] = i === 3 ? last : i ? i + f * BONES : 0
      const k = i ? Math.min(left, Math.round(share[i] * 255)) : left
      weight[o + i] = k
      left -= k
    }
  }
  return { index, weight }
}

export interface Reach {
  there: THREE.Vector3
  turn: THREE.Quaternion
  ways: THREE.Vector3[]
  to: THREE.Object3D | null
  back: THREE.Matrix4
  now: number
  want: number
  off: THREE.Vector3
  elbow: THREE.Vector3 | null
}

export interface Taken {
  to: string
  joints: Joints
  elbow?: P
}

export interface Limb {
  node: THREE.Object3D
  rest: Grip
  by: Map<string, Reach>
  reaches: Reach[]
  ways: THREE.Vector3[]
  bones: THREE.Bone[]
  want: number
  press: number
  frame(dt: number, quick: boolean, elbow: THREE.Vector3, tipped: number): void
  bend(): void
}

const mid = new THREE.Vector3(),
  goal = new THREE.Vector3(),
  from = new THREE.Vector3(),
  one = new THREE.Vector3(1, 1, 1),
  spot = new THREE.Vector3()
const step = new THREE.Quaternion(),
  round = new THREE.Quaternion(),
  swung = new THREE.Quaternion(),
  shift = new THREE.Matrix4(),
  went = new THREE.Matrix4()

function placed(part: THREE.Object3D, root: THREE.Object3D | null, out: THREE.Matrix4) {
  out.identity()
  for (let p: THREE.Object3D | null = part; p && p !== root; p = p.parent) {
    p.updateMatrix()
    out.premultiply(p.matrix)
  }
  return out
}

const near = (now: number, want: number, quick: boolean, dt: number) =>
  quick || Math.abs(now - want) < 1e-4 ? want : ease(now, want, 32, dt)

export function limb(
  node: THREE.Object3D,
  j: Joints,
  grips: Readonly<Record<string, Taken>> = {},
  part: (name: string) => THREE.Object3D | null = () => null,
  carry = j,
): Limb {
  const rest = grip(j),
    idle = grip(carry).ways,
    o = vec(j.at),
    back = rest.turn.clone().invert(),
    wrist = vec(j.wrist).sub(o)
  const bones = Array.from({ length: ARM + 1 }, () => {
      const b = new THREE.Bone()
      b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false
      return b
    }),
    skeleton = new THREE.Skeleton(
      bones,
      bones.map(() => new THREE.Matrix4()),
    )
  const meshes: THREE.Mesh[] = []
  node.traverse(m => {
    if (m instanceof THREE.Mesh) meshes.push(m as THREE.Mesh)
  })
  for (const m of meshes) {
    const g = m.geometry

    if (!g.getAttribute('skinIndex')) {
      const { index, weight } = weigh(g.getAttribute('position'), j)
      g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4))
      g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4, true))
    }

    const s = new THREE.SkinnedMesh(g, m.material)
    s.bindMode = THREE.DetachedBindMode
    s.bind(skeleton, shift.identity())
    s.name = m.name
    s.position.copy(m.position)
    s.quaternion.copy(m.quaternion)
    s.scale.copy(m.scale)
    s.frustumCulled = m.frustumCulled
    s.receiveShadow = m.receiveShadow
    s.castShadow = m.castShadow
    if (m === node) {
      m.material = []
      m.geometry = new THREE.BufferGeometry()
      s.position.set(0, 0, 0)
      s.quaternion.identity()
      s.scale.set(1, 1, 1)
      node.add(s)
    } else {
      m.parent!.add(s)
      m.removeFromParent()
    }
  }
  const joints = j.chains.map(c => c.map(p => vec(p).sub(o))),
    long = joints.map(c => [0, 1, 2].map(i => c[i].distanceTo(c[i + 1])))

  const inner =
    Math.sign([0, 1, 2, 3].reduce((s, f) => s + rest.ways[f * BONES + 1].z + rest.ways[f * BONES + 2].z, 0)) || 1
  const wide = rest.ways.map((w, i) => {
    const f = Math.floor(i / BONES),
      k = i % BONES
    return f < 4
      ? new THREE.Vector3(0, 1 - k * 0.12, inner * (0.18 + k * 0.24)).normalize()
      : f === 4
        ? new THREE.Vector3(0.8 - k * 0.12, 0.6 + k * 0.16, inner * 0.3).normalize()
        : w.clone()
  })
  const by = new Map(
      Object.entries(grips).map(([name, g]): [string, Reach] => {
        const to = grip(g.joints),
          turn = to.turn.clone().multiply(back),
          thing = part(g.to)

        const there = wrist.clone().negate().applyQuaternion(turn).add(to.place),
          home = to.turn.clone().invert()

        g.joints.chains.forEach((c, f) => {
          const at = joints[f][0].clone().applyQuaternion(turn).add(there)
          for (let i = 0; i < BONES; i++) {
            const way = to.ways[f * BONES + i],
              aim = vec(c[i + 1])
                .sub(at)
                .divideScalar(long[f][i])
                .clampLength(0, 1.5)
                .applyQuaternion(home)
            way.lerp(aim, AIM).normalize()
            at.addScaledVector(goal.copy(way).applyQuaternion(to.turn), long[f][i])
          }
        })
        return [
          name,
          {
            turn,
            there,
            ways: to.ways,
            to: thing,
            back: thing ? placed(thing, node.parent, new THREE.Matrix4()).invert() : new THREE.Matrix4(),
            now: 0,
            want: 0,
            off: new THREE.Vector3(),
            elbow: g.elbow ? vec(g.elbow) : null,
          },
        ]
      }),
    ),
    reaches = [...by.values()]
  const ways = rest.ways.map(w => w.clone())

  const open = (k: number) => {
    if (k > 0) for (let i = 0; i < WAYS - 1; i++) ways[i].lerp(wide[i], k * (i % BONES ? 0.62 : 0.42)).normalize()
  }
  let loose = 0,
    finger = 0

  const hand: Limb = {
    node,
    rest,
    by,
    reaches,
    ways,
    bones,

    want: 0,

    press: 0,

    frame(dt, quick, elbow, tipped) {
      loose = near(loose, hand.want, quick, dt)
      finger = hand.press >= finger ? hand.press : quick ? 0 : Math.max(hand.press, ease(finger, 0, 24, dt))
      for (let i = 0; i < WAYS; i++) ways[i].copy(idle[i])
      if (trigger) for (let i = 0; i < BONES; i++) ways[i].lerp(wide[i], (1 - finger) * SLACK[i]).normalize()
      open(loose)
      let away = tipped
      for (const r of reaches) {
        const k = (r.now = near(r.now, r.want, quick, dt))
        if (k <= 0) continue
        away = Math.max(away, k)
        spot.copy(r.there).add(r.off)
        swung.identity()
        if (r.to) {
          spot.applyMatrix4(placed(r.to, node.parent, went).multiply(r.back))
          swung.setFromRotationMatrix(went)
        }
        node.position.lerp(spot, k)
        node.quaternion.slerp(swung.multiply(r.turn), k)

        const closed = soft(k, 0.3, 0.95)
        for (let i = 0; i < WAYS; i++) ways[i].lerp(r.ways[i], i === WAYS - 1 ? k : closed).normalize()
        open(soft(k, 0, 0.35) * soft(1 - k, 0, 0.35))
      }

      if (away > 0) {
        const arm = ways[WAYS - 1]
        swung.copy(node.quaternion)
        goal
          .copy(elbow)
          .sub(spot.copy(wrist).applyQuaternion(swung).add(node.position))
          .normalize()
          .applyQuaternion(swung.multiply(rest.turn).invert())
        if (goal.y > -BENDS) {
          goal.y = 0
          goal.setLength(Math.sqrt(1 - BENDS * BENDS)).y = -BENDS
        }
        arm.lerp(goal, away).normalize()
      }
      hand.bend()
    },

    bend() {
      for (let f = 0; f < FINGERS; f++) {
        round.identity()
        mid.copy(joints[f][0])
        for (let i = 0; i < BONES; i++) {
          const b = f * BONES + i,
            a = joints[f][i]
          goal.copy(ways[b]).applyQuaternion(rest.turn)
          from.copy(rest.ways[b]).applyQuaternion(rest.turn).applyQuaternion(round)
          round.premultiply(step.setFromUnitVectors(from, goal)).normalize()
          bones[1 + b].matrixWorld.compose(mid, round, one).multiply(shift.makeTranslation(-a.x, -a.y, -a.z))
          mid.addScaledVector(goal, long[f][i])
        }
      }
      goal.copy(ways[WAYS - 1]).applyQuaternion(rest.turn)
      from.copy(rest.ways[WAYS - 1]).applyQuaternion(rest.turn)
      bones[ARM].matrixWorld
        .compose(wrist, step.setFromUnitVectors(from, goal), one)
        .multiply(shift.makeTranslation(-wrist.x, -wrist.y, -wrist.z))
    },
  }
  const trigger = node.name === 'right'
  return hand
}

const AIM = 0.5

const BENDS = 0.42

const SLACK = [0.05, 0.16, 0.2]
