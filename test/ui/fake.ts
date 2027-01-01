// A pretend game for the interface's tests: plain numbers, no DOM and no scene.
import * as THREE from 'three'
import type { Ctx, PerkId, PickupId, Prompt, SpecialTide } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'

export const at = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export function fake() {
  const rules = {
    tide: 0,
    phase: 'slack' as 'slack' | 'rising',
    left: 0,
    scrip: 500,
    kills: 0,
    headshots: 0,
    perks: new Set<PerkId>(),
    boards: new Map<string, number>([
      ['w1', 6],
      ['w2', 6],
    ]),
    buffs: new Map<PickupId, number>(),
    prompt: null as Prompt | null,
    progress: 0,
    special: null as SpecialTide | null,
  }
  const player = { position: at(), yaw: 0, health: 100, maxHealth: 100 }
  const weapons = {
    stats: {
      sidearm: { id: 'sidearm', name: 'Sidearm', mag: 9 },
      pump: { id: 'pump', name: 'Pump', mag: 6 },
      harpoon: { id: 'harpoon', name: 'Harpoon', mag: 1 },
      machete: { id: 'machete', name: 'Machete', mag: 0, kind: 'melee' },
      saw: { id: 'saw', name: 'Saw', mag: 100, kind: 'melee', fuel: true },
    },
    slots: [{ id: 'sidearm', mag: 9, reserve: 72 }, null] as (null | {
      id: string
      mag: number
      reserve: number
      level?: number
    })[],
    active: 0,
    aiming: 0,
    spread: 0.02,
    reloading: 0,
  }
  const zombies = { alive: 0, list: [] as { id: number; position: THREE.Vector3; state: string; gait?: string }[] },
    input = { device: 'mouse' }
  const world = {
    zones: [
      { id: 'cold', label: 'Cold store' },
      { id: 'slipway', label: 'Slipway' },
    ],
    zoneAt: (p: THREE.Vector3) => (p.x > 5 ? 'slipway' : p.x < -5 ? 'cold' : null),
  }
  const fx = { shot: null as Ctx['fx']['shot'], timeScale: 1 }
  const ctx = { bus: createBus(), now: 0, fx, rules, player, weapons, zombies, input, world } as unknown as Ctx
  return { ctx, bus: ctx.bus, fx, rules, player, weapons, zombies }
}
