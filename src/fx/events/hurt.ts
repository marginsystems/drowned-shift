import * as THREE from 'three'
import type { Ctx, Events } from '../../contract.ts'
import { HITS, type Look } from '../frame.ts'
import type { Spatter } from '../spatter.ts'
import type { Drips } from './drips.ts'

const way = new THREE.Vector3()

interface Hurt {
  blow(e: Events['player:hurt']): void
  frame(dt: number, playing: boolean, over: boolean, away: boolean): void
  reset(): void
}

export function createHurt(ctx: Ctx, look: Look, spatter: Spatter, drips: Drips): Hurt {
  const hits = Array.from({ length: HITS }, () => ({ x: 0, y: 1, left: 0 }))
  let low = 0

  return {
    blow({ from, damage }) {
      way.copy(from).sub(ctx.player.position).setY(0)
      const yaw = ctx.player.yaw,
        x = way.x * Math.cos(yaw) - way.z * Math.sin(yaw),
        y = -(way.x * Math.sin(yaw) + way.z * Math.cos(yaw)),
        n = Math.hypot(x, y) || 1
      const h = hits.reduce((m, v) => (v.left < m.left ? v : m))
      h.x = x / n
      h.y = y / n
      h.left = Math.min(1.25, 0.55 + damage / 60)
      look.jolt = Math.min(1, 0.35 + damage / 60)
      drips.wet(0.2)
      spatter.blow(h.x, h.y, Math.min(1, damage / 60))
    },
    frame(dt, playing, over, away) {
      const { health, maxHealth } = ctx.player,
        want = playing || over ? 1 - THREE.MathUtils.smoothstep(health / Math.max(1, maxHealth), 0.12, 0.55) : 0
      low += (want - low) * (1 - Math.exp(-dt * (want > low ? 9 : 2.2)))
      look.low = away ? 0 : low
      look.grey += ((over ? 0.85 : 0) - look.grey) * (1 - Math.exp(-dt * 1.6))
      look.jolt = Math.max(0, look.jolt - dt * 4)
      hits.forEach((h, i) => {
        h.left = Math.max(0, h.left - dt * 1.15)
        look.hits[i].set(h.x, h.y, away ? 0 : Math.min(1, h.left * 1.3))
      })
    },
    reset() {
      low = 0
      for (const h of hits) h.left = 0
      look.jolt = look.low = look.grey = 0
    },
  }
}
