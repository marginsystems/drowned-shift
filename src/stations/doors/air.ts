import * as THREE from 'three'
import type { Ctx } from '../../contract.ts'
import type { Size } from './travel.ts'

const DUST = new THREE.Vector4(0.5, 0.42, 0.32, 0.55),
  COLD = new THREE.Vector4(0.62, 0.8, 0.9, 0.42)

const VERTEX = `
attribute float kind; uniform vec2 uSize; uniform float uFew; varying vec3 vP, vAt; varying float vKind, vU;
void main() {
  float u = position.z, z, y, x = position.x; vKind = kind; vU = u;
  if ( kind < .5 ) { z = .1 + 2.6 * u * u; float s = ( .05 + .21 * z ) * ( 1. + z / 3. ); y = position.y * ( 1.3 + ( uSize.y - 1.3 ) * ( 1. + z / 3. ) + s ); x *= uSize.x * .5 * ( 1. + z / 3. ) + s; }
  else if ( kind < 1.5 ) { z = position.y * 3.4; y = .012; x *= uSize.x * .5 * ( 1. + z / 3. ) + ( .05 + .21 * z ) * ( 1. + z / 3. ); }
  else if ( kind < 2.5 ) { z = position.y * 3.6 - .1; y = .04 + .3 * u; x *= uSize.x * .5 + 1.1; }
  else { z = .04 + .1 * u; y = position.y * uSize.y; x *= uSize.x * .5; }
  vP = vec3( x, y, z ); vec4 w = modelMatrix * vec4( vP, 1. ); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
  if ( uFew > .5 && kind < .5 && mod( floor( u * 9. + .5 ), 2. ) > .5 ) gl_Position = vec4( 0. );
}`

const FRAGMENT = `
uniform vec2 uSize; uniform vec4 uGap, uDust; uniform vec3 uGlow; uniform float uT, uStop, uTime, uFew; varying vec3 vP, vAt; varying float vKind, vU;
float hash( vec3 p ) { p = fract( p * .1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
float n( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f *= f * ( 3. - 2. * f );
  return mix( mix( mix( hash( i ), hash( i + vec3( 1, 0, 0 ) ), f.x ), mix( hash( i + vec3( 0, 1, 0 ) ), hash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( hash( i + vec3( 0, 0, 1 ) ), hash( i + vec3( 1, 0, 1 ) ), f.x ), mix( hash( i + vec3( 0, 1, 1 ) ), hash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
float lit( vec3 p, out vec2 q ) {
  float k = 3. / ( 3. + max( p.z, 0. ) ), s = .04 + .21 * max( p.z, 0. ); q = vec2( p.x * k, 1.3 + ( p.y - 1.3 ) * k );
  return smoothstep( uGap.x - s, uGap.x + s, q.x ) * ( 1. - smoothstep( uGap.y - s, uGap.y + s, q.x ) ) * ( 1. - smoothstep( uGap.w - s, uGap.w + s, q.y ) ) * k * k * step( .001, ( uGap.y - uGap.x ) * uGap.w );
}
void main() {
  vec2 q; float l = lit( vP, q ), near = smoothstep( .2, 1.1, length( cameraPosition - vAt ) ), left = 1. - smoothstep( 2.6, 4.3, uT ), a = 0.; vec3 c = vec3( 0. );
  if ( vKind < .5 ) {
    float ray = .5 + .9 * n( vec3( atan( q.y - 1.3, q.x ) * 5., 0., uTime * .15 ) ), air = .3 + 1.2 * n( vAt * 1.9 + vec3( 0., uTime * .2, uTime * .1 ) );
    c = uGlow * l * ray * air * exp( - vP.z * .5 ) * near * mix( 1., .35, smoothstep( .2, 2.2, vP.y ) ) * ( uFew > .5 ? .05 : .025 );
  } else if ( vKind < 1.5 ) c = uGlow * l * exp( - vP.z * .6 ) * ( 1. - smoothstep( 2.4, 3.4, vP.z ) ) * .1 * ( .6 + .7 * n( vAt * 5. ) );
  else if ( vKind < 2.5 ) {
    float far = 3.4 * ( 1. - exp( - max( uT - .42, 0. ) * 1.1 ) ), swirl = n( vec3( vAt.xz * 1.7, uTime * .3 ) + vec3( 0., - uT * .7, vU ) ) * .65 + n( vec3( vAt.xz * 4.6, uTime * .5 - uT ) ) * .35;
    a = ( 1. - smoothstep( far - 1.3, far, vP.z + swirl * .8 ) ) * ( 1. - smoothstep( uSize.x * .32, uSize.x * .5 + .25 + vP.z * .25, abs( vP.x ) + swirl * .3 ) ) * smoothstep( .28 + vU * .3, .8, swirl ) * left * uDust.a * near * step( 0., vP.z );
    c = uDust.rgb * a * ( .1 + .5 * l * uGlow );
  } else {
    float fall = max( uT - .06, 0. ), on = smoothstep( uSize.y - 4.2 * fall * fall - .25, uSize.y - 4.2 * fall * fall, vP.y ) * ( 1. - smoothstep( uStop + .1, uStop + .9, uT ) );
    float grain = n( vec3( vP.x * 5., vP.y * 2.2 + uT * 3.2, vU * 9. ) ) * .62 + n( vec3( vP.x * 26., vP.y * 17. + uT * 24., vU * 5. ) ) * .38;
    a = on * smoothstep( .42, .95, grain + .16 * n( vec3( vP.x * 2.3, uT * 1.4, vU ) ) ) * smoothstep( 0., uSize.y, vP.y + .4 ) * .42 * uDust.a * near; c = uDust.rgb * a * ( .12 + .3 * l * uGlow );
  }
  gl_FragColor = vec4( c, a );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

interface Air {
  readonly mesh: THREE.Mesh
  show(
    size: Size,
    open: THREE.Vector4,
    light: THREE.Color,
    power: number,
    cold: boolean,
    since: number,
    stop: number,
    t: number,
  ): void
}

function sheets(): THREE.BufferGeometry {
  const p: number[] = [],
    kind: number[] = [],
    ix: number[] = []
  const quad = (what: number, u: number, X = 1, Y = 1) => {
    const b = p.length / 3
    for (let j = 0; j <= Y; j++)
      for (let i = 0; i <= X; i++) {
        p.push((i / X) * 2 - 1, j / Y, u)
        kind.push(what)
        if (i && j) {
          const q = b + j * (X + 1) + i,
            o = q - X - 1
          ix.push(o - 1, o, q, o - 1, q, q - 1)
        }
      }
  }
  quad(1, 0)
  for (let i = 0; i < 4; i++) quad(2, i / 3)
  for (let i = 0; i < 2; i++) quad(3, i)
  for (let i = 9; i >= 0; i--) quad(0, i / 9)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 1))
  g.setIndex(ix)
  return g
}

export function createAir(ctx: Ctx): Air {
  const u = {
    uSize: { value: new THREE.Vector2() },
    uGap: { value: new THREE.Vector4() },
    uGlow: { value: new THREE.Vector3() },
    uDust: { value: new THREE.Vector4() },
    uT: { value: 0 },
    uStop: { value: 2 },
    uTime: { value: 0 },
    uFew: { value: 0 },
  }
  const mat = new THREE.ShaderMaterial({
    name: 'stations:air',
    uniforms: u,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
  })
  const mesh = new THREE.Mesh(sheets(), mat)
  mesh.name = 'doors:air'
  mesh.frustumCulled = false
  mesh.renderOrder = 4
  mesh.visible = false
  return {
    mesh,
    show(size, open, light, power, cold, since, stop, t) {
      u.uSize.value.set(size.w, size.h)
      u.uGap.value.copy(open)
      u.uGlow.value.set(light.r, light.g, light.b).multiplyScalar(power)
      u.uDust.value.copy(cold ? COLD : DUST)
      u.uT.value = since
      u.uStop.value = stop
      u.uTime.value = t
      u.uFew.value = Number(ctx.quality === 'low')
      mesh.visible = true
    },
  }
}
