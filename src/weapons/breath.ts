// What the harpoon gun gives back: a blast of cold air at the muzzle, and a streak of mist along the way of the spear, which is far too
// thin and fast to be seen by itself. Air, not powder: it only covers what is behind it and never shines.
import * as THREE from 'three'

/** How fast what is seen joins the true line, per second. The spear starts at the muzzle, its true line at the eye. */
export const JOIN = 22
/** Seconds the mist hangs in one place, and the blast at the muzzle. */
const HANG = 0.34, BLAST = 0.26
const STEPS = 16, SIDE = 64
/** The puffs of the blast: metres ahead of the muzzle at once, metres it is thrown on, half its size at once, what it grows by, how thick it is.
 *  The last one is the side it goes to when aimed: the gun hides what is ahead of it then, so the air goes left and right, and the target stays clear. */
const PUFFS = [[0.03, 0.05, 0.075, 0.07, 0.62, -1], [0.13, 0.22, 0.06, 0.1, 0.5, 1], [0.28, 0.5, 0.045, 0.12, 0.36, 0]]
const TONE = [0.4, 0.47, 0.5]

/** Left a ragged puff, right the streak, soft across and torn along. Only the alpha counts. */
function picture() {
  const px = new Uint8Array(SIDE * 2 * SIDE * 4).fill(255), dot = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
  const soft = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = (x - i) ** 2 * (3 - 2 * (x - i)), v = (y - j) ** 2 * (3 - 2 * (y - j)); return (dot(i, j) * (1 - u) + dot(i + 1, j) * u) * (1 - v) + (dot(i, j + 1) * (1 - u) + dot(i + 1, j + 1) * u) * v }
  const cloud = (x: number, y: number) => soft(x, y) * 0.55 + soft(x * 2.1 + 9, y * 2.1) * 0.3 + soft(x * 4.3, y * 4.3 + 5) * 0.15
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
    const x = (i + 0.5) / SIDE * 2 - 1, y = (j + 0.5) / SIDE * 2 - 1, r = Math.hypot(x, y)
    const puff = Math.max(0, 1 - r) ** 0.8 * Math.max(0, cloud(x * 3 + 7, y * 3 + 3) * 2.3 - 0.35 - r * 0.45)
    const across = Math.max(0, 1 - Math.abs(x + (cloud(3, y * 5 + 20) - 0.5) * 0.5) * 1.35), streak = across ** 1.6 * (0.55 + 0.9 * cloud(x * 1.5 + 30, y * 9 + 40)) * (Math.abs(x) > 0.96 ? 0 : 1)
    px[(j * SIDE * 2 + i) * 4 + 3] = 255 * Math.min(1, puff); px[(j * SIDE * 2 + SIDE + i) * 4 + 3] = 255 * Math.min(1, streak)
  }
  const t = new THREE.DataTexture(px, SIDE * 2, SIDE); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true
  return t
}

export function createBreath() {
  const count = (STEPS + 1) * 2 + PUFFS.length * 4, place = new Float32Array(count * 3), tint = new Float32Array(count * 4), uv = new Float32Array(count * 2), index: number[] = []
  for (let i = 0; i <= STEPS; i++) { uv.set([0.5, i / STEPS, 1, i / STEPS], i * 4); if (i < STEPS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3) }
  for (let p = 0, v = (STEPS + 1) * 2; p < PUFFS.length; p++, v += 4) { uv.set([0, 0, 0.5, 0, 0, 1, 0.5, 1], v * 2); index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3) }
  for (let v = 0; v < count; v++) tint.set(TONE, v * 4)
  const shape = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(place, 3).setUsage(THREE.DynamicDrawUsage), dye = new THREE.BufferAttribute(tint, 4).setUsage(THREE.DynamicDrawUsage)
  shape.setAttribute('position', at); shape.setAttribute('color', dye); shape.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); shape.setIndex(index)
  // Always drawn, all of it in one point between shots: the first shot must not wait for a shader.
  const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ map: picture(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }))
  mesh.name = 'breath'; mesh.frustumCulled = false; mesh.renderOrder = 6

  const from = new THREE.Vector3(), way = new THREE.Vector3(), aside = new THREE.Vector3(), p = new THREE.Vector3(), next = new THREE.Vector3(), see = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3()
  let live = false, fired = 0, drop = 0, apart = 0, turn = 0
  /** Where the spear was seen `age` seconds after the shot. Once it sticks it is seen on its true line, so the streak has to end there. */
  const path = (out: THREE.Vector3, age: number, end: number, stuck: boolean) => {
    out.copy(from).addScaledVector(way, age); out.y -= drop * age * age / 2
    return out.addScaledVector(aside, Math.exp(-JOIN * age) - (stuck && end > 0 ? Math.exp(-JOIN * end) * age / end : 0))
  }
  const put = (v: number, x: THREE.Vector3, a: number, b: number, alpha: number) => {
    place[v * 3] = x.x + right.x * a + up.x * b; place[v * 3 + 1] = x.y + right.y * a + up.y * b; place[v * 3 + 2] = x.z + right.z * a + up.z * b; tint[v * 4 + 3] = alpha
  }
  function still() { live = false; place.fill(0); at.needsUpdate = true }

  return {
    mesh,
    /** @param now simulation time of the shot @param v the speed of the spear @param off from the eye to the muzzle @param aimed 0..1 */
    fire(now: number, eye: THREE.Vector3, v: THREE.Vector3, off: THREE.Vector3, fall: number, aimed: number) {
      live = true; fired = now; from.copy(eye); way.copy(v); aside.copy(off); drop = fall; apart = aimed; turn += 2.4
    },
    clear: still,
    /** @param now simulation time of this picture @param eye the camera @param end seconds the spear has flown, or flew before it stuck */
    frame(now: number, eye: THREE.Vector3, end: number, stuck: boolean) {
      if (!live) return
      const t = Math.max(0, now - fired)
      if (t > Math.max(BLAST, end + HANG)) { still(); return }
      // The rod itself covers the last bit.
      const tail = Math.max(0, end - 0.3 / way.length())
      up.set(0, 0, 0)
      for (let i = 0; i <= STEPS; i++) {
        const age = tail * i / STEPS, old = Math.min(1, Math.max(0, (t - age) / HANG))
        path(p, age, end, stuck); path(next, age + 0.002, end, stuck)
        right.subVectors(next, p).cross(see.subVectors(p, eye)).normalize()
        const wide = tail > 0 ? 0.009 + 0.034 * Math.sqrt(old) : 0, alpha = 0.75 * (1 - old) ** 1.5
        put(i * 2, p, -wide, 0, alpha); put(i * 2 + 1, p, wide, 0, alpha)
      }
      const gone = Math.min(1, t / BLAST), thrown = 1 - Math.exp(-t * 15), speed = way.length()
      for (let k = 0, v = (STEPS + 1) * 2; k < PUFFS.length; k++, v += 4) {
        const f = PUFFS[k], wide = f[2] + f[3] * thrown, alpha = f[4] * (1 - gone) ** 1.6 * (1 - 0.2 * apart), c = Math.cos(turn + k * 1.9) * wide, s = Math.sin(turn + k * 1.9) * wide
        right.set(-way.z, 0, way.x); if (right.lengthSq() < 1e-6) right.set(1, 0, 0); right.normalize()
        p.copy(from).add(aside).addScaledVector(way, (f[0] + f[1] * thrown * (1 - 0.8 * apart)) / speed).addScaledVector(right, f[5] * apart * (0.13 + 0.17 * thrown)); see.subVectors(p, eye).normalize()
        right.addScaledVector(see, -right.dot(see)).normalize(); up.crossVectors(right, see)
        put(v, p, -c + s, -s - c, alpha); put(v + 1, p, c + s, s - c, alpha); put(v + 2, p, -c - s, -s + c, alpha); put(v + 3, p, c - s, s + c, alpha)
      }
      at.needsUpdate = true; dye.needsUpdate = true
    },
  }
}
