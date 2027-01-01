// The splashes in the air and the ripples on the floor start from the same
// contacts. Only the latter need the floor's per-pixel puddle mask.
import { Vector4, type Vector3 } from 'three'
import type { Ctx } from '../contract.ts'
import { FLOORS } from './layout.ts'

const LIMIT = 6,
  LIFE = 0.92
const floors = FLOORS.filter(f => !f.up && f.y === 0 && (f.surface === 'concrete' || f.surface === 'wood'))

export function createWake(ctx: Ctx) {
  const waves = Array.from({ length: LIMIT }, () => ({ x: 0, z: 0, born: -Infinity, strength: 0 }))
  const wWaves = { value: waves.map(() => new Vector4()) },
    wWaveCount = { value: 0 }

  function find(id: number) {
    return ctx.zombies?.list.find(z => z.id === id)
  }

  function place(x: number, z: number, strength: number, delay: number) {
    // Keep the heavy hits in a crowd. Replace a fading crest before a new
    // one, even during the few frames it takes to spread out from the foot.
    let slot = -1,
      least = strength
    for (let i = 0; i < LIMIT; i++) {
      const w = waves[i]!,
        age = (ctx.now - w.born) / LIFE
      if (age >= 1) {
        slot = i
        break
      }
      const left = w.strength * (1 - Math.max(0, age)) ** 2
      if (left < least) {
        least = left
        slot = i
      }
    }
    if (slot < 0) return
    const w = waves[slot]!
    w.x = x
    w.z = z
    w.strength = strength
    w.born = ctx.now + delay
  }

  function splash(p: Vector3, strength: number, span = 0, yaw = 0) {
    if (Math.abs(p.y) > 0.04 || ctx.player.position.distanceToSquared(p) > 144) return
    for (const f of floors) {
      if (p.x < f.x0 || p.x > f.x1 || p.z < f.z0 || p.z > f.z1) continue
      if (!span) place(p.x, p.z, strength, 0)
      else {
        // Two feet bracing, or one shoulder hitting just before the other.
        const x = span * Math.cos(yaw),
          z = -span * Math.sin(yaw)
        place(p.x - x, p.z - z, strength, 0)
        place(p.x + x, p.z + z, strength * 0.81, 0.04)
      }
      return
    }
  }

  ctx.bus?.on('zombie:step', e => {
    if (e.gait !== 'run' && e.gait !== 'sprint') return
    const z = find(e.id)
    if (z?.state !== 'chase') return
    const boss = ctx.rules?.foreman?.id === e.id
    splash(e.at, (boss ? 0.135 : 0.08) * (e.gait === 'sprint' ? 1.3 : 1))
  })
  ctx.bus?.on('zombie:growl', e => {
    if (e.mood !== 'scream' || ctx.rules?.foreman?.id !== e.id) return
    const z = find(e.id)
    if (z) splash(z.position, 0.17, 0.15, z.yaw)
  })
  ctx.bus?.on('zombie:land', e => {
    if (e.part !== 'body' || e.speed <= 0.5 || (e.surface !== 'wood' && e.surface !== 'concrete')) return
    const z = find(e.id)
    splash(e.at, 0.045 + 0.15 * Math.min(1, e.speed / 4), 0.19, z?.yaw)
  })

  return {
    uniforms: { wWaves, wWaveCount },
    frame(time: number) {
      // Send just centre, travelling radius and signed-slope amplitude.
      // Time follows the simulation, including hit stop and the last kill.
      const scale = ctx.settings?.fewerFlashes ? 0.35 : 1
      let count = 0
      for (let i = 0; i < LIMIT; i++) {
        const w = waves[i]!,
          t = time - w.born
        if (t <= 0 || t >= LIFE) continue
        const radius = 0.055 + t * (1.02 + w.strength * 2.6)
        const slope = w.strength * Math.min(1, t / 0.05) * (1 - t / LIFE) ** 2
        wWaves.value[count++]!.set(w.x, w.z, radius, scale * slope)
      }
      wWaveCount.value = count
    },
    reset() {
      for (const w of waves) w.born = -Infinity
      wWaveCount.value = 0
    },
  }
}

export const WAKE = /* glsl */ `
uniform vec4 wWaves[${LIMIT}];
uniform int wWaveCount;
vec2 wSlope(vec2 p) {
  vec2 slope = vec2(0.0);
  for (int i = 0; i < wWaveCount; i++) {
    vec4 w = wWaves[i];
    vec2 d = p - w.xy;
    float r2 = dot(d, d);
    if (r2 > (w.z + 0.28) * (w.z + 0.28)) continue;
    float r = sqrt(r2), off = r - w.z;
    float envelope = max(0.0, 1.0 - off * off / (0.28 * 0.28));
    slope += d * (w.w * cos(25.0 * off) * envelope * envelope / max(0.055, r));
  }
  // Opposing crests cancel. A pile of bodies can never tip a reflection over.
  return slope * inversesqrt(1.0 + dot(slope, slope) * 25.0);
}
`
