// The gun on screen: where it is held and everything that moves it. Nothing in here decides anything; it only follows.
//
// It hangs in the scene in front of the camera, so the lamps of the room light it. Two things are bent in the vertex shader:
// it is drawn in the nearest slice of the depth range, so that no wall can cut into it, and with its own field of view, so that it
// keeps its shape on a wide screen.
import * as THREE from 'three'
import type { Ctx } from '../contract.ts'
import type { Body } from '../player/index.ts'
import { Spring, clamp, ease, lerp, smooth } from '../player/spring.ts'

/** Vertical field of view the gun is drawn with, in degrees. */
const GUN_FOV = 52
/** Share of the depth range that belongs to the gun. */
const SLICE = 0.06

export interface Pose { x: number; y: number; z: number; rx: number; ry: number; rz: number }
export const pose = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): Pose => ({ x, y, z, rx, ry, rz })

/** How a gun is carried and how it throws. All lengths in metres from the eye, the gun looking along -z. */
export interface Hold {
  hip: Pose; run: Pose
  /** Eye to the rear sight when aimed. */
  eye: number
  /** Back, up and roll of one shot, and how stiff the arms are. */
  kick: { back: number; up: number; roll: number; hz: number; damp: number }
  /** From the grip to the muzzle. */
  length: number
}
export interface Model {
  root: THREE.Object3D
  /** On the line of the sights, at the rear one. */
  sight: THREE.Vector3
  muzzle: THREE.Object3D
  parts: Record<string, THREE.Object3D>
  hold: Hold
}

const uniforms = { gunView: { value: 1 } }
/** Bends a material for the gun on screen. Keeps what another part put into it, the bounce light above all. */
export function onScreen(m: THREE.Material, reversed: boolean) {
  const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m)
  m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer)
    shader.uniforms.gunView = uniforms.gunView
    const z = reversed ? `gl_Position.z * ${SLICE} + gl_Position.w * ${1 - SLICE}` : `gl_Position.z * ${SLICE} - gl_Position.w * ${1 - SLICE}`
    shader.vertexShader = 'uniform float gunView;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n  gl_Position.xy *= gunView;\n  gl_Position.z = ${z};`)
  }
  m.customProgramCacheKey = () => key() + '|gun'
}

export function createRig(ctx: Ctx, body: () => Body) {
  const root = new THREE.Group(), arm = new THREE.Group()
  root.name = 'gun in hand'; root.add(arm); root.visible = false
  const back = new Spring(6, 0.55), climb = new Spring(5, 0.5), twist = new Spring(4.5, 0.4), side = new Spring(5, 0.5)
  const swayX = new Spring(3.4, 0.62), swayY = new Spring(3.4, 0.62), fall = new Spring(3, 0.5)
  let model: Model | null = null, run = 0, low = 0, tuck = 0, crouch = 0, hold = 0, time = 0
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), tip = new THREE.Vector3()

  return {
    root, arm,
    get model() { return model },
    show(next: Model | null) {
      if (model === next) return
      if (model) arm.remove(model.root)
      model = next
      if (next) { arm.add(next.root); back.hz = next.hold.kick.hz; back.damp = next.hold.kick.damp; climb.hz = next.hold.kick.hz * 0.85; climb.damp = next.hold.kick.damp }
    },
    /** A shot. Part of it is there at once, so the frame of the click already shows it. */
    kick(yaw: number, aimed: number) {
      if (!model) return
      const k = model.hold.kick, soft = lerp(1, 0.62, aimed)
      back.x += k.back * 0.65 * soft; back.v += k.back * 14 * soft
      climb.x += k.up * 0.45 * soft; climb.v += k.up * 17 * soft
      twist.v += k.roll * 24 * (yaw >= 0 ? 1 : -1) * soft; side.v += yaw * 26 * soft
    },
    /** A blow through the arms, for a magazine that goes home or a bolt that slams. */
    jolt(z: number, up: number, roll = 0) { back.v += z; climb.v += up; twist.v += roll },
    reset() { for (const s of [back, climb, twist, side, swayX, swayY, fall]) s.rest(); run = low = tuck = crouch = 0 },

    /**
     * @param aimed 0..1 @param down 0..1 how far it is put away @param extra what the reload does to the whole gun
     */
    frame(dt: number, aimed: number, down: number, extra: Pose) {
      const cam = ctx.camera, b = body()
      root.position.copy(cam.position); root.quaternion.copy(cam.quaternion)
      uniforms.gunView.value = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / Math.tan(THREE.MathUtils.degToRad(GUN_FOV) / 2)
      const turned = b.turned
      if (!model) { turned.yaw = turned.pitch = 0; return }
      time += dt
      const h = model.hold, free = 1 - aimed, step = Math.max(dt, 1e-4)

      // It lags behind the turn and swings past it a little.
      swayX.step(dt, clamp(turned.yaw / step * 0.011, -0.055, 0.055)); swayY.step(dt, clamp(turned.pitch / step * 0.011, -0.045, 0.045))
      turned.yaw = turned.pitch = 0
      fall.step(dt, b.grounded ? 0 : clamp(b.velocity.y * 0.0065, -0.045, 0.03))
      back.step(dt); climb.step(dt); twist.step(dt); side.step(dt)
      run = ease(run, b.sprinting ? 1 : 0, b.sprinting ? 9 : 20, dt); low = ease(low, down, 16, dt); crouch = ease(crouch, b.crouch, 10, dt)

      // Close to a wall the arms come in and the muzzle goes up.
      cam.getWorldDirection(look); eye.copy(cam.position)
      const wall = ctx.world.ray(eye, look, h.length + 0.45), near = wall ? clamp((h.length + 0.4 - wall.distance) / (h.length * 0.8), 0, 1) : 0
      tuck = ease(tuck, near, 12, dt)

      const stride = b.strideDrawn / 0.78 * Math.PI, pace = Math.min(b.pace, 1.6) * lerp(1, 0.1, aimed)
      const breath = Math.sin(time * 1.7), idle = lerp(1, 0.22, aimed)
      const s = model.sight, a = aimed, r = run * free, p = arm.position
      p.set(
        lerp(h.hip.x, -s.x, a) + (h.run.x - h.hip.x) * r,
        lerp(h.hip.y, -s.y, a) + (h.run.y - h.hip.y) * r,
        lerp(h.hip.z, -h.eye - s.z, a) + (h.run.z - h.hip.z) * r)
      // Coming up to the eye it swings in from below instead of sliding along a line.
      p.y -= Math.sin(a * Math.PI) * 0.012
      p.x += Math.sin(stride) * 0.0085 * pace + swayX.x * 0.34 * lerp(1, 0.16, a) + Math.sin(time * 0.9) * 0.0011 * idle
      p.y += (Math.cos(stride * 2) - 1) * 0.0048 * pace - swayY.x * 0.3 * lerp(1, 0.16, a) + breath * 0.0014 * idle + fall.x * lerp(1, 0.4, a) - crouch * 0.006 * free
      p.z += back.x + tuck * 0.13 * h.length / 0.4 + Math.sin(stride * 2) * 0.003 * pace
      p.y -= low * 0.34; p.z += low * 0.05; p.y -= tuck * 0.035
      p.x += extra.x; p.y += extra.y; p.z += extra.z
      arm.rotation.set(
        lerp(h.hip.rx, 0, a) + (h.run.rx - h.hip.rx) * r + climb.x + swayY.x * lerp(0.9, 0.14, a) - low * 0.75 + tuck * 0.62 + breath * 0.0022 * idle + Math.cos(stride * 2) * 0.006 * pace + fall.x * 1.1 * free + extra.rx,
        lerp(h.hip.ry, 0, a) + (h.run.ry - h.hip.ry) * r + side.x - swayX.x * lerp(1.1, 0.16, a) + Math.sin(stride) * 0.011 * pace + low * 0.25 + extra.ry,
        lerp(h.hip.rz, 0, a) + (h.run.rz - h.hip.rz) * r + twist.x - swayX.x * lerp(1.6, 0.3, a) + Math.sin(stride) * 0.017 * pace + crouch * 0.05 * free + tuck * 0.12 + extra.rz)
      hold = low
    },
    get lowered() { return hold },

    /** Where the muzzle is seen, as a point of the world: the gun has its own field of view, so its own coordinates would miss it. */
    muzzle(out: THREE.Vector3): boolean {
      if (!model || !root.visible) return false
      root.updateMatrixWorld(true)
      model.muzzle.getWorldPosition(tip)
      tip.applyMatrix4(ctx.camera.matrixWorldInverse)
      tip.x *= uniforms.gunView.value; tip.y *= uniforms.gunView.value
      out.copy(tip).applyMatrix4(ctx.camera.matrixWorld)
      return true
    },
  }
}
export { smooth }
