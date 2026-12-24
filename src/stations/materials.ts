// Six materials for the whole part, and one drawn sheet with every sign, tag and label on it.
import * as THREE from 'three'
import type { Ctx } from '../contract.ts'
import type { Mat } from './build.ts'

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
    if (!row) { console.warn(`stations: no room on the sheet for ${key}`); return { u0: 0, v0: 0, u1: 0.001, v1: 0.001 } }
    const { x, y } = row, g = this.g; row.x += w + 6
    if (g) { g.save(); g.scale(this.scale, this.scale); g.beginPath(); g.rect(x - 2, y - 2, w + 4, h + 4); g.clip(); g.translate(x, y); draw(g, w, h); g.restore(); this.texture.needsUpdate = true }
    const s = this.size, r = { u0: x / s, u1: (x + w) / s, v0: 1 - (y + h) / s, v1: 1 - y / s }
    this.known.set(key, r)
    return r
  }
}

/**
 * Paint: the tint goes on the paint and not on the rust, and on nothing twice.
 * Both kinds of patch run before one that somebody else adds later (world.light), because that one calls what was here.
 */
function patch(m: THREE.MeshStandardMaterial, paint: boolean) {
  m.onBeforeCompile = shader => {
    if (paint) shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', RUST)
    lampLit(shader)
  }
  m.customProgramCacheKey = () => paint ? 'stations-paint' : 'stations'
}
const RUST = `
  { float hi = max( max( diffuseColor.r, diffuseColor.g ), diffuseColor.b ), lo = min( min( diffuseColor.r, diffuseColor.g ), diffuseColor.b );
    float rust = smoothstep( .3, .8, ( hi - lo ) / max( hi, .001 ) ), keep = smoothstep( 1. - vColor.a, 1.35 - vColor.a, rust );
    diffuseColor.rgb = mix( mix( diffuseColor.rgb, vec3( .5 ), rust ) * vColor.rgb, diffuseColor.rgb * ( .2 + .5 * max( max( vColor.r, vColor.g ), vColor.b ) ), keep ); }`
/** Adds the light of a station's own lamp (see Lamp in build.ts). Where a shape has none the attribute is absent, and zero. */
export function lampLit(shader: { vertexShader: string; fragmentShader: string }) {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 lamp; attribute vec3 lampColor; varying vec4 vLamp; varying vec3 vLampColor;').replace('#include <project_vertex>', '#include <project_vertex>\nvLamp = vec4( mat3( modelViewMatrix ) * lamp.xyz, lamp.w ); vLampColor = lampColor;')
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vLamp; varying vec3 vLampColor;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    if ( vLamp.w > 0. ) { float d2 = max( dot( vLamp.xyz, vLamp.xyz ), .004 ); vec3 way = vLamp.xyz / sqrt( d2 ), half_ = normalize( way + normalize( vViewPosition ) );
      float lit = vLamp.w * max( dot( normal, way ), 0. ) / d2, gloss = 1. - material.roughness;
      reflectedLight.directDiffuse += vLampColor * lit * ( material.diffuseColor * .32 + material.specularColor * pow( max( dot( normal, half_ ), 0. ), 4. + 60. * gloss * gloss ) * ( .2 + 1.6 * gloss ) ); }`)
}

export type Mats = Record<Mat, THREE.Material>
export interface Look { mats: Mats; sheet: Sheet; load(): Promise<void> }

export function createLook(ctx: Ctx): Look {
  const sheet = new Sheet(2048, ctx.quality === 'low' ? 0.5 : 1)
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o })
  const wood = std({ roughness: 0.9, metalness: 0 }), paint = std({ roughness: 0.55, metalness: 0 }), steel = std({ roughness: 0.6, metalness: 0.75 })
  const brass = std({ color: 0xc79a45, roughness: 0.36, metalness: 0.95 })
  const sign = std({ map: sheet.texture, roughness: 0.6, metalness: 0 })
  const decal = std({ map: sheet.texture, roughness: 0.85, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true })
  for (const m of [wood, paint, steel, brass, sign, decal]) patch(m, m === paint)
  const all: Mats = { wood, paint, steel, brass, sign, decal, glow }
  for (const [name, m] of Object.entries(all)) m.name = `stations:${name}`
  const quiet = (path: string, srgb = false) => ctx.assets.texture(path, { srgb, repeat: true }).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t }, () => null)
  return {
    mats: all, sheet,
    async load() {
      await Promise.all(([['wood', wood], ['paint', paint], ['steel', steel]] as const).map(async ([name, m]) => {
        const [map, normal, arm] = await Promise.all([quiet(`stations/${name}.webp`, true), quiet(`stations/${name}_n.webp`), quiet(`stations/${name}_arm.webp`)])
        if (map) m.map = map
        if (normal) m.normalMap = normal
        if (arm) { m.roughnessMap = m.metalnessMap = arm; m.roughness = 1; m.metalness = name === 'steel' ? 1 : name === 'paint' ? 0.35 : 0 }
        m.needsUpdate = true
      }))
      brass.roughnessMap = paint.roughnessMap; brass.roughness = brass.roughnessMap ? 0.85 : 0.36; brass.needsUpdate = true
    },
  }
}
