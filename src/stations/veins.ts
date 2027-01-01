// The veins of a glove: a tree of lines that lie on the modelled hand and run together towards the elbow. They are found on
// the shape itself, as the shortest ways over its skin, so they fit whatever hand sculpt.py makes. They shine through the rubber, and go deeper into the arm where the cuff begins.
import * as THREE from 'three'
import type { Geo, V3 } from './build.ts'
import { mix, noise } from './build.ts'

/** root is where on the wrist they all end, seen the side of the hand that is looked at, and from says where one may begin. */
export function traceVeins(
  hand: Geo,
  root: V3,
  seen: V3,
  from: (x: number, y: number, z: number) => boolean,
  many = 13,
): THREE.BufferGeometry {
  const some = hand.p.length / 3,
    at = Array.from({ length: some }, (_, i) => new THREE.Vector3().fromArray(hand.p, i * 3)),
    out = Array.from({ length: some }, (_, i) => new THREE.Vector3().fromArray(hand.n, i * 3)),
    eye = new THREE.Vector3(...seen).normalize()
  const red = Array.from({ length: some }, (_, i) => (hand.c ? hand.c[i * 4 + 3] : 1)),
    near = at.map(() => new Map<number, number>()),
    join = (a: number, b: number) => {
      const l = at[a].distanceTo(at[b])
      near[a].set(b, l)
      near[b].set(a, l)
    }
  // The hand has few points where it is smooth, too few for a vein to bend: one more stands in the middle of every long side.
  const mids = new Map<number, number>(),
    between = (a: number, b: number) => {
      if (at[a].distanceTo(at[b]) < 0.003) return -1
      const key = Math.min(a, b) * some + Math.max(a, b)
      let m = mids.get(key)
      if (m === undefined) {
        mids.set(key, (m = at.length))
        at.push(at[a].clone().lerp(at[b], 0.5))
        out.push(out[a].clone().add(out[b]).normalize())
        red.push((red[a] + red[b]) / 2)
        near.push(new Map())
      }
      return m
    }
  // Only what is rubber: the last of its four numbers is 1 there and 0 on the sleeve.
  const link = (a: number, b: number) => {
    if (red[a] > 0.5 && red[b] > 0.5) join(a, b)
  }
  for (let i = 0; i < hand.i.length; i += 3) {
    const c = [hand.i[i], hand.i[i + 1], hand.i[i + 2]],
      m = c.map((a, j) => between(a, c[(j + 1) % 3]))
    for (let j = 0; j < 3; j++) {
      const next = (j + 1) % 3
      if (m[j] < 0) {
        link(c[j], c[next])
        continue
      }
      link(c[j], m[j])
      link(m[j], c[next])
      link(m[j], c[(j + 2) % 3])
      if (m[next] >= 0) link(m[j], m[next])
    }
  }
  const n = at.length
  const face = out.map(o => o.dot(eye)),
    foot = new THREE.Vector3(...root)
  let end = 0,
    best = Infinity
  for (let i = 0; i < n; i++) {
    const d = at[i].distanceTo(foot)
    if (near[i].size && d < best) {
      best = d
      end = i
    }
  }
  // The shortest way from every point to the root. Ways over the far side and over rough ground count as longer.
  const far = new Float64Array(n).fill(Infinity),
    way = new Int32Array(n).fill(-1),
    edge = new Set([end])
  far[end] = 0
  for (;;) {
    let i = -1
    for (const j of edge) if (i < 0 || far[j] < far[i]) i = j
    if (i < 0) break
    edge.delete(i)
    for (const [j, l] of near[i]) {
      const d = far[i] + l * (1 + 1.1 * noise(j) + 5 * Math.max(0, 0.35 - face[j]))
      if (d < far[j]) {
        far[j] = d
        way[j] = i
        edge.add(j)
      }
    }
  }
  const flow = new Map<number, number>([[end, 1]]),
    ways: number[][] = []
  let longest = 0
  for (let k = 0; k < many; k++) {
    // The next one starts at the point in view that is furthest from all there are.
    let start = -1,
      most = 0
    for (let i = 0; i < n; i++) {
      if (face[i] < 0.3 || far[i] === Infinity || !from(at[i].x, at[i].y, at[i].z)) continue
      let d = Infinity
      for (const j of flow.keys()) d = Math.min(d, at[i].distanceTo(at[j]))
      if (d > most) {
        most = d
        start = i
      }
    }
    if (start < 0 || most < 0.009) break
    const line = [start]
    let i = start
    while (way[i] >= 0 && !flow.has(i)) {
      i = way[i]
      line.push(i)
    }
    for (let j = start; j >= 0; j = way[j]) flow.set(j, (flow.get(j) ?? 0) + 1)
    ways.push(line)
    longest = Math.max(longest, far[start])
  }
  // The mesh makes them jagged: every point goes to the middle of its neighbours a few times, and back onto the skin.
  const lie = new Map<number, THREE.Vector3>(),
    above = new Map<number, number[]>()
  for (const j of flow.keys()) {
    lie.set(j, at[j].clone())
    if (way[j] >= 0) above.set(way[j], [...(above.get(way[j]) ?? []), j])
  }
  const mid = new THREE.Vector3(),
    skin = new THREE.Vector3()
  for (let k = 0; k < 14; k++)
    for (const [j, p] of lie) {
      const ups = above.get(j)
      if (way[j] < 0 || !ups) continue
      let all = 0
      mid.set(0, 0, 0)
      for (const u of ups) {
        const f = flow.get(u)!
        mid.addScaledVector(lie.get(u)!, f)
        all += f
      }
      p.lerp(mid.divideScalar(all).add(lie.get(way[j])!).multiplyScalar(0.5), 0.5)
      let d = Infinity,
        i = j
      for (const e of [j, ...near[j].keys()]) {
        const l = p.distanceToSquared(at[e])
        if (l < d) {
          d = l
          i = e
        }
      }
      p.addScaledVector(out[i], skin.copy(at[i]).sub(p).dot(out[i]))
    }
  const position: number[] = [],
    run: number[] = [],
    side: number[] = [],
    index: number[] = [],
    t = new THREE.Vector3(),
    s = new THREE.Vector3(),
    p = new THREE.Vector3(),
    o = new THREE.Vector3()
  for (const line of ways)
    if (line.length > 1) {
      const curve = new THREE.CatmullRomCurve3(
          line.map(v => lie.get(v)!),
          false,
          'centripetal',
        ),
        steps = line.length * 2
      for (let i = 0; i <= steps; i++) {
        const u = (i / steps) * (line.length - 1),
          a = Math.min(line.length - 2, Math.floor(u)),
          f = u - a
        curve.getPoint(i / steps, p)
        curve.getTangent(Math.min(0.999, Math.max(0.001, i / steps)), t)
        o.copy(out[line[a]])
          .lerp(out[line[a + 1]], f)
          .normalize()
        s.crossVectors(t, o).normalize()
        const wide =
          (0.0052 + 0.0016 * Math.sqrt(mix(Math.min(9, flow.get(line[a])!), Math.min(9, flow.get(line[a + 1])!), f))) *
          Math.min(1, 0.25 + u / 3)
        p.addScaledVector(o, 0.0022)
        for (const e of [-1, 1]) {
          position.push(p.x + s.x * wide * e, p.y + s.y * wide * e, p.z + s.z * wide * e)
          side.push(e)
          run.push(1 - (far[line[a]] * (1 - f) + far[line[a + 1]] * f) / longest)
        }
        if (i) {
          const q = position.length / 3 - 4
          index.push(q, q + 1, q + 2, q + 1, q + 3, q + 2)
        }
      }
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('run', new THREE.Float32BufferAttribute(run, 1))
  g.setAttribute('side', new THREE.Float32BufferAttribute(side, 1))
  g.setIndex(index)
  return g
}

export interface Veins {
  mesh: THREE.Mesh
  /** How far the light has run, 0 at the finger tips and 1 at the wrist, and how strong it is. */ set(
    front: number,
    power: number,
  ): void
  color: THREE.Color
}
/** The light in them. It is added to what is there, so that it looks as if it came through the rubber. */
export function createVeins(shape: THREE.BufferGeometry): Veins {
  const uniforms = { front: { value: 0 }, power: { value: 0 }, glow: { value: new THREE.Color() } }
  // Drawn a little nearer to the eye than it is, so that no fold of the rubber cuts it.
  const mesh = new THREE.Mesh(
    shape,
    new THREE.ShaderMaterial({
      name: 'stations:veins',
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader:
        'attribute float run, side; varying float vRun, vSide; void main() { vRun = run; vSide = side; vec4 p = modelViewMatrix * vec4( position, 1. ); p.xyz *= .978; gl_Position = projectionMatrix * p; }',
      fragmentShader: `uniform float front, power; uniform vec3 glow; varying float vRun, vSide;
      void main() { float behind = front - vRun, on = smoothstep( 0., .1, behind ) * exp( -1.5 * max( behind, 0. ) ) * ( 1. - smoothstep( .74, .92, vRun ) ), q = vSide * vSide, core = exp( -26. * q ), halo = .26 * ( exp( -4. * q ) - .018 );
        gl_FragColor = vec4( ( glow * ( core * 1.35 + halo ) + core * .45 * exp( -22. * behind * behind ) ) * on * power, 1. ); }`,
    }),
  )
  mesh.name = 'stations:veins'
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 2
  return {
    mesh,
    color: uniforms.glow.value,
    set(front, power) {
      uniforms.front.value = front
      uniforms.power.value = power
      mesh.visible = power > 0.004
    },
  }
}
