// One material for the whole part, whatever a shape is made of, and one drawn sheet with every sign, tag and label on it.
import * as THREE from 'three'
import type { Ctx } from '../contract.ts'
import { Batch } from './batch.ts'
import type { Mat } from './build.ts'
import { readShapes, type Shapes } from './sculpt.ts'

/** A rectangle of the sheet, in uv. */
export interface Rect { u0: number; v0: number; u1: number; v1: number }

/** Signs are drawn when they are first asked for, onto one canvas that every sign shares. */
export class Sheet {
  readonly texture: THREE.Texture
  private readonly g: CanvasRenderingContext2D | null
  /** Rows of the sheet. A picture goes into the row whose height it wastes least, or starts a new one. */
  private readonly rows: { x: number; y: number; h: number }[] = []
  private bottom = 4
  private readonly known = new Map<string, Rect>()
  /** Pictures are measured on a sheet of `size`. A smaller scale keeps their places and draws them coarser. */
  constructor(readonly size = 2048, private readonly scale = 1) {
    const canvas = typeof document === 'undefined' ? null : document.createElement('canvas')
    if (canvas) canvas.width = canvas.height = size * scale
    this.g = canvas?.getContext('2d') ?? null
    this.texture = canvas ? new THREE.CanvasTexture(canvas) : new THREE.Texture()
    this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 8
  }
  /** draw gets a clean area of w x h pixels with its origin at the top left. */
  picture(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): Rect {
    const old = this.known.get(key); if (old) return old
    let row: (typeof this.rows)[number] | null = null
    for (const r of this.rows) if (r.h >= h && r.x + w + 4 <= this.size && (!row || r.h < row.h)) row = r
    // Far too low for that row: better a row of its own, while there is room for one.
    if ((!row || row.h > h * 1.5) && this.bottom + h + 4 <= this.size) { row = { x: 4, y: this.bottom, h }; this.rows.push(row); this.bottom += h + 6 }
    if (!row) { console.error(`stations: no room on the sheet for ${key}`); return { u0: 0, v0: 0, u1: 0.001, v1: 0.001 } }
    const { x, y } = row, g = this.g; row.x += w + 6
    if (g) { g.save(); g.scale(this.scale, this.scale); g.beginPath(); g.rect(x - 2, y - 2, w + 4, h + 4); g.clip(); g.translate(x, y); draw(g, w, h); g.restore(); this.texture.needsUpdate = true }
    const s = this.size, r = { u0: x / s, u1: (x + w) / s, v0: 1 - (y + h) / s, v1: 1 - y / s }
    this.known.set(key, r)
    return r
  }
}

/** What a shape is made of. The number goes to every vertex, so that one mesh can be of anything. */
export const KIND: Record<Exclude<Mat, 'decal'>, number> = { wood: 0, paint: 1, steel: 2, brass: 3, sign: 4, glow: 5, plain: 6, wet: 7, bright: 8, frost: 9 }

const SURFACE = /* glsl */`
  int kind = int( vKind + .5 );
  vec2 st = vMapUv, gx = dFdx( st ), gy = dFdy( st );
  vec3 skin = vColor.rgb, relief = vec3( .5, .5, 1. );
  float rough = 1., metal = 0., bump = 1.;
  if ( kind == 0 || kind == 7 ) {
    skin *= textureGrad( woodA, st, gx, gy ).rgb; relief = textureGrad( woodB, st, gx, gy ).rgb; rough = relief.b;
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
  } else if ( kind == 4 ) { skin *= textureGrad( map, st, gx, gy ).rgb; rough = .6; }
  else if ( kind == 5 ) skin = vec3( 0. );
  else if ( kind == 6 ) rough = vColor.a;
  else if ( kind == 8 ) { relief = textureGrad( woodB, st, gx, gy ).rgb; skin *= vec3( .66, .67, .66 ); rough = .2 + .25 * relief.b; metal = .9; bump = .12; }
  else if ( kind == 9 ) { // grown out of small crystals: rough, and lit a little from within
    vec3 one = textureGrad( paintB, st * 2.3, gx * 2.3, gy * 2.3 ).rgb, two = textureGrad( steelB, st * 7., gx * 7., gy * 7. ).rgb;
    relief.xy = .5 + ( one.xy + two.xy - 1. ) * .9; skin *= .78 + .4 * two.b; rough = .42 + .3 * one.b; bump = .9; }
  diffuseColor.rgb *= skin;`
const PARS = 'uniform sampler2D woodA, woodB, paintA, paintB, steelA, steelB; flat varying float vKind;'

/** How rough weed is. Nothing else that is plain is so wet, and light goes through it as through ice. */
export const WEED = 0.2
/** For what light goes through, ice and thin splinters: what is turned away from the lamp still gets some, from above and from where it is seen. */
export const THROUGH = 'normal = normalize( normal + .6 * normalize( vViewPosition ) + .6 * viewMatrix[ 1 ].xyz );'
/**
 * Adds the light of a station's own lamp. Its place comes with every vertex (see Lamp in build.ts), and where a shape has
 * none its colour is black. What hangs under a lamp but is not of this part gets one lamp for all of it, at lampAt in the world.
 */
export function lampLit(shader: { vertexShader: string; fragmentShader: string }, hung?: { power: number; tint: string }) {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${hung ? 'uniform vec3 lampAt;' : 'attribute vec4 lamp; attribute vec3 lampColor;'} varying vec4 vLamp; varying vec3 vLampColor;`).replace('#include <project_vertex>', `#include <project_vertex>\n` + (hung
    ? `vLamp = vec4( ( viewMatrix * vec4( lampAt, 1. ) ).xyz - mvPosition.xyz, ${hung.power.toFixed(2)} ); vLampColor = vec3( ${hung.tint} );`
    : `vec3 toLamp = lamp.xyz;
    #ifdef USE_BATCHING
      toLamp = mat3( batchingMatrix ) * toLamp;
    #endif
    vLamp = vec4( mat3( modelViewMatrix ) * toLamp, lamp.w ); vLampColor = lampColor;`))
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vLamp; varying vec3 vLampColor;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    if ( vLamp.w > 0. ) { float d2 = max( dot( vLamp.xyz, vLamp.xyz ), .004 ); vec3 way = vLamp.xyz / sqrt( d2 ), half_ = normalize( way + normalize( vViewPosition ) );
      float lit = vLamp.w * max( dot( normal, way ), 0. ) / d2, gloss = 1. - material.roughness;
      reflectedLight.directDiffuse += vLampColor * lit * ( material.diffuseColor * .32 + material.specularColor * pow( max( dot( normal, half_ ), 0. ), 4. + 60. * gloss * gloss ) * ( .2 + 1.6 * gloss ) ); }`)
}

export interface Look {
  /** Everything that does not see through, and what is painted on it. */
  solid: Batch; decal: Batch
  sheet: Sheet
  /** The modelled shapes. Empty until load() is done, and when the file is missing. */
  shapes: Shapes
  /** Every station hangs below this. */
  root: THREE.Group
  /** The same surfaces for a mesh of its own: one that is bent, or drawn many times. */
  own(name: string, o?: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial
  load(): Promise<void>
}

const SURFACES = ['woodA', 'woodB', 'paintA', 'paintB', 'steelA', 'steelB'] as const
export function createLook(ctx: Ctx): Look {
  const sheet = new Sheet(2048, ctx.quality === 'low' ? 0.5 : 1)
  const one = (r: number, g: number, b: number, srgb: boolean) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t }
  const flat = one(128, 128, 200, false), uniforms = Object.fromEntries(SURFACES.map(k => [k, { value: (k.endsWith('A') ? one(150, 146, 140, true) : flat) as THREE.Texture }])) as Record<(typeof SURFACES)[number], { value: THREE.Texture }>
  function own(name: string, o: THREE.MeshStandardMaterialParameters = {}) {
    // The two maps are there for what three.js prepares because of them: the uv and the tangent frame.
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: sheet.texture, normalMap: flat, ...o }); m.name = `stations:${name}`
    m.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind; flat varying float vKind;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvKind = kind;')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`).replace('#include <map_fragment>', SURFACE).replace('#include <color_fragment>', '')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
        .replace('#include <normal_fragment_maps>', `vec3 mapN = vec3( ( relief.xy * 2. - 1. ) * bump, 0. ); mapN.z = sqrt( max( .04, 1. - dot( mapN.xy, mapN.xy ) ) ); normal = normalize( tbn * mapN );\nif ( kind == 9 || kind == 6 && vColor.a < ${WEED + 0.01} ) { ${THROUGH} }`)
        .replace('#include <emissivemap_fragment>', 'if ( kind == 5 ) totalEmissiveRadiance += vColor.rgb;')
      lampLit(shader)
    }
    m.customProgramCacheKey = () => 'stations'
    return m
  }
  const paint = new THREE.MeshStandardMaterial({ name: 'stations:decal', vertexColors: true, map: sheet.texture, roughness: 0.85, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  paint.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind; flat varying float vKind;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvKind = kind;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nflat varying float vKind;').replace('#include <emissivemap_fragment>', 'if ( vKind > 4.5 ) { totalEmissiveRadiance += diffuseColor.rgb; diffuseColor.rgb = vec3( 0. ); }')
    lampLit(shader)
  }
  paint.customProgramCacheKey = () => 'stations-decal'
  const root = new THREE.Group(); root.name = 'stations'
  const shapes: Shapes = new Map()
  return {
    shapes, solid: new Batch(own('solid'), 'stations:solid', true), decal: new Batch(paint, 'stations:decal', false), sheet, root, own,
    async load() {
      const file = ctx.assets.binary('stations/sculpt.bin').then(b => { for (const [k, s] of readShapes(b)) shapes.set(k, s) }).catch((e: Error) => { console.info(`Doing without stations/sculpt.bin: ${e.message}`) })
      await Promise.all(SURFACES.map(async k => {
        const colour = k.endsWith('A'), path = `stations/${k.slice(0, -1)}${colour ? '' : '_b'}.webp`, t = await ctx.assets.texture(path, { srgb: colour, repeat: true }).catch(() => null)
        if (!t) return
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (colour) t.colorSpace = THREE.SRGBColorSpace
        uniforms[k].value = t
      }))
      await file
    },
  }
}
