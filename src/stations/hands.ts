// The hands at a window. The player's own: one holds the plank, the other swings the hammer. The weapons part has lowered the gun.
// They hang from the camera and reach for the place boards.ts names. What is further away than an arm is only pointed at.
// And those of the drowned that crawl, which come round the edge of a plank from outside. boards.ts says where they lie. Who stands at a window holds the plank with the hands of its own body, see src/zombies.
import * as THREE from 'three'
import type { Ctx } from '../contract.ts'
import { BOARDS, type Boards, type Grip } from './boards.ts'
import { clamp, Kit, lathe, mix, NEAR, plate, smooth } from './build.ts'
import type { Look } from './materials.ts'
import { away, type Station } from './place.ts'
import { WRIST } from './sculpt.ts'

/** Metres and radians. face is the middle of the hammer's face, turn is where the arm turns. */
export const HAMMER = {
  face: [0, 0.232, 0.066],
  turn: [-0.03, -0.05, -0.2],
  back: 1.05,
  reach: 0.84,
  hold: 0.7,
} as const

/** How far the hammer is swung back when a plank is nailed up to p, 0 on the nail and 1 all the way back. Pure. */
export function swing(p: number): number {
  let was = BOARDS.raise * 0.7
  for (const b of BOARDS.blows) {
    if (p <= b) {
      const x = clamp((p - was) / (b - was))
      return x < 0.62 ? smooth(x, 0, 0.62) : 1 - ((x - 0.62) / 0.38) ** 2
    }
    was = b
  }
  return 0
}

export function hammerShape(): Kit {
  const k = new Kit(),
    steel = 0x9a9891,
    y = HAMMER.face[1]
  k.add(
    'wood',
    lathe(
      [
        [0, -0.098],
        [0.014, -0.098],
        [0.0165, -0.09],
        [0.0148, -0.03],
        [0.0155, 0.04],
        [0.0115, 0.12],
        [0.012, y + 0.022],
        [0, y + 0.022],
      ],
      12,
      undefined,
      NEAR,
    ),
    { scale: [0.82, 1, 1], color: 0xe0c49a, shade: 1.1 },
  )
  k.box('bright', 0.026, 0.032, 0.036, { at: [0, y, 0], color: steel, bevel: 0.004 })
  k.add(
    'bright',
    lathe(
      [
        [0, -0.036],
        [0.0115, -0.036],
        [0.0105, 0],
        [0.0145, 0.008],
        [0.0145, 0.02],
        [0.0125, 0.024],
        [0.0125, 0.024],
        [0, 0.0255],
      ],
      14,
      undefined,
      NEAR,
    ),
    { at: [0, y, 0.041], rot: [Math.PI / 2, 0, 0], color: steel },
  )
  // Two claws that bend down behind the head.
  for (const s of [-1, 1])
    k.add(
      'bright',
      plate(
        [
          [0.012, 0.012],
          [-0.02, 0.011],
          [-0.05, -0.002],
          [-0.07, -0.026],
          [-0.066, -0.028],
          [-0.044, -0.013],
          [-0.018, -0.008],
          [0.012, -0.012],
        ],
        0.0075,
        0.0012,
      ),
      { at: [s * 0.0065, y, -0.016], rot: [0, -Math.PI / 2 + s * 0.09, 0], color: steel },
    )
  return k
}

/** How a drowned hand comes: from so far behind the plank, and at least from the middle of the wall, and below its edge, up over it, and down onto the front. Metres, and from when on it is shut. arm is how long its sleeve is made. */
export const CLAW = { back: 0.3, below: 0.13, over: 0.055, shut: 0.72, size: 1.12, arm: 0.375 }
/** One pair for each window, made with the map and hidden until somebody crawls there. */
function createClaws(look: Look, grips: readonly Grip[]) {
  const shape = (name: 'claw' | 'reach' | 'forearm', side: number) => {
    const s = look.shapes.get(name),
      k = new Kit(),
      z = CLAW.size
    if (s) k.add('plain', s, { scale: [side * z, z, z] })
    return s ? k.geometry() : null
  }
  const forms = [1, -1].map(side => [shape('claw', side), shape('reach', side), shape('forearm', side)])
  const pairs = grips.map(grip => {
    const root = new THREE.Group()
    root.name = 'drowned hands'
    root.visible = false
    grip.root.add(root)
    return {
      grip,
      root,
      hands: forms.map(([shut, open, arm], s) => {
        const hand = new THREE.Object3D(),
          fore = new THREE.Object3D()
        hand.name = `drowned hand ${s ? 'right' : 'left'}`
        fore.name = 'drowned arm'
        root.add(hand, fore)
        const piece = shut && open ? look.solid.add(hand, shut, open) : null
        if (arm) look.solid.add(fore, arm)
        return { hand, fore, piece }
      }),
    }
  })
  const D = new THREE.Vector3(),
    z = new THREE.Vector3(),
    x = new THREE.Vector3(),
    y = new THREE.Vector3(),
    m = new THREE.Matrix4()
  return {
    hide() {
      for (const p of pairs) p.root.visible = false
    },
    frame() {
      for (const { grip, root, hands } of pairs) {
        root.visible = grip.low && (grip.on[0] > 0 || grip.on[1] > 0)
        if (!root.visible) continue
        for (let s = 0; s < 2; s++) {
          const { hand, fore, piece } = hands[s],
            on = grip.on[s],
            u = 1 - smooth(on),
            side = s ? -1 : 1
          hand.visible = fore.visible = on > 0
          if (!on) continue
          D.set(
            side * 0.03 * u,
            CLAW.over * Math.sin(Math.PI * Math.min(1, u * 1.35)) - CLAW.below * u * u,
            -Math.max(CLAW.back, grip.at[s].z) * u,
          ).applyQuaternion(grip.q[s])
          hand.position.copy(grip.at[s]).add(D)
          hand.quaternion.copy(grip.q[s])
          if (piece) look.solid.turn(piece, on > CLAW.shut ? 0 : 1)
          // The sleeve ends where the hands of the drowned really are, so that it goes on from their own arm. It always goes outwards.
          fore.position
            .set(side * WRIST[0], WRIST[1], WRIST[2])
            .multiplyScalar(CLAW.size)
            .applyQuaternion(hand.quaternion)
            .add(hand.position)
          z.set(
            grip.from.x + side * grip.apart,
            Math.min(grip.from.y, fore.position.y - 0.06),
            Math.min(grip.from.z, fore.position.z - 0.12),
          ).sub(fore.position)
          fore.scale.z = clamp(z.length() / CLAW.arm, 0.55, 1.6)
          z.normalize()
          z.negate()
          y.set(0, 1, 0).applyQuaternion(hand.quaternion)
          x.crossVectors(y, z).normalize()
          y.crossVectors(z, x)
          fore.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z))
        }
      }
    },
  }
}

export interface Hands extends Station {
  readonly up: number
}
export function createHands(ctx: Ctx, look: Look, boards: Boards): Hands {
  const shape = hammerShape(),
    claws = createClaws(look, boards.grips)
  // Stations can be built before the arms load. Keep the bare hammer separate from the
  // sculpted glove below and offer the very same mesh until the rig accepts it.
  const hammer = new THREE.Mesh(shape.geometry(), look.own('hammer')),
    face = new THREE.Vector3(...HAMMER.face)
  const bind = () => ctx.weapons?.boarding?.(hammer, face)
  let tool = bind(),
    up = 0
  function useRig(work: Boards['work']) {
    tool ??= bind()
    if (!tool) return false
    up = tool(work, work ? swing(work.p) : 0)
    boards.press(up)
    return true
  }
  if (tool)
    return {
      get up() {
        return up
      },
      reset() {
        up = 0
        claws.hide()
      },
      step() {},
      frame() {
        claws.frame()
        useRig(ctx.player.alive ? boards.work : null)
      },
    }
  // The stand-alone station scene and a failed arm load still have the sculpted pair.
  const grip = look.shapes.get('grip')
  if (grip) shape.add('plain', grip)
  const root = new THREE.Group(),
    right = shape.mesh(look, 'hammer'),
    flat = new Kit(),
    palm = look.shapes.get('palm')
  if (palm) flat.add('plain', palm)
  const left = flat.mesh(look, 'left hand')
  root.name = 'stations:hands'
  root.visible = false
  root.add(right, left)
  look.root.add(root)
  const eye = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    R = new THREE.Vector3(),
    U = new THREE.Vector3(),
    F = new THREE.Vector3(),
    D = new THREE.Vector3(),
    x = new THREE.Vector3(),
    y = new THREE.Vector3(),
    z = new THREE.Vector3(),
    m = new THREE.Matrix4(),
    back = new THREE.Quaternion(),
    X = new THREE.Vector3(1, 0, 0)
  const nail = new THREE.Vector3(),
    hold = new THREE.Vector3(),
    out = new THREE.Vector3(),
    turn = new THREE.Vector3(...HAMMER.turn),
    a = new THREE.Vector3()
  let p = 0
  /** The way from the eye to a place, but never further to the side than a hand would go. */
  const towards = (to: THREE.Vector3) => {
    D.copy(to).sub(eye)
    const far = D.length() || 1
    D.divideScalar(far)
    const side = D.dot(F)
    if (side < 0.62) D.addScaledVector(F, 0.62 - side + 0.1).normalize()
    return far
  }
  return {
    get up() {
      return up
    },
    reset() {
      up = p = 0
      root.visible = false
      claws.hide()
    },
    step() {},
    frame(_t, dt) {
      claws.frame()
      const w = ctx.player.alive ? boards.work : null
      if (useRig(w)) {
        root.visible = false
        return
      }
      if (w) {
        if (up < 0.02) {
          nail.copy(w.point)
          hold.copy(w.hold)
        }
        p = w.p
        const near = 1 - Math.exp(-26 * dt)
        nail.lerp(w.point, near)
        hold.lerp(w.hold, near)
        out.copy(w.normal)
      }
      up += ((w ? smooth(w.p, 0.08, 0.27) : 0) - up) * (1 - Math.exp(-15 * dt))
      root.visible = up > 0.02 && !away(ctx)
      if (!root.visible) return
      ctx.camera.getWorldPosition(eye)
      ctx.camera.getWorldQuaternion(q)
      R.set(1, 0, 0).applyQuaternion(q)
      U.set(0, 1, 0).applyQuaternion(q)
      F.set(0, 0, -1).applyQuaternion(q)
      // The hammer: its face to the nail, its handle down to the right.
      let far = towards(nail)
      z.copy(D)
      y.copy(U).multiplyScalar(0.86).addScaledVector(R, -0.5)
      y.addScaledVector(z, -y.dot(z)).normalize()
      x.crossVectors(y, z)
      right.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z))
      right.position
        .copy(eye)
        .addScaledVector(D, Math.min(far - 0.01, HAMMER.reach))
        .sub(a.copy(face).applyQuaternion(right.quaternion))
      right.position.add(a.copy(turn).applyQuaternion(right.quaternion))
      right.quaternion.multiply(back.setFromAxisAngle(X, -swing(p) * HAMMER.back))
      right.position.sub(a.copy(turn).applyQuaternion(right.quaternion))
      right.position.addScaledVector(U, -(1 - up) * 0.55).addScaledVector(R, (1 - up) * 0.12)
      // The other one: flat on the plank, fingers up and to the right.
      far = towards(hold)
      x.copy(out).addScaledVector(D, -0.8).normalize()
      z.copy(U).multiplyScalar(0.84).addScaledVector(R, 0.54)
      z.addScaledVector(x, -z.dot(x)).normalize()
      y.crossVectors(z, x)
      left.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z))
      left.position
        .copy(eye)
        .addScaledVector(D, Math.min(far, HAMMER.hold))
        .addScaledVector(z, mix(-0.05, -0.06, up))
        .addScaledVector(U, -(1 - up) * 0.5)
        .addScaledVector(R, -(1 - up) * 0.1)
    },
  }
}
