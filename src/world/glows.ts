import * as THREE from 'three'
import type { Ctx, Glow } from '../contract.ts'
import { LAMPS, SIGNALS, type V3 } from './layout.ts'
import type { Shared } from './shade.ts'

interface GlowList {
  list: readonly Glow[]
  frame(): void
}

const lamp = (
  id: string,
  zone: Glow['zone'],
  at: V3,
  color: V3,
  strong: number,
  reach: number,
  beam?: { dir: V3; inner: number; outer: number },
): Glow => ({
  id,
  zone,
  position: new THREE.Vector3(...at),
  color: new THREE.Color(...color).multiplyScalar(strong / (4 * Math.PI)),
  reach,
  power: 1,
  baked: true,
  ...(beam ? { beam: { dir: new THREE.Vector3(...beam.dir).normalize(), inner: beam.inner, outer: beam.outer } } : {}),
})

const CALM = { power: 0.4, quay: 0.12, grey: 0.5 }
const calmer = (c: THREE.Color, power: number) => {
  const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
  return new THREE.Color(l, l, l).lerp(c, 1 - CALM.grey).multiplyScalar(power)
}

export function createGlowList(ctx: Ctx, power: readonly THREE.Vector3[], shared: Shared): GlowList {
  const { tide: T, red: R, green: G } = SIGNALS,
    bulb = LAMPS.find(l => l.id === 'cold-freezer')!
  const tide = lamp('tide', 'packing', T.at, T.color, T.power, 9, { dir: [-1, -0.42, 0], inner: 0.3, outer: 0.8 }),
    rest = lamp('tide-rest', 'packing', T.at, T.color, T.power, 7)
  const cap = { dir: [0, -1, 0] as V3, inner: Math.acos(0.28), outer: Math.acos(-0.1) },
    red = lamp('port', 'slipway', R.at, R.color, R.power, 15, cap),
    green = lamp('starboard', 'slipway', G.at, G.color, G.power, 14, cap)
  const amber = lamp(
    'amber',
    'cold',
    [bulb.at[0], bulb.at[1] - 0.15, bulb.at[2] + 0.4],
    bulb.color,
    bulb.power * 0.3,
    4.5,
  )
  const fires = LAMPS.filter(l => l.kind === 'fire').map(l =>
    lamp(l.id.replace('boiler-', ''), 'boiler', [l.at[0], l.at[1], l.at[2] + 0.3], l.color, l.power * 0.124, 10, {
      dir: [0, 0.12, 1],
      inner: 0.7,
      outer: 1.5,
    }),
  )
  const turning = shared.wTideLamp.value as THREE.Vector4,
    way = shared.wLanternWay.value as THREE.Vector3[],
    flame = shared.wLanternAt.value as THREE.Vector3[]
  const list = [tide, rest, amber, red, green, ...fires],
    colors = list.map(g => [g.color.clone(), calmer(g.color, g.zone === 'slipway' ? CALM.quay : CALM.power)] as const)
  return {
    list,
    frame() {
      const calm = ctx.settings?.fewerFlashes ? 1 : 0
      list.forEach((g, i) => g.color.copy(colors[i][calm]))
      tide.beam!.dir.set(turning.x, -0.42, turning.y).normalize()
      tide.power = turning.z
      rest.power = turning.w
      red.beam!.dir.copy(way[0])
      green.beam!.dir.copy(way[1])
      red.position.copy(flame[0])
      green.position.copy(flame[1])
      amber.power = power[1].x
      for (const f of fires) f.power = power[2].x
    },
  }
}
