import { ShaderLib, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import type { Ctx, Gait, ZombieView } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import { buildingMaterial, type Shared } from '../../src/world/shade.ts'
import { createWake } from '../../src/world/wake.ts'

function hall() {
  const bus = createBus()
  const z: ZombieView = { id: 4, position: new Vector3(-11, 0, -5), state: 'chase', health: 80, yaw: 0, gait: 'run' }
  const ctx = {
    now: 0,
    bus,
    zombies: { list: [z] },
    rules: { foreman: { id: 7, maxHealth: 160 } },
    player: { position: new Vector3(-11, 0, -1.2) },
    settings: { fewerFlashes: false },
  }
  const wake = createWake(ctx as unknown as Ctx)
  const step = (gait: Gait = 'run', at = z.position) => bus.emit('zombie:step', { id: z.id, gait, at })
  const land = (speed: number) =>
    bus.emit('zombie:land', { id: z.id, part: 'body', surface: 'concrete', at: z.position, speed })
  const waves = (time: number) => {
    wake.frame(time)
    return wake.uniforms.wWaves.value.slice(0, wake.uniforms.wWaveCount.value).map(w => w.clone())
  }
  return { bus, z, ctx, wake, step, land, waves }
}

describe('a wake in the wet floor', () => {
  it('expands from the planted foot and dies away on simulation time', () => {
    const { step, waves, ctx } = hall()
    const foot = new Vector3(-11.1, 0, -4.7)
    step('run', foot)
    foot.set(12, 3, -8) // a borrowed point can be used again immediately
    const [a] = waves(0.06),
      [b] = waves(0.3)
    expect(a!.x).toBe(-11.1)
    expect(a!.y).toBe(-4.7)
    expect(b!.z).toBeGreaterThan(a!.z)
    expect(b!.w).toBeLessThan(a!.w)
    expect(waves(0.3)).toEqual([b])
    ctx.settings.fewerFlashes = true
    expect(waves(0.3)[0]!.w).toBeLessThan(b!.w * 0.5)
    expect(waves(1)).toHaveLength(0)
  })

  it('rejects walking, feet outside, ice, metal, height and distant noise', () => {
    const { step, waves, z } = hall()
    step('walk')
    step('crawl')
    z.state = 'window'
    step()
    z.state = 'chase'
    step('run', new Vector3(-11, 0, 3))
    step('run', new Vector3(-17, 0, 1.2))
    step('run', new Vector3(-11, 1, -5))
    step('run', new Vector3(-11, 0, -16))
    expect(waves(0.1)).toHaveLength(0)
  })

  it('braces the Foreman at his feet before a stronger sprint', () => {
    const { step, waves, z, bus, wake } = hall()
    const yell = () => bus.emit('zombie:growl', { id: z.id, mood: 'scream', at: new Vector3(-10, 1.8, -6) })
    yell()
    expect(waves(0.1)).toHaveLength(0)
    step('sprint')
    const ordinary = waves(0.1)[0]!
    wake.reset()
    z.id = 7
    yell()
    expect(waves(0.02)).toHaveLength(1)
    const [l, r] = waves(0.1)
    expect((l!.x + r!.x) / 2).toBe(z.position.x)
    expect(l!.y).toBe(z.position.z)
    expect(l!.z).toBeGreaterThan(r!.z)
    wake.reset()
    step('sprint')
    expect(waves(0.1)[0]!.w).toBeGreaterThan(ordinary.w)
  })

  it('keeps heavy body impacts in a crowd and clears them on restart', () => {
    const { step, land, z, waves, wake } = hall()
    land(0.4)
    expect(waves(0.1)).toHaveLength(0)
    land(1)
    const soft = waves(0.1)[0]!
    wake.reset()
    land(4)
    z.position.x = -9
    for (let i = 0; i < 24; i++) step()
    const crests = waves(0.1)
    expect(crests).toHaveLength(6)
    expect(crests.filter(w => w.x < -10)).toHaveLength(2)
    expect(crests[0]!.w).toBeGreaterThan(soft.w)
    wake.reset()
    expect(waves(0.1)).toHaveLength(0)
  })

  it.each([true, false])('feeds the building normal before lighting at high=%s', high => {
    const { wake } = hall()
    const m = buildingMaterial(wake.uniforms, {}, () => high)
    const s = { ...ShaderLib.standard, uniforms: {} as Shared }
    m.onBeforeCompile(s as never, null as never)
    expect(s.uniforms.wWaves).toBe(wake.uniforms.wWaves)
    expect(s.uniforms.wWaveCount).toBe(wake.uniforms.wWaveCount)
    const fragment = s.fragmentShader,
      slope = fragment.indexOf('wSlope(vWorldAt.xz)')
    expect(slope).toBeGreaterThan(0)
    expect(fragment.indexOf('vec3 wN = inverseTransformDirection(normal')).toBeGreaterThan(slope)
    expect(fragment.includes('textureLod(wMirror, uv + bent')).toBe(high)
  })
})
