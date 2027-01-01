// The lamps that move: the red one over the dock shutter that turns while a tide runs, the two lanterns of the harbour that swing over the slip, and the beam of a lighthouse that
// passes now and then. What reaches a point from each of them is baked (SIGNALS in layout.ts); here is where they point, and what one sees of the lamps themselves.
//
// Everything hangs on ctx.now, and nothing here goes on or off at once: a turn takes 4 s, the beam of the lighthouse needs more than a second for any one place and comes every 12 s.
import * as THREE from 'three'
import type { Ctx } from '../contract.ts'
import { LANTERN, SIGNALS } from './layout.ts'
import { lightMaterial, type Shared } from './shade.ts'

/** Seconds: a turn of the tide lamp, from one beam of the lighthouse to the next, and how long one is on its way through the slipway. */
export const TURN = 4,
  ROUND = 12.4,
  PASS = 4.4
/** What the tide lamp gives to all sides: while it does not turn, and beside its beam while it does. */
export const REST = 0.2,
  ASIDE = 0.05
/** On the building, with the setting fewerFlashes: what the red lamp gives to all sides while a tide runs, what is left of the two on the quay, and how far their colour goes towards grey. */
export const CALM = { tide: 0.26, quay: 0.4, grey: 0.5 }
const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return k * k * (3 - 2 * k)
}
/** How much of the full light of the tide lamp a place gets that is this far off its beam, as the cosine. As in wLive of shade.ts. */
export const beam = (cosine: number) => Math.exp((cosine - 1) * 6)

export interface Signals {
  group: THREE.Group
  frame(now: number, tide: number, gust: number): void
}

/** What shade.ts needs of them. They are there before anything is drawn. */
export function signalUniforms(): Shared {
  const { red, green } = SIGNALS
  return {
    wTideLamp: { value: new THREE.Vector4(1, 0, 0, 0) },
    wFar: { value: new THREE.Vector3(40, 0.2, 0) },
    wCalm: { value: new THREE.Vector2(1, 0) },
    wLanternAt: { value: [new THREE.Vector3(...red.at), new THREE.Vector3(...green.at)] },
    wLanternWay: { value: [new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, -1, 0)] },
  }
}

/** A lathe round the y axis: radius and height of each ring, and how much it glows. */
function turned(rings: readonly (readonly [number, number, number])[], sides = 14): THREE.BufferGeometry {
  const at: number[] = [],
    normal: number[] = [],
    glow: number[] = [],
    tri: number[] = []
  for (let i = 0; i + 1 < rings.length; i++) {
    const [r0, y0, g] = rings[i]!,
      [r1, y1] = rings[i + 1]!,
      l = Math.hypot(r1 - r0, y1 - y0) || 1,
      nr = (y0 - y1) / l,
      ny = (r1 - r0) / l,
      first = at.length / 3
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * 2 * Math.PI,
        c = Math.cos(a),
        s = Math.sin(a)
      at.push(c * r0, y0, s * r0, c * r1, y1, s * r1)
      for (const _ of [0, 1]) {
        normal.push(c * nr, ny, s * nr)
        glow.push(g)
      }
      if (j) {
        const k = first + j * 2
        tri.push(k - 2, k, k - 1, k - 1, k, k + 1)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  g.setAttribute('glow', new THREE.Float32BufferAttribute(glow, 1))
  g.setIndex(tri)
  return g
}
function lampMaterial(shared: Shared, wGlass: THREE.IUniform<number>): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0x2b2f2e, roughness: 0.55, metalness: 0.5, side: THREE.DoubleSide })
  m.onBeforeCompile = s => {
    s.uniforms.wGlass = wGlass
    s.vertexShader =
      'attribute float glow; varying float vGlow; varying vec3 vOwn;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
	vGlow = glow; vOwn = vec3(1.0);
	#ifdef USE_INSTANCING_COLOR
		vOwn = instanceColor;
	#endif`,
      )
    s.fragmentShader =
      'varying float vGlow; varying vec3 vOwn; uniform float wGlass;\n' +
      s.fragmentShader
        .replace('#include <color_fragment>', '')
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n	totalEmissiveRadiance += vOwn * vGlow * wGlass;',
        )
  }
  m.customProgramCacheKey = () => 'cannery-signals'
  lightMaterial(m, shared)
  return m
}

export function createSignals(ctx: Ctx, shared: Shared): Signals {
  const group = new THREE.Group()
  group.name = 'signals'
  const { tide: lamp, red, green } = SIGNALS,
    turning = shared.wTideLamp!.value as THREE.Vector4,
    far = shared.wFar!.value as THREE.Vector3,
    paler = shared.wCalm!.value as THREE.Vector2,
    at = shared.wLanternAt!.value as THREE.Vector3[],
    way = shared.wLanternWay!.value as THREE.Vector3[]
  // A lantern: a cap, a glass between two rings, and the chain it hangs on. Its middle is the flame.
  const lantern = turned([
    [0.006, LANTERN, 0],
    [0.006, 0.24, 0],
    [0.03, 0.23, 0],
    [0.05, 0.2, 0],
    [0.16, 0.1, 0],
    [0.16, 0.085, 0],
    [0.085, 0.085, 0],
    [0.075, 0.07, 1],
    [0.08, 0, 1],
    [0.07, -0.09, 0],
    [0.1, -0.095, 0],
    [0.1, -0.125, 0],
    [0.02, -0.14, 0],
  ])
  const lanterns = new THREE.InstancedMesh(lantern, lampMaterial(shared, { value: 14 }), 2)
  lanterns.name = 'lanterns'
  lanterns.frustumCulled = false
  lanterns.castShadow = false
  lanterns.setColorAt(0, new THREE.Color(...red.color))
  lanterns.setColorAt(1, new THREE.Color(...green.color))
  lanterns.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  // The tide lamp stands on a bracket of the wall: a foot and a dome of red glass.
  const shine = { value: 0 },
    dome = new THREE.InstancedMesh(
      turned(
        [
          [0.03, -0.17, 0],
          [0.13, -0.16, 0],
          [0.14, -0.1, 0],
          [0.115, -0.095, 0],
          [0.11, -0.09, 1],
          [0.11, 0.05, 1],
          [0.085, 0.11, 1],
          [0.03, 0.14, 0],
          [0.001, 0.145, 0],
        ],
        18,
      ),
      lampMaterial(shared, shine),
      1,
    )
  dome.name = 'tide lamp'
  dome.setMatrixAt(0, new THREE.Matrix4().setPosition(...lamp.at))
  dome.setColorAt(0, new THREE.Color(...lamp.color))
  dome.computeBoundingSphere()
  group.add(lanterns, dome)
  const turn = new THREE.Quaternion(),
    down = new THREE.Vector3(0, -1, 0),
    one = new THREE.Vector3(1, 1, 1),
    m = new THREE.Matrix4(),
    pace = Math.sqrt(9.8 / LANTERN)
  return {
    group,
    frame(now, tide, gust) {
      const calm = !!ctx.settings?.fewerFlashes,
        on = smooth(0.02, 0.3, tide),
        a = (now / TURN) * 2 * Math.PI,
        e = ctx.camera.matrixWorld.elements
      turning.set(Math.cos(a), Math.sin(a), calm ? 0 : on, REST + on * ((calm ? CALM.tide : ASIDE) - REST)) // in slack water it only glows, so that one finds the door
      if (calm) paler.set(CALM.quay, CALM.grey)
      else paler.set(1, 0)
      const x = e[12]! - lamp.at[0],
        z = e[14]! - lamp.at[2],
        l = Math.hypot(x, z) || 1
      shine.value = 2 + 3.4 * on + turning.z * 26 * beam((x * turning.x + z * turning.y) / l) // it is brightest for whoever it looks at
      for (const [i, s] of [red, green].entries()) {
        const t = now * pace * (1 - i * 0.04) + i * 2.1,
          k = 0.05 + 0.075 * gust
        way[i]!.set(
          k * (Math.sin(t) + 0.35 * Math.sin(t * 1.31 + 1)),
          -1,
          k * (0.7 * Math.sin(t * 0.93 + 2 + i) + 0.2 * Math.sin(t * 1.7)),
        ).normalize()
        at[i]!.set(s.at[0], s.at[1] + LANTERN, s.at[2]).addScaledVector(way[i]!, LANTERN)
        lanterns.setMatrixAt(i, m.compose(at[i]!, turn.setFromUnitVectors(down, way[i]!), one))
      }
      lanterns.instanceMatrix.needsUpdate = true
      // It comes in from the right and goes out to the left. Outside of that it lights the sea somewhere else.
      const u = ((((now + 5) % ROUND) + ROUND) % ROUND) / PASS
      far.set(29 - 36 * u, 0.2, calm || u >= 1 ? 0 : smooth(0, 0.12, u) * (1 - smooth(0.88, 1, u)))
    },
  }
}
