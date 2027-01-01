// The light of a shot that spills over the gun into the eye. The flash itself belongs to fx and stands in the room, behind the gun,
// so a shooter who looks down the barrel would not see it. This one lies over the gun and is gone after three frames. A muzzle that is wider than
// the flame is the exception: over the bell of the Foghorn it would burn on the back of the horn, so there it stays behind the gun.
import * as THREE from 'three'

const SIDE = 64,
  GONE = 42 // pixels; per second
/** Round and soft, with a small hot middle and a few uneven rays. */
function picture() {
  const px = new Uint8Array(SIDE * SIDE * 4)
  for (let i = 0; i < SIDE * SIDE; i++) {
    const x = (((i % SIDE) + 0.5) / SIDE) * 2 - 1,
      y = ((Math.floor(i / SIDE) + 0.5) / SIDE) * 2 - 1,
      r = Math.hypot(x, y),
      turn = Math.atan2(y, x)
    const rays = 0.5 + 0.28 * Math.cos(turn * 5 + 0.7) + 0.22 * Math.cos(turn * 3 - 1.1),
      edge = Math.max(0, 1 - r)
    const v =
      255 *
      Math.min(
        1,
        Math.exp(-r * r * 60) + edge ** 3 * 0.3 + edge ** 2 * Math.max(0, rays) ** 2 * 0.6 * Math.min(1, r * 6),
      )
    px[i * 4] = v
    px[i * 4 + 1] = v * (0.62 + 0.3 * edge)
    px[i * 4 + 2] = v * (0.26 + 0.5 * edge * edge)
    px[i * 4 + 3] = 255
  }
  const t = new THREE.DataTexture(px, SIDE, SIDE)
  t.colorSpace = THREE.SRGBColorSpace
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

/** @param depth GLSL for the z of what is drawn with the gun, which has the front slice of the depth to itself. Without it the gun would always hide this. */
export function createGlare(depth = 'gl_Position.z') {
  const paint = new THREE.MeshBasicMaterial({
    map: picture(),
    color: 0,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    fog: false,
  })
  paint.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>\n  gl_Position.z = ${depth};`,
    )
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), paint)
  // Always drawn, black and tiny between shots: the first shot must not wait for a shader.
  mesh.name = 'glare'
  mesh.frustumCulled = false
  mesh.renderOrder = 22
  mesh.scale.setScalar(1e-4)
  let left = 0,
    wide = 0,
    strong = 0,
    fresh = false
  return {
    mesh,
    /** @param size metres across @param aimed 0..1: at the hip the real flash is in sight, so after the frame of the click this one only helps @param behind the gun hides what is behind it */
    fire(size: number, aimed: number, behind = false) {
      paint.depthTest = behind
      if (size > 0) {
        left = 1
        fresh = true
        wide = size
        strong = 0.3 + 0.7 * aimed
        mesh.rotation.z += 2.4
      }
    },
    clear() {
      left = 0
      fresh = false
    },
    /** @param at the muzzle as the eye sees it, in the space of the camera @param grown how much larger than life the gun is drawn. The frame of the shot shows all of it, then it goes. */
    frame(dt: number, at: THREE.Vector3, grown: number) {
      const now = fresh ? 1 : strong
      mesh.position.copy(at)
      mesh.scale.setScalar(left > 0 ? wide * grown * (fresh ? 1.7 - strong * 0.6 : 1.25 - left * 0.25) : 1e-4)
      paint.color.setScalar(left * now * 6)
      fresh = false
      left *= Math.exp(-dt * GONE)
      if (left < 0.03) left = 0
    },
  }
}
