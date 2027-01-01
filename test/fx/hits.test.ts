import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Ctx, Hit, HitPart, World } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'
import { createFx } from '../../src/fx/index.ts'

const floor = {
  ray: (o: THREE.Vector3, d: THREE.Vector3, max: number): Hit | null =>
    d.y < 0 && o.y / -d.y <= max
      ? {
          point: o.clone().addScaledVector(d, o.y / -d.y),
          normal: new THREE.Vector3(0, 1, 0),
          distance: o.y / -d.y,
          surface: 'concrete',
        }
      : null,
} as unknown as World

describe('a hit', () => {
  // An endless loop would hang here, so this is about coming back at all.
  for (const quality of ['high', 'low'] as const)
    for (const gore of [true, false])
      it(`is answered on ${quality}, with blood ${gore ? 'on' : 'off'}`, async () => {
        const bus = createBus(),
          scene = new THREE.Scene(),
          player = {
            position: new THREE.Vector3(),
            velocity: new THREE.Vector3(),
            yaw: 0,
            health: 100,
            maxHealth: 100,
            alive: true,
            eye: (o: THREE.Vector3) => o.set(0, 1.65, 0),
            look: (o: THREE.Vector3) => o.set(0, 0, -1),
          }
        const ctx = {
          bus,
          scene,
          renderer: {
            capabilities: { reversedDepthBuffer: false },
            getContext: () => ({ getInternalformatParameter: () => [4] }),
          },
          quality,
          settings: { gore, quality },
          now: 1,
          player,
          weapons: { stats: {} },
          rules: { special: null, phase: 'slack' },
          zombies: { alive: 1 },
          world: { ...floor, light() {}, zoneAt: () => null },
        }
        const fx = createFx(ctx as unknown as Ctx)
        await fx.init()
        const point = new THREE.Vector3(0, 1.5, -3),
          dir = new THREE.Vector3(0, 0, -1),
          data = (scene.getObjectByName('fx:particles') as THREE.Mesh).geometry.getAttribute(
            'i0',
          ) as THREE.InterleavedBufferAttribute
        for (const part of ['head', 'torso', 'arm', 'leg'] as HitPart[])
          for (const gibbed of [true, false]) {
            bus.emit('zombie:hit', { id: 1, part, damage: 50, point, dir, weapon: 'lever', lethal: true })
            bus.emit('zombie:die', { id: 1, part, point, dir, weapon: 'lever', by: 'gun', gibbed })
          }
        expect(data.getW(0)).toBe(1)
      })
})
