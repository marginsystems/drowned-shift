import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { STEP, type Ctx, type Hit, type WeaponId, type World } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import { createFx, SHOT } from '../../src/fx/index.ts'

const floor = { ray: (o: THREE.Vector3, d: THREE.Vector3, max: number): Hit | null => d.y < 0 && o.y / -d.y <= max ? { point: o.clone().addScaledVector(d, o.y / -d.y), normal: new THREE.Vector3(0, 1, 0), distance: o.y / -d.y, surface: 'concrete' } : null } as unknown as World

describe('what answers an event', () => {
  async function room() {
    const bus = createBus(), scene = new THREE.Scene()
    const player = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), yaw: 0, health: 100, maxHealth: 100, alive: true, eye: (o: THREE.Vector3) => o.set(0, 1.65, 0), look: (o: THREE.Vector3) => o.set(0, 0, -1) }
    const ctx = { bus, scene, camera: new THREE.PerspectiveCamera(), renderer: { capabilities: {}, getContext: () => ({ getInternalformatParameter: () => [4] }) }, quality: 'high', settings: { gore: true, quality: 'high' }, now: 0, player, weapons: { stats: { smg: { rpm: 840 }, lmg: { rpm: 560 }, lever: { rpm: 76 }, pump: { rpm: 72 } } }, rules: { special: null, phase: 'slack' }, zombies: { alive: 0 }, world: { ...floor, light() {}, zoneAt: () => 'packing' } }
    const fx = createFx(ctx as unknown as Ctx); await fx.init(); fx.reset()
    const m = new THREE.Matrix4()
    return {
      bus, fx, lamps: scene.children.filter(o => o instanceof THREE.PointLight) as THREE.PointLight[],
      run(seconds: number) { for (let i = seconds / STEP; i-- > 0;) { ctx.now += STEP; fx.step(STEP) } fx.frame(STEP, 1) },
      lying(name: string) { const mesh = scene.getObjectByName('fx:' + name) as THREE.InstancedMesh; let n = 0; for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); if (m.elements[0] || m.elements[1] || m.elements[2]) n++ } return n },
      marks() { const d = (scene.getObjectByName('fx:marks') as THREE.Mesh).geometry.getAttribute('i0') as THREE.InterleavedBufferAttribute; let n = 0; for (let i = 0; i < d.count; i++) if (d.getW(i)) n++; return n },
    }
  }
  const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), shot = { origin: at(0, 1.65, 0), dir: at(0, 0, -1), muzzle: at(0.1, 1.5, -0.5) }
  it('throws a case out where the gun says, and none when it says nothing', async () => {
    const r = await room()
    r.bus.emit('weapon:fire', { weapon: 'lever', ...shot }); r.run(0.5); expect(r.lying('brass')).toBe(0)
    r.bus.emit('weapon:cycle', { weapon: 'lever', eject: at(0.2, 1.5, -0.3) }); r.run(0.05); expect(r.lying('brass')).toBe(1)
    r.bus.emit('weapon:fire', { weapon: 'smg', ...shot, eject: at(0.2, 1.5, -0.3) }); r.run(0.05); expect(r.lying('brass')).toBe(2)
    r.bus.emit('weapon:cycle', { weapon: 'pump', eject: at(0.2, 1.5, -0.3) }); r.run(0.05); expect(r.lying('shell')).toBe(1)
    r.fx.reset(); r.run(0.05); expect(r.lying('brass')).toBe(0)
  })
  it('lights the room with an explosion, burns the floor, and goes dark again', async () => {
    const r = await room(), lamps = r.lamps.length
    r.bus.emit('blast', { at: at(0, 0.6, -5), radius: 3.5, weapon: 'flare' }); r.run(0.05)
    expect(Math.max(...r.lamps.map(l => l.intensity))).toBeGreaterThan(50); expect(r.marks()).toBeGreaterThan(0)
    r.run(2); expect(Math.max(...r.lamps.map(l => l.intensity))).toBeGreaterThan(2) // the fire on the floor
    r.run(3); expect(Math.max(...r.lamps.map(l => l.intensity))).toBeLessThan(0.01); expect(r.lamps.length).toBe(lamps)
  })
  it('lights the room less with a gun that shoots more than three times a second', async () => {
    const r = await room(), light = (weapon: WeaponId) => { r.run(1); r.bus.emit('weapon:fire', { weapon, ...shot }); r.fx.frame(STEP, 1); return Math.max(...r.lamps.map(l => l.intensity)) }
    for (const quick of ['smg', 'lmg'] as const) expect(light(quick), quick).toBeCloseTo(SHOT.quick)
    for (const slow of ['lever', 'pump'] as const) expect(light(slow), slow).toBeCloseTo(SHOT.slow)
    expect(SHOT.quick).toBeLessThan(SHOT.slow); r.run(0.2); expect(Math.max(...r.lamps.map(l => l.intensity))).toBe(0)
  })
})
