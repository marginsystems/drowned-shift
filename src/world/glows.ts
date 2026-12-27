// Which coloured lamps there are, and what each of them does. One strong colour in every room, against a cold night.
import * as THREE from 'three'
import type { Ctx, Glow } from '../contract.ts'

export interface GlowList { list: readonly Glow[]; /** Lets them turn, swing and flicker. Before each picture. */ frame(tide: number): void }

const lamp = (id: string, zone: Glow['zone'], at: [number, number, number], color: [number, number, number], strong: number, reach: number, beam?: { dir: [number, number, number]; inner: number; outer: number }): Glow =>
  ({ id, zone, position: new THREE.Vector3(...at), color: new THREE.Color(...color).multiplyScalar(strong), reach, power: 1, ...(beam ? { beam: { dir: new THREE.Vector3(...beam.dir).normalize(), inner: beam.inner, outer: beam.outer } } : {}) })

/** What is left of a lamp with the setting fewerFlashes: its strength, and how far its colour goes towards grey. A gun that jumps in strong light
 *  is a flash as well, and in saturated red even more so. Whoever changes a lamp measures: `node tools/flashes.mjs --fewer --at shutter,quay`. */
export const CALM = { power: 0.4, quay: 0.12, grey: 0.5 }
const calmer = (c: THREE.Color, power: number) => { const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; return new THREE.Color(l, l, l).lerp(c, 1 - CALM.grey).multiplyScalar(power) }

export function createGlowList(ctx: Ctx, power: readonly THREE.Vector3[]): GlowList {
  const tide = lamp('tide', 'packing', [1.35, 3.45, -2.6], [1, 0.035, 0.02], 90, 17, { dir: [-1, -0.42, 0], inner: 0.3, outer: 0.8 })
  const amber = lamp('amber', 'cold', [-15.3, 2.55, 1.85], [1, 0.33, 0.045], 15, 9)
  const red = lamp('port', 'slipway', [14.2, 4.3, -16.4], [1, 0.05, 0.03], 60, 15), green = lamp('starboard', 'slipway', [21.2, 3.6, -13.2], [0.04, 1, 0.32], 28, 14)
  // The two fire doors. Their light on the walls is in the bake.
  const fires = [7.9, 13.4].map((x, i): Glow => ({ ...lamp('fire-' + (i ? 'east' : 'west'), 'boiler', [x, 1, 13.75], [1, 0.2, 0.025], 17, 10, { dir: [0, 0.12, 1], inner: 0.7, outer: 1.5 }), baked: true }))
  const list = [tide, amber, red, green, ...fires], colors = list.map(g => [g.color.clone(), calmer(g.color, g.zone === 'slipway' ? CALM.quay : CALM.power)] as const)
  return { list, frame(high) {
    const t = Math.max(0, ctx.now), calm = !!ctx.settings?.fewerFlashes
    list.forEach((g, i) => g.color.copy(colors[i]![calm ? 1 : 0]))
    // It turns once in four seconds while a tide runs, and stands still, dim, at slack water.
    const a = calm ? 0 : t * Math.PI / 2; tide.beam!.dir.set(-Math.cos(a), -0.42, Math.sin(a)).normalize(); tide.power = 0.06 + 0.94 * Math.min(1, high * 3)
    amber.power = power[1]!.x; for (const f of fires) f.power = power[2]!.x
    for (const [g, k] of [[red, 1.3], [green, 0]] as const) g.power = calm ? 1 : 0.92 + 0.08 * Math.sin(t * 1.1 + k)
  } }
}
