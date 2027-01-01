// Fingers that move. A hand of tools/weapons/hands.glb is frozen around what it holds, and it brings the joints it was made from. Here they become its
// bones, and each corner finds its own by where it lies, so the file needs no weights. At rest nothing is bent: the hand is what was baked.
import * as THREE from 'three'
import { clamp, ease } from '../player/spring.ts'

export type P = readonly [number, number, number]
/** In the space of the gun. `at`: where the hand has its origin. `way`: where the forearm goes from the wrist.
 *  `chains`: index, middle, ring, little and thumb, each [knuckle, joint, joint, tip], the thumb from its base. */
export interface Joints {
  at: P
  wrist: P
  way: P
  chains: readonly (readonly P[])[]
}
/** Where the palm is and how it is turned, and which way each of the 15 bones and the forearm point in it: a hand without the length of its fingers. */
export interface Grip {
  place: THREE.Vector3
  turn: THREE.Quaternion
  ways: THREE.Vector3[]
}

const FINGERS = 5,
  BONES = 3,
  ARM = 1 + FINGERS * BONES,
  WAYS = ARM
/** How thick a finger is at each joint, as tools/weapons/hand.py has it. */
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

/** The middle of the palm. */
export const palm = (j: Joints) =>
  j.chains
    .slice(0, 4)
    .reduce((s, c) => s.add(vec(c[0])), new THREE.Vector3())
    .divideScalar(4)
    .add(vec(j.wrist))
    .multiplyScalar(0.5)

/** The palm as a frame: y from the wrist to the knuckles, x from the little finger to the first. */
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

/** Which bones a corner hangs on: 0 the palm, then three to a finger, then the forearm. Around a joint it goes over softly from one to the next. */
export function weigh(
  at: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number },
  j: Joints,
): { index: Uint8Array; weight: Uint8Array } {
  const n = at.count,
    index = new Uint8Array(n * 4),
    weight = new Uint8Array(n * 4),
    w = j.wrist,
    p = [0, 0, 0]
  // Across a joint one counts along the middle of the two bones that meet there, or a bend would cut into the edge of the palm.
  const way = j.chains
    .slice(0, 4)
    .reduce((s, c) => s.add(vec(c[0])), new THREE.Vector3())
    .divideScalar(4)
    .sub(vec(w))
    .normalize()
    .negate()
    .add(vec(j.way).normalize())
    .normalize()
  // Each bone: where it begins, which way it goes, how long it is, how thick at both ends. The last five are the bones of the palm.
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
    // Where the arm has a share the finger tips have none.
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

/** What a hand can take: how it lies around it, and the part of the gun it belongs to, so that the hand goes where that goes. `now`: how far it is there,
 *  0..1. `off`: how far from there it is held, in the space of the gun. `back`: undoes where the part rests. */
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
/** `elbow`: where the arm comes from for this one, from the eye. None: from where it always does. */
export interface Taken {
  to: string
  joints: Joints
  elbow?: P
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
/** Where a part is in the space of the gun: it may hang on another one. */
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

/** Gives the hand below `node` its bones. The node stays, its meshes are replaced.
 *  @param part finds a part of the gun, while all of them rest @param carry how it carries the gun, if not as it was baked: the palm has to be the same */
export function limb(
  node: THREE.Object3D,
  j: Joints,
  grips: Readonly<Record<string, Taken>> = {},
  part: (name: string) => THREE.Object3D | null = () => null,
  carry = j,
) {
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
    const g = m.geometry as THREE.BufferGeometry
    // The same hand loaded once is weighed once.
    if (!g.getAttribute('skinIndex')) {
      const { index, weight } = weigh(g.getAttribute('position'), j)
      g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4))
      g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4, true))
    }
    // The bones live in the space of the hand, so nothing has to be turned into the room and back.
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
  // Which side the palm is on, and a hand that is open: nearly straight fingers, the thumb out to the side.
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
        // The origin of the hand is not its wrist.
        const there = wrist.clone().negate().applyQuaternion(turn).add(to.place),
          home = to.turn.clone().invert()
        // This hand has its own knuckles and its own length of fingers. So each bone turns half way from where the grip has it to where the next joint should be.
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
  /** Turns the fingers of `ways` towards an open hand. */
  const open = (k: number) => {
    if (k > 0) for (let i = 0; i < WAYS - 1; i++) ways[i].lerp(wide[i], k * (i % BONES ? 0.62 : 0.42)).normalize()
  }
  let loose = 0,
    finger = 0

  const hand = {
    node,
    rest,
    by,
    reaches,
    ways,
    bones,
    /** How far the hand has let go of the gun without taking anything else, 0..1. */
    want: 0,
    /** The finger on the trigger: 1 pulls it. It is there at once and comes back in its own time. */
    press: 0,
    /** All that moves on the gun has to be in its place already. @param quick the hand is there at once
     *  @param elbow where the arm of the shooter comes from, in the space of the gun @param tipped 0..1 how far the gun is turned away from how it is carried */
    frame(dt: number, quick: boolean, elbow: THREE.Vector3, tipped: number) {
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
        // It opens on the way there, closes only when it is around it, and the other way round when it lets go.
        const closed = soft(k, 0.3, 0.95)
        for (let i = 0; i < WAYS; i++) ways[i].lerp(r.ways[i], i === WAYS - 1 ? k : closed).normalize()
        open(soft(k, 0, 0.35) * soft(1 - k, 0, 0.35))
      }
      // The arm goes from the wrist to the elbow, wherever the gun has taken the hand, as far as a wrist bends.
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
    /** Puts the bones where `ways` says. */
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
export type Limb = ReturnType<typeof limb>
/** How far a finger turns from the direction of the grip to its next point: 0 follows the direction alone, 1 the point alone. */
const AIM = 0.5
/** The cosine of how far a wrist bends. */
const BENDS = 0.42
/** How far each bone of the first finger is off the trigger until it is pulled. */
const SLACK = [0.05, 0.16, 0.2]
