// One material for the whole part, whatever a shape is made of, and one drawn sheet with every sign, tag and label on it.
import * as THREE from 'three'
import type { Ctx } from '../contract.ts'
import { isPhone, releaseBytes } from '../core/phone.ts'
import { Batch } from './batch.ts'
import type { Mat } from './build.ts'
import { readShapes, type Shapes } from './sculpt.ts'
import { readSolids, type Solids } from './solids.ts'

/** A rectangle of the sheet, in uv. */
export interface Rect {
  u0: number
  v0: number
  u1: number
  v1: number
}

/** The height of that canvas. It is no square any more since two boards more hang on the walls. */
export const HIGH = 2560

/** Signs are drawn when they are first asked for, onto one canvas that every sign shares. */
export class Sheet {
  readonly texture: THREE.Texture
  private readonly g: CanvasRenderingContext2D | null
  /** Rows of the sheet. A picture goes into the row whose height it wastes least, or starts a new one. */
  private readonly rows: { x: number; y: number; h: number }[] = []
  private bottom = 4
  private readonly known = new Map<string, Rect>()
  /** Pictures are measured on a sheet of `size` by `high`. A smaller scale keeps their places and draws them coarser. */
  readonly size: number
  private readonly scale: number
  readonly high: number
  constructor(size = 2048, scale = 1, high = size) {
    this.size = size
    this.scale = scale
    this.high = high
    const canvas = typeof document === 'undefined' ? null : document.createElement('canvas')
    if (canvas) {
      canvas.width = size * scale
      canvas.height = high * scale
    }
    this.g = canvas?.getContext('2d') ?? null
    this.texture = canvas ? new THREE.CanvasTexture(canvas) : new THREE.Texture()
    this.texture.colorSpace = THREE.SRGBColorSpace
    this.texture.anisotropy = 8
  }
  /** draw gets a clean area of w x h pixels with its origin at the top left. */
  picture(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): Rect {
    const old = this.known.get(key)
    if (old) return old
    let row: (typeof this.rows)[number] | null = null
    for (const r of this.rows) if (r.h >= h && r.x + w + 4 <= this.size && (!row || r.h < row.h)) row = r
    // Far too low for that row: better a row of its own, while there is room for one.
    if ((!row || row.h > h * 1.5) && this.bottom + h + 4 <= this.high) {
      row = { x: 4, y: this.bottom, h }
      this.rows.push(row)
      this.bottom += h + 6
    }
    if (!row) {
      console.error(`stations: no room on the sheet for ${key}`)
      return { u0: 0, v0: 0, u1: 0.001, v1: 0.001 }
    }
    const { x, y } = row,
      g = this.g
    row.x += w + 6
    if (g) {
      g.save()
      g.scale(this.scale, this.scale)
      g.beginPath()
      g.rect(x - 2, y - 2, w + 4, h + 4)
      g.clip()
      g.translate(x, y)
      draw(g, w, h)
      g.restore()
      this.texture.needsUpdate = true
    }
    const s = this.size,
      t = this.high,
      r = { u0: x / s, u1: (x + w) / s, v0: 1 - (y + h) / t, v1: 1 - y / t }
    this.known.set(key, r)
    return r
  }
}

/** What a shape is made of. The number goes to every vertex, so that one mesh can be of anything. */
export const KIND: Record<Exclude<Mat, 'decal'>, number> = {
  wood: 0,
  paint: 1,
  steel: 2,
  brass: 3,
  sign: 4,
  glow: 5,
  plain: 6,
  wet: 7,
  bright: 8,
  frost: 9,
  rubber: 10,
  hide: 11,
  pane: 12,
  glove: 13,
}

/**
 * A lump of noise in space with its slope, for things that no picture lies flat on: x is 0 to 1, and yzw how fast it grows along each axis.
 * The slope times how the place changes from pixel to pixel bends the normal, and that is right for every pixel by itself.
 */
const LUMPS = /* glsl */ `
float die( vec3 p ) { p = fract( p * .1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
vec4 lump( vec3 p ) {
  vec3 i = floor( p + 400. ), f = p + 400. - i, u = f * f * ( 3. - 2. * f ), d = 6. * f * ( 1. - f );
  float a = die( i ), b = die( i + vec3( 1., 0., 0. ) ), c = die( i + vec3( 0., 1., 0. ) ), e = die( i + vec3( 1., 1., 0. ) ), g = die( i + vec3( 0., 0., 1. ) ), h = die( i + vec3( 1., 0., 1. ) ), j = die( i + vec3( 0., 1., 1. ) ), k = die( i + 1. );
  float x = b - a, y = c - a, z = g - a, xy = a - b - c + e, yz = a - c - g + j, zx = a - b - g + h, all = b + c + g - a - e - j - h + k;
  return vec4( a + x * u.x + y * u.y + z * u.z + xy * u.x * u.y + yz * u.y * u.z + zx * u.z * u.x + all * u.x * u.y * u.z,
    d * vec3( x + xy * u.y + zx * u.z + all * u.y * u.z, y + yz * u.z + xy * u.x + all * u.z * u.x, z + zx * u.x + yz * u.y + all * u.x * u.y ) );
}
/** The same as sharp ridges: 1 on top of one. */
vec4 ridge( vec3 p ) { vec4 n = lump( p ); float s = n.x > .5 ? - 2. : 2.; return vec4( 1. - abs( n.x * 2. - 1. ), s * n.yzw ); }`

// The kind of a surface is the same at all corners of a triangle. It is not `flat` for all that: Metal takes the value of the first corner and not of the last,
// so a browser on a Mac has to write a new list of corners for every piece in every picture, and the memory of a small one is gone in a second.
/** How many metres of a surface a pixel shows, from what its place changes by to the next one. */
const PIXEL = (x: string, y: string) =>
  `min( length( ${x} ), length( ${y} ) ) * .6 + max( length( ${x} ), length( ${y} ) ) * .4`
/**
 * Rime close by: grains of a few millimetres, each with a face of its own that glints for itself, and dark blue between them. m is the place in metres.
 * tilt is which way its face leans, gap 0 between the grains and 1 on them, one a number of its own for each. From afar the grains go and leave their mean: px is how many metres a pixel is wide there, taken outside of any branch.
 */
const GRAINS = /* glsl */ `
vec2 dice( vec2 p ) { p = fract( p * vec2( .1031, .1030 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.xx + p.yx ) * p.xy ); }
void grains( vec2 m, float px, float many, out vec2 tilt, out float gap, out float one ) {
  vec2 p = m * many + 300., i = floor( p ), f = p - i, way = vec2( 0. ), own = way; float a = 9., b = 9.;
  for ( int y = - 1; y <= 1; y ++ ) for ( int x = - 1; x <= 1; x ++ ) { vec2 g = vec2( x, y ), o = dice( i + g ), r = g + o - f; float d = dot( r, r ); if ( d < a ) { b = a; a = d; way = r; own = o; } else b = min( b, d ); }
  float near = 1. - smoothstep( .35, 1.1, px * many ); one = mix( .5, own.x, near ); tilt = ( ( own - .5 ) * 1.3 - way * .9 ) * near; gap = mix( .8, smoothstep( .02, .3, sqrt( b ) - sqrt( a ) ), near );
}`
const SURFACE = /* glsl */ `
  int kind = int( vKind + .5 );
  vec2 st = vMapUv, gx = dFdx( st ), gy = dFdy( st ); float px = ${PIXEL('gx', 'gy')};
  vec3 skin = vColor.rgb, relief = vec3( .5, .5, 1. );
  float rough = 1., metal = 0., bump = 1.;
  vec3 grow = vec3( 0. ), sx = dFdx( vSpot ), sy = dFdy( vSpot ); float wide = ${PIXEL('sx', 'sy')}; // how a relief in space rises along each axis
  if ( kind == 0 || kind == 7 ) {
    skin *= textureGrad( woodA, st, gx, gy ).rgb; relief = textureGrad( woodB, st, gx, gy ).rgb; rough = relief.b;
    #ifdef CRATE_PLANK
      // The same scan at fibre scale, with the broad colour subtracted. Keep
      // the grain running lengthwise and fade it before it reaches a pixel.
      float detail = 1. - smoothstep( .0007, .0028, px );
      vec2 fine = st * vec2( 3., 2. ) + vec2( .18, .37 );
      vec2 dx = gx * vec2( 3., 2. ), dy = gy * vec2( 3., 2. );
      vec3 pores = textureGrad( woodB, fine, dx, dy ).rgb;
      float fibre = clamp( ( pores.b - textureGrad( woodB, fine, dx * 7., dy * 7. ).b ) * 2., -.35, .35 ) * detail;
      float edge = vAcross.y - abs( vAcross.x );
      float wear = ( 1. - smoothstep( .001, .012, edge + .008 * fibre ) ) * ( 1. - smoothstep( .004, .016, wide ) );
      // Rain carries iron down from each nail. Vary its width with the grain.
      vec2 hole = dot( vHoles.xy, vHoles.xy ) < dot( vHoles.zw, vHoles.zw ) ? vHoles.xy : vHoles.zw;
      float wet = length( hole * vec2( 1., hole.y < 0. ? .41 : 1. ) );
      float rust = 1. - smoothstep( .006, .025, wet * ( 1. + fibre ) );
      skin *= vec3( 1.58, 1.45, 1.29 ) * ( 1. + fibre );
      skin = mix( skin, skin * vec3( 1.24, 1.15, 1.03 ) + vec3( .044, .025, .011 ), wear );
      skin *= mix( vec3( 1. ), vec3( .49, .22, .10 ), rust );
      relief.xy += ( pores.xy - .5 ) * .3 * detail;
      rough = clamp( rough + fibre * .14 + wear * .11 - rust * .09, .51, .97 );
      bump = mix( .48, .91, detail ) * ( 1. - .63 * wear );
    #endif
    if ( kind == 7 ) { skin *= .5; rough = .14 + .5 * smoothstep( .55, 1., rough ); } // soaked: darker, and it shines
  } else if ( kind == 1 ) {
    // vColor.a is how much of it is rust. The tint goes on the paint and not on the rust.
    vec3 scan = textureGrad( paintA, st, gx, gy ).rgb; relief = textureGrad( paintB, st, gx, gy ).rgb;
    float hi = max( max( scan.r, scan.g ), scan.b ), orange = smoothstep( .3, .8, ( hi - min( min( scan.r, scan.g ), scan.b ) ) / max( hi, .001 ) );
    float cut = 1. - vColor.a, rust = smoothstep( cut - .03, cut + .03, relief.b ) * step( .002, vColor.a ), stain = smoothstep( cut - .34, cut, relief.b ) * step( .002, vColor.a );
    vec3 paint = mix( scan, vec3( .5 ), orange ) * skin * mix( vec3( 1. ), vec3( .6, .43, .3 ), stain * .6 );
    skin = mix( paint, mix( vec3( .2, .075, .025 ), scan * vec3( .5, .5, .6 ) + .008, orange ) * ( .3 + .7 * max( max( skin.r, skin.g ), skin.b ) ), rust );
    rough = mix( .4 + .2 * stain, .88, rust ); bump = mix( .3, 1., rust );
  } else if ( kind == 2 ) {
    vec3 scan = textureGrad( steelA, st, gx, gy ).rgb; relief = textureGrad( steelB, st, gx, gy ).rgb; rough = relief.b;
    float hi = max( max( scan.r, scan.g ), scan.b ); metal = .7 * ( 1. - smoothstep( .1, .8, ( hi - min( min( scan.r, scan.g ), scan.b ) ) / max( hi, .001 ) ) );
    skin *= scan;
  } else if ( kind == 3 ) {
    relief = textureGrad( paintB, st * 1.7, gx * 1.7, gy * 1.7 ).rgb; float dull = smoothstep( .45, 1., relief.b );
    skin *= mix( vec3( .60, .36, .085 ), vec3( .23, .13, .045 ), dull ); rough = .24 + .3 * dull; metal = .92; bump = .25;
  } else if ( kind == 4 || kind == 12 ) { skin *= textureGrad( map, st, gx, gy ).rgb; rough = kind == 4 ? .6 : .24; }
  else if ( kind == 5 ) skin = vec3( 0. );
  else if ( kind == 6 ) rough = vColor.a;
  else if ( kind == 8 ) { relief = textureGrad( woodB, st, gx, gy ).rgb; skin *= vec3( .66, .67, .66 ); rough = .2 + .25 * relief.b; metal = .9; bump = .12; }
  else if ( kind == 9 ) { // grown out of small crystals, large ones and small ones on them
    vec2 big, fine; float gap, chink, one, two; grains( st, px, 62., big, gap, one ); grains( st, px, 210., fine, chink, two );
    relief.xy = clamp( .5 + ( big * .3 + fine * .46 ) * .5, 0., 1. ); skin *= mix( vec3( .3, .42, .52 ), vec3( .78, .82, .84 ), .3 + .22 * gap + .48 * chink ) * ( .7 + .36 * two + .1 * one ); rough = .25 + .5 * two; bump = 1.; }
  else if ( kind == 10 ) { // thick rubber out of a mould: soft wrinkles, pips on palm and fingers to grip with, ribs over the hem. Its uv is where it lies in the glove. vColor.a is how wrinkled
    float close = 1. - smoothstep( .3, 1., wide * 90. ), mid = 1. - smoothstep( .3, 1., wide * 40. ), near = 1. - smoothstep( .2, .7, px * 150. );
    vec4 dent = lump( vSpot * 17. ), fold = lump( vSpot.yzx * vec3( 62., 34., 34. ) + dent.x * 2. ), fine = lump( ( vSpot.zxy + vSpot.xyz * .6 ) * 90. + dent.x * 3. ), film = lump( vSpot * vec3( 9., 4., 9. ) + 7. ), run = lump( vSpot * vec3( 60., 7., 60. ) + 31. );
    grow = dent.yzw * 17. * .004 + vColor.a * ( ( fold.yzw * vec3( 62., 34., 34. ) ).zxy * .0018 * mid + ( ( fine.yzw * 90. ).yzx + fine.yzw * 54. ) * .0004 * close );
    // Pips in rows that stand between each other, 6 mm apart.
    vec2 q = vec2( st.x * 165., st.y * 190. ); q.x += .5 * mod( floor( q.y ), 2. ); q = fract( q ) - .5; float r = length( q ), grip = near * smoothstep( .44, .48, st.y ) * smoothstep( .3, .5, vColor.a ), pip = 1. - smoothstep( .2, .36, r );
    float rib = near * ( 1. - smoothstep( .118, .124, st.y ) ) * smoothstep( .055, .06, st.y ) * smoothstep( .3, .5, vColor.a );
    relief.xy = clamp( .5 + vec2( q / max( r, .05 ) * smoothstep( .16, .26, r ) * ( 1. - smoothstep( .3, .42, r ) ) * grip * .3 ) + vec2( 0., - .3 * cos( st.y * 560. ) * rib ), 0., 1. );
    float dirt = clamp( .75 * smoothstep( .5, .85, run.x ) + .5 * ( 1. - smoothstep( .1, .45, fold.x ) ) * mid * vColor.a, 0., 1. ) * .55 + .3 * grip * ( 1. - pip ) + .2 * rib * ( .5 - .5 * sin( st.y * 560. ) );
    skin = mix( skin * ( .92 + .16 * dent.x ), skin * vec3( .34, .28, .22 ), clamp( dirt, 0., 1. ) ); skin = mix( skin, vec3( .5, .46, .38 ), .26 * smoothstep( .55, .85, film.x ) );
    rough = mix( .3, .58, smoothstep( .35, .8, film.x ) ) + .25 * dirt; }
  else if ( kind == 11 ) { // thick leather: a grain of small cells, long creases, scuffs, burns, and fat where hands were wiped. Past 5 along u lies its binding, with a seam in it
    float bound = step( 5., st.x ), close = 1. - smoothstep( .3, 1., px * 260. ), gap, one; vec2 lie; grains( st, px, 260., lie, gap, one );
    vec4 crease = ridge( vSpot * vec3( 11., 7., 11. ) + 3. ), thin = ridge( vSpot * vec3( 42., 26., 42. ) + crease.x * 2. ), blot = lump( vSpot * vec3( 8., 5., 8. ) + 21. ), spark = lump( vSpot * 34. + 50. );
    float line = smoothstep( .8, 1., crease.x ), hair = smoothstep( .86, 1., thin.x ), fat = smoothstep( .45, .8, blot.x ), burn = smoothstep( .8, .9, spark.x ) * ( 1. - bound );
    relief.xy = clamp( .5 + lie * .16 * close, 0., 1. ); grow = - crease.yzw * vec3( 11., 7., 11. ) * .008 * line - thin.yzw * vec3( 42., 26., 42. ) * .002 * hair;
    skin *= mix( .55, 1., gap ) * ( .85 + .3 * one ) * mix( 1., .55, fat ) * ( 1. - .8 * burn ); skin = mix( skin, skin * 1.5 + vec3( .035, .026, .018 ), max( line, .6 * hair ) * ( 1. - fat ) );
    rough = mix( .74, .38, fat ) + .1 * ( 1. - gap );
    if ( bound > .5 ) { skin *= .55; float along = abs( fract( st.y * 95. ) - .5 ), off = abs( st.x - 10. ) , stitch = ( 1. - smoothstep( .3, .38, along ) ) * ( 1. - smoothstep( .0009, .0017, off ) ) * ( 1. - smoothstep( .3, 1., px * 200. ) ); skin = mix( skin * ( 1. - .5 * ( 1. - smoothstep( .001, .004, off ) ) ), vec3( .42, .34, .2 ), stitch ); }
  }
  else if ( kind == 13 ) { // what the player wears, as near to the eye as the gun is. vColor.a: 1 is the rubber of the gloves, a fine pebbled grip under a film of water, and 0 the oilskin of the sleeves
    float close = 1. - smoothstep( .25, .8, wide * 800. ), mid = 1. - smoothstep( .25, .8, wide * 230. ), sleeve = 1. - smoothstep( .4, .6, vColor.a );
    vec4 film = lump( vSpot * 48. + 9. ), stain = lump( vSpot * 85. + 40. ), fold = lump( vSpot * vec3( 230., 150., 230. ) + film.x * 3. ), pebble = lump( vSpot * 800. );
    float wet = smoothstep( .3, .8, film.x ), dirt = smoothstep( .62, .9, stain.x );
    grow = fold.yzw * vec3( 230., 150., 230. ) * mix( .0003, .00035, sleeve ) * mid + pebble.yzw * 800. * .0001 * ( 1. - .5 * wet ) * close;
    float worn = lump( vSpot * 310. + stain.x * 4. ).x, pale = smoothstep( .45, .8, worn ) * mid * smoothstep( .3, .7, stain.y * .5 + .5 );
    skin *= ( 1. - .3 * dirt ) * ( .84 + .3 * fold.x * mid + .2 * ( pebble.x - .5 ) * close ) * ( 1. + .5 * pale * ( 1. - sleeve ) );
    rough = mix( .42 - .2 * wet + .16 * dirt, .7 - .24 * wet, sleeve ) + .05 * ( pebble.x - .5 ) * close; }
  // Milk glass with no light behind it is grey: most of what falls on it goes through.
  diffuseColor.rgb *= kind == 12 ? skin * vec3( .27, .29, .3 ) : skin;`
const PARS =
  'uniform sampler2D woodA, woodB, paintA, paintB, steelA, steelB; varying float vKind; varying vec3 vSpot;' +
  GRAINS +
  LUMPS

/** Thin rime on a decal. The picture only says how much of it there is, and the grains are made here: where there is less, there are fewer of them. */
const HOAR = /* glsl */ `
  vec2 lean = vec2( 0. ), m = vMapUv * vKind * 10., mx = dFdx( m ), my = dFdy( m ); float px = ${PIXEL('mx', 'my')};
  if ( vKind > .5 && vKind < 4.5 && diffuseColor.a > .004 ) {
    vec2 clump, big, fine; float a, b, gap, chink, one, two, much = diffuseColor.a; grains( m + 1.3, px, 24., clump, a, b ); much = smoothstep( .22, .78, much + ( b - .5 ) * .5 * smoothstep( 0., .3, much ) );
    grains( m, px, 62., big, gap, one ); grains( m + 3.7, px, 210., fine, chink, two );
    float some = smoothstep( -.1, .1, much * 1.2 - one ) * ( .55 + .45 * gap ), dust = smoothstep( -.12, .12, much * 1.35 - two ) * chink, near = 1. - smoothstep( .35, 1.1, px * 62. );
    diffuseColor.a = mix( much, max( some * ( .6 + .4 * chink ), dust * .85 ), near ) * smoothstep( .02, .14, much ); diffuseColor.rgb *= mix( vec3( .6, .7, .78 ), vec3( .92 ), max( .3 * gap + .7 * chink, 1. - much ) ) * ( .78 + .3 * two ); lean = ( big * some * .5 + fine ) * .4;
  }`

/** How rough weed is. Nothing else that is plain is so wet, and light goes through it as through ice. */
export const WEED = 0.2
/**
 * In place of the colours of three.js: each piece of the batch has one of its own (see Batch.dim), and that is not for its paint. It says how much the lamp gives
 * that it was made with, and how much glows on it what glows. A picture that is nothing but light gets thinner by it and not black.
 */
const DIMMED = /* glsl */ `vColor = color; vec3 dim = vec3( 1. );
#ifdef USE_BATCHING_COLOR
  dim = getBatchingColor( getIndirectIndex( gl_DrawID ) );
#endif
if ( kind > 4.5 && kind < 5.5 ) vColor.rgb *= dim;`
/** For what light goes through, ice and thin splinters: what is turned away from the lamp still gets some, from above and from where it is seen. */
export const THROUGH = 'normal = normalize( normal + .6 * normalize( vViewPosition ) + .6 * viewMatrix[ 1 ].xyz );'
/**
 * Adds the light of a station's own lamp. Its place comes with every vertex (see Lamp in build.ts), and where a shape has
 * none its colour is black. What hangs under a lamp but is not of this part gets one lamp for all of it, at lampAt in the world.
 */
export function lampLit(shader: { vertexShader: string; fragmentShader: string }, hung = false) {
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>\n${hung ? 'uniform vec3 lampAt; uniform vec4 lampGlow;' : 'attribute vec4 lamp; attribute vec3 lampColor;'} varying vec4 vLamp; varying vec3 vLampColor;`,
    )
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>\n` +
        (hung
          ? `vLamp = vec4( ( viewMatrix * vec4( lampAt, 1. ) ).xyz - mvPosition.xyz, lampGlow.w ); vLampColor = lampGlow.rgb;`
          : `vec3 toLamp = lamp.xyz;
    #ifdef USE_BATCHING
      toLamp = mat3( batchingMatrix ) * toLamp;
    #endif
    vLamp = vec4( mat3( modelViewMatrix ) * toLamp, lamp.w ); vLampColor = lampColor * dim;`),
    )
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec4 vLamp; varying vec3 vLampColor;')
    .replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
    if ( vLamp.w > 0. ) { float d2 = max( dot( vLamp.xyz, vLamp.xyz ), .004 ); vec3 way = vLamp.xyz / sqrt( d2 ), half_ = normalize( way + normalize( vViewPosition ) );
      float lit = vLamp.w * max( dot( normal, way ), 0. ) / d2, gloss = 1. - material.roughness;
      reflectedLight.directDiffuse += vLampColor * lit * ( material.diffuseColor * .32 + material.specularColor * pow( max( dot( normal, half_ ), 0. ), 4. + 60. * gloss * gloss ) * ( .2 + 1.6 * gloss ) ); }`,
    )
}

export interface Look {
  /** Everything that does not see through, and what is painted on it. */
  solid: Batch
  decal: Batch
  sheet: Sheet
  /** The modelled shapes. Empty until load() is done, and when the file is missing. */
  shapes: Shapes
  /** The solids of the gate, and where they belong. Missing until load() is done, and when there is no file. */
  solids: Solids | null
  /** Every station hangs below this. */
  root: THREE.Group
  /** Finds every piece that hangs on one of these by now, and gives back what sets the light of all of them: see Batch.dim. */
  dimmer(...on: THREE.Object3D[]): (c: THREE.Color) => void
  /** False on a slow machine, where pictures are half as wide. */
  fine: boolean
  /** The same surfaces for a mesh of its own: one that is bent, or drawn many times. */
  own(name: string, o?: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial
  load(): Promise<void>
}

const SURFACES = ['woodA', 'woodB', 'paintA', 'paintB', 'steelA', 'steelB'] as const
export function createLook(ctx: Ctx): Look {
  const sheet = new Sheet(2048, ctx.quality === 'low' ? 0.5 : 1, HIGH)
  const one = (r: number, g: number, b: number, srgb: boolean) => {
    const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1)
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.needsUpdate = true
    return t
  }
  const flat = one(128, 128, 200, false),
    uniforms = Object.fromEntries(
      SURFACES.map(k => [k, { value: (k.endsWith('A') ? one(150, 146, 140, true) : flat) as THREE.Texture }]),
    ) as Record<(typeof SURFACES)[number], { value: THREE.Texture }>
  function own(name: string, o: THREE.MeshStandardMaterialParameters = {}) {
    // The two maps are there for what three.js prepares because of them: the uv and the tangent frame.
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: sheet.texture, normalMap: flat, ...o })
    m.name = `stations:${name}`
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float kind; varying float vKind; varying vec3 vSpot;',
        )
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvKind = kind; vSpot = position;')
        .replace('#include <color_vertex>', DIMMED)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${PARS}`)
        .replace('#include <map_fragment>', SURFACE)
        .replace('#include <color_fragment>', '')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
        .replace(
          '#include <normal_fragment_maps>',
          `vec3 mapN = vec3( ( relief.xy * 2. - 1. ) * bump, 0. ); mapN.z = sqrt( max( .04, 1. - dot( mapN.xy, mapN.xy ) ) ); normal = normalize( tbn * mapN ); vec3 ex = - dFdx( vViewPosition ), ey = - dFdy( vViewPosition );\nif ( kind > 9 ) { vec3 one = cross( ey, normal ), two = cross( normal, ex ); float det = dot( ex, one ) * faceDirection; if ( abs( det ) > 1e-12 ) normal = normalize( abs( det ) * normal - sign( det ) * ( dot( grow, sx ) * one + dot( grow, sy ) * two ) ); }\nif ( kind == 6 && vColor.a < ${WEED + 0.01} ) { ${THROUGH} } else if ( kind == 9 ) normal = normalize( normal + .2 * normalize( vViewPosition ) + .42 * viewMatrix[ 1 ].xyz );`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          'if ( kind == 5 ) totalEmissiveRadiance += vColor.rgb; if ( kind == 12 ) totalEmissiveRadiance += skin * vLampColor * vColor.a;',
        )
      lampLit(shader)
    }
    m.customProgramCacheKey = () => 'stations'
    return m
  }
  const paint = new THREE.MeshStandardMaterial({
    name: 'stations:decal',
    vertexColors: true,
    map: sheet.texture,
    roughness: 0.85,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  paint.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float kind; varying float vKind;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvKind = kind;')
      .replace(
        '#include <color_vertex>',
        `${DIMMED}\nif ( kind > 4.5 ) { float most = max( dim.r, max( dim.g, dim.b ) ); vColor = vec4( color.rgb * dim / max( most, .001 ), color.a * most ); }`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vKind; ${GRAINS}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${HOAR}`)
      .replace(
        '#include <normal_fragment_maps>',
        'vec3 across = dFdx( vViewPosition ); if ( vKind > .5 && vKind < 4.5 ) { vec3 dx = normalize( across ), up = normalize( cross( normal, dx ) ); normal = normalize( normal + dx * lean.x + up * lean.y ); }',
      )
      .replace(
        '#include <emissivemap_fragment>',
        'if ( vKind > 4.5 ) { totalEmissiveRadiance += diffuseColor.rgb; diffuseColor.rgb = vec3( 0. ); }',
      )
    lampLit(shader)
  }
  paint.customProgramCacheKey = () => 'stations-decal'
  const root = new THREE.Group()
  root.name = 'stations'
  const shapes: Shapes = new Map()
  return {
    shapes,
    solids: null,
    solid: new Batch(own('solid'), 'stations:solid', true),
    decal: new Batch(paint, 'stations:decal', false),
    sheet,
    root,
    own,
    fine: ctx.quality !== 'low',
    dimmer(...on) {
      const under = (o: THREE.Object3D | null): boolean => !!o && (on.includes(o) || under(o.parent)),
        { solid, decal } = this,
        all = [solid, decal].map(b => b.placed.filter(p => under(p.o)))
      return c => {
        for (const p of all[0]) solid.dim(p, c)
        for (const p of all[1]) decal.dim(p, c)
      }
    },
    async load() {
      const phone = isPhone()
      const file = ctx.assets
        .binary('stations/sculpt.bin')
        .then(b => {
          for (const [k, s] of readShapes(b)) shapes.set(k, s)
          releaseBytes(ctx.assets, 'stations/sculpt.bin')
        })
        .catch((e: Error) => {
          console.info(`Doing without stations/sculpt.bin: ${e.message}`)
        })
      const gate = ctx.assets
        .binary('stations/gate.bin')
        .then(b => {
          this.solids = readSolids(b)
          releaseBytes(ctx.assets, 'stations/gate.bin')
        })
        .catch((e: Error) => {
          console.info(`Doing without stations/gate.bin: ${e.message}`)
        })
      await Promise.all(
        SURFACES.map(async k => {
          const colour = k.endsWith('A'),
            path = `stations/${phone ? 'phone/' : ''}${k.slice(0, -1)}${colour ? '' : '_b'}.webp`,
            t = new THREE.Texture()
          t.flipY = false // it is turned over while it is unpacked, since WebGL leaves an ImageBitmap as it is
          t.wrapS = t.wrapT = THREE.RepeatWrapping
          t.anisotropy = k.startsWith('wood') ? 16 : 8
          if (colour) t.colorSpace = THREE.SRGBColorSpace
          let turn = 0
          /** Unpacks the file, sends it to the graphics card and lets go of what was unpacked, 4 MB each. When the card was lost, once more. */
          const send = async () => {
            const mine = ++turn,
              image = await createImageBitmap(new Blob([await ctx.assets.binary(path)]), {
                imageOrientation: 'flipY',
                premultiplyAlpha: 'none',
              })
            try {
              if (mine === turn) {
                t.image = image
                t.needsUpdate = true
                ctx.renderer.initTexture(t)
              }
            } finally {
              image.close()
            }
          }
          await send().then(
            () => {
              uniforms[k].value = t
              ctx.bus.on('graphics:restored', ({ wait }) => wait(send()))
            },
            (e: Error) => {
              console.info(`Doing without ${path}: ${e.message}`)
            },
          )
        }),
      )
      await file
      await gate
    },
  }
}
