// What the eye keeps of a blade that has just gone by: it crosses the picture in five frames, and without this one sees it here and there and never on its way.
// A thin sheet between where it is and where it was, by the same curve that the hits come from, so it stands still with the blade when a hit stops the world.
import * as THREE from 'three'

/** Seconds of the way that are seen. Steps of it, and places along the blade (metres from the hand) with how much of it is there. */
const LONG = 0.04,
  STEPS = 12,
  ALONG: readonly (readonly [far: number, much: number])[] = [
    [0.13, 0],
    [0.3, 0.5],
    [0.47, 1],
    [0.56, 0],
  ]
/** Steel in the light of the room, and how much of it lies over the picture. Not bright: in a dark hall it would count as a flash. */
const COLOR = new THREE.Color(0.17, 0.165, 0.15),
  MOST = 0.23

export interface Smear {
  readonly mesh: THREE.Mesh
  /** @param way what puts the nine numbers of strokes.ts for a moment into `out` @param t now @param now the nine numbers of now @param facing its turn now @param much 0..1 @param wide see Rig.wide */
  draw(
    way: (t: number, out: Float64Array) => void,
    t: number,
    now: ArrayLike<number>,
    facing: THREE.Quaternion,
    much: number,
    wide: number,
  ): void
  clear(): void
}
/** @param depth GLSL for the z of what is in the hand, see onScreen in rig.ts. The mesh belongs into the root of the blade. */
export function createSmear(depth: string, length = 0.56): Smear {
  const across = ALONG.length,
    spots = new Float32Array((STEPS + 1) * across * 3),
    parts = new Float32Array((STEPS + 1) * across),
    index: number[] = []
  for (let i = 0; i <= STEPS; i++)
    for (let k = 0; k < across; k++) {
      parts[i * across + k] = ALONG[k]![1] * (1 - i / STEPS) ** 1.5
      if (i < STEPS && k < across - 1) {
        const a = i * across + k,
          b = a + across
        index.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
  const shape = new THREE.BufferGeometry(),
    place = new THREE.BufferAttribute(spots, 3).setUsage(THREE.DynamicDrawUsage)
  shape.setAttribute('position', place)
  shape.setAttribute('part', new THREE.BufferAttribute(parts, 1))
  shape.setIndex(index)
  const uniforms = { much: { value: 0 }, wide: { value: 1 }, color: { value: COLOR } }
  const paint = new THREE.ShaderMaterial({
    name: 'smear',
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `attribute float part; varying float vPart; uniform float wide;\nvoid main() { vPart = part; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.xy *= wide; gl_Position.z = ${depth}; }`,
    fragmentShader:
      'varying float vPart; uniform float much; uniform vec3 color;\nvoid main() { gl_FragColor = vec4(color, vPart * much); }',
  })
  // Always drawn, and empty between two blows: the first one must not wait for a shader.
  const mesh = new THREE.Mesh(shape, paint)
  mesh.name = 'smear'
  mesh.frustumCulled = false
  mesh.renderOrder = 21
  mesh.castShadow = mesh.receiveShadow = false
  const was = new Float64Array(9),
    p = new THREE.Vector3(),
    d = new THREE.Vector3(),
    back = new THREE.Quaternion()
  return {
    mesh,
    draw(way, t, now, facing, much, wide) {
      uniforms.much.value = much * MOST
      uniforms.wide.value = wide
      if (much <= 0) return
      back.copy(facing).conjugate()
      for (let i = 0; i <= STEPS; i++) {
        way(Math.max(0, t - (LONG * i) / STEPS), was)
        d.set(was[3]!, was[4]!, was[5]!).normalize()
        for (let k = 0; k < across; k++) {
          p.set(was[0]! - now[0]!, was[1]! - now[1]!, was[2]! - now[2]!)
            .addScaledVector(d, (ALONG[k]![0] * length) / 0.56)
            .applyQuaternion(back)
          place.setXYZ(i * across + k, p.x, p.y, p.z)
        }
      }
      place.needsUpdate = true
    },
    clear() {
      uniforms.much.value = 0
    },
  }
}
