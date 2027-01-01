import * as THREE from 'three'
import { clamp, smooth } from '../../player/spring.ts'
import { createElbow } from './elbow.ts'
import { createFinger } from './finger.ts'
import { createClose, type Fitted } from './fitting.ts'
import { FINGERS, INDEX, JOINTS, blend, type Pose } from './joints.ts'
import { triangles } from './metal.ts'
import { readSkin } from './skin.ts'

export type Side = 'left' | 'right'
export type Fingers = readonly [index: number, middle: number, ring: number, little: number, thumb: number]

export interface Fitting {
  pose: string

  at: THREE.Vector3
  turn: THREE.Quaternion
  gun: THREE.Object3D

  solid: readonly THREE.Object3D[]

  trigger?: THREE.Vector3 | undefined

  seat?: boolean | undefined

  around?: readonly number[] | undefined

  tuck?: readonly [lift: number, roll: number, inward: number, curl: number] | undefined
}

export interface Arm {
  readonly side: Side
  readonly mesh: THREE.SkinnedMesh

  readonly bones: ReadonlyMap<string, THREE.Object3D>

  readonly shoulder: THREE.Vector3
  readonly pole: THREE.Vector3

  readonly elbow: THREE.Vector3

  fade: number

  soften(seconds: number): void

  take(pose: string, at: THREE.Vector3, turn: THREE.Quaternion, closed?: number, trigger?: number, share?: number): void

  relax(from: Fingers, to: Fingers, share: number, fromPads?: Fingers, toPads?: Fingers): void

  thumb(target: THREE.Vector3, share: number): void

  fit(name: string, how: Fitting): Fitted
  has(pose: string): boolean

  facing(pose: string, fingers: THREE.Vector3, palm: THREE.Vector3): THREE.Quaternion
}

interface DrawnArm {
  arm: Arm
  snap(): void
  frame(dt: number): void
}

interface Grip {
  hold: { at: number[]; turn: number[] }
  bones: Record<string, number[]>
}
export type Grips = Record<string, Grip>

const UP = new THREE.Vector3(0, 1, 0),
  AHEAD = new THREE.Vector3(0, 0, -1),
  ONE = new THREE.Vector3(1, 1, 1)

const v = new THREE.Vector3(),
  p = new THREE.Quaternion(),
  q = new THREE.Quaternion()

function rotations(bones: Record<string, number[]>): Float32Array {
  return new Float32Array(
    JOINTS.flatMap(n => {
      if (bones[n]?.length !== 4) throw new Error(`a grip without ${n}`)
      return bones[n]
    }),
  )
}

function readPoses(grips: Grips): Map<string, Pose> {
  const poses = new Map<string, Pose>()
  for (const [name, g] of Object.entries(grips)) {
    const turn = new THREE.Quaternion().fromArray(g.hold.turn).normalize().invert()
    poses.set(name, {
      turn,
      at: new THREE.Vector3().fromArray(g.hold.at).negate().applyQuaternion(turn),
      q: rotations(g.bones),
      trigger: null,
    })
  }
  return poses
}

function tuckLittle(pose: Pose, [lift, roll, inward, curl]: readonly [number, number, number, number]) {
  const start = JOINTS.indexOf('little1')
  for (let i = 0; i < 3; i++) {
    const at = (start + i) * 4
    const bend = i ? new THREE.Euler(curl, 0, 0) : new THREE.Euler(lift, roll, inward)
    q.fromArray(pose.q, at).multiply(p.setFromEuler(bend)).toArray(pose.q, at)
  }
}

export function createArm(root: THREE.Object3D, side: Side, grips: Grips): DrawnArm {
  const end = side === 'left' ? '_L' : '_R',
    bones = new Map<string, THREE.Object3D>()
  const bone = (name: string) => {
    const b = root.getObjectByName(name + end)
    if (!b) throw new Error(`there is no ${name + end}`)
    bones.set(name, b)
    return b
  }
  const mesh = bone('arm') as THREE.SkinnedMesh
  bones.delete('arm')
  if (!mesh.isSkinnedMesh) throw new Error(`arm${end} has no skin`)
  const hand = bone('hand'),
    joints = JOINTS.map(bone),
    halves = JOINTS.map((n, i) => (i ? bone(n + '_half') : null)),
    rests = joints.map(b => b.quaternion.clone())
  const sleeve = {
    hand,
    forearm: bone('forearm'),
    wrist: bone('wrist_half'),
    twist: bone('twist'),
    rolled: bone('twist_half'),
  }
  const elbow = createElbow(sleeve, side === 'left' ? -1 : 1)
  bone('hold')

  const poses = readPoses(grips),
    open = poses.get('open')
  if (!open) throw new Error('there is no open hand')
  const places = joints.map(b => b.position.clone()),
    skin = readSkin(mesh, places, end),
    finger = createFinger(places, new Float32Array(rests.flatMap(r => r.toArray())), skin),
    close = createClose(rests[0], skin, finger)

  for (const [name, pose] of poses) {
    const pull = poses.get(name + '_trigger')
    if (pull) pose.trigger = finger.reach(pose, finger.pad(pull, pose), pull.q)
  }

  const size = JOINTS.length * 4,
    at = new THREE.Vector3(),
    turn = new THREE.Quaternion(),
    now = new Float32Array(size),
    one = new Float32Array(size),
    shown = new Float32Array(size)
  let taken: Pose | null = null,
    held: Pose | null = null

  const point = new THREE.Vector3(),
    axes = new THREE.Quaternion(),
    wasAt = new THREE.Vector3(),
    wasTurn = new THREE.Quaternion(),
    was = new Float32Array(size)
  let left = 0,
    long = 0,
    wants = 0

  const find = (name: string) => {
    const pose = poses.get(name)
    if (!pose) throw new Error(`The ${side} hand has no pose called ${name}`)
    return pose
  }
  const arm: Arm = {
    side,
    mesh,
    bones,
    shoulder: elbow.shoulder,
    pole: elbow.pole,
    elbow: elbow.at,
    fade: 0.14,
    soften(seconds) {
      wants = seconds
    },
    has: name => poses.has(name),
    facing(name, fingers, palm) {
      const y = fingers.clone().normalize(),
        z = palm.clone().addScaledVector(y, -palm.dot(y)).normalize().negate()
      return new THREE.Quaternion()
        .setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z))
        .multiply(find(name).turn.clone().invert())
    },
    take(name, to, toward, closed = 1, trigger = 0, share = 1) {
      const pose = find(name)
      if (!taken) share = 1
      if (share <= 0) return
      const row = share < 1 ? one : now
      blend(row, open.q, pose.q, clamp(closed, 0, 1))

      if (pose.trigger && trigger > 0) {
        const pull = clamp(trigger, 0, 1)
        blend(row, pose.q, pose.trigger, pull, INDEX, 3)

        if (pose.up && pull < 1)
          q.fromArray(row, INDEX * 4)
            .premultiply(p.setFromAxisAngle(pose.up, -0.24 * 4 * pull * (1 - pull)))
            .toArray(row, INDEX * 4)
        if (closed < 1) blend(row, open.q, row, clamp(closed, 0, 1), INDEX, 3)
      }
      v.copy(pose.at).applyQuaternion(toward).add(to)
      q.copy(toward).multiply(pose.turn)
      if (share < 1) {
        at.lerp(v, share)
        turn.slerp(q, share)
        blend(now, now, one, share)
      } else {
        at.copy(v)
        turn.copy(q)
        taken = pose
        point.copy(to)
        axes.copy(toward)
      }
    },
    relax(from, to, share, fromPads = from, toPads = to) {
      for (let i = 0; i < FINGERS.length; i++) {
        const root = from[i] + (to[i] - from[i]) * share
        const pad = fromPads[i] + (toPads[i] - fromPads[i]) * share
        if (!root && !pad) continue

        const first = INDEX + 3 * i
        blend(now, now, open.q, root, first, 1)
        blend(now, now, open.q, (root + pad) * 0.5, first + 1, 1)
        blend(now, now, open.q, pad, first + 2, 1)
      }
    },
    thumb(target, share) {
      if (taken && share > 0) finger.thumb(now, target.sub(at).applyQuaternion(q.copy(turn).invert()), share)
    },
    fit(name, how) {
      const from = find(how.pose),
        pose: Pose = {
          at: from.at.clone(),
          turn: from.turn.clone(),
          q: from.q.slice(),
          trigger: from.trigger?.slice() ?? null,
        }

      const place = new THREE.Matrix4()
        .compose(v.copy(pose.at).applyQuaternion(how.turn).add(how.at), q.copy(how.turn).multiply(pose.turn), ONE)
        .invert()

      const face = how.trigger
        ? { at: how.trigger.clone().applyMatrix4(place), ahead: AHEAD.clone().transformDirection(place) }
        : null
      if (face) pose.up = UP.clone().transformDirection(place)
      if (how.tuck) tuckLittle(pose, how.tuck)
      const told = close(pose, open.q, triangles(how.solid, how.gun, place), face, !!how.seat, how.around)
      poses.set(name, pose)
      return told
    },
  }
  return {
    arm,
    snap() {
      held = null
      left = wants = 0
    },
    frame(dt) {
      if (!taken) return
      const over = wants || (held !== taken ? arm.fade : 0)
      wants = 0
      if (held && over > 0) {
        left = long = over
        was.set(shown)
        p.copy(axes).invert()
        wasAt.copy(hand.position).sub(point).applyQuaternion(p)
        wasTurn.copy(p).multiply(hand.quaternion)
      }
      held = taken
      taken = null
      if (left > 0) {
        left = Math.max(0, left - dt)
        const k = smooth(1 - left / long)

        v.copy(wasAt).applyQuaternion(axes).add(point)
        at.lerpVectors(v, at, k)
        q.copy(axes).multiply(wasTurn).slerp(turn, k)
        turn.copy(q)
        blend(now, was, now, k)
      }
      hand.position.copy(at)
      hand.quaternion.copy(turn).normalize()
      shown.set(now)
      for (let i = 0; i < joints.length; i++) {
        const b = joints[i].quaternion.fromArray(now, i * 4)
        halves[i]?.quaternion.copy(rests[i]).slerp(b, 0.5)
      }
      elbow.bend()
    },
  }
}
