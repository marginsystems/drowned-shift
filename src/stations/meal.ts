// What happens in front of the eyes once a tin is paid for: it leaps out of the locker into the hand, the lid peels back, it
// is eaten, thrown away, and what it does runs up the arm. The hands go with the camera, and so does the tin until it is thrown.
import * as THREE from 'three'
import type { Ctx, PerkId } from '../contract.ts'
import type { Piece } from './batch.ts'
import { clamp, jitter, Kit, mix, noise, picture, smooth } from './build.ts'
import { KIND, type Look, type Rect } from './materials.ts'
import { away, eyes } from './place.ts'
import { FORM, HELD, LIDS, pieces, TINS, type OpenTin } from './tins.ts'
import { createVeins, traceVeins } from './veins.ts'

/** Seconds after rules has sold it: the door is open, the tin is in the hand, the lid moves, it is eaten, it is thrown, the veins run, and the gun may come up. */
export const EAT = {
  door: 0.16,
  light: 0.34,
  catch: 0.2,
  lid: [0.36, 1],
  eat: [1.12, 1.4],
  toss: 1.46,
  veins: [1.52, 2.3],
  total: 2.3,
} as const
/** An empty tin: metres that it gets away from the player, and seconds that it lies there. It goes when nobody looks. */
export const EMPTY = { reach: 1.75, lies: 30, most: 60 } as const
const G = 9.8
/** What runs through the veins: the colour of the tin, at its strongest. */
const BLOOD: Record<PerkId, number> = {
  ironbelly: 0xff3a1c,
  quickhands: 0xffb414,
  sealegs: 0x14e6cc,
  secondwind: 0xa04cff,
}

/** Where the way of an empty tin leads, and how it turns on it. */
interface Fall {
  from: THREE.Vector3
  to: THREE.Vector3
  turn: THREE.Quaternion
  axis: THREE.Vector3
  rest: THREE.Quaternion
  up: number
  drop: number
  floor: number
  t: [number, number, number]
  long: number
  roll: number
}
interface Can {
  id: PerkId
  o: THREE.Group
  tin: OpenTin
  food: THREE.Object3D
  lid: THREE.Object3D
  piece: Piece
  key: THREE.Object3D | null
  state: 'gone' | 'hand' | 'floor'
  at: number
  fall: Fall
}
/** Where the cradle, the place of the tin in the hands, is at a time: x, y, z before the eye, and how far it is tipped to the mouth and to the side. */
const REST: Record<PerkId, readonly [y: number, z: number, tip: number]> = {
  ironbelly: [-0.2, -0.37, 0.34],
  quickhands: [-0.125, -0.33, 0.62],
  sealegs: [-0.165, -0.35, 0.42],
  secondwind: [-0.155, -0.34, 0.3],
}
const place = new Float64Array(5)
function cradle(id: PerkId, s: number, out = place): Float64Array {
  const [y, z, tip] = REST[id],
    come = smooth(s, 0, EAT.catch - 0.02),
    draw = smooth(s, EAT.catch, EAT.catch + 0.16),
    mouth = smooth(s, EAT.lid[1] - 0.02, EAT.eat[0] + 0.06),
    tilt = smooth(s, EAT.eat[0], EAT.eat[1]),
    away = clamp((s - EAT.eat[1]) / (EAT.toss + 0.12 - EAT.eat[1])) ** 1.6,
    knock = s > EAT.catch ? Math.exp(-(s - EAT.catch) * 13) * Math.sin((s - EAT.catch) * 30) : 0
  const work =
    smooth(s, EAT.lid[0], EAT.lid[0] + 0.05) *
    (1 - smooth(s, EAT.lid[1] - 0.05, EAT.lid[1])) *
    Math.sin((s - EAT.lid[0]) * 19)
  out[0] = mix(mix(-0.17, -0.05, come), 0, mouth) - away * 0.34 + work * 0.002
  out[1] =
    mix(mix(-0.55, y, come) + (1 - draw) * 0.045 * come, -0.17, mouth) - knock * 0.022 + tilt * 0.035 - away * 0.12
  out[2] = mix(z - (1 - draw) * 0.1, -0.215, mouth) - away * 0.12
  out[3] = mix(tip * mix(0.2, 1, draw), 0.8, mouth) + tilt * 0.55 - away * 1.1 + knock * 0.12 + work * 0.02
  out[4] = away * 0.75
  return out
}
/** Part of the lid that is off, 0..1: two pulls. */
const pulled = (s: number) => {
  const x = clamp((s - EAT.lid[0]) / (EAT.lid[1] - EAT.lid[0]))
  return 0.46 * smooth(x, 0, 0.46) + 0.54 * smooth(x, 0.54, 1)
}

/** A picture that is light itself, in as many strengths as asked for. Each is one more shape of the same piece. */
export function glows(
  r: Rect,
  w: number,
  h: number,
  color: THREE.ColorRepresentation,
  power: (i: number) => number,
  many: number,
): THREE.BufferGeometry[] {
  return Array.from({ length: many }, (_, i) => {
    const g = new Kit().add('sign', picture(w, h, r), { color }).geometry(),
      k = g.getAttribute('kind'),
      c = g.getAttribute('color')
    for (let j = 0; j < k.count; j++) {
      k.setX(j, KIND.glow)
      c.setW(j, power(i))
    }
    return g
  })
}

export interface Meal {
  readonly eating: boolean
  /** Rules has sold this one. from is the tin on its shelf. */
  start(id: PerkId, from: THREE.Object3D): void
  /** It is over, or it is broken off. Whatever is in the hand falls. */
  stop(up?: boolean): void
  reset(): void
  step(dt: number): void
  frame(t: number): void
  /** The empty tins, for whoever wants to know. */
  readonly cans: readonly Readonly<Can>[]
}
/** free says whether a place on the floor is clear of the lockers. */
export function createMeal(
  ctx: Ctx,
  look: Look,
  ids: readonly PerkId[],
  puff: Rect,
  free: (x: number, z: number) => boolean,
): Meal {
  const hand = new THREE.Group(),
    left = new THREE.Group(),
    right = new THREE.Group(),
    pale = { at: [0.1, 0.5, 0.25] as const, color: 0xcfe4ea, power: 0.12 }
  hand.name = 'stations:eat'
  hand.visible = false
  hand.add(left, right)
  look.root.add(hand)
  // One hand for each tin, lit by it, and one that is open when it is thrown.
  const holds = new Map<PerkId, THREE.Object3D>(),
    pinches = new Kit(),
    pinch = look.shapes.get('pinch'),
    palm = look.shapes.get('palm')
  const cans: Can[] = ids.map(id => {
    const o = new THREE.Group(),
      glow = TINS[id].glow,
      lamp = {
        at: [0, 0.26, 0.1] as const,
        color: new THREE.Color(glow).lerp(new THREE.Color(0xffffff), 0.55),
        power: 0.05,
      },
      tin = pieces(look, id, lamp),
      shape = look.shapes.get(HELD[id].hand),
      k = new Kit()
    if (shape) k.add('plain', shape, HELD[id].put)
    const h = k.mesh(look, `eat:${id} hand`, { at: [0.05, 0.3, 0.16], color: lamp.color, power: 0.045 })
    h.visible = false
    left.add(h)
    holds.set(id, h)
    const part = (name: string) => {
        const p = new THREE.Object3D()
        p.name = `eat:${name}`
        o.add(p)
        return p
      },
      body = part('body'),
      food = tin.food.mesh(look, 'eat:food', lamp),
      lid = part('lid'),
      key = tin.key?.mesh(look, 'eat:key', lamp) ?? null
    look.solid.add(body, tin.body)
    const piece = look.solid.add(lid, ...tin.lids)
    o.add(food)
    if (key) o.add(key)
    o.name = `can:${id}`
    o.visible = false
    look.root.add(o)
    const v = () => new THREE.Vector3(),
      q = () => new THREE.Quaternion()
    return {
      id,
      o,
      tin,
      food,
      lid,
      piece,
      key,
      state: 'gone',
      at: 0,
      fall: {
        from: v(),
        to: v(),
        turn: q(),
        axis: v(),
        rest: q(),
        up: 0,
        drop: 0,
        floor: 0,
        t: [0, 0, 0],
        long: 0,
        roll: 0,
      },
    }
  })
  if (pinch) pinches.add('plain', pinch)
  const fingers = pinches.mesh(look, 'eat:right hand', { at: [0.1, 0.3, -0.2], color: 0xe6eef0, power: 0.05 })
  right.add(fingers)
  const open = new THREE.Group(),
    opens = new Kit()
  if (palm) opens.add('plain', palm)
  open.add(opens.mesh(look, 'eat:open hand', { ...pale, at: [0.4, 0.25, 0.3] }))
  hand.add(open)
  const veins = createVeins(
    palm
      ? traceVeins(palm, [0.108, 0.004, -0.063], [0.72, 0.1, 0.68], (x, _, z) => z > -0.035 && x < 0.1)
      : new THREE.BufferGeometry().setAttribute(
          'position',
          new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3),
        ),
  )
  open.add(veins.mesh)
  // Steam from the tin, and the breath after it.
  const STEAM = 9,
    BREATH = 4,
    FAINT = 9,
    soft = (i: number) => (i / (FAINT - 1)) * 0.55,
    mist = new THREE.Color(0x8a9498),
    white = glows(puff, 1, 1, mist, soft, FAINT),
    tinted = ids.map(id =>
      glows(puff, 1, 1, new THREE.Color(TINS[id].glow).multiplyScalar(0.4).lerp(mist, 0.4), soft, FAINT),
    )
  const puffs = Array.from({ length: STEAM + BREATH }, (_, i) => {
    const o = new THREE.Object3D()
    o.name = 'eat:puff'
    o.visible = false
    look.root.add(o)
    return {
      o,
      from: new THREE.Vector3(),
      way: new THREE.Vector3(),
      out: false,
      piece: i < STEAM ? look.decal.add(o, ...white) : look.decal.add(o, ...tinted.flat()),
    }
  })

  /** last: no steam and no breath begins later than this, because the meal was over by then. */
  let eat = -1,
    since = 99,
    last = 0,
    mine: Can | null = null
  const eye = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    shelf = new THREE.Vector3(),
    lay = new THREE.Quaternion(),
    size = { from: 1 }
  const v = new THREE.Vector3(),
    w = new THREE.Vector3(),
    r = new THREE.Quaternion(),
    e = new THREE.Euler(),
    Y = new THREE.Vector3(0, 1, 0),
    X = new THREE.Vector3(1, 0, 0),
    m = new THREE.Matrix4(),
    m1 = new THREE.Vector3(),
    m2 = new THREE.Vector3(),
    m3 = new THREE.Vector3()
  const seeing = () => {
    eyes(ctx, eye, q)
  }
  /** The place of the tin in the hands, in the world: into v and r. */
  function held(id: PerkId, s: number) {
    const c = cradle(id, s)
    r.copy(q).multiply(lay2.setFromEuler(e.set(c[3], 0, c[4])))
    v.set(c[0], c[1], c[2]).applyQuaternion(q).add(eye)
  }
  const lay2 = new THREE.Quaternion()
  /** How far the lowest point of it is under its origin when it is turned like this. */
  function under(c: Can, turn: THREE.Quaternion): number {
    let low = 0
    for (const p of c.tin.hull) low = Math.min(low, m1.copy(p).applyQuaternion(turn).y)
    return -low * HELD[c.id].scale
  }

  /** Lets go of it: looks for a clear way over the floor, best to the left and ahead, and works out how it falls along it. */
  function toss(c: Can, s: number) {
    seeing()
    held(c.id, s)
    const f = c.fall,
      feet = ctx.player.position,
      high = w.copy(feet),
      ahead = m2.set(0, 0, -1).applyQuaternion(q).setY(0)
    if (ahead.lengthSq() < 1e-6) ahead.set(0, 0, -1)
    ahead.normalize()
    f.from.copy(v)
    f.turn.copy(r)
    f.to.copy(feet)
    f.floor = feet.y
    let best = 0,
      side = 1
    /** What is left of max metres from here over the floor before a wall, and it stays this far from the wall itself. */
    const room = (from: THREE.Vector3, way: THREE.Vector3, max: number, off: number) => {
      const hit = ctx.world.ray(from, way, max + 1)
      return hit ? Math.min(max, hit.distance - off / Math.max(0.15, -hit.normal.dot(way))) : max
    }
    for (const a of [0.95, 1.35, 1.75, 2.2, -1.1, -1.6, -2.1, 2.7, 0.4]) {
      m3.copy(ahead).applyAxisAngle(Y, a)
      let far: number = EMPTY.reach
      for (const y of [0.09, 0.45])
        far = Math.min(far, room(high.copy(feet).addScaledVector(Y, y), m3, EMPTY.reach, 0.16))
      // The floor must be flat all the way, and no locker on it.
      for (let d = 0.2; d <= far; d += 0.2) {
        high.copy(feet).addScaledVector(m3, d)
        if (
          !free(high.x, high.z) ||
          Math.abs((ctx.world.ray(high.setY(feet.y + 0.6), m1.set(0, -1, 0), 1)?.distance ?? 9) - 0.6) > 0.03
        ) {
          far = d - 0.2
          break
        }
      }
      if (far < best + 0.15) continue
      // A tall one needs room beside its way: its top points to where there is some.
      const over = [1, -1].find(
        k =>
          room(
            high.copy(feet).addScaledVector(m3, far).addScaledVector(Y, 0.09),
            m1.copy(m3).cross(Y).multiplyScalar(-k),
            0.24,
            0.01,
          ) >= 0.24,
      )
      if (!over) continue
      best = far
      side = over
      f.to.copy(feet).addScaledVector(m3, far)
      if (best > 1.2) break
    }
    f.to.y = f.from.y
    f.axis.copy(f.to).sub(f.from).setY(0)
    f.long = f.axis.length()
    if (f.long < 0.05) f.axis.copy(ahead)
    f.axis.normalize().cross(Y).negate()
    // Round ones roll on their side, the flat one slides on its foot, the block comes to lie on its broad face.
    const round = c.id === 'ironbelly' || c.id === 'secondwind'
    m1.copy(f.axis)
    m2.copy(Y)
    m3.crossVectors(m1, m2)
    f.rest.setFromRotationMatrix(
      round ? m.makeBasis(m3.multiplyScalar(side), m1.multiplyScalar(side), m2) : m.makeBasis(m1, m2, m3),
    )
    f.up = 0.9
    f.drop = Math.max(0.05, f.from.y - f.floor - under(c, f.turn))
    const t1 = (f.up + Math.sqrt(f.up * f.up + 2 * G * f.drop)) / G,
      hit = G * t1 - f.up
    f.t = [t1, (0.62 * hit) / G, (0.26 * hit) / G]
    f.roll =
      c.id === 'quickhands'
        ? Math.PI * 2
        : c.id === 'sealegs'
          ? Math.PI * 2.5
          : Math.PI * 2 + (f.long * 0.36) / FORM[c.id].a
    c.state = 'floor'
    c.at = ctx.now
  }
  /** Its place t seconds after it was let go. The same time gives the same place, so nothing has to be kept. */
  function fallen(c: Can, t: number) {
    const f = c.fall,
      [t1, t2, t3] = f.t,
      air = clamp(t / t1),
      a = clamp((t - t1) / t2),
      b = clamp((t - t1 - t2) / t3),
      roll = clamp((t - t1) / 1.5),
      slow = 1 - (1 - roll) ** 2,
      along = 0.64 * air + 0.36 * slow
    let turn = 0
    if (c.id === 'quickhands') turn = f.roll * air
    else if (c.id === 'sealegs') turn = mix(0, Math.PI * 2, air) + (Math.PI / 2) * smooth(a, 0, 1)
    else turn = Math.PI * 2 * air + (f.roll - Math.PI * 2) * slow
    lay2.copy(f.turn).slerp(f.rest, smooth(air, 0, 0.9))
    r.setFromAxisAngle(f.axis, turn)
    // A flat tin rings like a coin before it lies still.
    if (c.id === 'quickhands' || c.id === 'sealegs') {
      const k = Math.max(0, t - t1 - (c.id === 'sealegs' ? t2 : 0)),
        rock = t > t1 ? 0.3 * Math.exp(-4.5 * k) * Math.sin(k * 22) : 0
      r.premultiply(lay3.setFromAxisAngle(m1.copy(f.axis).cross(Y), rock))
    }
    r.multiply(lay2)
    const hop =
      t < t1
        ? f.drop + f.up * t - (G / 2) * t * t
        : a < 1
          ? 4 * a * (1 - a) * ((G * t2 * t2) / 8)
          : 4 * b * (1 - b) * ((G * t3 * t3) / 8)
    v.copy(f.from).lerp(f.to, along)
    v.y = f.floor + 0.0018 + Math.max(0, hop) + under(c, r)
  }
  const lay3 = new THREE.Quaternion()
  /** The lid at a stage of its way off, and what is left to eat. gone: it is no longer on the tin. */
  function show(c: Can, off: number, eaten: number, gone = false) {
    const i = Math.round(off * (LIDS - 1)),
      cap = c.id === 'secondwind',
      [, y, z] = c.tin.roll[i],
      grip = c.id === 'quickhands' ? c.tin.roll[i] : c.tin.edge[i]
    c.lid.visible = !gone
    if (c.key) c.key.visible = !gone
    if (cap) {
      c.lid.position.set(0, y + smooth(off, 0.5, 1) * 0.012, z)
      c.lid.rotation.y = off * 11
    } else {
      look.solid.turn(c.piece, i)
      c.lid.position.set(0, 0, 0)
    }
    if (c.key) {
      c.key.position.set(0, grip[1] + 0.002, grip[2])
      c.key.rotation.x = -off * (c.id === 'quickhands' ? 12 : 2.2)
    }
    c.food.position.y = mix(FORM[c.id].food, 0.007, eaten)
    c.food.visible = eaten < 0.96
  }

  const stop = (up = !(ctx.rules.progress > 0)) => {
    if (eat >= 0) {
      last = since
      if (up) ctx.weapons.setBusy(false)
    }
    if (mine?.state === 'hand') {
      if (eat > EAT.catch) toss(mine, eat)
      else mine.state = 'gone'
    }
    eat = -1
    mine = null
    hand.visible = false
  }
  return {
    cans,
    get eating() {
      return eat >= 0
    },
    stop,
    start(id, from) {
      stop(false)
      mine = cans.find(c => c.id === id) ?? null
      eat = since = 0
      last = Infinity
      ctx.weapons.setBusy(true)
      if (!mine) return
      mine.state = 'hand'
      from.updateWorldMatrix(true, false)
      from.matrixWorld.decompose(shelf, lay, w)
      size.from = w.x
      veins.color.set(BLOOD[id])
      for (const [i, c] of cans.entries())
        if (c === mine)
          for (const p of puffs) {
            p.out = false
            if (p.piece.ids.length > FAINT || p.piece.forms.length > FAINT) p.o.userData.form = i * FAINT
          }
      for (const [k, h] of holds) h.visible = k === id
    },
    reset() {
      stop(true)
      since = 99
      for (const c of cans) c.state = 'gone'
      for (const c of cans) c.o.visible = false
      for (const p of puffs) p.o.visible = false
    },
    step(dt) {
      if (since < 9) since += dt
      // Rules lets go of the gun in the same step in which it sells the tin, so the hands are asked for in every step.
      if (eat >= 0) {
        eat += dt
        if (mine?.state === 'hand' && eat >= EAT.toss) toss(mine, EAT.toss)
        if (eat >= EAT.total || !ctx.player.alive) stop()
        else ctx.weapons.setBusy(true)
      }
      for (const c of cans)
        if (
          c.state === 'floor' &&
          ctx.now - c.at > EMPTY.lies &&
          (ctx.now - c.at > EMPTY.most ||
            ctx.player.look(v).dot(w.copy(c.o.position).sub(ctx.player.eye(m1)).normalize()) < 0.3)
        )
          c.state = 'gone'
    },
    frame(t) {
      const back = Math.max(0, ctx.now - t),
        s = eat - back,
        gone = since - back,
        hidden = away(ctx)
      hand.visible = eat >= 0 && !hidden
      for (const c of cans) {
        c.o.visible = c.state !== 'gone' && (c.state === 'floor' || (s > 0.03 && !hidden))
        if (c.state !== 'floor') continue
        fallen(c, Math.max(0, t - c.at))
        c.o.position.copy(v)
        c.o.quaternion.copy(r)
        c.o.scale.setScalar(HELD[c.id].scale)
        show(c, 1, 1, true)
      }
      if (gone < 5 && !hidden) steam(gone)
      else for (const p of puffs) p.o.visible = false
      if (!hand.visible) return
      seeing()
      hand.position.copy(eye)
      hand.quaternion.copy(q)
      const id = mine?.id ?? 'ironbelly',
        c = cradle(id, s),
        grip = holds.get(id)
      left.position.set(c[0], c[1], c[2])
      left.rotation.set(c[3], 0, c[4])
      if (grip) grip.visible = s < EAT.toss + 0.12
      const off = pulled(s)
      if (mine && mine.state === 'hand') {
        held(id, s)
        const { o } = mine,
          fly = clamp((s - 0.06) / (EAT.catch - 0.06)),
          to = HELD[id].scale
        show(mine, off, smooth(s, EAT.eat[0], EAT.eat[1] - 0.03), s > EAT.lid[1] + 0.18)
        // It leaps off its shelf and into the hand, and once round itself.
        if (fly < 1) {
          const k = 1 - (1 - fly) ** 1.7
          o.position.copy(shelf).lerp(v, k)
          o.position.y += Math.sin(fly * Math.PI) * 0.09
          o.quaternion.copy(lay).slerp(r, k)
          o.scale.setScalar(mix(size.from, to, k))
        } else {
          o.position.copy(v)
          o.quaternion.copy(r)
          o.scale.setScalar(to)
        }
        // The other hand: at the ring, at the key, or on the cap.
        const at = off * (LIDS - 1),
          i = Math.min(LIDS - 2, Math.floor(at)),
          part = at - i,
          way = id === 'quickhands' ? mine.tin.roll : mine.tin.edge,
          come = 1 - smooth(s, 0.2, EAT.lid[0]),
          leave = smooth(s, EAT.lid[1] - 0.03, EAT.lid[1] + 0.16),
          stroke = Math.sin(smooth((clamp((s - EAT.lid[0]) / (EAT.lid[1] - EAT.lid[0])) * 2) % 1, 0, 0.8) * Math.PI)
        v.set(0, mix(way[i][1], way[i + 1][1], part), mix(way[i][2], way[i + 1][2], part))
        if (mine.key) v.x += 0.08
        else if (id === 'secondwind') v.y += 0.006
        v.multiplyScalar(to).applyEuler(left.rotation).add(left.position)
        right.visible = s > 0.2 && leave < 1
        m1.set(leave * 0.34, leave * 0.07 - leave * leave * 0.44, 0)
        right.position.set(v.x + come * 0.22 + m1.x, v.y - come * 0.34 + m1.y, v.z + come * 0.1)
        // The lid goes away with it.
        if (leave > 0) {
          m1.applyQuaternion(lay2.setFromEuler(left.rotation).invert()).divideScalar(to)
          mine.lid.position.add(m1)
          mine.key?.position.add(m1)
        }
        if (id === 'secondwind') right.rotation.set(0.3, Math.PI - 0.1 + stroke * 0.55, -0.35 + stroke * 0.3)
        else if (mine.key) right.rotation.set(0.1 + stroke * 0.7, Math.PI + 0.35, -0.25)
        else right.rotation.set(0.15 + off * 0.9, Math.PI + 0.12, 0.1)
      } else right.visible = false
      // The empty hand comes up before the eyes, and it runs up through the glove.
      const rise = smooth(s, EAT.veins[0] - 0.02, EAT.veins[0] + 0.2),
        sink = smooth(s, EAT.total - 0.2, EAT.total)
      open.visible = rise > 0 && sink < 1
      m1.set(0.16, 0.18, 0.97).normalize()
      m3.set(0.16, 1, -0.12).normalize()
      m2.crossVectors(m3, m1).normalize()
      m1.crossVectors(m2, m3)
      open.quaternion.setFromRotationMatrix(m.makeBasis(m1, m2, m3))
      open.quaternion
        .premultiply(lay3.setFromAxisAngle(X, (1 - rise) * -0.7 + sink * -0.5))
        .premultiply(lay3.setFromEuler(e.set(0, 0, (1 - rise) * 0.8 + Math.sin(s * 31) * 0.008)))
      open.position.set(
        mix(-0.4, -0.135, rise) - sink * 0.12,
        mix(-0.44, -0.085, rise) - sink * 0.34,
        mix(-0.34, -0.43, rise),
      )
      veins.set(
        (s - EAT.veins[0] - 0.06) / 0.5,
        open.visible
          ? 1.5 * smooth(s, EAT.veins[0], EAT.veins[0] + 0.12) * (1 - smooth(s, EAT.total - 0.32, EAT.total - 0.03))
          : 0,
      )
    },
  }
  function steam(s: number) {
    seeing()
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i],
        hot = i < STEAM,
        born = hot ? 0.56 + i * 0.09 : EAT.veins[0] + 0.12 + (i - STEAM) * 0.05,
        life = hot ? 0.85 : 1.1,
        age = (s - born) / life
      p.o.visible = age > 0 && age < 1 && (p.out || born <= last)
      if (!p.o.visible) continue
      if (!p.out) {
        p.out = true
        if (hot && mine)
          p.from
            .copy(v.set(jitter(i) * 0.02, FORM[mine.id].h, jitter(i * 3) * 0.015))
            .applyQuaternion(mine.o.quaternion)
            .add(mine.o.position)
        else
          p.from
            .set(jitter(i) * 0.03, -0.14, -0.2)
            .applyQuaternion(q)
            .add(eye)
        p.way.set(jitter(i * 5) * 0.05, hot ? 0.2 : 0.06, hot ? 0.03 : -0.5 - noise(i) * 0.25)
        if (!hot) p.way.applyQuaternion(q)
      }
      const u = hot ? age : 1 - (1 - age) ** 2
      p.o.position.copy(p.from).addScaledVector(p.way, u * life)
      p.o.position.x += Math.sin(age * 5 + i) * 0.012
      p.o.quaternion.copy(q).multiply(lay3.setFromAxisAngle(m1.set(0, 0, 1), jitter(i * 7) * 3 + age * jitter(i * 11)))
      p.o.scale.setScalar(hot ? mix(0.05, 0.17, u) : mix(0.1, 0.42, u))
      look.decal.turn(
        p.piece,
        ((p.o.userData.form as number | undefined) ?? 0) +
          Math.round(Math.sin((Math.min(1, age * 1.6) * Math.PI) / 2) * (1 - age) * (FAINT - 1)),
      )
    }
  }
}
