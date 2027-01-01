// What the harpoon gun gives back: a blast of cold air at the muzzle, and a streak of mist along the way of the spear, which is far too
// thin and fast to be seen by itself. Air, not powder: it only covers what is behind it and never shines.
import * as THREE from 'three'

/** How fast what is seen joins the true line, per second. The spear starts at the muzzle, its true line at the eye. */
export const JOIN = 22
/** Seconds the mist hangs in one place, and the blast at the muzzle. */
const HANG = 0.34,
  BLAST = 0.26
const STEPS = 16,
  SIDE = 64
/** The puffs of the blast: metres ahead of the muzzle at once, metres it is thrown on, half its size at once, what it grows by, how thick it is,
 *  and the side it goes to when aimed. The gun hides what is ahead of it then, so the air leaves as two jets, and the target stays clear. */
const PUFFS = [
  [0.03, 0.05, 0.085, 0.08, 0.7, -1],
  [0.13, 0.22, 0.07, 0.11, 0.6, 1],
  [0.28, 0.5, 0.05, 0.13, 0.42, 0],
]
/** A jet: metres from the middle of the muzzle to where it is seen first, its length at once and what it grows by, half its width at once and what it grows by, how thick it is. */
const JET = { from: 0.03, long: 0.13, longer: 0.3, wide: 0.045, wider: 0.085, thick: 0.6 }

/** Water in the air, pale. How bright it is, the room decides: `LEAST` in the dark, where it would not be seen at all, and never more than a little over half,
 *  or it would glare right under a lamp. */
export const TONE = [0.78, 0.87, 0.92],
  LEAST = [0.085, 0.1, 0.108]

/** Three pictures side by side: a puff, the streak, soft across and torn along, and a jet that leaves on the left and spreads. Only the alpha counts, and it never
 *  ends at an edge or a hole: seen alone in front of something dark, that would be a ball of cotton and not air. */
function picture() {
  const px = new Uint8Array(SIDE * 3 * SIDE * 4).fill(255),
    dot = (x: number, y: number) => {
      const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
      return s - Math.floor(s)
    }
  const soft = (x: number, y: number) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = (x - i) ** 2 * (3 - 2 * (x - i)),
      v = (y - j) ** 2 * (3 - 2 * (y - j))
    return (dot(i, j) * (1 - u) + dot(i + 1, j) * u) * (1 - v) + (dot(i, j + 1) * (1 - u) + dot(i + 1, j + 1) * u) * v
  }
  const cloud = (x: number, y: number) =>
    soft(x, y) * 0.55 + soft(x * 2.1 + 9, y * 2.1) * 0.3 + soft(x * 4.3, y * 4.3 + 5) * 0.15
  for (let j = 0; j < SIDE; j++)
    for (let i = 0; i < SIDE; i++) {
      const x = ((i + 0.5) / SIDE) * 2 - 1,
        y = ((j + 0.5) / SIDE) * 2 - 1,
        r = Math.min(1, Math.hypot(x, y) + (cloud(x * 2 + 60, y * 2 + 60) - 0.5) * 0.5)
      const puff =
        Math.exp(-r * r * 3.4) *
        (1 - r * r) *
        (0.45 + 1.1 * cloud(x * 2.6 + 7, y * 2.6 + 3)) *
        Math.max(0, 1 - Math.max(Math.abs(x), Math.abs(y)) ** 6)
      const across = Math.max(0, 1 - Math.abs(x + (cloud(3, y * 5 + 20) - 0.5) * 0.5) * 1.35),
        streak = across ** 1.6 * (0.55 + 0.9 * cloud(x * 1.5 + 30, y * 9 + 40)) * (Math.abs(x) > 0.96 ? 0 : 1)
      const u = (x + 1) / 2,
        off = y + (cloud(u * 4 + 80, 7) - 0.5) * 0.5 * u,
        jet =
          Math.exp(-((off / (0.16 + 0.5 * u ** 0.8)) ** 2) * 1.9) *
          (1 - y * y) *
          Math.min(1, u * 9) *
          (1 - u) ** 1.2 *
          (0.4 + 1.2 * cloud(u * 4 + 50, y * 4.5 + 50))
      for (const [k, a] of [puff, streak, jet].entries())
        px[(j * SIDE * 3 + k * SIDE + i) * 4 + 3] = 255 * Math.min(1, a)
    }
  const t = new THREE.DataTexture(px, SIDE * 3, SIDE)
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

/** Paint for anything that hangs in the air. It takes the light of the room like the guns do, from above whichever way it is turned. */
export function mist(map: THREE.Texture) {
  const paint = new THREE.MeshStandardMaterial({
    map,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0,
    emissive: new THREE.Color().fromArray(LEAST),
  })
  paint.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'outgoingLight /= 1.0 + 1.7 * outgoingLight;\n#include <opaque_fragment>',
    )
  }
  return paint
}

export function createBreath() {
  const count = (STEPS + 1) * 2 + PUFFS.length * 4,
    place = new Float32Array(count * 3),
    tint = new Float32Array(count * 4),
    uv = new Float32Array(count * 2),
    index: number[] = []
  for (let i = 0; i <= STEPS; i++) {
    uv.set([1 / 3, i / STEPS, 2 / 3, i / STEPS], i * 4)
    if (i < STEPS) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3)
  }
  for (let p = 0, v = (STEPS + 1) * 2; p < PUFFS.length; p++, v += 4) {
    index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3)
  }
  const above = new Float32Array(count * 3)
  for (let v = 0; v < count; v++) {
    tint.set(TONE, v * 4)
    above[v * 3 + 1] = 1
  }
  const shape = new THREE.BufferGeometry(),
    at = new THREE.BufferAttribute(place, 3).setUsage(THREE.DynamicDrawUsage),
    dye = new THREE.BufferAttribute(tint, 4).setUsage(THREE.DynamicDrawUsage),
    cut = new THREE.BufferAttribute(uv, 2)
  /** A puff out of the first picture, or a jet out of the third. */
  const show = (k: number, jet: boolean) => {
    const v = (STEPS + 1) * 2 + k * 4,
      a = jet ? 2 / 3 : 0,
      b = a + 1 / 3
    for (let i = 0; i < 4; i++) cut.setXY(v + i, i % 2 ? b : a, i < 2 ? 0 : 1)
  }
  for (let k = 0; k < PUFFS.length; k++) show(k, false)
  shape.setAttribute('position', at)
  shape.setAttribute('color', dye)
  shape.setAttribute('uv', cut)
  shape.setAttribute('normal', new THREE.BufferAttribute(above, 3))
  shape.setIndex(index)
  // Always drawn, all of it in one point between shots: the first shot must not wait for a shader. Every piece shows its front to the eye.
  const mesh = new THREE.Mesh(shape, mist(picture()))
  mesh.name = 'breath'
  mesh.frustumCulled = false
  mesh.renderOrder = 6

  const from = new THREE.Vector3(),
    way = new THREE.Vector3(),
    aside = new THREE.Vector3(),
    p = new THREE.Vector3(),
    next = new THREE.Vector3(),
    see = new THREE.Vector3(),
    right = new THREE.Vector3(),
    up = new THREE.Vector3()
  let live = false,
    fired = 0,
    drop = 0,
    apart = false,
    turn = 0
  /** Where the spear was seen `age` seconds after the shot. Once it sticks it is seen on its true line, so the streak has to end there. */
  const path = (out: THREE.Vector3, age: number, end: number, stuck: boolean) => {
    out.copy(from).addScaledVector(way, age)
    out.y -= (drop * age * age) / 2
    return out.addScaledVector(
      aside,
      Math.exp(-JOIN * age) - (stuck && end > 0 ? (Math.exp(-JOIN * end) * age) / end : 0),
    )
  }
  const put = (v: number, x: THREE.Vector3, a: number, b: number, alpha: number) => {
    place[v * 3] = x.x + right.x * a + up.x * b
    place[v * 3 + 1] = x.y + right.y * a + up.y * b
    place[v * 3 + 2] = x.z + right.z * a + up.z * b
    tint[v * 4 + 3] = alpha
  }
  function still() {
    live = false
    place.fill(0)
    at.needsUpdate = true
  }

  return {
    mesh,
    /** @param now simulation time of the shot @param v the speed of the spear @param off from the eye to the muzzle @param aimed 0..1 */
    fire(now: number, eye: THREE.Vector3, v: THREE.Vector3, off: THREE.Vector3, fall: number, aimed: number) {
      live = true
      fired = now
      from.copy(eye)
      way.copy(v)
      aside.copy(off)
      drop = fall
      turn += 2.4
      if (aimed > 0.5 !== apart) {
        apart = !apart
        show(0, apart)
        show(1, apart)
        cut.needsUpdate = true
      }
    },
    clear: still,
    /** @param now simulation time of this picture @param eye the camera @param end seconds the spear has flown, or flew before it stuck */
    frame(now: number, eye: THREE.Vector3, end: number, stuck: boolean) {
      if (!live) return
      const t = Math.max(0, now - fired)
      if (t > Math.max(BLAST, end + HANG)) {
        still()
        return
      }
      // The rod itself covers the last bit.
      const tail = Math.max(0, end - 0.3 / way.length())
      up.set(0, 0, 0)
      for (let i = 0; i <= STEPS; i++) {
        const age = (tail * i) / STEPS,
          old = Math.min(1, Math.max(0, (t - age) / HANG))
        path(p, age, end, stuck)
        path(next, age + 0.002, end, stuck)
        right.subVectors(next, p).cross(see.subVectors(p, eye)).normalize()
        const wide = tail > 0 ? 0.009 + 0.034 * Math.sqrt(old) : 0,
          alpha = 0.75 * (1 - old) ** 1.5
        put(i * 2, p, wide, 0, alpha)
        put(i * 2 + 1, p, -wide, 0, alpha)
      }
      const gone = Math.min(1, t / BLAST),
        thrown = 1 - Math.exp(-t * 15),
        speed = way.length()
      for (let k = 0, v = (STEPS + 1) * 2; k < PUFFS.length; k++, v += 4) {
        const f = PUFFS[k],
          fade = (1 - gone) ** 1.6
        right.set(-way.z, 0, way.x)
        if (right.lengthSq() < 1e-6) right.set(1, 0, 0)
        right.normalize()
        p.copy(from).add(aside)
        if (apart && f[5]) {
          const long = JET.long + JET.longer * thrown,
            wide = (JET.wide + JET.wider * thrown) * f[5],
            alpha = JET.thick * fade
          right.multiplyScalar(f[5])
          p.addScaledVector(right, JET.from)
          right.y += 0.12
          right.normalize()
          up.crossVectors(right, see.subVectors(p, eye)).normalize().multiplyScalar(f[5])
          put(v, p, 0, -wide, alpha)
          put(v + 1, p, long, -wide, alpha)
          put(v + 2, p, 0, wide, alpha)
          put(v + 3, p, long, wide, alpha)
          continue
        }
        const wide = f[2] + f[3] * thrown,
          alpha = f[4] * fade,
          c = Math.cos(turn + k * 1.9) * wide,
          s = Math.sin(turn + k * 1.9) * wide
        p.addScaledVector(way, (f[0] + f[1] * thrown) / speed)
        see.subVectors(p, eye).normalize()
        right.addScaledVector(see, -right.dot(see)).normalize()
        up.crossVectors(right, see)
        put(v, p, -c + s, -s - c, alpha)
        put(v + 1, p, c + s, s - c, alpha)
        put(v + 2, p, -c - s, -s + c, alpha)
        put(v + 3, p, c - s, s + c, alpha)
      }
      at.needsUpdate = true
      dye.needsUpdate = true
    },
  }
}
