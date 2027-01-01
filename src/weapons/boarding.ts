import * as THREE from 'three'
import type { Ctx, Weapons } from '../contract.ts'
import { clamp, smooth, toward } from '../player/spring.ts'
import type { Fitted } from './arms.ts'
import type { Rig } from './rig.ts'
import { GUN_FOV, onScreen } from './screen.ts'
import type { Reach } from './reach.ts'

type Board = NonNullable<ReturnType<NonNullable<Weapons['boarding']>>>

export interface Boarding {
  readonly active: boolean
  readonly grip: Fitted
  readonly press: Fitted
  lower(dt: number, on: boolean, low: number): number
  frame: Board
  reset(): void
}

const X = new THREE.Vector3(1, 0, 0),
  Y = new THREE.Vector3(0, 1, 0),
  Z = new THREE.Vector3(0, 0, 1)
export const PUT_AWAY = 0.105
const HALF = Math.tan((GUN_FOV * Math.PI) / 360)

export function createBoarding(ctx: Ctx, rig: Rig, reach: Reach, hammer: THREE.Mesh, face: THREE.Vector3): Boarding {
  const arms = reach.arms,
    { left, right } = arms
  hammer.name = 'boarding hammer'
  hammer.visible = false
  hammer.frustumCulled = false
  hammer.receiveShadow = true
  ctx.world.light(hammer)
  onScreen(hammer.material as THREE.Material, ctx.renderer.capabilities.reversedDepthBuffer, null, rig.contact)
  rig.root.add(hammer)

  const flip = new THREE.Quaternion().setFromAxisAngle(Y, Math.PI)
  const degree = Math.PI / 180

  const handle = new THREE.Vector3(-0.0002, 0.072, 0.0022)
  const fist = new THREE.Quaternion().setFromEuler(new THREE.Euler(-91.8 * degree, -0.7 * degree, 206.9 * degree))
  const grip = right.fit('hammer', {
    pose: 'knife',
    at: handle,
    turn: fist,
    gun: hammer,
    solid: [hammer],
    seat: true,
    around: [0, 1, 2, 3],
  })

  const board = new THREE.BoxGeometry(0.31, 0.16, 0.024, 16, 8, 2).translate(0, -0.08, -0.012)
  const edge = new THREE.Mesh(board, new THREE.MeshBasicMaterial())
  const seat = new THREE.Vector3(0.0191966, -0.0375735, -0.017777),
    q = new THREE.Quaternion()
  const brace = new THREE.Quaternion(0.5691392, 0.3016871, -0.6457568, 0.4099548).normalize()
  const press = left.fit('brace', {
    pose: 'stock_trigger',
    at: seat,
    turn: brace,
    gun: edge,
    solid: [edge],
    seat: true,
    around: [0, 1, 2, 3],
  })
  board.dispose()
  edge.material.dispose()
  const lift = new THREE.Quaternion(),
    roll = new THREE.Quaternion(),
    flat = new THREE.Quaternion()
  const nail = new THREE.Vector3(),
    palm = new THREE.Vector3(),
    next = new THREE.Vector3(),
    v = new THREE.Vector3()
  let phase = 0,
    swing = 0,
    delta = 0,
    up = 0,
    placing = false

  function target(world: THREE.Vector3, out: THREE.Vector3, tool: boolean) {
    next.copy(world).applyMatrix4(ctx.camera.matrixWorldInverse)
    const z = Math.max(0.12, -next.z) * rig.wide
    const wide = HALF * ctx.camera.aspect
    const depth = tool ? 0.635 : 0.565
    const x = tool
      ? clamp(next.x / z, 0.07, Math.min(0.53, wide * 0.68))
      : clamp(next.x / z, -Math.min(0.42, wide * 0.66), -0.07)
    const y = clamp(next.y / z, tool ? -0.175 : -0.52, tool ? 0.38 : 0.45)
    next.set(x * depth, y * depth, -depth)

    const distance = out.distanceTo(next)
    if (!placing || distance < 1e-6) out.copy(next)
    else {
      const speed = !tool && next.y > out.y ? 2.7 + 4 * smooth((-out.y - 0.08) / 0.13) : 2.7
      out.lerp(next, Math.min(1, (delta * speed) / distance))
    }
  }

  function reset() {
    phase = up = delta = swing = 0
    placing = hammer.visible = false
    rig.arm.visible = true
  }
  return {
    grip,
    press,
    reset,
    get active() {
      return phase > 1
    },

    lower(dt, on, low) {
      if (placing) arms.snap()
      delta = dt
      if (!on && !phase) return low
      phase = toward(phase, on ? 2 : 0, dt / (on ? 0.096 : PUT_AWAY))
      return on ? Math.max(low, Math.min(1, phase)) : phase >= 1 ? 1 : low
    },
    frame(work, back) {
      const show = phase > 1 && (placing || !!work) && ctx.player.alive && !ctx.fx.shot && rig.root.visible
      hammer.visible = show
      rig.arm.visible = !show
      if (!show) {
        placing = false
        return (up = 0)
      }
      if (work) {
        target(work.point, nail, true)
        target(work.hold, palm, false)
        swing = back
      }
      placing = true
      up = smooth(phase - 1)
      const down = 1 - up

      roll.setFromAxisAngle(Z, 0.08 - smooth((nail.x - 0.12) / 0.21) * 0.46 - 0.42 * smooth(-nail.y / 0.13))
      lift.copy(roll).multiply(flip)
      hammer.position.copy(nail).sub(v.copy(face).applyQuaternion(lift))
      hammer.position.x += down * 0.12 - swing * 0.027
      hammer.position.y += swing * 0.048 - down * 0.62
      hammer.position.z += swing * 0.025 + down * 0.09
      hammer.quaternion.copy(lift).multiply(q.setFromAxisAngle(X, -swing * 0.92))
      right.shoulder.set(0.21, -0.29, 0.04)
      right.pole.set(0.6, -1, 0).normalize()
      right.take(
        'hammer',
        v.copy(handle).applyQuaternion(hammer.quaternion).add(hammer.position),
        q.copy(hammer.quaternion).multiply(fist),
      )

      const pull = down * smooth(down / 0.16)
      const clear = 0.021 * smooth(down / 0.1) * smooth((0.35 - down) / 0.25)
      flat.setFromAxisAngle(
        Z,
        clamp((nail.y - palm.y) / Math.max(0.27, nail.x - palm.x) + 0.1, -0.24, 0.24) - pull * 0.35,
      )
      flat.multiply(q.setFromAxisAngle(X, -pull * 0.5))
      v.copy(seat).applyQuaternion(flat).add(palm)
      v.x -= down * 0.09
      v.y += clear + 0.026 * Math.sin(Math.PI * down) - down * down * 0.6
      v.z += pull * 0.17
      left.shoulder.set(-0.21, -0.32, 0.04)
      left.pole.set(-0.68, -1, 0).normalize()
      left.take('brace', v, q.copy(flat).multiply(brace), smooth((up - 0.58) / 0.42))
      arms.snap()
      arms.frame(0)
      reach.root.visible = left.mesh.visible = right.mesh.visible = true
      rig.contacts()
      return up
    },
  }
}
