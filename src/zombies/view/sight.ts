import * as THREE from 'three'
import { long } from '../turns.ts'

export const SEEN = { flesh: 0.35, wide: 78, second: 2.4, keep: 0.05, turn: 0.35, deep: 3 }

const M = new THREE.Matrix4()

export class Sight {
  readonly at = new THREE.Vector3()
  readonly ball: Float32Array
  readonly inView: Uint8Array
  readonly inMirror: Uint8Array
  camera: THREE.Camera | null = null
  private readonly sees = new THREE.Frustum()
  private readonly lit = new THREE.Frustum()
  private light: THREE.Camera | null = null
  private zoom = 1

  constructor(slots: number) {
    this.ball = new Float32Array(slots * 4)
    this.inView = new Uint8Array(slots)
    this.inMirror = new Uint8Array(slots)
  }

  from(camera: THREE.Camera): void {
    this.light = null
    this.camera = camera
    camera.updateWorldMatrix(true, false)
    this.at.setFromMatrixPosition(camera.matrixWorld)
    this.sees.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    this.zoom = 1 / (Math.tan((SEEN.wide * Math.PI) / 360) * camera.projectionMatrix.elements[5])
  }

  distance(s: number): number {
    const b = this.ball,
      e = this.at
    return long(b[s * 4] - e.x, b[s * 4 + 1] - e.y, b[s * 4 + 2] - e.z) * this.zoom
  }

  place(s: number, x: number, y: number, z: number, reach: number): void {
    const b = this.ball,
      r = (b[s * 4 + 3] = Math.sqrt(reach) + SEEN.flesh)
    b[s * 4] = x
    b[s * 4 + 1] = y
    b[s * 4 + 2] = z
    let seen = true,
      shown = y + r > 0
    for (const p of this.sees.planes) {
      const n = p.normal,
        flat = n.x * x + n.z * z + p.constant + r
      if (flat + n.y * y < 0) seen = false
      if (flat - n.y * y < 0) shown = false
    }
    this.inView[s] = seen ? 1 : 0
    this.inMirror[s] = shown ? 1 : 0
  }

  turnLight(light: THREE.Camera): void {
    if (this.light === light) return
    this.light = light
    this.lit.setFromProjectionMatrix(M.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse))
  }

  throws(s: number, light: THREE.Camera): boolean {
    const o = s * 4,
      b = this.ball,
      x = b[o],
      y = b[o + 1],
      z = b[o + 2],
      r = b[o + 3]
    for (const p of this.lit.planes)
      if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant < -r) return false
    const e = light.matrixWorld.elements,
      flat = (light as THREE.OrthographicCamera).isOrthographicCamera
    let dx = -e[8],
      dy = -e[9],
      dz = -e[10],
      off = 1
    if (!flat) {
      dx = x - e[12]
      dy = y - e[13]
      dz = z - e[14]
      off = Math.max(0.1, long(dx, dy, dz))
      dx /= off
      dy /= off
      dz /= off
    }
    const l = dy < -0.05 ? Math.min(60, (r + SEEN.deep) / -dy) : 60,
      wide = flat ? r : r * (1 + l / off),
      X = x + dx * l,
      Y = y + dy * l,
      Z = z + dz * l,
      a = this.at,
      near = SEEN.turn * long(x - a.x, y - a.y, z - a.z),
      end = SEEN.turn * long(X - a.x, Y - a.y, Z - a.z)
    for (const p of this.sees.planes) {
      const n = p.normal
      if (
        n.x * x + n.y * y + n.z * z + p.constant < -r - near &&
        n.x * X + n.y * Y + n.z * Z + p.constant < -wide - end
      )
        return false
    }
    return true
  }
}
