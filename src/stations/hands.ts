// The player's own hands at a window: one holds the plank, the other swings the hammer. The weapons part has lowered the gun.
// They hang from the camera and reach for the place boards.ts names. What is further away than an arm is only pointed at.
import * as THREE from 'three'
import type { Ctx } from '../contract.ts'
import { BOARDS, type Boards } from './boards.ts'
import { clamp, Kit, lathe, mix, plate, smooth } from './build.ts'
import type { Look } from './materials.ts'
import type { Station } from './place.ts'

/** Metres and radians. face is the middle of the hammer's face, turn is where the arm turns. */
export const HAMMER = { face: [0, 0.232, 0.066], turn: [-0.03, -0.05, -0.2], back: 1.05, reach: 0.84, hold: 0.7 } as const

/** How far the hammer is swung back when a plank is nailed up to p, 0 on the nail and 1 all the way back. Pure. */
export function swing(p: number): number {
  let was = BOARDS.raise * 0.7
  for (const b of BOARDS.blows) { if (p <= b) { const x = clamp((p - was) / (b - was)); return x < 0.62 ? smooth(x, 0, 0.62) : 1 - ((x - 0.62) / 0.38) ** 2 } was = b }
  return smooth(p, was, 1) * 0.4
}

function hammerShape(look: Look): Kit {
  const k = new Kit(), grip = look.shapes.get('grip'), steel = 0x9a9891, y = HAMMER.face[1]
  k.add('wood', lathe([[0, -0.098], [0.014, -0.098], [0.0165, -0.09], [0.0148, -0.03], [0.0155, 0.04], [0.0115, 0.12], [0.012, y + 0.022], [0, y + 0.022]], 12), { scale: [0.82, 1, 1], color: 0xe0c49a, shade: 1.1 })
  k.box('bright', 0.026, 0.032, 0.036, { at: [0, y, 0], color: steel, bevel: 0.004 })
  k.add('bright', lathe([[0, -0.036], [0.0115, -0.036], [0.0105, 0], [0.0145, 0.008], [0.0145, 0.02], [0.0125, 0.024], [0.0125, 0.024], [0, 0.0255]], 14), { at: [0, y, 0.041], rot: [Math.PI / 2, 0, 0], color: steel })
  // Two claws that bend down behind the head.
  for (const s of [-1, 1]) k.add('bright', plate([[0.012, 0.012], [-0.02, 0.011], [-0.05, -0.002], [-0.07, -0.026], [-0.066, -0.028], [-0.044, -0.013], [-0.018, -0.008], [0.012, -0.012]], 0.0075, 0.0012), { at: [s * 0.0065, y, -0.016], rot: [0, -Math.PI / 2 + s * 0.09, 0], color: steel })
  if (grip) k.add('plain', grip)
  return k
}

export interface Hands extends Station { readonly up: number }
export function createHands(ctx: Ctx, look: Look, boards: Boards): Hands {
  const root = new THREE.Group(), right = hammerShape(look).mesh(look, 'hammer'), flat = new Kit(), palm = look.shapes.get('palm')
  if (palm) flat.add('plain', palm)
  const left = flat.mesh(look, 'left hand'); root.name = 'stations:hands'; root.visible = false; root.add(right, left); look.root.add(root)
  const eye = new THREE.Vector3(), q = new THREE.Quaternion(), R = new THREE.Vector3(), U = new THREE.Vector3(), F = new THREE.Vector3(), D = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), m = new THREE.Matrix4(), back = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0)
  const nail = new THREE.Vector3(), hold = new THREE.Vector3(), out = new THREE.Vector3(), face = new THREE.Vector3(...HAMMER.face), turn = new THREE.Vector3(...HAMMER.turn), a = new THREE.Vector3()
  let up = 0, p = 0
  /** The way from the eye to a place, but never further to the side than a hand would go. */
  const towards = (to: THREE.Vector3) => { D.copy(to).sub(eye); const far = D.length() || 1; D.divideScalar(far); const side = D.dot(F); if (side < 0.62) D.addScaledVector(F, 0.62 - side + 0.1).normalize(); return far }
  return {
    get up() { return up },
    reset() { up = p = 0; root.visible = false },
    step() {},
    frame(_t, dt) {
      const w = ctx.player.alive ? boards.work : null
      if (w) {
        if (up < 0.02) { nail.copy(w.point); hold.copy(w.hold) }
        p = w.p; const near = 1 - Math.exp(-16 * dt); nail.lerp(w.point, near); hold.lerp(w.hold, near); out.copy(w.normal)
      }
      up += ((w ? smooth(w.p, 0.02, 0.24) : 0) - up) * (1 - Math.exp(-15 * dt)); root.visible = up > 0.02
      if (!root.visible) return
      ctx.camera.getWorldPosition(eye); ctx.camera.getWorldQuaternion(q); R.set(1, 0, 0).applyQuaternion(q); U.set(0, 1, 0).applyQuaternion(q); F.set(0, 0, -1).applyQuaternion(q)
      // The hammer: its face to the nail, its handle down to the right.
      let far = towards(nail); z.copy(D); y.copy(U).multiplyScalar(0.86).addScaledVector(R, -0.5); y.addScaledVector(z, -y.dot(z)).normalize(); x.crossVectors(y, z)
      right.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z)); right.position.copy(eye).addScaledVector(D, Math.min(far - 0.01, HAMMER.reach)).sub(a.copy(face).applyQuaternion(right.quaternion))
      right.position.add(a.copy(turn).applyQuaternion(right.quaternion)); right.quaternion.multiply(back.setFromAxisAngle(X, -swing(p) * HAMMER.back)); right.position.sub(a.copy(turn).applyQuaternion(right.quaternion))
      right.position.addScaledVector(U, -(1 - up) * 0.55).addScaledVector(R, (1 - up) * 0.12)
      // The other one: flat on the plank, fingers up and to the right.
      far = towards(hold); x.copy(out).addScaledVector(D, -0.8).normalize(); z.copy(U).multiplyScalar(0.84).addScaledVector(R, 0.54); z.addScaledVector(x, -z.dot(x)).normalize(); y.crossVectors(z, x)
      left.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z)); left.position.copy(eye).addScaledVector(D, Math.min(far, HAMMER.hold)).addScaledVector(z, mix(-0.05, -0.06, up)).addScaledVector(U, -(1 - up) * 0.5).addScaledVector(R, -(1 - up) * 0.1)
    },
  }
}
