// What the dead carried: small things in a drop of sea water that hangs in the air, sinks when its time runs out, and bursts when
// somebody walks into it. What is in it then goes to the hands.
import * as THREE from 'three'
import type { Ctx, PickupId } from '../contract.ts'
import type { Bits } from './bits.ts'
import { clamp, from, Kit, lathe, mix, noise, pipe, smooth, type Geo, type Lamp } from './build.ts'
import { letters } from './letters.ts'
import type { Look, Rect } from './materials.ts'
import { eyes, type Station } from './place.ts'

/** life is only for as long as an event does not say seconds. For the last `end` seconds of it the drop sinks from `height` to `low`. A taken one is gone after `take`. It leans so far, in metres, towards a player who comes near. */
export const PICKUPS = {
  most: 8,
  life: 30,
  end: 7,
  height: 0.95,
  low: 0.3,
  take: 0.32,
  lean: 0.14,
  glow: { fullcrate: 0x6fe08a, deadcalm: 0x9fd8ff, doublescrip: 0xffc552, boards: 0xff8a4a } as Record<
    PickupId,
    number
  >,
}

/** How much of its light a drop still has, 0 to 1. At the end it swells and fades, a little faster all the time but never twice a second, and never goes out. With calm it only fades. Pure. */
export function light(left: number, calm: boolean): number {
  const x = clamp(PICKUPS.end - left, 0, PICKUPS.end)
  return calm ? 1 - 0.5 * smooth(x, 0, PICKUPS.end) : 1 - 0.32 * (1 - Math.cos(2 * Math.PI * x * (0.6 + 0.08 * x)))
}
/** It hangs in the light of the drop round it, and so its face is lit from the front wherever it is. */
const LAMP: Lamp = { at: [0.14, 0.24, 0.34], color: 0xfff1de, power: 1.6 }

/** How much larger than life they are, to fill the drop. */
const THING = 1.4

interface Drop {
  id: number
  kind: PickupId
  at: THREE.Vector3
  left: number
  age: number
  group: THREE.Group
  items: THREE.Object3D[]
  shell: THREE.Mesh
  air: THREE.Mesh
  pool: THREE.Mesh
  tone: THREE.Color
  /** wet: how much of its water is there, 0 to 1. high: over the floor. size: of its glow. near: how strong its light is on the floor. spread: how far the puddle has run. */ u: Record<
    'wet' | 'high' | 'size' | 'near' | 'spread' | 'seed',
    { value: number }
  >
  /** How far it hangs from over the middle of its puddle, along x and z. */ lean: THREE.Vector2
  used: boolean
  /** Seconds since it was taken, less than 0 while it was not. */ taken: number
  from: THREE.Vector3
}
export interface Pickups extends Station {
  shown(): number[]
}

/** A round part of the sheet with signs, that faces +z. */
function round(r: number, at: Rect): Geo {
  const g = from(new THREE.CircleGeometry(r, 28))
  g.uv = g.uv.map((x, i) => (i % 2 ? mix(at.v0, at.v1, x) : mix(at.u0, at.u1, x)))
  return g
}
/** One for each place in the pool, all of the same shape. */
function things(look: Look, kind: PickupId): THREE.Object3D[] {
  const k = new Kit()
  if (kind === 'fullcrate') {
    k.box('wood', 0.17, 0.09, 0.11, { plank: 3, color: 0xa8c0a0 })
    for (const s of [-1, 1]) k.box('steel', 0.012, 0.1, 0.12, { at: [s * 0.055, 0, 0] })
    for (let i = 0; i < 5; i++)
      k.add(
        'brass',
        lathe(
          [
            [0, 0],
            [0.009, 0],
            [0.009, 0.04],
            [0.006, 0.047],
            [0.006, 0.06],
            [0, 0.066],
          ],
          10,
        ),
        { at: [(i - 2) * 0.026, 0.045, 0] },
      )
  } else if (kind === 'deadcalm') {
    // A ship's bell without its clapper.
    k.add(
      'brass',
      lathe(
        [
          [0, 0.085],
          [0.022, 0.083],
          [0.042, 0.066],
          [0.05, 0.02],
          [0.056, -0.03],
          [0.074, -0.056],
          [0.076, -0.064],
          [0.068, -0.062],
          [0.05, -0.03],
          [0.042, 0.03],
          [0, 0.07],
        ],
        20,
      ),
    ).add(
      'brass',
      pipe(
        [
          [-0.02, 0.08, 0],
          [-0.018, 0.11, 0],
          [0.018, 0.11, 0],
          [0.02, 0.08, 0],
        ],
        0.006,
        8,
      ),
    )
  } else if (kind === 'doublescrip') {
    const face = look.sheet.picture('token', 160, 160, (g, w) => {
      g.fillStyle = '#b98a37'
      g.fillRect(-2, -2, w + 4, w + 4)
      g.strokeStyle = '#3a240a'
      g.lineWidth = 5
      g.beginPath()
      g.arc(w / 2, w / 2, 66, 0, 7)
      g.stroke()
      letters(g, 'x2', w / 2, w / 2 + 24, { size: 48, weight: 0.18, align: 'center' })
    })
    // One in front of the other, both with their face to the player.
    for (const [x, y, z, r] of [
      [0.028, 0.026, -0.014, 0.3],
      [-0.022, -0.014, 0.008, -0.12],
    ] as const)
      k.add(
        'brass',
        lathe(
          [
            [0, -0.006],
            [0.055, -0.006],
            [0.058, -0.003],
            [0.058, 0.003],
            [0.055, 0.006],
            [0, 0.006],
          ],
          28,
        ),
        { at: [x, y, z], rot: [Math.PI / 2, 0, 0] },
      ).add('sign', round(0.0545, face), { at: [x, y, z + 0.0066], rot: [0, 0, r] })
  } else {
    for (let i = 0; i < 3; i++)
      k.box('wood', 0.2, 0.034, 0.013, {
        at: [0, (i - 1) * 0.03, (i % 2) * 0.014],
        rot: [0, 0, (i - 1) * 0.16],
        plank: i * 3 + 1,
        color: 0xe8d0b0,
      })
    k.rod('wood', 0.008, 0.17, { at: [0.0, 0.0, 0.035], rot: [0, 0, 0.7], seg: 8, color: 0xc09060 }).box(
      'steel',
      0.022,
      0.07,
      0.022,
      { at: [-0.052, 0.062, 0.035], rot: [0, 0, 0.7 + Math.PI / 2] },
    )
  }
  return k.meshes(look, `pickup:${kind}`, PICKUPS.most, LAMP)
}

/** Blended so that a thing can both darken what is behind it, as water does at its edge, and add light. */
const WATER = { transparent: true, depthWrite: false, premultipliedAlpha: true } as const
/** The drop itself: clear in the middle, dark at the rim, and with the light that came in at the top gathered low inside, as in a real one. What shines on it comes from behind and above, so that the glint is never in front of the thing. */
const SKIN = {
  vertexShader: /* glsl */ `
uniform float time; varying vec3 vFace, vEye;
void main() {
  vec3 p = position; p *= 1. + sin( p.y * 21. + time * 3.1 ) * .035 + sin( p.x * 17. - time * 2.3 + p.z * 13. ) * .035;
  vec4 at = modelMatrix * vec4( p, 1. ); vEye = cameraPosition - at.xyz;
  vFace = mat3( modelMatrix ) * ( normalize( position ) + vec3( cos( p.x * 17. - time * 2.3 ), cos( p.y * 21. + time * 3.1 ), cos( p.z * 13. ) ) * .1 ); gl_Position = projectionMatrix * viewMatrix * at;
}`,
  fragmentShader: /* glsl */ `
uniform vec3 tone; uniform float wet; varying vec3 vFace, vEye;
void main() {
  vec3 n = normalize( vFace ), v = normalize( vEye ), r = reflect( - v, n ); float edge = max( 1. - abs( dot( n, v ) ), 0. ); // rounding can make it less than 0
  float low = smoothstep( .3, .86, edge ) * ( 1. - smoothstep( -.8, .05, n.y ) ), lamp = pow( max( dot( r, normalize( vec3( .45 * v.z - v.x, 1.1, - .45 * v.x - v.z ) ) ), 0. ), 60. ), sky = smoothstep( -.1, .9, r.y ) * pow( edge, 2. );
  gl_FragColor = vec4( tone * ( low * .95 + pow( edge, 5. ) * .5 + .012 ) + vec3( .5, .58, .62 ) * wet * ( sky * .22 + lamp * 2.6 ), wet * ( .05 + .62 * smoothstep( .45, 1., edge ) ) );
}`,
}
/** The air round it, on one plane that turns to the eye: its glow, and the beads of water that rise out of the puddle into it, and from afar on over it. */
const AIR = {
  vertexShader: /* glsl */ `
uniform float high; uniform vec2 lean; varying vec2 vAt;
void main() {
  // It stands on the puddle and leans with the drop, so that the beads go from the one to the other.
  vec3 foot = modelMatrix[ 3 ].xyz, to = cameraPosition - foot, side = vec3( to.z, 0., - to.x ); float off = length( side ); side = off > .001 ? side / off : vec3( 1., 0., 0. ); // from right above, any way will do
  vAt = vec2( position.x * 2.3, position.y * ( high + 1.5 ) ); gl_Position = projectionMatrix * viewMatrix * vec4( foot + side * vAt.x + vec3( lean.x * vAt.y / high, vAt.y, lean.y * vAt.y / high ), 1. );
}`,
  fragmentShader: /* glsl */ `
uniform vec3 tone; uniform float time, high, size, seed; varying vec2 vAt;
float h( float x ) { return fract( sin( x * 91.7 + seed * 7.3 ) * 437.5 ); }
void main() {
  // away: 0 close by, 1 from the other end of the hall. Then its light also stands over it, higher than the tables.
  float away = ( size - 1. ) / 1.2, tall = high + 1.5, up = vAt.y / high, far = length( vAt - vec2( 0., high ) ) / ( .5 * size ), l = pow( max( 1. - far, 0. ), 2.4 ) * ( .2 + .5 * away );
  l += exp( - vAt.x * vAt.x * 260. / ( size * size ) ) * ( smoothstep( 0., .15, up ) * ( 1. - smoothstep( .7, 1., up ) ) * .02 + away * .8 * pow( max( 1. - vAt.y / tall, 0. ), 1.2 ) );
  // Hot in the middle, right behind the thing, whose shape stands before it.
  float hot = away * ( 1.5 * ( 1. - smoothstep( .06, .26, far * .5 * size ) ) + .5 * exp( - vAt.x * vAt.x * 900. / ( size * size ) ) * pow( max( 1. - vAt.y / tall, 0. ), 1.5 ) ); float bead = 0.;
  for ( int i = 0; i < 9; i ++ ) {
    float k = float( i ), over = step( 6.5, k ), way = fract( time * ( .22 + .12 * h( k ) ) + h( k + 9. ) ), y = mix( way * way * ( high - .1 ), high + .2 + way * 1.1, over ), r = ( .0065 + .006 * h( k + 20. ) ) * size;
    vec2 to = vAt - vec2( ( h( k + 40. ) - .5 ) * .34 * ( 1. - way ) + sin( way * 9. + k ) * .012, y ); to.y *= .55 + .3 * ( 1. - way );
    bead += ( 1. - smoothstep( r * .35, r, length( to ) ) ) * smoothstep( 0., .12, way ) * ( 1. - smoothstep( .9, 1., way ) ) * mix( 1., away, over );
  }
  gl_FragColor = vec4( tone * ( l + bead * 1.5 + hot ) + dot( tone, vec3( .3, .5, .2 ) ) * hot * .45, 0. );
}`,
}
/** What ran out of it: a puddle that is darker than the floor and mirrors the drop above it. Every bead that leaves sends a ring through the mirror. */
const POOL = {
  vertexShader:
    'varying vec2 vAt; varying vec3 vEye; void main() { vAt = position.xz; vec4 at = modelMatrix * vec4( position, 1. ); vEye = cameraPosition - at.xyz; gl_Position = projectionMatrix * viewMatrix * at; }',
  fragmentShader: /* glsl */ `
uniform vec3 tone; uniform vec2 lean; uniform float time, high, near, seed, spread; varying vec2 vAt; varying vec3 vEye;
void main() {
  float d = length( vAt ), a = d > .0001 ? atan( vAt.y, vAt.x ) : 0., shore = ( .3 + .04 * sin( a * 2. + seed ) + .03 * sin( a * 3. - seed * 2. ) + .014 * sin( a * 7. + seed * 5. ) ) * spread, wet = 1. - smoothstep( shore - .012, shore, d );
  float tilt = - .5 * smoothstep( shore - .035, shore, d ); // it is round at its shore
  for ( int i = 0; i < 2; i ++ ) { float t = fract( time * .55 + float( i ) * .5 + seed ), x = ( d - t * .4 ) / .03; tilt += .16 * sin( x * 3. ) * exp( - x * x ) * ( 1. - t ) * smoothstep( 0., .1, t ); }
  vec2 out_ = vAt / max( d, .001 ); vec3 n = normalize( vec3( - out_.x * tilt, 1., - out_.y * tilt ) ), v = normalize( vEye ), r = reflect( - v, n ), to = vec3( lean.x - vAt.x, high, lean.y - vAt.y );
  float past = length( to - r * max( dot( to, r ), 0. ) ), film = .16 + .84 * pow( clamp( 1. - dot( n, v ), 0., 1. ), 3. ), lit = pow( max( 1. - d / .85, 0. ), 2.6 ) * near;
  float drop = ( 1. - smoothstep( .15, .19, past ) ) * ( .25 + .75 * smoothstep( .08, .17, past ) ) + .3 * exp( - past * 7. );
  gl_FragColor = vec4( tone * ( lit * .13 * ( 1. - .5 * wet ) + wet * drop * film ) + vec3( .5, .58, .62 ) * wet * film * smoothstep( .1, .9, r.y ) * .02, wet * .45 );
}`,
}

export function createPickups(ctx: Ctx, look: Look, bits: Bits): Pickups {
  const kinds: PickupId[] = ['fullcrate', 'deadcalm', 'doublescrip', 'boards'],
    base = kinds.map(k => things(look, k)),
    drops: Drop[] = []
  const ball = new THREE.IcosahedronGeometry(0.17, 2),
    flat = new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2),
    up = new THREE.Vector3(0, 1.5, 0),
    eye = new THREE.Vector3(),
    ahead = new THREE.Vector3(),
    turn = new THREE.Quaternion(),
    time = { value: 0 }
  // Every place in the pool has its own, because each fades for itself. The programs are shared.
  const water = (
    name: string,
    of: { vertexShader: string; fragmentShader: string },
    uniforms: Record<string, THREE.IUniform>,
  ) => new THREE.ShaderMaterial({ name: `stations:${name}`, ...of, ...WATER, uniforms: { time, ...uniforms } })
  const sheet = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
  sheet.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.25, 0), 1.8)
  // Each place in the pool has all four things in it from the start, so that a drop makes nothing new.
  for (let i = 0; i < PICKUPS.most; i++) {
    const group = new THREE.Group(),
      items = base.map(b => b[i]),
      tone = new THREE.Color(),
      u = {
        tone: { value: tone },
        wet: { value: 1 },
        high: { value: 1 },
        size: { value: 1 },
        near: { value: 1 },
        spread: { value: 1 },
        seed: { value: i * 1.7 },
      },
      lean = { value: new THREE.Vector2() }
    const shell = new THREE.Mesh(ball, water('drop', SKIN, { tone: u.tone, wet: u.wet })),
      air = new THREE.Mesh(sheet, water('air', AIR, { lean, tone: u.tone, high: u.high, size: u.size, seed: u.seed })),
      pool = new THREE.Mesh(
        flat,
        water('pool', POOL, { lean, tone: u.tone, high: u.high, near: u.near, seed: u.seed, spread: u.spread }),
      )
    group.name = 'pickup'
    group.visible = false
    shell.renderOrder = 3
    air.renderOrder = 2
    group.add(...items, shell)
    pool.name = 'pickup-pool'
    air.name = 'pickup-air'
    pool.visible = air.visible = false
    pool.renderOrder = 1
    look.root.add(group, pool, air)
    drops.push({
      id: -1,
      kind: 'fullcrate',
      at: new THREE.Vector3(),
      left: 0,
      age: 0,
      group,
      items,
      shell,
      air,
      pool,
      tone,
      u,
      lean: lean.value,
      used: false,
      taken: -1,
      from: new THREE.Vector3(),
    })
  }
  const free = (id: number) => {
    for (const d of drops) if (d.used && d.id === id) return d
    return null
  }
  const clear = (d: Drop) => {
    d.used = d.group.visible = d.pool.visible = d.air.visible = false
    d.taken = -1
  }
  /** Its time is up: what is left of it falls on the floor. */
  function lost(d: Drop) {
    bits.burst('drop', 10, d.group.position, up, 0.8, d.at.y, 0.08)
    clear(d)
  }
  ctx.bus.on('pickup:drop', e => {
    let d = free(e.id) ?? drops.find(x => !x.used && x.taken < 0) ?? drops.find(x => !x.used)
    if (!d) {
      d = drops[0]
      for (const x of drops) if (x.left < d.left) d = x
    }
    d.id = e.id
    d.kind = e.pickup
    d.at.copy(e.at)
    d.age = 0
    d.left = e.seconds ?? PICKUPS.life
    d.used = true
    d.taken = -1
    d.group.position.copy(d.at).y += 0.25
    d.items.forEach((o, i) => {
      o.visible = kinds[i] === d.kind
      o.position.set(0, 0, 0)
    })
  })
  ctx.bus.on('pickup:take', e => {
    const d = free(e.id)
    if (!d) return
    d.used = false
    d.taken = 0
    d.from.copy(d.group.position)
    bits.burst('drop', 26, d.from, up, 1.3, d.at.y, 0.12)
  })
  ctx.bus.on('pickup:gone', e => {
    const d = free(e.id)
    if (d) lost(d)
  })

  /** What is left of a drop after it was taken, p from 0 to 1: its water flies apart, and the thing goes to the hands. */
  function give(d: Drop, p: number) {
    const go = clamp(p) ** 1.6,
      out = smooth(p, 0, 0.75)
    d.group.position.copy(d.from)
    d.shell.scale.setScalar(1 + 1.3 * out)
    // In front of the eye and under it, which is out of the picture.
    eyes(ctx, eye, turn)
    eye.add(ahead.set(0, 0, -0.35).applyQuaternion(turn))
    eye.y -= 0.6
    eye.sub(d.from)
    for (const o of d.items)
      o.position.set(eye.x * go, eye.y * go + 0.35 * Math.sin(Math.PI * Math.min(1, p * 1.15)) * (1 - p), eye.z * go)
    d.u.wet.value = 1 - out
    return (1 - out) * 0.8
  }
  return {
    shown: () => drops.filter(d => d.used).map(d => d.id),
    reset() {
      for (const d of drops) clear(d)
    },
    step(dt) {
      for (const d of drops)
        if (d.used) {
          d.age += dt
          d.left -= dt
          if (d.left <= 0) lost(d)
        } else if (d.taken >= 0 && (d.taken += dt) >= PICKUPS.take) clear(d)
    },
    frame(t) {
      time.value = t
      const late = ctx.now - t,
        calm = !!ctx.settings.fewerFlashes
      for (const d of drops)
        if (d.used || d.taken >= 0) {
          const rise = smooth(d.age - late, 0, 0.5),
            left = d.left + late
          let bright: number
          if (d.taken >= 0) bright = give(d, clamp((d.taken - late) / PICKUPS.take))
          else {
            const high = mix(PICKUPS.low, PICKUPS.height, smooth(left, 0, PICKUPS.end))
            d.group.position.set(
              d.at.x,
              d.at.y + 0.25 + (high - 0.25) * rise + Math.sin(t * 1.8 + noise(d.id) * 6) * 0.04 * rise,
              d.at.z,
            )
            // It wants to be taken: from 2.6 m on it leans towards whoever comes.
            const p = ctx.player.position,
              dx = p.x - d.at.x,
              dz = p.z - d.at.z,
              off = Math.hypot(dx, dz),
              lean = ((PICKUPS.lean * rise * smooth(off, 2.6, 1)) / Math.max(off, 1e-3)) * smooth(off, 0, 0.3)
            d.group.position.x += dx * lean
            d.group.position.z += dz * lean
            d.shell.scale.setScalar(1)
            d.u.wet.value = 1
            bright = light(left, calm) * rise
          }
          d.group.visible = d.pool.visible = d.air.visible = true
          // From the other end of the hall it is drawn larger, and its glow more so, or it would be four pixels among the lamps.
          const far = d.group.position.distanceTo(ctx.camera.position),
            grow = 1 + 0.6 * smooth(far, 4, 14)
          d.u.size.value = 1 + 1.2 * smooth(far, 4, 14)
          d.group.scale.setScalar(
            grow * (0.3 + 0.7 * rise) * (d.taken >= 0 ? 1 : 0.75 + 0.25 * smooth(left, 0, PICKUPS.end)),
          )
          // The thing looks at the player, and sways.
          const { x, y, z } = d.group.position,
            c = ctx.camera.position,
            yaw = Math.atan2(c.x - x, c.z - z) + Math.sin(t * 1.3 + d.id) * 0.38,
            tip = clamp(Math.atan2(c.y - y, Math.hypot(c.x - x, c.z - z)), -0.5, 0.5)
          for (const o of d.items) {
            o.rotation.set(-tip * 0.8, yaw, Math.sin(t * 0.9 + d.id * 2) * 0.09, 'YXZ')
            o.scale.setScalar(THING)
          }
          d.tone.setHex(PICKUPS.glow[d.kind]).multiplyScalar(bright)
          // The nearer it hangs to the floor, the stronger is its light there. The puddle runs out of it in its first second.
          d.u.high.value = Math.max(0.15, y - d.at.y)
          d.u.near.value = 1 / Math.sqrt(clamp((y - d.at.y) / PICKUPS.height, 0.3, 1.2))
          d.u.spread.value = (0.25 + 0.75 * smooth(d.age - late, 0.1, 1.2)) * (d.taken >= 0 ? d.u.wet.value : 1)
          d.pool.position.set(d.at.x, d.at.y + 0.014, d.at.z)
          d.air.position.copy(d.at)
          d.lean.set(x - d.at.x, z - d.at.z)
        }
    },
  }
}
