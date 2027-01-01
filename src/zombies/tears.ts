// Cut the visible layers at the shot and fill each opening with torn edges,
// tissue and a recessed floor. All bodies share a draw.
import * as THREE from 'three'
import type { Skin } from './skin.ts'
import { WOUNDS } from './tuning.ts'
import { EACH, type Wounds } from './wounds.ts'

const N = 24,
  RINGS = 6,
  VERTICES = N * RINGS + 1,
  INDICES = N * (6 * (RINGS - 1) + 3)
const normal = new THREE.Vector3(),
  u = new THREE.Vector3(),
  v = new THREE.Vector3(),
  across = new THREE.Vector3()
const points = new Float32Array((N + 1) * 3),
  heights = new Float32Array(N + 1),
  axis = new Float32Array(3)
const center = new THREE.Vector3(),
  p = new THREE.Vector3(),
  q = new THREE.Vector3(),
  cross = new THREE.Vector3()
const accepted = new Float32Array(WOUNDS * 4)

// Fit once per hit and mesh. Only the barycentric anchors are needed again
// when the zombie bends or is thrown back.
class Rim {
  indices = new Uint32Array(points.length)
  weights = new Float32Array(points.length)
  axes = new Float32Array(8)
  source?: Wounds
  skin?: Skin
  revision = 0
  radius = 0
  depth = 0
  phase = 0
  valid = false
  fit(w: Wounds, k: number, skin: Skin, wear: Float32Array) {
    this.source = w
    this.skin = skin
    this.revision = w.revision[k]
    this.valid = false
    const d = w.seen,
      o = k * EACH * 4,
      width = Math.min(0.054, d[o + 3] * 1.65 + 0.003)
    normal.fromArray(w.surface, k * 4)
    this.project(skin, wear, d, o, width)
    if (this.valid) return
    // A fold or a raised rib can turn the local triangle almost edge on.
    // Try a more frontal projection and then tighten the edge around the
    // same hit. Never move the centre sideways in search of intact tissue.
    normal.addScaledVector(p.fromArray(d, o + 4), -1.5).normalize()
    this.project(skin, wear, d, o, width * 0.88)
    if (!this.valid) this.project(skin, wear, d, o, width * 0.58)
  }

  private project(skin: Skin, wear: Float32Array, d: Float32Array, o: number, width: number) {
    const c = d[o + 12],
      s = d[o + 13],
      length = width * Math.min(1.47, d[o + 14])
    this.radius = width
    this.depth = Math.min(0.068, width * 1.32)
    this.phase = c * 24 + s * 13
    normal.toArray(axis)
    across.set(0, 1, 0)
    if (Math.abs(normal.y) > 0.9) across.set(1, 0, 0)
    across.cross(normal).normalize()
    u.crossVectors(normal, across).multiplyScalar(s).addScaledVector(across, c)
    v.crossVectors(normal, u)
    p.copy(u)
      .multiplyScalar(1 / length)
      .toArray(this.axes)
    p.copy(v)
      .multiplyScalar(1 / width)
      .toArray(this.axes, 4)
    center.fromArray(d, o).toArray(points)
    for (let i = 0; i < N; i++) {
      // Same irregular aperture as openTear() in wounds.ts.
      const a = (i * 2 * Math.PI) / N,
        r = 1 + 0.11 * Math.sin(3 * a) + 0.07 * Math.cos(5 * a)
      p.copy(center)
        .addScaledVector(u, length * r * Math.cos(a))
        .addScaledVector(v, width * r * Math.sin(a))
        .toArray(points, 3 + i * 3)
    }
    skin.pin(points, axis, length * 1.2 + 0.05, wear, this.indices, this.weights, heights)
    // Do not open a silhouette or bridge a missing section of the coat.
    for (let i = 0; i <= N; i++) if (!Number.isFinite(heights[i])) return
    this.valid = true
  }

  pose(d: Float32Array, row: number) {
    this.skin!.follow(d, row, this.indices, this.weights, points)
    center.fromArray(points)
    normal.set(0, 0, 0)
    p.fromArray(points, N * 3).sub(center)
    for (let i = 1; i <= N; i++) {
      q.fromArray(points, i * 3).sub(center)
      if (q.lengthSq() > 0.03) return false
      normal.add(cross.crossVectors(p, q))
      p.copy(q)
    }
    if (normal.lengthSq() < 1e-9) return false
    normal.normalize()
    return true
  }
}

function stitch(count: number) {
  const index = new Uint32Array(count * INDICES)
  let k = 0
  for (let n = 0; n < count; n++) {
    const start = n * VERTICES
    for (let j = 0; j < RINGS; j++)
      for (let i = 0; i < N; i++) {
        const a = start + j * N + i,
          b = start + j * N + ((i + 1) % N)
        index[k++] = a
        index[k++] = b
        if (j === RINGS - 1) {
          index[k++] = start + VERTICES - 1
          continue
        }
        index[k++] = a + N
        index[k++] = a + N
        index[k++] = b
        index[k++] = b + N
      }
  }
  return new THREE.BufferAttribute(index, 1)
}

// An unbroken highlight rolls over the torn rim. The grain is carried in
// local coordinates so it can't swim when the skin stretches or the slot moves.
const slope = [0.66, 0.1, -0.72, -1.4, -1.04, -0.63, 0]
function tissue() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55 })
  m.onBeforeCompile = s => {
    s.vertexShader =
      'attribute vec3 fibre; varying vec3 vFibre;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFibre = fibre;')
    s.fragmentShader =
      /* glsl */ `
      varying vec3 vFibre;
      float tissueNoise(vec2 p) {
        vec2 f = fract(p), g = floor(p); f *= f * (3.0 - 2.0 * f);
        vec4 h = fract(dot(g, vec2(0.1031,0.11369)) + vec4(0.0,0.1031,0.11369,0.21679));
        h *= h + 33.33; h = fract(h * (h + h));
        return mix(mix(h.x,h.y,f.x), mix(h.z,h.w,f.x), f.y);
      }
    ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          /* glsl */ `
      #include <color_fragment>
      float pulp = tissueNoise(vFibre.xy * 13.0 + vFibre.z * 4.0);
      float strand = tissueNoise(vFibre.xy * vec2(45.0, 17.0) + pulp * 1.6);
      float fine = 1.0 - smoothstep(0.01, 0.048, length(fwidth(vFibre.xy)));
      diffuseColor.rgb *= mix(0.84, 0.47 + 0.50 * pulp + 0.39 * strand, fine);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          /* glsl */ `
      #include <roughnessmap_fragment>
      roughnessFactor += 0.18 * (strand - 0.5) * fine + 0.12 * vFibre.z;
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          /* glsl */ `
      // Restrict mirror-bright spots on exposed strands and occlude the
      // narrow floor, which the room probes cannot resolve.
      outgoingLight *= (1.0 - 0.94 * smoothstep(0.12, 0.91, vFibre.z)) /
                       (1.0 + 1.8 * max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)));
      #include <opaque_fragment>
    `,
        )
  }
  m.customProgramCacheKey = () => 'drowned-tissue'
  return m
}

export class Tears {
  private rims: Rim[]
  private positions: THREE.BufferAttribute
  private colors: THREE.BufferAttribute
  private normals: THREE.BufferAttribute
  private fibre: THREE.BufferAttribute
  private phase = 0
  private count = 0
  private cold = true
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>

  constructor(slots: number) {
    const count = slots * WOUNDS,
      g = new THREE.BufferGeometry()
    this.rims = Array.from({ length: count }, () => new Rim())
    this.positions = new THREE.BufferAttribute(new Float32Array(count * VERTICES * 3), 3).setUsage(
      THREE.DynamicDrawUsage,
    )
    this.colors = new THREE.BufferAttribute(new Float32Array(count * VERTICES * 3), 3).setUsage(THREE.DynamicDrawUsage)
    g.setIndex(stitch(count))
    g.setAttribute('position', this.positions)
    g.setAttribute('color', this.colors)
    g.setDrawRange(0, 0)
    this.normals = new THREE.BufferAttribute(new Float32Array(count * VERTICES * 3), 3).setUsage(THREE.DynamicDrawUsage)
    this.fibre = new THREE.BufferAttribute(new Float32Array(count * VERTICES * 3), 3).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('normal', this.normals)
    g.setAttribute('fibre', this.fibre)
    this.mesh = new THREE.Mesh(g, tissue())
    this.mesh.name = 'drowned-torn'
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.onAfterRender = () => {
      this.cold = false
    }
  }

  warm() {
    this.cold = true
  }
  begin() {
    this.count = 0
  }

  apply(
    slot: number,
    skin: Skin,
    d: Float32Array,
    row: number,
    hurt: number,
    cuts: number,
    w: Wounds,
    wear: Float32Array,
    stiff: number,
  ) {
    skin.moved()
    let used = 0
    for (let j = 0; j < w.count; j++) {
      const k = (w.newest + WOUNDS - j) % WOUNDS,
        piece = w.surface[k * 4 + 3] - 1
      if (piece < 0) continue
      const rim = this.rims[slot * WOUNDS + k],
        at = hurt + k * EACH * 4
      if (rim.source !== w || rim.revision !== w.revision[k] || rim.skin !== skin) rim.fit(w, k, skin, wear)
      if (!rim.valid) continue
      // Repeated shots widen a split. Keep its stains without drawing
      // two competing floors in the same opening.
      let covered = false
      for (let n = 0; n < used; n += 4) {
        const x = d[at] - accepted[n],
          y = d[at + 1] - accepted[n + 1],
          z = d[at + 2] - accepted[n + 2],
          r = accepted[n + 3] + rim.radius
        if (x * x + y * y + z * z < r * r) {
          covered = true
          break
        }
      }
      if (covered || !rim.pose(d, row)) continue
      accepted[used++] = d[at]
      accepted[used++] = d[at + 1]
      accepted[used++] = d[at + 2]
      accepted[used++] = rim.radius
      d.set(rim.axes, cuts + k * 8)
      d[at + 15] += 2
      this.draw(rim, piece === stiff, piece !== 0, d[at + 7] % 1)
    }
  }

  private vertex(i: number, radial: number, depth: number, r: number, g: number, b: number) {
    p.copy(center).addScaledVector(q, radial).addScaledVector(normal, -depth)
    this.positions.setXYZ(i, p.x, p.y, p.z)
    this.colors.setXYZ(i, r, g, b)
    const k = i % VERTICES,
      layer = Math.floor(k / N),
      a = ((k % N) * Math.PI * 2) / N
    this.fibre.setXYZ(i, radial * Math.cos(a) + this.phase, radial * Math.sin(a), layer / RINGS)
    // Project out the slope of the chest before adding the inward roll.
    p.copy(q).addScaledVector(normal, -q.dot(normal)).normalize().multiplyScalar(slope[layer]).add(normal).normalize()
    this.normals.setXYZ(i, p.x, p.y, p.z)
  }

  private draw(rim: Rim, metal: boolean, cloth: boolean, bone: number) {
    const start = this.count++ * VERTICES,
      depth = rim.depth
    this.phase = rim.phase
    for (let j = 0; j < N; j++) {
      q.fromArray(points, 3 + j * 3).sub(center)
      const i = start + j,
        a = rim.phase + (j * 2 * Math.PI) / N
      const grit = 0.5 + 0.5 * Math.cos(9 * a + 2 * Math.sin(5 * a)),
        flap = grit ** 3
      const red = 0.17 + 0.25 * grit,
        rib = bone > 0.6 && Math.cos(a * 2) > 0.83 && depth > 0.04
      // Bury the skirt under the intact surface. Roll frayed strands up
      // over the cut, then fold the edges back down into the chest.
      this.vertex(i, 1.29, 0.004, 0.068, 0.004, 0.003)
      const lift = -0.001 - 0.009 * flap
      if (metal) this.vertex(i + N, 1.07, lift, 0.24, 0.18, 0.13)
      else if (cloth && grit > 0.65) this.vertex(i + N, 1.08, lift, 0.32, 0.115, 0.065)
      else this.vertex(i + N, 1.05, lift, red, 0.018, 0.012)
      this.vertex(i + 2 * N, 0.93 - 0.22 * flap, 0.005 * grit, red * 0.86, 0.009, 0.006)
      this.vertex(i + 3 * N, 0.77 + 0.11 * grit, depth * (0.18 + 0.13 * grit), red, 0.024 * grit, 0.014 * grit)
      if (rib) this.vertex(i + 4 * N, 0.4 + 0.2 * grit, depth * 0.42, 0.33, 0.16, 0.095)
      else this.vertex(i + 4 * N, 0.59 - 0.18 * flap, depth * 0.52, red * 0.27, 0.002, 0.002)
      this.vertex(i + 5 * N, 0.24 + 0.11 * grit, depth * 0.84, 0.022 * grit, 0.001, 0.001)
    }
    this.vertex(start + VERTICES - 1, 0, depth, 0.003, 0.0002, 0.0002)
  }

  private upload(a: THREE.BufferAttribute) {
    a.clearUpdateRanges()
    a.addUpdateRange(0, this.count * VERTICES * 3)
    a.needsUpdate = true
  }

  finish() {
    this.mesh.geometry.setDrawRange(0, this.count * INDICES)
    this.mesh.visible = this.cold || this.count > 0
    if (this.count) {
      this.upload(this.positions)
      this.upload(this.colors)
      this.upload(this.normals)
      this.upload(this.fibre)
    }
  }
}
