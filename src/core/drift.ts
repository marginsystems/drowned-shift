// Behind the menu: the eye floats just over the water in front of a boarded window, and the swell moves it.
import * as THREE from 'three'
import type { Ctx } from '../contract.ts'

export function createDrift({ world, camera }: Ctx) {
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const turn = new THREE.Euler(0, 0, 0, 'YXZ'),
    at = new THREE.Vector3(),
    into = new THREE.Vector3(),
    along = new THREE.Vector3()
  let yaw = 0,
    t = 0,
    ready = false
  /** The boarded window nearest to where a run begins. */
  function find() {
    const { start, windows } = world,
      far = (w: (typeof windows)[number]) => (w.zone === start.zone ? 0 : 1e3) + w.position.distanceTo(start.position)
    const w = windows.filter(w => !w.open).sort((a, b) => far(a) - far(b))[0]
    if (!w) return false
    into.set(-Math.sin(w.yaw), 0, -Math.cos(w.yaw))
    along.set(into.z, 0, -into.x) // to the right for the eye that looks at the wall
    at.copy(w.position)
    yaw = w.yaw + Math.PI
    return true
  }
  /** Call it after the parts have had their frame: the player's part puts the camera on its own place. */
  return (dt: number) => {
    if (!ready && !(ready = find())) return
    if (!still) t += dt
    // The words stand on the left, so the window is to the right of the middle.
    const side = 1.65 + Math.sin(t * 0.13) * 0.4,
      back = 3.3 + Math.sin(t * 0.09 + 1) * 0.3
    camera.position.copy(at).addScaledVector(into, back).addScaledVector(along, -side)
    camera.position.y += 1.02 + Math.sin(t * 0.6) * 0.025 + Math.sin(t * 0.37) * 0.02
    turn.set(
      -0.17 + Math.sin(t * 0.43) * 0.006,
      yaw + 0.1 + Math.sin(t * 0.11 + 2) * 0.05,
      Math.sin(t * 0.5 + 1) * 0.008,
    )
    camera.quaternion.setFromEuler(turn)
  }
}
