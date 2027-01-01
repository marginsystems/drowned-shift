// Both arms of the player on the guns: what each hand takes on each gun, and its way from one to the next. arms.ts bends the fingers, drills.ts
// says when. A gun that has no entry in HELDS keeps the hands of hands.glb.
//
// All places are in the space of the gun, metres, with every part of it at rest. A take that goes `on` a part follows it: the hand that has a magazine
// moves the way the magazine does, so nothing can slip or hang in the air.
import * as THREE from 'three'
import type { Ctx, WeaponId } from '../contract.ts'
import { clamp, smooth } from '../player/spring.ts'
import { loadArms, type Arms, type Fingers, type Fitted } from './arms.ts'
import { HELDS, type Take } from './grips.ts'
import type { Model } from './rig.ts'

export type P = readonly [x: number, y: number, z: number]
/** A hand at one moment: which take, how open its fingers are, how far beside the thing it is (gun space) and how it is turned there (degrees). `bow`: the way to it leads around, by so much in the middle.
 *  `fingers`: how open the knuckles are. `pads`: separate opening at the last joints, defaulting to the knuckles.
 *  `way`: how it gets there. soft at both ends, a blow that is fastest where it lands, or off from there at once. */
export interface Key {
  t: number
  take: string
  open?: number
  fingers?: Fingers
  pads?: Fingers
  off?: P
  turn?: P
  bow?: P
  way?: 'blow' | 'off'
}
/** A part or the gun at one moment: place and turn from its rest. */
export type Mark = readonly [t: number, x?: number, y?: number, z?: number, rx?: number, ry?: number, rz?: number]
type Side = 'left' | 'right'
const CLOSED: Fingers = [0, 0, 0, 0, 0]
const SIDES: readonly Side[] = ['right', 'left'],
  NONE: P = [0, 0, 0],
  RAD = Math.PI / 180

/** Through the marks without a stop at any of them, and never past one: a curve after Fritsch and Carlson. Where the way turns back it stands still for a moment.
 *  @param from what the marks count from. A mark with nothing but its time is there. */
export function through(marks: readonly Mark[], t: number, out: number[], from?: readonly number[]): number[] {
  const n = marks.length
  let i = 0
  while (i < n - 2 && t > marks[i + 1]![0]) i++
  const a = marks[i]!,
    b = marks[Math.min(i + 1, n - 1)]!,
    h = b[0] - a[0],
    u = h > 0 ? clamp((t - a[0]) / h, 0, 1) : 1
  for (let c = 1; c <= 6; c++) {
    const base = from?.[c - 1] ?? 0,
      at = (k: number) => {
        const m = marks[k]
        return m && m.length > 1 ? (m[c] ?? 0) - base : 0
      },
      step = (k: number) =>
        k < 0 || k >= n - 1 ? 0 : (at(k + 1) - at(k)) / Math.max(marks[k + 1]![0] - marks[k]![0], 1e-6)
    const lean = (k: number) => {
      const p = step(k - 1),
        q = step(k)
      return p * q <= 0 ? 0 : (2 * p * q) / (p + q)
    }
    const u2 = u * u,
      u3 = u2 * u
    out[c - 1] =
      at(i) * (2 * u3 - 3 * u2 + 1) +
      at(Math.min(i + 1, n - 1)) * (3 * u2 - 2 * u3) +
      h * (lean(i) * (u3 - 2 * u2 + u) + lean(i + 1) * (u3 - u2))
  }
  return out
}

/** Whether the end of one way is the beginning of the next. No way at all: the hand is on the gun. */
function goesOn(was: Ask, now: Ask): boolean {
  const a = was.keys?.[was.keys.length - 1],
    b = now.keys?.[0]
  // A short first stage can be a quarter done before the next picture. Its initial pose is
  // already the steady grip, so adding another cross-fade would send the thumb through steel.
  if (!a && b?.take === 'gun') return true
  // Each shell starts in the same hand at the same pocket. With Quick Hands a single frame can skip
  // the end of one stroke and the beginning of the next. Blending from the last frame drops the shell.
  if ((a?.take === 'shell' || a?.take === 'pair') && a.take === b?.take) return true
  return (a?.take ?? 'gun') === (b?.take ?? 'gun') && (!a || was.t > a.t - 0.12) && (!b || now.t < b.t + 0.12)
}

/** What the drills ask for in a frame. */
interface Ask {
  keys: readonly Key[] | null
  t: number
}
/** A cancelled shot or aim can come with either hand still around a moving part. Follow its
 * authored clearance path to the nearest full grip. A straight blend cuts through the receiver. */
function home({ keys, t }: Ask): number {
  if (!keys) return t
  let goal = Infinity
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i]!
    if (k.take !== 'gun' || k.off || k.open || k.turn) continue
    if ((i === 0 && t <= k.t) || (i === keys.length - 1 && t >= k.t)) return t
    const b = keys[i + 1]
    if (b && b.take === 'gun' && !b.off && !b.open && !b.turn && !b.bow && t >= k.t && t <= b.t) return t
    // Once a magazine is in, reach up from its foot. Reversing the insertion stroke puts
    // the thumb in the bolt because the magazine itself no longer travels down with it.
    if (t > 1 && k.t >= t) return k.t
    if (Math.abs(k.t - t) < Math.abs(goal - t)) goal = k.t
  }
  return goal
}
const RETURN: readonly Key[] = [
  { t: 0, take: 'gun', off: [-0.075, -0.14, 0.1], open: 1 },
  { t: 0.11, take: 'gun', off: [-0.02, -0.04, 0.015], open: 0.9 },
  { t: 0.145, take: 'gun', off: [-0.01, -0.012, 0], open: 0.5 },
  { t: 0.19, take: 'gun' },
]
interface Hand {
  at: THREE.Vector3
  turn: THREE.Quaternion
  on: string | null
  pose: string
  eye: boolean
}
interface Known {
  takes: Record<Side, Map<string, Hand>>
  rest: Map<string, THREE.Matrix4>
  spare: THREE.Object3D | null
  model: Model
  /** How well the fingers lie. */ told: Record<string, Fitted>
}

export interface Reach {
  root: THREE.Object3D
  arms: Arms
  knows(id: string): boolean
  /** Lays the fingers of every take around the gun. Not in the middle of the game: it takes a moment for each. */
  add(id: WeaponId, m: Model): Record<string, Fitted>
  /** The same left glove grips the gutting knife, whichever gun was lowered. */
  knife(handle: THREE.Object3D): void
  /** The way of a hand in this frame. Without one it holds the gun. */
  hand(side: Side, keys: readonly Key[], t: number): void
  /** Pad centre on the top lever, gun coordinates. */
  thumb(x: number, y: number, z: number, share: number): void
  /** The old magazine, or the empty shell of a gun that has none, falls from where it is when the clock `t` of a reload goes past `at`. `from`: how far it has come out of the gun by then. Asked for in every frame: a reload that is taken up again later has its old one on the floor already. */
  toss(t: number, at: number, v: P, spin: P, from?: P): void
  /** A shoulder goes along with a blow in this frame, by so much. */
  lean(side: Side, x: number, y: number, z: number): void
  /** How far the first finger pulls. */
  pull: number
  /** After the gun and its parts are where this picture shows them. @param jump the hands go over softly from where they were */
  frame(dt: number, id: string, m: Model, arm: THREE.Object3D, fresh: boolean, lowered?: number): void
}

export async function createReach(ctx: Ctx, dress: (o: THREE.Object3D) => void): Promise<Reach | null> {
  const arms = await loadArms(ctx)
  if (!arms) return null
  const root = new THREE.Group()
  root.name = 'arms in the game' // for the pages in dev/ and the tests: who holds what
  root.add(arms.root)
  dress(arms.root)
  for (const side of SIDES) arms[side].fade = 0
  const leans = { left: new THREE.Vector3(), right: new THREE.Vector3() }
  let knife: THREE.Object3D | undefined,
    steel: THREE.Object3D | undefined,
    cutting = false,
    sink = 0
  const hold = new THREE.Vector3(0, 0, 0.022),
    straight = new THREE.Quaternion()
  const pad = new THREE.Vector3()
  let pressing = 0
  const known = new Map<string, Known>(),
    ask: Record<Side, Ask> = { left: { keys: null, t: 0 }, right: { keys: null, t: 0 } },
    last: Record<Side, Ask> = { left: { keys: null, t: 0 }, right: { keys: null, t: 0 } }
  const m4 = new THREE.Matrix4(),
    gun = new THREE.Matrix4(),
    part = new THREE.Matrix4(),
    at = new THREE.Vector3(),
    turn = new THREE.Quaternion(),
    more = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler(),
    size = new THREE.Vector3()
  // The magazine that falls: its speed and spin, in the space of the eye.
  const fly = {
    asked: false,
    begins: false,
    was: -1,
    v: new THREE.Vector3(),
    spin: new THREE.Vector3(),
    start: NONE,
    turns: NONE,
    from: NONE,
    t: 9,
  }

  /** From the space of `o` to that of `top`, by the matrices it has now. */
  function within(o: THREE.Object3D, top: THREE.Object3D, out: THREE.Matrix4) {
    out.identity()
    for (let p: THREE.Object3D | null = o; p && p !== top; p = p.parent) {
      p.updateMatrix()
      out.premultiply(p.matrix)
    }
    return out
  }

  /** Where a take is now, in the space of the eye. */
  function where(k: Known, h: Hand, m: Model, off: P | undefined, spun: P | undefined, share = 1) {
    if (h.eye) {
      at.copy(h.at)
      at.y -= sink
      turn.copy(h.turn)
      return
    }
    at.copy(h.at)
    turn.copy(h.turn)
    const p = h.on ? m.parts.get(h.on) : null,
      rest = h.on ? k.rest.get(h.on) : null
    if (p && rest) {
      within(p.node, m.root, part).multiply(rest)
      at.applyMatrix4(part)
      part.decompose(more, q, size)
      turn.premultiply(q)
    }
    if (off) at.set(at.x + off[0] * share, at.y + off[1] * share, at.z + off[2] * share)
    if (spun) turn.multiply(q.setFromEuler(e.set(spun[0] * RAD, spun[1] * RAD, spun[2] * RAD)))
    at.applyMatrix4(gun)
    gun.decompose(more, q, size)
    turn.premultiply(q)
  }

  function put(k: Known, side: Side, m: Model) {
    const arm = arms![side],
      { keys, t } = ask[side],
      takes = k.takes[side],
      base = takes.get('gun')!,
      pull = side === 'right' ? me.pull : 0
    if (!keys?.length) {
      where(k, base, m, undefined, undefined)
      arm.take(base.pose, at, turn, 1, pull)
      return
    }
    let i = 0
    while (i < keys.length - 2 && t >= keys[i + 1]!.t) i++
    const a = keys[i]!,
      b = keys[Math.min(i + 1, keys.length - 1)]!,
      u = b === a ? 1 : clamp((t - a.t) / Math.max(b.t - a.t, 1e-6), 0, 1)
    const s =
        b.way === 'blow'
          ? u * u * (1.6 * u - 0.6 + (1 - u) * 1.2)
          : b.way === 'off'
            ? 1 - (1 - u) * (1 - u)
            : smooth(u),
      A = takes.get(a.take) ?? base,
      B = takes.get(b.take) ?? base
    // A hand on its way to something else opens first and closes when it is there.
    const other = A !== B,
      ca = 1 - (a.open ?? 0),
      cb = 1 - (b.open ?? 0),
      mid = 0.35,
      c = other
        ? u < 0.45
          ? ca + (Math.min(ca, mid) - ca) * smooth(u / 0.45)
          : u < 0.72
            ? Math.min(ca, mid) + (Math.min(cb, mid) - Math.min(ca, mid)) * smooth((u - 0.45) / 0.27)
            : Math.min(cb, mid) + (cb - Math.min(cb, mid)) * smooth((u - 0.72) / 0.28)
        : ca + (cb - ca) * s
    where(k, A, m, a.off, a.turn)
    bend(b.bow, s)
    arm.take(A.pose, at, turn, c, A === base ? pull : 0)
    if (s > 0) {
      where(k, B, m, b.off, b.turn)
      bend(b.bow, s)
      arm.take(B.pose, at, turn, c, B === base ? pull : 0, s)
    }
    if (a.fingers || b.fingers || a.pads || b.pads)
      arm.relax(a.fingers ?? CLOSED, b.fingers ?? CLOSED, s, a.pads, b.pads)
  }
  function bend(bow: P | undefined, s: number) {
    if (!bow) return
    const k = 4 * s * (1 - s)
    at.x += bow[0] * k
    at.y += bow[1] * k
    at.z += bow[2] * k
  }

  const me: Reach = {
    root,
    arms,
    pull: 0,
    knows: id => id in HELDS,
    knife(handle) {
      const body = handle.getObjectByName('body')
      if (!body) return
      knife = handle
      steel = body
      // The edge leads in both directions. Fit against the handle on each stroke.
      for (const side of [1, -1]) {
        steel.rotation.z = side > 0 ? Math.PI : 0
        steel.position.y = side > 0 ? -0.004 : 0
        arms.left.fit(side > 0 ? 'edge up' : 'edge down', {
          pose: 'knife',
          at: hold,
          turn: straight,
          gun: handle,
          solid: [steel],
          seat: true,
        })
      }
    },
    add(id, m) {
      known.get(id)?.spare?.removeFromParent()
      const table = HELDS[id]!,
        k: Known = { takes: { left: new Map(), right: new Map() }, rest: new Map(), spare: null, model: m, told: {} },
        told = k.told
      for (const [name, p] of m.parts) k.rest.set(name, within(p.node, m.root, new THREE.Matrix4()).invert())
      root.updateWorldMatrix(true, false)
      m.root.updateWorldMatrix(true, true)
      gun.copy(root.matrixWorld).invert().multiply(m.root.matrixWorld)
      known.set(id, k)
      for (const side of SIDES)
        for (const [name, take] of Object.entries(table[side]) as [string, Take][]) {
          const arm = arms[side],
            pose = take.fit === false ? take.pose : `${id} ${side} ${name}`,
            h: Hand = {
              at: new THREE.Vector3(...take.at),
              turn: take.hand
                ? arm.facing(take.pose, new THREE.Vector3(...take.hand[0]), new THREE.Vector3(...take.hand[1]))
                : new THREE.Quaternion().setFromEuler(
                    new THREE.Euler(...((take.turn ?? NONE).map(x => x * RAD) as [number, number, number])),
                  ),
              on: take.on ?? null,
              pose,
              eye: !!take.eye,
            }
          k.takes[side].set(name, h)
          if (take.fit === false || take.eye) continue
          const solid: THREE.Object3D[] = take.solid
            ? take.solid.flatMap(s => (s === 'hand' ? [arms.right.mesh] : (m.parts.get(s)?.node ?? [])))
            : [m.metal]
          if (take.solid?.includes('hand')) {
            const r = k.takes.right.get('gun')!
            where(k, r, m, undefined, undefined)
            arms.right.take(r.pose, at, turn, 1, 1)
            arms.snap()
            arms.frame(0)
            arms.root.updateMatrixWorld(true)
          }
          told[`${side} ${name}`] = arm.fit(pose, {
            pose: take.pose,
            at: h.at,
            turn: h.turn,
            gun: m.root,
            solid,
            trigger: take.trigger ? new THREE.Vector3(...take.trigger) : undefined,
            seat: take.seat ?? true,
            around: take.around,
            tuck: take.tuck,
          })
        }
      const mag = m.parts.get('mag')?.node,
        old = mag ?? (m.parts.has('barrel') ? m.parts.get('shell')?.node : undefined)
      if (old) {
        k.spare = old.clone(true)
        k.spare.visible = false
        k.spare.name = mag ? 'old magazine' : 'old shell'
        root.add(k.spare)
      }
      arms.snap()
      return told
    },
    hand(side, keys, t) {
      ask[side].keys = keys
      ask[side].t = t
    },
    thumb(x, y, z, share) {
      pad.set(x, y, z)
      pressing = share
    },
    lean(side, x, y, z) {
      leans[side].set(x, y, z)
    },
    toss(t, at, v, spin, from = NONE) {
      fly.from = from
      fly.asked = true
      fly.begins = fly.was >= 0 && fly.was < at && t >= at
      fly.was = t
      fly.start = v
      fly.turns = spin
    },
    frame(dt, id, m, arm, fresh, lowered = 0) {
      sink = lowered
      const k = known.get(id)
      root.visible = !!k
      if (!k) {
        fly.was = -1
        return
      }
      arm.updateMatrix()
      m.root.updateMatrix()
      gun.multiplyMatrices(arm.matrix, m.root.matrix)
      const cut = !!knife?.visible
      for (const side of SIDES) {
        const now = ask[side],
          was = last[side]
        if (side === 'left' && cut && knife && steel) {
          at.copy(hold).applyQuaternion(knife.quaternion).add(knife.position)
          arms.left.take(steel.rotation.z ? 'edge up' : 'edge down', at, knife.quaternion)
          was.keys = now.keys = null
          was.t = 0
          leans.left.set(0, 0, 0)
          continue
        }
        if (!fresh && !cutting && !cut && !now.keys && was.keys) {
          const end = home(was)
          if (!Number.isFinite(end)) {
            // A shell was on the way to the loading gate. Pull clear below it before closing the glove.
            now.keys = RETURN
            now.t = dt
            arms[side].soften(0.08)
          } else if (was.t !== end) {
            const step = dt * (was.keys === RETURN ? 1 : 5)
            now.keys = was.keys
            now.t = was.t + clamp(end - was.t, -step, step)
          }
        } else if ((now.keys !== was.keys || (now.t < was.t - 0.02 && now.keys)) && !goesOn(was, now))
          arms[side].soften(fresh ? 0 : 0.16)
        put(k, side, m)
        was.keys = now.keys
        was.t = now.t
        now.keys = null
        if (side === 'right' && pressing) {
          arms.right.thumb(pad.applyMatrix4(gun), pressing)
          pressing = 0
        }
        arms[side].shoulder.add(leans[side])
        leans[side].set(0, 0, 0) // rig.ts has put it in its place for this picture
      }
      if (fresh || cutting !== cut) arms.snap()
      cutting = cut
      arms.frame(dt)
      drop(k, m, dt)
      fly.asked = false
    },
  }
  root.userData.reach = me
  root.userData.known = known
  root.userData.last = last
  root.userData.table = HELDS
  function drop(k: Known, m: Model, dt: number) {
    for (const o of known.values()) if (o !== k && o.spare) o.spare.visible = false
    if (!fly.asked) {
      fly.was = -1
      fly.t = 9
    }
    const o = k.spare,
      box = m.parts.get('mag'),
      old = box ?? m.parts.get('shell')
    if (!o || !old) return
    if (fly.asked && fly.begins) {
      // A magazine from its place in the gun, a shell from where it is now: the barrel it lies in has been tipped.
      if (box) part.copy(k.rest.get('mag')!).invert()
      else within(old.node, m.root, part)
      part.elements[12] += fly.from[0]
      part.elements[13] += fly.from[1]
      part.elements[14] += fly.from[2]
      m4.multiplyMatrices(gun, part).decompose(o.position, o.quaternion, size)
      fly.t = 0
      gun.decompose(more, q, size)
      fly.v.set(...(fly.start as [number, number, number])).applyQuaternion(q)
      fly.spin.set(...(fly.turns as [number, number, number]))
      // It shows as many rounds as the magazine did.
      old.node.traverse(n => {
        const from = n as THREE.Mesh
        if (!from.isMesh) return
        const to =
          o.name === from.name
            ? (o as THREE.Mesh)
            : ((o.getObjectByName(from.name) as THREE.Mesh | undefined) ?? (o as THREE.Mesh))
        if (!to.isMesh) return
        const r = from.geometry.drawRange
        if (to.geometry === from.geometry) to.geometry = from.geometry.clone()
        to.geometry.setDrawRange(r.start, m.spent && m.ammo ? m.ammo.bare : Infinity)
      })
    }
    o.visible = fly.t < 0.7
    if (!o.visible) return
    fly.t += dt
    fly.v.y -= 9.8 * dt
    o.position.addScaledVector(fly.v, dt)
    const w = fly.spin.length()
    if (w > 0) o.quaternion.multiply(q.setFromAxisAngle(more.copy(fly.spin).divideScalar(w), w * dt))
  }
  return me
}
