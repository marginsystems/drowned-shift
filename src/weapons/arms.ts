// The two arms of the player, from public/weapons/arms.glb: where each hand is, how its fingers lie around a thing, and where the elbow goes.
// What is in that file and which way its bones point: tools/weapons/hands/README.md.
//
//   const arms = await loadArms(ctx)                                  // null: the file did not come, and the hands of hands.glb stay
//   root.add(arms.root)                                               // in the space of the eye. All places below are in the space of arms.root
//   // Once for each gun and hand. Here the grip point is in the space of the gun:
//   arms.right.fit('sidearm', { pose: 'pistol', at, turn, gun: model.root, solid: [model.metal], trigger, seat: true })
//   // In every frame, for each hand, and then once for both:
//   arms.right.take('sidearm', at, turn, 1, pulled)                   // closed all the way, the first finger `pulled` of the way to the trigger
//   arms.left.take('foreend', at, turn)                               // a grip of the file can be taken as it is
//   arms.left.take('mag_hold', there, turned, closed, 0, k)           // `k` of the way from the fore-end to the magazine
//   arms.frame(dt)                                                    // before the matrices of the scene are worked out
//
// A grip point has the axes of a gun: -z to the muzzle, y up, x to the right. Which point of a thing it is stands in the table of that README.
// Places that were tried on the real guns are in dev/arms.ts, and that page shows them.
// Without a `k` it goes over softly by itself: a hand that takes another pose than in the last frame gets there in `fade` seconds. arms.snap() leaves that out once.
// The meshes are in `arms.meshes`, both with one material, so that it can be bent for the screen like that of a gun (dress() in index.ts).
import * as THREE from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import type { Ctx } from '../contract.ts'
import { clamp, smooth } from '../player/spring.ts'

/** From the shoulder to the elbow, which nobody sees, and from there to the wrist. */
const UPPER = 0.3, FORE = 0.27
/** The shoulders, from the eye, and where the elbows go while the arms are stretched out ahead: down and out to the side. */
const SHOULDER = new THREE.Vector3(0.2, -0.27, 0.06), POLE = new THREE.Vector3(0.75, -1, 0).normalize()
/** The elbow also goes to where the hand comes from. Under 1, so that the two can never cancel each other out and the elbow always knows where to go. */
const FOLLOW = 0.7
/** The last and the first bit of the way of an arm: there the shoulder begins to give way, so that the elbow does not snap straight. In metres. */
const SOFT = 0.03, NEAREST = 0.12
/** How far a wrist bends to the side and up or down, in radians. It gives way from this share of it on. */
const ASIDE = 0.5, BENDS = 0.95, GIVES = 0.55
/** How far the forearm turns around itself. More than that no arm does, and beyond it goes back instead of jumping to the other side. */
const ROLLS = 2
const FINGERS = ['index', 'middle', 'ring', 'little', 'thumb'] as const
const JOINTS = ['cup', ...FINGERS.flatMap(f => [1, 2, 3].map(i => f + i))], N = JOINTS.length, INDEX = 1
/** How close the skin comes when it touches: a little into the metal, as a finger gives way. Metres. */
const PRESS = 0.0003
/** The last ball of a finger is this far from its end, in metres. And further away than this nothing is near. */
const TIP = 0.0065, FAR = 0.05
/** The balls inside the palm, and how far a hand goes to lie on something. */
const THICK = 0.01, SEATS = 0.012
/** So many degrees a finger moves aside for something. */
const SLANTS = 10
/** How far a finger looks for something to touch: this much of the way from the open hand to the grip, and its outer joints alone further still. The last joint of one that goes around something thin: WRAPS. */
const BEYOND = 1.25, CURLS = 1.75, WRAPS = 2.6
/** Past the grip a joint turns by so much, in radians, for each whole way: three joints of a finger, then of the thumb. */
const FURTHER = [0.9, 1.3, 1], FURTHER_THUMB = [0.5, 0.7, 0.8]

export type Side = 'left' | 'right'
/** Where the hand is, seen from the grip point, and how each joint of JOINTS is turned. `trigger`: the three of the first finger while it pulls. */
interface Pose { at: THREE.Vector3; turn: THREE.Quaternion; q: Float32Array; trigger: Float32Array | null; up?: THREE.Vector3 }
export interface Fitting {
  /** The grip to begin with. */
  pose: string
  /** The grip point, in the space of `gun`. */
  at: THREE.Vector3; turn: THREE.Quaternion
  gun: THREE.Object3D
  /** What the fingers must not go through: all that can be seen below these. The other arm can be one of them, after a frame in which it holds the gun. */
  solid: readonly THREE.Object3D[]
  /** The middle of the front of the trigger, in the space of `gun`. None: where the grip of the file has it. */
  trigger?: THREE.Vector3 | undefined
  /** The thing is thicker or thinner than what the grip was made for: moves the hand up to 12 mm along where its palm looks, until the palm lies on it. */
  seat?: boolean | undefined
  /** Fingers, 0 to 3, that hold something thin: once they touch it, their last joint goes on around it until the tip lies on something too. */
  around?: readonly number[] | undefined
  /** Little finger around a corner. Local knuckle angles and curl of both outer joints, in radians, before fitting. */
  tuck?: readonly [lift: number, roll: number, inward: number, curl: number] | undefined
}
/** What came of it, for index, middle, ring, little finger and thumb: whether it has found something to touch, and how far it is from it, in metres (below 0: in it).
 *  `pull`: the same for the first finger on the trigger. `seat`: how far the hand was moved towards the thing. */
export interface Fitted { touches: boolean[]; gaps: number[]; pull: number | null; seat: number }
/** How far each finger opens from its fitted grip. */
export type Fingers = readonly [index: number, middle: number, ring: number, little: number, thumb: number]
export interface Arm {
  readonly side: Side; readonly mesh: THREE.SkinnedMesh
  /** By the names of the README, without the ending. */
  readonly bones: ReadonlyMap<string, THREE.Object3D>
  /** Where the arm comes from, and where its elbow goes while it is stretched out ahead. Can be changed at any time. */
  readonly shoulder: THREE.Vector3; readonly pole: THREE.Vector3
  /** Where the elbow is now. To look at only. */
  readonly elbow: THREE.Vector3
  /** Seconds to go over to another pose. 0: at once. */
  fade: number
  /** The next frame begins such a way over, whatever pose it takes: from where the hand is now, in so many seconds. */
  soften(seconds: number): void
  /** Puts the hand on a grip point. The first one in a frame counts all the way, each one after it `share` of the way from there.
   *  @param closed 0: the fingers are open, 1: as the pose has them @param trigger 0: the first finger lies along the frame, 1: on the trigger */
  take(pose: string, at: THREE.Vector3, turn: THREE.Quaternion, closed?: number, trigger?: number, share?: number): void
  /** Open the knuckles and pads separately. Without pad marks the whole finger moves together. */
  relax(from: Fingers, to: Fingers, share: number, fromPads?: Fingers, toPads?: Fingers): void
  /** Reach a control with the thumb only. Other fingers stay on the grip. */
  thumb(target: THREE.Vector3, share: number): void
  /** Closes the fingers of a grip around the real thing, and keeps it as a pose called `name`. For when a gun is loaded, not for every frame. */
  fit(name: string, how: Fitting): Fitted
  has(pose: string): boolean
  /** The turn of a grip point at which the fingers of a pose point one way and its palm looks another. */
  facing(pose: string, fingers: THREE.Vector3, palm: THREE.Vector3): THREE.Quaternion
}
export interface Arms { root: THREE.Object3D; meshes: THREE.SkinnedMesh[]; left: Arm; right: Arm; frame(dt: number): void; snap(): void }

interface Grips { [name: string]: { hold: { at: number[]; turn: number[] }; bones: Record<string, number[]> } }

/** Null when the file is missing or is not what it should be. Then the game goes on with the hands it had. */
export async function loadArms(ctx: Pick<Ctx, 'assets' | 'renderer'>): Promise<Arms | null> {
  try {
    // A copy, because a skeleton can only be in one place. The shape and the pictures are shared.
    const file = (await ctx.assets.gltf('weapons/arms.glb')).scene, root = clone(file).getObjectByName('arms')!, grips = root.userData.grips as Record<'L' | 'R', Grips>
    const left = createArm(root, 'left', grips.L), right = createArm(root, 'right', grips.R), meshes = [left.arm.mesh, right.arm.mesh]
    const sharp = Math.min(16, ctx.renderer?.capabilities?.getMaxAnisotropy?.() ?? 1), sent = new Set<THREE.Texture>()
    for (const o of meshes) {
      o.geometry = longer(o.geometry)
      // Always in the picture, and a hand of the player throws no shadow on the world.
      o.frustumCulled = false; o.receiveShadow = true; o.castShadow = false
      const m = o.material as THREE.MeshStandardMaterial
      for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t && !sent.has(t)) { sent.add(t); t.anisotropy = sharp; ctx.renderer?.initTexture?.(t) }
    }
    root.removeFromParent()
    return { root, meshes, left: left.arm, right: right.arm, frame(dt) { left.frame(dt); right.frame(dt) }, snap() { left.snap(); right.snap() } }
  } catch (e) { console.warn('The arms did not load:', e instanceof Error ? e.message : e); return null }
}

/** The rows of the sleeve in its picture: the first one behind the hem of the cuff, and the last one before the elbow ends it. */
const CUFF = 0.66, LAST = 0.949
/** The mirror image is this much longer than what it shows. */
const MORE = 1.4
/** The sleeve ends a little behind the elbow, and a hand that reaches across the picture brings that end into it. So the sleeve goes on from its last row as its own mirror image, for as long as it is itself. Shape and picture go through without a seam. */
function longer(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const done = g.userData.longer as THREE.BufferGeometry | undefined, pos = g.getAttribute('position'), uv = g.getAttribute('uv'), nor = g.getAttribute('normal'), index = g.index; if (done) return done; if (!index || !uv || !nor) return g
  // All that hangs together with the point furthest from the hand is the sleeve.
  const next: number[][] = Array.from({ length: pos.count }, () => []); for (let i = 0; i < index.count; i += 3) for (let k = 0; k < 3; k++) next[index.getX(i + k)]!.push(index.getX(i), index.getX(i + 1), index.getX(i + 2))
  let far = 0; for (let i = 1; i < pos.count; i++) if (pos.getY(i) < pos.getY(far)) far = i
  const sleeve = new Set([far]), todo = [far]; while (todo.length) for (const n of next[todo.pop()!]!) if (!sleeve.has(n)) { sleeve.add(n); todo.push(n) }
  const ring = [...sleeve].filter(i => Math.abs(uv.getY(i) - LAST) < 0.003); if (ring.length < 8) return g
  const copies = [...sleeve].filter(i => uv.getY(i) > CUFF && uv.getY(i) < LAST - 0.003), as = new Map<number, number>([...ring.map(i => [i, i] as const), ...copies.map((i, k) => [i, pos.count + k] as const)])
  // The plane of the last row: its middle, and across it by Newell.
  const mid = new THREE.Vector3(), across = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(); for (const i of ring) mid.add(a.fromBufferAttribute(pos, i)); mid.divideScalar(ring.length); ring.sort((i, k) => Math.atan2(pos.getZ(i) - mid.z, pos.getX(i) - mid.x) - Math.atan2(pos.getZ(k) - mid.z, pos.getX(k) - mid.x))
  ring.forEach((i, k) => { a.fromBufferAttribute(pos, i).sub(mid); b.fromBufferAttribute(pos, ring[(k + 1) % ring.length]!).sub(mid); across.add(a.cross(b)) }); across.normalize()
  const out = new THREE.BufferGeometry()
  for (const [name, from] of Object.entries(g.attributes)) {
    const n = from.itemSize, to = new THREE.BufferAttribute(name === 'position' || name === 'normal' ? new Float32Array((pos.count + copies.length) * n) : new (from.array.constructor as new (n: number) => THREE.TypedArray)((pos.count + copies.length) * n), n, name !== 'position' && name !== 'normal' && from.normalized)
    for (let i = 0; i < pos.count + copies.length; i++) {
      // All of the new piece hangs on the bone of the last row.
      const src = i < pos.count ? i : name.startsWith('skin') ? ring[0]! : copies[i - pos.count]!; for (let k = 0; k < n; k++) to.setComponent(i, k, from.getComponent(src, k))
      if (i < pos.count || name !== 'position' && name !== 'normal') continue
      a.fromBufferAttribute(from, src); a.addScaledVector(across, name === 'position' ? -(1 + MORE) * b.copy(a).sub(mid).dot(across) : -2 * a.dot(across)); to.setXYZ(i, a.x, a.y, a.z)
    }
    out.setAttribute(name, to)
  }
  // The old end goes, and the mirror turns its triangles round.
  const list: number[] = []; for (let i = 0; i < index.count; i += 3) { const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)] as const; if (!sleeve.has(t[0]) || t.every(x => uv.getY(x) < LAST + 0.003)) list.push(...t); if (t.every(x => as.has(x))) list.push(as.get(t[0])!, as.get(t[2])!, as.get(t[1])!) }
  out.setIndex(list); return g.userData.longer = out
}

const v = new THREE.Vector3(), w = new THREE.Vector3(), way = new THREE.Vector3(), bent = new THREE.Vector3(), out = new THREE.Vector3()
const p = new THREE.Quaternion(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(0, 0, -1), ONE = new THREE.Vector3(1, 1, 1)
/** Goes over from a to b by t, for whole rows of turns. */
function blend(to: Float32Array, a: Float32Array, b: Float32Array, t: number, first = 0, count = to.length / 4) {
  for (let i = first * 4, end = i + count * 4; i < end; i += 4) THREE.Quaternion.slerpFlat(to as unknown as number[], i, a as unknown as number[], i, b as unknown as number[], i, t)
}

function createArm(root: THREE.Object3D, side: Side, grips: Grips) {
  const end = side === 'left' ? '_L' : '_R', sign = side === 'left' ? -1 : 1, bones = new Map<string, THREE.Object3D>()
  const bone = (name: string) => { const b = root.getObjectByName(name + end); if (!b) throw new Error(`there is no ${name + end}`); bones.set(name, b); return b }
  const mesh = bone('arm') as THREE.SkinnedMesh; bones.delete('arm'); if (!mesh.isSkinnedMesh) throw new Error(`arm${end} has no skin`)
  const hand = bone('hand'), joints = JOINTS.map(bone), halves = JOINTS.map((n, i) => i ? bone(n + '_half') : null), rests = joints.map(b => b.quaternion.clone())
  const forearm = bone('forearm'), wrist = bone('wrist_half'), twist = bone('twist'), rolled = bone('twist_half'), straight = forearm.quaternion.clone(), down = UP.clone().applyQuaternion(straight); bone('hold')

  const poses = new Map<string, Pose>(), row = (b: Record<string, number[]>) => new Float32Array(JOINTS.flatMap(n => { if (b[n]?.length !== 4) throw new Error(`a grip without ${n}`); return b[n] }))
  for (const [name, g] of Object.entries(grips)) {
    const turn = new THREE.Quaternion().fromArray(g.hold.turn).normalize().invert()
    poses.set(name, { turn, at: new THREE.Vector3().fromArray(g.hold.at).negate().applyQuaternion(turn), q: row(g.bones), trigger: null })
  }
  const open = poses.get('open'); if (!open) throw new Error('there is no open hand')
  const fingers = measure(mesh, joints, end)
  // The hand must not shift on the grip when it pulls the trigger. So the first finger alone goes to where the other grip has it.
  for (const [name, pose] of poses) { const pull = poses.get(name + '_trigger'); if (pull) pose.trigger = fingers.reach(pose, fingers.pad(pull, pose), pull.q) }

  // What has been taken in this frame, and what was shown in the last one.
  const at = new THREE.Vector3(), turn = new THREE.Quaternion(), now = new Float32Array(N * 4), one = new Float32Array(N * 4), shown = new Float32Array(N * 4)
  let taken: Pose | null = null, held: Pose | null = null
  // The grip point that counts all the way, and the hand as it was when it began to go over to another pose, seen from that point.
  const point = new THREE.Vector3(), axes = new THREE.Quaternion(), wasAt = new THREE.Vector3(), wasTurn = new THREE.Quaternion(), was = new Float32Array(N * 4)
  let left = 0, long = 0, wants = 0
  const shoulder = SHOULDER.clone(), pole = POLE.clone(), elbow = new THREE.Vector3(); shoulder.x *= sign; pole.x *= sign

  /** Where the elbow is, and all of the arm below it. */
  function reach() {
    const from = hand.position, turned = hand.quaternion
    way.copy(from).sub(shoulder); let far = way.length(); if (far > 1e-6) way.divideScalar(far); else way.copy(AHEAD)
    // The hand stays where it is. An arm that is too short, or has no room, moves its shoulder.
    const most = UPPER + FORE
    if (far > most - SOFT) far = most - SOFT * Math.exp((most - SOFT - far) / SOFT); else if (far < NEAREST + SOFT) far = NEAREST + SOFT * Math.exp((far - NEAREST - SOFT) / SOFT)
    const a = (FORE * FORE + far * far - UPPER * UPPER) / (2 * far), h = Math.sqrt(Math.max(0, FORE * FORE - a * a))
    // The pole goes round with the arm by the shortest way, so there is no direction in front of the shoulder in which it is lost.
    bent.copy(pole).addScaledVector(AHEAD, -pole.dot(AHEAD)).normalize().applyQuaternion(q.setFromUnitVectors(AHEAD, way))
    v.copy(down).applyQuaternion(turned); v.addScaledVector(way, -v.dot(way)); bent.addScaledVector(v, FOLLOW).normalize()
    // Out of the plane of the arm, on the side of the back of a hand whose thumb is up: this is how an elbow is hinged.
    out.crossVectors(bent, way).multiplyScalar(sign)
    elbow.copy(from).addScaledVector(way, -a).addScaledVector(bent, h)
    // The way to the elbow as the hand sees it. A wrist only bends so far: then the elbow goes with the hand, and the shoulder gives way again.
    v.copy(elbow).sub(from).divideScalar(FORE).applyQuaternion(p.copy(turned).invert())
    const along = v.dot(down); w.copy(v).addScaledVector(down, -along); const beside = w.length()
    if (beside > 1e-6) {
      w.divideScalar(beside); const bends = Math.atan2(beside, along), limit = 1 / Math.hypot(w.x / ASIDE, w.z / BENDS), free = limit * GIVES
      if (bends > free) { const to = free + (limit - free) * Math.tanh((bends - free) / (limit - free)); v.copy(down).multiplyScalar(Math.cos(to)).addScaledVector(w, Math.sin(to)); elbow.copy(v).multiplyScalar(FORE).applyQuaternion(turned).add(from) }
    }
    forearm.quaternion.setFromUnitVectors(down, v).multiply(straight); wrist.quaternion.copy(straight).slerp(forearm.quaternion, 0.5)
    // What is left of the turn between hand and elbow is spread along the forearm.
    out.applyQuaternion(p).applyQuaternion(q.copy(forearm.quaternion).invert())
    let roll = Math.atan2(out.x, out.z); const over = Math.abs(roll) - ROLLS
    if (over > 0) roll = Math.sign(roll) * (Math.PI - Math.abs(roll)) * ROLLS / (Math.PI - ROLLS)
    roll *= smooth(Math.hypot(out.x, out.z) / 0.3)
    twist.quaternion.setFromAxisAngle(UP, roll); rolled.quaternion.setFromAxisAngle(UP, roll / 2)
  }

  const find = (name: string) => { const pose = poses.get(name); if (!pose) throw new Error(`The ${side} hand has no pose called ${name}`); return pose }
  const arm: Arm = {
    side, mesh, bones, shoulder, pole, elbow, fade: 0.14, soften(seconds) { wants = seconds },
    has: name => poses.has(name),
    facing(name, fingers, palm) {
      const y = fingers.clone().normalize(), z = palm.clone().addScaledVector(y, -palm.dot(y)).normalize().negate()
      return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z)).multiply(find(name).turn.clone().invert())
    },
    take(name, to, toward, closed = 1, trigger = 0, share = 1) {
      const pose = find(name); if (!taken) share = 1
      if (share <= 0) return
      const row = share < 1 ? one : now
      blend(row, open.q, pose.q, clamp(closed, 0, 1))
      // Along the frame or on the trigger: which of the two the first finger closes to.
      if (pose.trigger && trigger > 0) {
        const pull = clamp(trigger, 0, 1)
        blend(row, pose.q, pose.trigger, pull, INDEX, 3)
        // The finger swings out around the frame on the way to and from the trigger.
        if (pose.up && pull < 1) q.fromArray(row, INDEX * 4).premultiply(p.setFromAxisAngle(pose.up, -0.24 * 4 * pull * (1 - pull))).toArray(row, INDEX * 4)
        if (closed < 1) blend(row, open.q, row, clamp(closed, 0, 1), INDEX, 3)
      }
      v.copy(pose.at).applyQuaternion(toward).add(to); q.copy(toward).multiply(pose.turn)
      if (share < 1) { at.lerp(v, share); turn.slerp(q, share); blend(now, now, one, share) } else { at.copy(v); turn.copy(q); taken = pose; point.copy(to); axes.copy(toward) }
    },
    relax(from, to, share, fromPads = from, toPads = to) {
      for (let i = 0; i < FINGERS.length; i++) {
        const root = from[i]! + (to[i]! - from[i]!) * share
        const pad = fromPads[i]! + (toPads[i]! - fromPads[i]!) * share
        if (!root && !pad) continue
        // Carry some bend in the middle joint as the knuckle lifts away.
        const first = INDEX + 3 * i
        blend(now, now, open.q, root, first, 1)
        blend(now, now, open.q, (root + pad) * 0.5, first + 1, 1)
        blend(now, now, open.q, pad, first + 2, 1)
      }
    },
    thumb(target, share) {
      if (taken && share > 0) fingers.thumb(now, target.sub(at).applyQuaternion(q.copy(turn).invert()), share)
    },
    fit(name, how) {
      const from = find(how.pose), pose: Pose = { at: from.at.clone(), turn: from.turn.clone(), q: from.q.slice(), trigger: from.trigger?.slice() ?? null }
      // Everything is worked out in the space of the hand, where nothing moves but the fingers.
      const place = new THREE.Matrix4().compose(v.copy(pose.at).applyQuaternion(how.turn).add(how.at), q.copy(how.turn).multiply(pose.turn), ONE).invert()
      // The trigger faces down the barrel even when the grip is raked or the wrist is rolled.
      const face = how.trigger ? { at: how.trigger.clone().applyMatrix4(place), ahead: AHEAD.clone().transformDirection(place) } : null
      if (face) pose.up = UP.clone().transformDirection(place)
      if (how.tuck) {
        const start = JOINTS.indexOf('little1'), [lift, roll, inward, curl] = how.tuck
        for (let i = 0; i < 3; i++) {
          const at = (start + i) * 4
          const bend = i ? new THREE.Euler(curl, 0, 0) : new THREE.Euler(lift, roll, inward)
          q.fromArray(pose.q, at).multiply(p.setFromEuler(bend)).toArray(pose.q, at)
        }
      }
      const told = fingers.close(pose, open.q, triangles(how.solid, how.gun, place), face, !!how.seat, how.around)
      poses.set(name, pose); return told
    },
  }
  return {
    arm,
    snap() { held = null; left = wants = 0 },
    frame(dt: number) {
      if (!taken) return
      const over = wants || (held !== taken ? arm.fade : 0); wants = 0
      if (held && over > 0) {
        left = long = over; was.set(shown)
        p.copy(axes).invert(); wasAt.copy(hand.position).sub(point).applyQuaternion(p); wasTurn.copy(p).multiply(hand.quaternion)
      }
      held = taken; taken = null
      if (left > 0) {
        left = Math.max(0, left - dt); const k = smooth(1 - left / long)
        // It starts from where the hand was on the thing, so that it stays there however the thing moves meanwhile.
        v.copy(wasAt).applyQuaternion(axes).add(point); at.lerpVectors(v, at, k); q.copy(axes).multiply(wasTurn).slerp(turn, k); turn.copy(q); blend(now, was, now, k)
      }
      hand.position.copy(at); hand.quaternion.copy(turn).normalize(); shown.set(now)
      for (let i = 0; i < N; i++) { const b = joints[i].quaternion.fromArray(now, i * 4); halves[i]?.quaternion.copy(rests[i]).slerp(b, 0.5) }
      reach()
    },
  }
}

/** The triangles near the hand, in its space: three corners, then the middle and the radius of a ball around them. Those that lie together stand together,
 *  and `heaps` has a ball around each such lot, and where it begins and ends: so most of them never have to be looked at. */
interface Metal { tris: Float32Array; heaps: Float32Array }
const T = 13, H = 6, NEAR = new THREE.Vector3(0, 0.09, -0.03), WITHIN = 0.17, CELL = 0.014
function triangles(solid: readonly THREE.Object3D[], gun: THREE.Object3D, toHand: THREE.Matrix4): Metal {
  const lots = new Map<number, number[]>(), move = new THREE.Matrix4(), c = new THREE.Vector3()
  gun.updateWorldMatrix(true, true); const back = gun.matrixWorld.clone().invert().premultiply(toHand)
  const walk = (o: THREE.Object3D, top: boolean) => {
    if (!top && !o.visible) return
    for (const k of o.children) walk(k, false)
    const m = o as THREE.SkinnedMesh; if (!m.isMesh) return
    const place = m.geometry.getAttribute('position'), index = m.geometry.index, at = new Float32Array(place.count * 3); move.multiplyMatrices(back, m.matrixWorld)
    if (m.isSkinnedMesh) m.skeleton.update()
    for (let i = 0; i < place.count; i++) (m.isSkinnedMesh ? m.getVertexPosition(i, c) : c.fromBufferAttribute(place, i)).applyMatrix4(move).toArray(at, i * 3)
    for (let i = 0, n = index?.count ?? place.count; i < n; i += 3) {
      const A = (index ? index.getX(i) : i) * 3, B = (index ? index.getX(i + 1) : i + 1) * 3, C = (index ? index.getX(i + 2) : i + 2) * 3
      const x = (at[A] + at[B] + at[C]) / 3, y = (at[A + 1] + at[B + 1] + at[C + 1]) / 3, z = (at[A + 2] + at[B + 2] + at[C + 2]) / 3
      const r = Math.max(Math.hypot(at[A] - x, at[A + 1] - y, at[A + 2] - z), Math.hypot(at[B] - x, at[B + 1] - y, at[B + 2] - z), Math.hypot(at[C] - x, at[C + 1] - y, at[C + 2] - z))
      if (Math.hypot(x - NEAR.x, y - NEAR.y, z - NEAR.z) >= WITHIN + r) continue
      const key = ((Math.floor(x / CELL) * 512 + Math.floor(y / CELL)) * 512 + Math.floor(z / CELL)) * 2 + +(r > CELL); let lot = lots.get(key); if (!lot) lots.set(key, lot = [])
      lot.push(at[A], at[A + 1], at[A + 2], at[B], at[B + 1], at[B + 2], at[C], at[C + 1], at[C + 2], x, y, z, r)
    }
  }
  for (const o of solid) { o.updateWorldMatrix(true, true); walk(o, true) }
  let n = 0; for (const lot of lots.values()) n += lot.length
  const tris = new Float32Array(n), heaps = new Float32Array(lots.size * H); n = 0; let h = 0
  for (const lot of lots.values()) {
    let x = 0, y = 0, z = 0, r = 0; const m = lot.length / T; for (let k = 0; k < lot.length; k += T) { x += lot[k + 9] / m; y += lot[k + 10] / m; z += lot[k + 11] / m }
    for (let k = 0; k < lot.length; k += T) r = Math.max(r, Math.hypot(lot[k + 9] - x, lot[k + 10] - y, lot[k + 11] - z) + lot[k + 12])
    tris.set(lot, n); heaps.set([x, y, z, r, n, n += lot.length], h); h += H
  }
  return { tris, heaps }
}
/** The square of how far a point is from a triangle. After Ericson, Real-Time Collision Detection, 5.1.5. */
function away(t: Float32Array, o: number, x: number, y: number, z: number): number {
  const ax = t[o], ay = t[o + 1], az = t[o + 2], bx = t[o + 3] - ax, by = t[o + 4] - ay, bz = t[o + 5] - az, cx = t[o + 6] - ax, cy = t[o + 7] - ay, cz = t[o + 8] - az
  const px = x - ax, py = y - ay, pz = z - az, d1 = bx * px + by * py + bz * pz, d2 = cx * px + cy * py + cz * pz, bb = bx * bx + by * by + bz * bz, bc = bx * cx + by * cy + bz * cz, cc = cx * cx + cy * cy + cz * cz
  const d3 = d1 - bb, d4 = d2 - bc, d5 = d1 - bc, d6 = d2 - cc, va = d3 * d6 - d5 * d4, vb = d5 * d2 - d1 * d6, vc = d1 * d4 - d3 * d2
  let s = 0, u = 0
  if (d1 <= 0 && d2 <= 0) { /* the first corner */ } else if (d3 >= 0 && d4 <= d3) s = 1; else if (d6 >= 0 && d5 <= d6) u = 1
  else if (vc <= 0 && d1 >= 0 && d3 <= 0) s = d1 / (d1 - d3); else if (vb <= 0 && d2 >= 0 && d6 <= 0) u = d2 / (d2 - d6)
  else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { u = (d4 - d3) / (d4 - d3 + (d5 - d6)); s = 1 - u } else { const n = 1 / (va + vb + vc); s = vb * n; u = vc * n }
  const ex = px - bx * s - cx * u, ey = py - by * s - cy * u, ez = pz - bz * s - cz * u
  return ex * ex + ey * ey + ez * ez
}

/** The fingers as rows of balls inside the skin, and what can be worked out with them. All in the space of the hand. */
function measure(mesh: THREE.SkinnedMesh, joints: THREE.Object3D[], end: string) {
  const place = mesh.geometry.getAttribute('position'), index = mesh.geometry.getAttribute('skinIndex'), weight = mesh.geometry.getAttribute('skinWeight'), names = mesh.skeleton.bones.map(b => b.name)
  const middle = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1], at = joints.map(b => b.position.clone()), first = joints[0].quaternion.clone(), flat = new Float32Array(joints.flatMap(b => b.quaternion.toArray()))
  /** Of the 15 bones of the fingers: x, y, z and radius of each ball, y along the bone. And how long each bone is. */
  const balls: number[][] = [], length: number[] = []
  for (let f = 0; f < 5; f++) for (let i = 1; i <= 3; i++) {
    const name = FINGERS[f] + i, own = [name, name + '_half', ...(i < 3 ? [FINGERS[f] + (i + 1) + '_half'] : [])].map(n => names.indexOf(n + end)), back = mesh.skeleton.boneInverses[names.indexOf(name + end)], skin: THREE.Vector3[] = []
    for (let k = 0; k < place.count; k++) { let s = 0; for (let c = 0; c < 4; c++) if (own.includes(index.getComponent(k, c))) s += weight.getComponent(k, c); if (s > 0.6) skin.push(new THREE.Vector3().fromBufferAttribute(place, k).applyMatrix4(mesh.bindMatrix).applyMatrix4(back)) }
    if (!skin.length) throw new Error(`no skin on ${name + end}`)
    // The root of a finger is part of the palm and does not go where the finger goes, and the tip is a ball itself.
    const long = i < 3 ? at[1 + f * 3 + i].y : skin.reduce((m, s) => Math.max(m, s.y), 0), from = i === 1 ? long * 0.55 : 0, to = i < 3 ? long : long - TIP, n = Math.max(2, Math.round((to - from) / 0.0045)), row: number[] = []
    for (let k = 0; k <= n; k++) {
      const y = from + (to - from) * k / n, cut = skin.filter(s => Math.abs(s.y - y) < 0.003); if (cut.length < 6) continue
      const xs = cut.map(s => s.x), zs = cut.map(s => s.z), x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2
      // The end of the thumb is flat, and lies on things with the side of its pad: half a millimetre less than round.
      // The last one also stands for the end of the finger, which is rounder than a ball that only fits its sides.
      row.push(x, y, z, middle(i === 3 && k === n ? skin.filter(s => s.y > y && s.z < z).map(s => Math.hypot(s.x - x, s.y - y, s.z - z)) : cut.filter(s => s.z < z).map(s => Math.hypot(s.x - x, s.z - z))) - (f === 4 && i === 3 ? 0.0005 : 0))
    }
    balls.push(row); length.push(long)
  }
  /** The palm the same way: balls that touch the skin from inside, and how far each follows the outer half of it. */
  const palm: number[] = [], normal = mesh.geometry.getAttribute('normal'), HAND = ['hand', 'cup'].map(n => names.indexOf(n + end))
  for (let k = 0, n = 0; k < place.count; k++) {
    let on = 0, cup = 0; for (let c = 0; c < 4; c++) { const b = index.getComponent(k, c), s = weight.getComponent(k, c); if (HAND.includes(b)) on += s; if (b === HAND[1]) cup += s }
    if (on < 0.8 || normal.getZ(k) > -0.6 || n++ % 6) continue
    v.fromBufferAttribute(normal, k).normalize(); w.fromBufferAttribute(place, k).addScaledVector(v, -THICK); if (w.y > 0.025 && w.y < 0.09) palm.push(w.x, w.y, w.z, cup)
  }
  /** The ball that lies on the trigger. */
  const pad = (() => { const b = balls[2], k = Math.floor(b.length / 4 * 0.6) * 4; return { at: new THREE.Vector3(b[k], b[k + 1], b[k + 2]), r: b[k + 3] } })()
  const spot = [0, 1, 2].map(() => new THREE.Vector3()), axes = [0, 1, 2].map(() => new THREE.Quaternion()), row = new Float32Array(12), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1)
  /** Works out where the three bones of a finger are when they are turned as in `row`. */
  function bend(f: number, cup: Float32Array) {
    const o = 1 + f * 3; spot[0].copy(at[o]); axes[0].fromArray(row, 0)
    if (f === 2 || f === 3) { p.fromArray(cup, 0); spot[0].applyQuaternion(p).add(at[0]); axes[0].premultiply(p) }
    for (let i = 1; i < 3; i++) { spot[i].copy(at[o + i]).applyQuaternion(axes[i - 1]).add(spot[i - 1]); axes[i].copy(axes[i - 1]).multiply(q.fromArray(row, i * 4)) }
  }
  const padNow = () => v.copy(pad.at).applyQuaternion(axes[2]).add(spot[2])
  const thumbPad = new THREE.Vector3().fromArray(balls[14], balls[14].length - 4)
  /** Turns the first finger so that its pad lies at `goal`: the two outer joints for how far away that is, more or less bent than in `like`, and the knuckle for the direction. */
  function reach(pose: Pose, goal: THREE.Vector3, like: Float32Array): Float32Array {
    const far = goal.distanceTo(at[1]), to = pose.q.slice()
    const tip = (a: number) => { row.set(like.subarray(4, 16)); for (let i = 1; i < 3; i++) THREE.Quaternion.slerpFlat(row as never, i * 4, flat as never, (1 + i) * 4, like as never, (1 + i) * 4, a); bend(0, pose.q); return padNow() }
    let a = 0, b = 1.6; for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (tip(m).distanceTo(at[1]) > far) a = m; else b = m }
    tip((a + b) / 2).sub(at[1]).normalize(); w.copy(goal).sub(at[1]).normalize()
    q.setFromUnitVectors(v, w).multiply(p.fromArray(like, 4)).normalize().toArray(row, 0); to.set(row, 4); return to
  }

  let { tris, heaps }: Metal = { tris: new Float32Array(0), heaps: new Float32Array(0) }, near = new Int32Array(0), count = 0, touched = 0
  /** Picks the heaps that are not further than `far` from a point. */
  function pick(at: THREE.Vector3, far: number) { count = 0; seen.fill(0); last.fill(-1); for (let k = 0; k < heaps.length; k += H) if (Math.hypot(heaps[k] - at.x, heaps[k + 1] - at.y, heaps[k + 2] - at.z) < far + heaps[k + 3]) near[count++] = k }
  /** For each ball where it was when it was last measured, and how far it was from everything then. While it has not moved that far there is nothing to measure. */
  const seen = new Float32Array(4 * Math.max(palm.length, ...FINGERS.map((_, f) => balls.slice(f * 3, f * 3 + 3).reduce((n, b) => n + b.length, 0))))
  /** The heap that was the closest to each ball the last time. It mostly still is, and after it nearly all others are too far away to look at. */
  const last = new Int32Array(seen.length / 4)
  /** The room between the ball in `v` and what is near it, or `best` if that is less. */
  function room(c: number, r: number, best: number): number {
    const { x, y, z } = v, o = c * 4; if (seen[o + 3] - Math.hypot(x - seen[o], y - seen[o + 1], z - seen[o + 2]) - r >= best) return best
    // Measured a little further than asked for, or every ball would have to be measured again at every step.
    let d = best + r + 0.006
    for (let n = -1, was = last[c]; n < count; n++) {
      const h = n < 0 ? was : near[n]; if (h < 0 || (n >= 0 && h === was)) continue
      const hx = heaps[h] - x, hy = heaps[h + 1] - y, hz = heaps[h + 2] - z, wide = d + heaps[h + 3]; if (hx * hx + hy * hy + hz * hz >= wide * wide) continue
      for (let o = heaps[h + 4], end = heaps[h + 5]; o < end; o += T) {
        const dx = tris[o + 9] - x, dy = tris[o + 10] - y, dz = tris[o + 11] - z, reaches = d + tris[o + 12]
        if (dx * dx + dy * dy + dz * dz < reaches * reaches) {
          // One without a surface may give no number at all, and that is never less.
          const e = away(tris, o, x, y, z); if (e < d * d) { d = Math.sqrt(e); last[c] = h }
        }
      }
    }
    seen[o] = x; seen[o + 1] = y; seen[o + 2] = z; seen[o + 3] = d; return Math.min(best, d - r)
  }
  /** How much room there is around a finger, from its bone `first` on. Tells in `touched` which bone is the closest. `tip`: only the outer half of each bone. */
  function gap(f: number, cup: Float32Array, first: number, tip = false): number {
    bend(f, cup); let best = FAR, c = 0
    for (let i = 0; i < 3; i++) for (let b = balls[f * 3 + i], k = 0; k < b.length; k += 4, c++) {
      if (i < first || tip && k < b.length / 2) continue
      v.set(b[k], b[k + 1], b[k + 2]).applyQuaternion(axes[i]).add(spot[i]); const d = room(c, b[k + 3] - PRESS, best); if (d < best) { best = d; touched = i }
    }
    return best
  }
  /** The same for a palm that is moved by `z` along where it looks. */
  function under(z: number, cup: THREE.Quaternion): number {
    let best = FAR; for (let k = 0; k < palm.length; k += 4) { v.set(palm[k], palm[k + 1], palm[k + 2]); w.copy(v).sub(at[0]).applyQuaternion(cup).add(at[0]); v.lerp(w, palm[k + 3]); v.z -= z; best = room(k / 4, THICK - PRESS, best) }
    return best
  }
  /** Goes from s, where there is room, to `to` until it is used up, and gives back the last place where it was not. NaN: nothing was touched. */
  function until(room: (s: number) => number, s: number, to: number, speed: number): number {
    let g = room(s)
    while (s < to) {
      const n = Math.min(to, s + clamp(g / speed, 1 / 90, 1 / 20)), h = room(n)
      if (h >= 0) { s = n; g = h; continue }
      let a = s, b = n; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (room(m) >= 0) a = m; else b = m }
      room(b); return a
    }
    return NaN
  }
  /** Goes back from s to `to`, out of whatever is there, and gives back the first place with room. */
  function back(room: (s: number) => number, s: number, to: number): number {
    let a = s; while (a > to) { const n = Math.max(to, a - 1 / 60); if (room(n) < 0) { a = n; continue } let b = n; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (room(m) < 0) a = m; else b = m } room(a); return b }
    return NaN
  }
  return {
    reach,
    // Aim the fitted thumb at a moving control. Uncurl only as much as the
    // reach needs. The last ball lies inside the pad, just short of the tip.
    thumb(now: Float32Array, goal: THREE.Vector3, share: number) {
      const root = N - 3, offset = 4 * root, distance = goal.distanceTo(at[root])
      for (let i = 0; i < 4; i++) row[i] = now[offset + i]
      let a = 0, b = 1.6
      for (let j = 0; j < 11; j++) {
        const t = (a + b) / 2
        for (let i = 4; i <= 8; i += 4) THREE.Quaternion.slerpFlat(row as never, i, flat as never, offset + i, now as never, offset + i, t)
        bend(4, now)
        v.copy(thumbPad).applyQuaternion(axes[2]).add(spot[2]).sub(at[root])
        if (v.length() > distance) a = t; else b = t
      }
      q.setFromUnitVectors(v.normalize(), w.copy(goal).sub(at[root]).normalize()).multiply(p.fromArray(now, offset)).normalize().toArray(row)
      for (let i = 0; i < 12; i += 4) THREE.Quaternion.slerpFlat(now as never, offset + i, now as never, offset + i, row as never, i, share)
    },
    /** Where a grip has the pad of the first finger, for a hand that has the same thing in another grip. */
    pad(from: Pose, to: Pose) { row.set(from.q.subarray(4, 16)); bend(0, from.q); return padNow().applyQuaternion(from.turn).add(from.at).sub(to.at).applyQuaternion(to.turn.clone().invert()).clone() },
    /** Closes all fingers of `pose` on the triangles, bone by bone from the knuckle out. `trigger`: the middle of its front. */
    close(pose: Pose, open: Float32Array, around: Metal, trigger: { at: THREE.Vector3; ahead: THREE.Vector3 } | null, seated: boolean, wraps: readonly number[] = []): Fitted {
      ({ tris, heaps } = around); near = new Int32Array(heaps.length / H)
      let seat = 0
      if (seated) {
        // From a little off it the hand goes on until the palm lies on the thing.
        pick(at[0], 0.075); const cup = new THREE.Quaternion().fromArray(pose.q, 0).multiply(first.clone().invert()), z = under(-SEATS, cup) < 0 ? NaN : until(z => under(z, cup), -SEATS, SEATS, 1)
        if (!Number.isNaN(z)) { seat = z; pose.at.add(v.set(0, 0, -z).applyQuaternion(pose.turn)); for (let k = 0; k < tris.length; k++) if (k % T < 12 && k % T % 3 === 2) tris[k] += z; for (let k = 2; k < heaps.length; k += H) heaps[k] += z; if (trigger) trigger.at.z += z }
      }
      const told: Fitted = { touches: [], gaps: [], pull: null, seat }, t = [1, 1, 1], turned = [0, 0, 0]
      for (let f = 0; f < 5; f++) {
        const o = 1 + f * 3, more = f < 4 ? FURTHER : FURTHER_THUMB, cup = pose.q, whole = length[f * 3] + length[f * 3 + 1] + length[f * 3 + 2], root = at[o]
        pick(root, whole + 0.012)
        // Fingers go back the way to the open hand. A thumb goes off the thing the way its nail looks: the open hand has it beside the palm, and that leads along the thing.
        let slant = 0, off = f === 4, least = 0
        const put = (from: Float32Array, to: Float32Array, i: number, s: number) => {
          THREE.Quaternion.slerpFlat(row as never, i * 4, from as never, (o + i) * 4, to as never, (o + i) * 4, off ? 1 : Math.min(s, 1)); q.fromArray(row, i * 4)
          if (s > 1 || off) q.multiply(p.setFromAxisAngle(X, (1 - s) * more[i])); if (slant && !i) q.multiply(p.setFromAxisAngle(Z, slant)); q.toArray(row, i * 4)
        }
        // How fast the tip can go: nothing between two looks may be thinner than what it moves.
        for (let i = 0; i < 3; i++) turned[i] = Math.max(more[i], 2 * Math.acos(clamp(Math.abs(open.slice((o + i) * 4, (o + i) * 4 + 4).reduce((s, x, k) => s + x * pose.q[(o + i) * 4 + k], 0)), 0, 1)))
        const speed = turned[0] * whole + turned[1] * (whole - length[f * 3]) + turned[2] * length[f * 3 + 2]
        let bone = 0, s = 0, found = false
        while (bone < 3) {
          const from = bone, free = (s: number) => { for (let i = 0; i < 3; i++) put(open, pose.q, i, i < from ? t[i] : s); return gap(f, cup, Math.max(from, least)) }
          if (from) s = until(free, s, CURLS, speed)
          else {
            // It starts where the grip has it and not at the open hand: from there the way of a finger under the guard would lead through the guard.
            // If something is in its way there, a finger first moves aside a little, and then opens until there is room.
            for (let a = 1; a <= SLANTS && f < 4 && free(1) < 0; a++) for (const way of [a, -a]) { slant = way * Math.PI / 180; if (free(1) >= 0) break }
            if (free(1) < 0) slant = 0
            s = free(1) >= 0 ? until(free, 1, BEYOND, speed) : back(free, 1, 0)
            // The open hand has no room either, as beside a very wide frame: then a finger too goes off like a thumb.
            // And a thumb for which there is none at all lets its root be in there, which is half palm and hidden by it.
            if (Number.isNaN(s) && free(1) < 0) { if (off) least = 1; else off = true; s = free(1) >= 0 ? until(free, 1, BEYOND, speed) : back(free, 1, 0) }
          }
          // What touches nothing stays as the grip has it. The bones after the one that has found something go on without it.
          if (Number.isNaN(s)) { for (let i = from; i < 3; i++) t[i] = from ? Math.max(1, t[from]) : 1; break }
          found = true; for (let i = from; i < 3; i++) t[i] = s; bone = touched + 1
        }
        if (wraps.includes(f)) { const s = until(s => { for (let i = 0; i < 3; i++) put(open, pose.q, i, i < 2 ? t[i] : s); return gap(f, cup, 2, true) }, t[2], WRAPS, speed); if (!Number.isNaN(s)) t[2] = s }
        for (let i = 0; i < 3; i++) put(open, pose.q, i, t[i])
        told.touches.push(found); told.gaps.push(gap(f, cup, least) - PRESS)
        pose.q.set(row, o * 4)
        if (f === 0 && pose.trigger) {
          // On the trigger: its pad lies on the front of it, as near as the rest of the finger lets it.
          const ahead = trigger?.ahead ?? AHEAD.clone().applyQuaternion(pose.turn.clone().invert()), goal = trigger ? trigger.at.clone().addScaledVector(ahead, pad.r) : (row.set(pose.trigger.subarray(4, 16)), bend(0, cup), padNow().clone())
          goal.addScaledVector(ahead, -0.0015); let best = -1, pull = pose.trigger
          for (let k = 0; k < 24 && best < 0; k++) { const to = reach(pose, goal.addScaledVector(ahead, 0.0005), pose.trigger), g = gap(0, cup, 1); if (g > best) { best = g; pull = to } }
          told.pull = best - PRESS; pose.trigger = pull
        }
      }
      return told
    },
  }
}
