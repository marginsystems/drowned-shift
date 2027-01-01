// What makes a pull of the crane worth watching: beams of light in the damp air, the net that carries somebody away,
// the weed on a poor find, and how good a find is.
import * as THREE from 'three'
import type { Ctx, WeaponId } from '../contract.ts'
import { clamp, jitter, Kit, lathe, mix, noise, pipe, ribbon, smooth, type V3 } from './build.ts'
import type { Look } from './materials.ts'

export type Grade = 'great' | 'good' | 'poor'
/** Great is what no wall sells. Poor is what a wall sells for less than the pull has cost. */
export function grade(ctx: Ctx, id: WeaponId, paid: number): Grade {
  if (!ctx.world.wallWeapons.some(w => w.weapon === id)) return 'great'
  return (ctx.weapons.stats[id]?.cost ?? 0) < paid ? 'poor' : 'good'
}

/** Shares of the opening: the knocks from inside, when the lid goes over, when a hand comes over the rim if somebody drowned is in there, when his head follows (the sound knows that one too), when the first find comes up, and when the last one does. */
export const TEASE = {
  knocks: [0.07, 0.15, 0.23],
  over: 0.3,
  hand: 0.4,
  sits: 0.46,
  first: 0.42,
  last: 0.86,
  many: 5,
  slower: 1.28,
} as const
const up = { i: -1, u: 0 }
/** Which of the finds before the last one is up at share k of the opening, and how far it is through its turn. -1 when none is. The same object every time. */
export function parade(k: number): Readonly<{ i: number; u: number }> {
  const { first, last, many, slower } = TEASE
  let at = first,
    d = ((last - first) * (slower - 1)) / (slower ** many - 1)
  if (k >= first)
    for (let i = 0; i < many; i++, d *= slower) {
      if (k < at + d) {
        up.i = i
        up.u = (k - at) / d
        return up
      }
      at += d
    }
  up.i = -1
  up.u = 0
  return up
}

/**
 * What catches light at the crane. The beams: under the lamp of the hoist, out of the open crate, through the gaps of the shut one, out of the hatch.
 * The crate is full of the sea and its light comes from below: pool is its face, lid what plays on the open lid, gush what runs over the
 * rim as that goes over, run what runs off a find and drip off the crate, mist what creeps over the rim.
 */
export const BEAM = { lamp: 0, shaft: 1, seep: 2, sea: 3, pool: 4, lid: 5, gush: 6, run: 7, drip: 8, mist: 9 } as const
const BEAMS = 10
/** How far the crate is full, as a share of its height, and how far the lid goes over, in radians. */
export const FULL = 0.8,
  OVER = 1.91
/** How far a find leans back to whoever looks down on it. */
export const LEAN = 0.18
/** turn: how far the find that the water runs off is turned about the upright. broad: how long it is, in metres. */
export interface Beams {
  readonly mesh: THREE.Mesh
  readonly power: number[]
  at(beam: number): THREE.Vector3
  tint(beam: number): THREE.Color
  turn: number
  broad: number
  frame(t: number): void
}
/** One mesh and one draw call for all of them. A beam without power is not drawn at all. */
export function createBeams(
  C: { w: number; h: number; d: number },
  hatch: { w: number; d: number },
  rail: number,
): Beams {
  const p: number[] = [],
    n: number[] = [],
    data: number[] = [],
    ix: number[] = [],
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3()
  /** A round beam between two ellipses. Seen flat on it is bright and along its edge it is not: so it looks full and soft. */
  const cone = (beam: number, from: V3, r0: [number, number], to: V3, r1: [number, number]) => {
    const N = 24,
      M = 6,
      base = p.length / 3,
      axis = b
        .set(to[0] - from[0], to[1] - from[1], to[2] - from[2])
        .normalize()
        .clone()
    for (let j = 0; j <= M; j++)
      for (let i = 0; i <= N; i++) {
        const u = j / M,
          t = (i / N) * Math.PI * 2,
          x = Math.cos(t),
          z = Math.sin(t),
          rx = r0[0] + (r1[0] - r0[0]) * u,
          rz = r0[1] + (r1[1] - r0[1]) * u
        p.push(
          from[0] + (to[0] - from[0]) * u + x * rx,
          from[1] + (to[1] - from[1]) * u,
          from[2] + (to[2] - from[2]) * u + z * rz,
        )
        a.set(x / rx, 0, z / rz).normalize()
        a.addScaledVector(axis, -a.dot(axis)).normalize()
        n.push(a.x, a.y, a.z)
        data.push(beam, u, 0, i / N)
        if (i && j) {
          const q = base + j * (N + 1) + i,
            r = q - N - 1
          ix.push(r - 1, r, q, r - 1, q, q - 1)
        }
      }
  }
  /** A thin sheet of light that comes out of a gap from a to b and goes the way w. */
  const sheet = (beam: number, from: V3, to: V3, way: V3, wider: number, kind = 1) => {
    const N = 12,
      M = 5,
      base = p.length / 3
    c.set(to[0] - from[0], to[1] - from[1], to[2] - from[2])
    a.set(...way)
      .cross(c)
      .normalize()
    for (let j = 0; j <= M; j++)
      for (let i = 0; i <= N; i++) {
        const u = j / M,
          s = i / N,
          k = s + (s - 0.5) * wider * u
        p.push(from[0] + c.x * k + way[0] * u, from[1] + c.y * k + way[1] * u, from[2] + c.z * k + way[2] * u)
        n.push(a.x, a.y, a.z)
        data.push(beam, u, kind, s)
        if (i && j) {
          const q = base + j * (N + 1) + i,
            r = q - N - 1
          ix.push(r - 1, r, q, r - 1, q, q - 1)
        }
      }
  }
  cone(BEAM.lamp, [0, -0.06, 0], [0.05, 0.05], [0.5, -rail + 0.55, 0.12], [0.95, 0.8])
  cone(BEAM.shaft, [0, C.h * 0.75, 0], [C.w * 0.43, C.d * 0.4], [0, rail - 0.55, 0], [C.w * 0.6, C.d * 0.72])
  cone(BEAM.sea, [0, 0, 0], [hatch.w * 0.44, hatch.d * 0.42], [0, 1.3, 0], [hatch.w * 0.62, hatch.d * 0.64])
  // Out of the gap under the lid to the front and to both sides, and between the planks.
  const w = C.w / 2,
    d = C.d / 2 + 0.015,
    h = C.h + 0.02
  sheet(BEAM.seep, [-w, h, d], [w, h, d], [0, 0.62, 0.7], 0.5)
  sheet(BEAM.seep, [-w, h, d], [w, h, d], [0, 0.18, 0.95], 0.45)
  sheet(BEAM.seep, [-w, h, d], [w, h, d], [0, -0.3, 0.8], 0.4)
  for (const s of [-1, 1]) {
    sheet(BEAM.seep, [s * (w + 0.01), h, 0], [s * (w + 0.01), h + 0.02, d], [s * 0.7, 0.3, 0.1], 0.4)
    sheet(BEAM.seep, [s * (w + 0.01), h, 0], [s * (w + 0.01), h + 0.02, d], [s * 0.6, -0.15, 0.1], 0.4)
  }
  for (let i = 1; i < 4; i++) {
    const y = (C.h * i) / 4
    sheet(BEAM.seep, [-w + 0.1, y - 0.004, d - 0.012], [w - 0.1, y - 0.004, d - 0.012], [0, 0.008, 0], 0, 2)
    sheet(BEAM.seep, [-w + 0.1, y, d - 0.01], [w - 0.1, y, d - 0.01], [0, 0.05 - i * 0.05, 0.4], 0.2)
  }
  /** A flat piece from the corner o along a and b, that has the web of light on it which water throws. It fades along b, by so much. */
  const web = (beam: number, o: V3, a_: V3, b_: V3, fade: number) => {
    const base = p.length / 3
    c.set(...a_)
      .cross(a.set(...b_))
      .normalize()
    for (const [i, j] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      p.push(o[0] + a_[0] * i + b_[0] * j, o[1] + a_[1] * i + b_[1] * j, o[2] + a_[2] * i + b_[2] * j)
      n.push(c.x, c.y, c.z)
      data.push(beam, j * fade, 4, i)
    }
    ix.push(base, base + 1, base + 2, base, base + 2, base + 3)
  }
  /** Water that runs down in a thread, from x, y, z on. It turns its broad side to whoever looks: the normal says how far each edge is from its middle. */
  let threads = 0
  const thread = (beam: number, x: number, y: number, z: number, long: number, wide: number) => {
    const base = p.length / 3
    threads++
    for (let j = 0; j <= 1; j++)
      for (const s of [-1, 1]) {
        p.push(x, y - long * j, z)
        n.push((s * wide) / 2, 0, 0)
        data.push(beam, j, 3, threads * 2 + (s + 1) * 0.5)
      }
    ix.push(base, base + 1, base + 3, base, base + 3, base + 2)
  }
  const top = C.h * FULL,
    inner = 0.024
  web(BEAM.pool, [-w + inner, top, C.d / 2 - inner], [C.w - inner * 2, 0, 0], [0, 0, inner * 2 - C.d], 0)
  // The inside of the lid as it stands open, a hair in front of the wood.
  const up_ = Math.sin(OVER),
    back = Math.cos(OVER),
    off = 0.006
  web(BEAM.lid, [-w, C.h + off * -back, -C.d / 2 + off * up_], [C.w, 0, 0], [0, C.d * up_, C.d * back], 0.75)
  // Over the front rim it falls in a sheet, and in threads at its corners.
  for (let j = 0, base = p.length / 3; j <= 8; j++)
    for (let i = 0; i <= 1; i++) {
      const u = j / 8,
        q = base + j * 2 + i
      p.push((i * 2 - 1) * (w - 0.04), C.h - u * (C.h + 0.39), d + 0.02 + 0.2 * Math.sqrt(u))
      n.push(0, 0.3, 1)
      data.push(BEAM.gush, u, 5, i)
      if (i && j) ix.push(q - 3, q - 2, q, q - 3, q, q - 1)
    }
  for (let i = 0; i < 9; i++)
    thread(
      BEAM.run,
      (i - 4) * 0.105 + jitter(i * 3) * 0.04,
      noise(i) * 0.05,
      jitter(i * 7) * 0.014,
      0.62,
      0.006 + noise(i * 5) * 0.006,
    )
  for (let i = 0; i < 16; i++) {
    const s = i % 4,
      x = s < 2 ? jitter(i * 3.7) * w * 0.94 : s === 2 ? -w : w,
      z = s < 2 ? ((s ? -1 : 1) * C.d) / 2 : jitter(i * 5.1) * C.d * 0.46
    thread(BEAM.drip, x, 0.01, z, 0.5 + noise(i) * 0.5, 0.006 + noise(i * 3) * 0.007)
  }
  /** How far out and how high the mist is, u of its way from the water over the rim and down to the floor. */
  const flow = (u: number): [number, number] => [
    -0.1 + 0.2 * smooth(u, 0, 0.3) + 0.62 * smooth(u, 0.45, 1) ** 1.5,
    mix(top + 0.03 + 0.12 * Math.sin((clamp(u * 3.3) * Math.PI) / 2), -0.36, smooth(u, 0.18, 0.88)),
  ]
  // Mist: a skirt round the front and the sides that comes over the rim, falls and spreads over the floor.
  for (let i = 0, N = 30, M = 12, base = p.length / 3; i <= N; i++) {
    // Round the rim runs a box with soft corners, and dx, dz is where that looks to.
    const s = i / N,
      t = (s - 0.5) * Math.PI * 1.3,
      sx = Math.sin(t),
      sz = Math.cos(t),
      x = Math.sign(sx) * Math.abs(sx) ** 0.55 * w,
      z = Math.sign(sz) * Math.abs(sz) ** 0.55 * d,
      kx = (Math.sign(sx) * Math.abs(sx) ** 1.45) / w,
      kz = (Math.sign(sz) * Math.abs(sz) ** 1.45) / d,
      kl = Math.hypot(kx, kz),
      dx = kx / kl,
      dz = kz / kl
    for (let j = 0; j <= M; j++) {
      const u = j / M,
        [out, y] = flow(u),
        [o1, y1] = flow(u + 0.01),
        [o0, y0] = flow(u - 0.01),
        up = o1 - o0,
        away = y0 - y1
      p.push(x + dx * out, y, z + dz * out)
      n.push(dx * away, up, dz * away)
      data.push(BEAM.mist, u, 6, s)
      if (i && j) {
        const q = base + i * (M + 1) + j,
          r = q - M - 1
        ix.push(r - 1, r, q, r - 1, q, q - 1)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3))
  g.setAttribute('data', new THREE.Float32BufferAttribute(data, 4))
  g.setIndex(ix)
  const power = new Array<number>(BEAMS).fill(0),
    at = power.map(() => new THREE.Vector3()),
    tint = power.map(() => new THREE.Color()),
    lit = power.map(() => new THREE.Vector3()),
    time = { value: 0 },
    turned = { value: new THREE.Vector4(1, 0, LEAN, 1) }
  const mat = new THREE.ShaderMaterial({
    name: 'stations:beams',
    uniforms: { uAt: { value: at }, uLit: { value: lit }, uTime: time, uTurn: turned },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
attribute vec4 data; uniform vec3 uAt[${BEAMS}]; uniform vec3 uLit[${BEAMS}]; uniform vec4 uTurn; varying vec3 vAt, vFace, vLit; varying vec4 vData;
void main() {
  int i = int( data.x + .5 ); vLit = uLit[ i ]; vData = data; vFace = mat3( modelMatrix ) * normal; vec3 p = position;
  if ( i == ${BEAM.run} ) { p.x *= uTurn.w; p.xz = vec2( p.x * uTurn.x + p.z * uTurn.y, p.z * uTurn.x - p.x * uTurn.y ); p.y -= p.z * uTurn.z; }
  vec4 w = modelMatrix * vec4( p + uAt[ i ], 1. );
  if ( data.z > 2.5 && data.z < 3.5 ) { vec3 way = cameraPosition - w.xyz; w.xyz += normalize( vec3( way.z, 0., - way.x ) ) * normal.x * max( 1., length( way ) * .35 ); }
  vAt = w.xyz;
  gl_Position = vLit.x + vLit.y + vLit.z > 0. ? projectionMatrix * viewMatrix * w : vec4( 0. );
}`,
    fragmentShader: /* glsl */ `
varying vec3 vAt, vFace, vLit; varying vec4 vData; uniform float uTime;
float hash( vec3 p ) { p = fract( p * .1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
float n( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f *= f * ( 3. - 2. * f );
  return mix( mix( mix( hash( i ), hash( i + vec3( 1, 0, 0 ) ), f.x ), mix( hash( i + vec3( 0, 1, 0 ) ), hash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( hash( i + vec3( 0, 0, 1 ) ), hash( i + vec3( 1, 0, 1 ) ), f.x ), mix( hash( i + vec3( 0, 1, 1 ) ), hash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
void main() {
  // What rises out of the crate stands before its light and not in it: there only the far side of the beam is drawn.
  bool shaft = vData.x > .5 && vData.x < 1.5; if ( shaft && dot( vFace, cameraPosition - vAt ) > 0. ) discard;
  vec3 eye = cameraPosition - vAt; float d = length( eye ), left = 1. - vData.y, s = 1.;
  if ( vData.z < .5 ) { float flat_ = abs( dot( normalize( vFace ), eye / d ) ); s = flat_ * flat_ * pow( left, 1.3 ) * ( shaft ? smoothstep( 0., .3, vData.y ) * 2.6 : smoothstep( 0., .12, vData.y ) ) * ( .45 + 1.1 * n( vAt * 2.6 + vec3( uTime * .1, - uTime * .16, uTime * .07 ) ) * ( .5 + n( vAt * 9. - vec3( 0., uTime * .3, 0. ) ) ) ); }
  else if ( vData.z < 1.5 ) s = left * left * smoothstep( 0., .12, vData.w ) * ( 1. - smoothstep( .88, 1., vData.w ) ) * ( .4 + 1.1 * smoothstep( .25, .8, n( vec3( vData.w * 9., uTime * .25, vData.y * .8 ) ) ) );
  // The seams between the planks of a shut crate glow evenly.
  else if ( vData.z < 2.5 ) s = 1.;
  // A thread of water: beads that fall faster the further they are.
  else if ( vData.z < 3.5 ) { float id = floor( vData.w * .5 ), x = fract( vData.w * .5 ) * 4. - 1., fall = sqrt( vData.y + .02 ) * 3.2 - uTime * ( 3.4 + fract( id * .37 ) ); s = max( 0., 1. - x * x ) * left * ( .2 + 2.2 * smoothstep( .52, .86, n( vec3( fall * 1.7, id * 5.3, uTime * .4 ) ) ) ); }
  // The web of light under moving water: where two waves meet there is a bright line.
  else if ( vData.z < 4.5 ) {
    vec3 q = vAt * 8.5 + vec3( uTime * .5, uTime * .23, - uTime * .37 ); float a = 1. - abs( 2. * n( q ) - 1. ), b = 1. - abs( 2. * n( q * 1.7 + 11. - vec3( uTime * .6, 0., uTime * .4 ) ) - 1. );
    s = ( .16 + 2.4 * pow( a * b, 5. ) ) * left * ( .7 + .6 * n( vAt * 3. + uTime * .3 ) );
  }
  // What goes over the rim: a sheet that tears into strings as it falls.
  else if ( vData.z < 5.5 ) { float fall = sqrt( vData.y ) * 2.6 - uTime * 4.2; s = ( .08 + 1.6 * pow( n( vec3( vData.w * 44., fall * .9, uTime * .6 ) ) * .65 + n( vec3( vData.w * 13., fall * 2.1, 7. ) ) * .5, 3. + 3. * vData.y ) * 2. ) * smoothstep( .0, .12, vData.w + .06 * n( vec3( vData.y * 6., fall, 3. ) ) ) * ( 1. - smoothstep( .88, 1., vData.w ) ) * ( .35 + .65 * left ); }
  else { float flat_ = abs( dot( normalize( vFace ), eye / d ) ); s = 1.5 * smoothstep( .12, .95, flat_ ) * smoothstep( 0., .3, vData.y ) * left * smoothstep( 0., .22, vData.w ) * ( 1. - smoothstep( .78, 1., vData.w ) ) * smoothstep( .28, .78, n( vAt * 3.1 + vec3( uTime * .06, uTime * .42, - uTime * .1 ) ) * .7 + .3 * n( vAt * 8. + vec3( 0., uTime * .7, 0. ) ) ); }
  gl_FragColor = vec4( vLit * s * smoothstep( .15, 1.1, d ), 1. );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  })
  const mesh = new THREE.Mesh(g, mat)
  mesh.name = 'crane:beams'
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  return {
    mesh,
    power,
    at: i => at[i],
    tint: i => tint[i],
    turn: 0,
    broad: 1,
    frame(t) {
      let any = false
      time.value = t
      turned.value.set(Math.cos(this.turn), Math.sin(this.turn), LEAN, this.broad)
      for (let i = 0; i < BEAMS; i++) {
        lit[i].set(tint[i].r, tint[i].g, tint[i].b).multiplyScalar(power[i])
        any ||= power[i] > 0
      }
      mesh.visible = any
    },
  }
}

/** Metres. How far the net hangs down from the hook, and how wide it is. */
export const NET = { long: 1.06, wide: 0.34 }
/** Somebody drowned in a net of old rope. Its origin is where it hangs on the hook. */
export function netOf(look: Look): THREE.Object3D {
  const k = new Kit(),
    body = look.shapes.get('drowned'),
    { long, wide } = NET,
    r = (u: number) =>
      u < 0.62
        ? 0.02 + (wide - 0.02) * Math.sin(((u / 0.62) * Math.PI) / 2) ** 1.4
        : wide * Math.sqrt(Math.max(0, 1 - ((u - 0.62) / 0.38) ** 2))
  for (const s of [-1, 1])
    for (let i = 0; i < 11; i++) {
      const pts: V3[] = []
      for (let j = 0; j <= 11; j++) {
        const u = j / 11,
          t = (i / 11) * Math.PI * 2 + s * u * 1.5
        pts.push([Math.cos(t) * r(u), -u * long, Math.sin(t) * r(u)])
      }
      k.add('plain', pipe(pts, 0.009, 3, 10), { color: 0x8a734c, shade: 0.7 + noise(i * 3 + s) * 0.5, rough: 0.45 })
    }
  k.add(
    'steel',
    pipe(
      [
        [0, 0.035, 0],
        [0.03, 0, 0],
        [0, -0.035, 0],
        [-0.03, 0, 0],
      ],
      0.008,
      6,
      14,
      true,
    ),
  )
  // He sits in an old sail with his head on his chest, and one arm hangs out.
  const sail: [number, number][] = []
  for (let j = 0; j <= 9; j++) {
    const u = 1 - (j / 9) * 0.44
    sail.push([Math.max(0, r(u) - 0.014 + (j > 1 ? Math.sin(j * 2.1) * 0.012 : 0)), -u * long])
  }
  k.add('plain', lathe(sail, 18), { color: 0x5b5a4a, rough: 0.55 }).add(
    'plain',
    lathe(
      sail
        .slice()
        .reverse()
        .map(([x, y]) => [x * 0.96, y] as [number, number]),
      18,
    ),
    { color: 0x2b2a22, rough: 0.7 },
  )
  if (body) k.add('plain', body, { at: [0.0, -long + 0.36, -0.03], rot: [0.3, 0.5, -0.24], scale: [0.94, 0.94, 0.94] })
  for (let i = 0; i < 9; i++) {
    const x = jitter(i * 3.1) * 0.24,
      z = jitter(i * 5.7) * 0.2,
      y = -long * (0.86 + noise(i) * 0.1),
      l = 0.18 + noise(i * 7) * 0.3
    k.add(
      'plain',
      ribbon(
        [
          [x, y, z],
          [x + 0.02, y - l * 0.4, z],
          [x - 0.01, y - l * 0.7, z + 0.01],
          [x + 0.015, y - l, z],
        ],
        0.026,
        [jitter(i), 0, 1],
      ),
      { color: [0x24301a, 0x3a3a18, 0x31280f][i % 3], rough: 0.2 },
    )
  }
  return k.mesh(look, 'net')
}
/** Weed that hangs over a poor find. Its origin is the middle of the weapon. */
export function weedOf(look: Look): THREE.Object3D {
  const k = new Kit()
  for (let i = 0; i < 4; i++) {
    const x = [-0.27, -0.1, 0.03, 0.24][i],
      l = [0.13, 0.24, 0.1, 0.18][i],
      s = i % 2 ? 1 : -1
    k.add(
      'plain',
      ribbon(
        [
          [x, -0.02, -s * 0.045],
          [x + 0.01, 0.06, -s * 0.03],
          [x, 0.065, s * 0.02],
          [x - 0.01, 0, s * 0.055],
          [x + jitter(i * 3) * 0.04, -l * 0.6, s * 0.06],
          [x + jitter(i * 4) * 0.05, -l, s * 0.055],
        ],
        0.02 + noise(i * 9) * 0.014,
        [0, 0.4, s],
      ),
      { color: [0x4a6428, 0x6a6a2a, 0x54461c][i % 3], rough: 0.25 },
    )
  }
  return k.mesh(look, 'weed')
}

/** Who came up in the crate lies in it on his back, along it. He sits up (r from 0 to 0.55), turns to the room, leaning back, and lets his arm fall over the edge. high is the height of the crate. */
export function sitUp(one: THREE.Object3D, high: number, r: number) {
  const sat = smooth(r, 0, 0.55),
    round = smooth(r, 0.45, 0.88),
    up = smooth(r, 0.45, 0.62) * (1 - smooth(r, 0.84, 1))
  one.scale.setScalar(0.93)
  one.position.set(0.1 * (1 - sat) - 0.07 * sat * (1 - round), high * mix(0.37, 0.83, sat) + up * 0.07, 0.015)
  one.rotation.set((sat - 1) * 1.5 - up * 0.45, mix(1.52, -0.3, round), 0, 'YXZ')
}
