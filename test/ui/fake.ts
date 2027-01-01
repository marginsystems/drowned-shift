import * as THREE from 'three'
import type { Bus, Ctx, PerkId, PickupId, Prompt, SpecialTide, WeaponStats } from '../../src/contract.ts'
import { createBus } from '../../src/core/bus.ts'

interface Slot {
  id: string
  mag: number
  reserve: number
  level?: number
}

interface Drowned {
  id: number
  position: THREE.Vector3
  state: string
  gait?: string
}

interface FakeRules {
  tide: number
  phase: 'slack' | 'rising'
  left: number
  scrip: number
  kills: number
  headshots: number
  perks: Set<PerkId>
  boards: Map<string, number>
  buffs: Map<PickupId, number>
  prompt: Prompt | null
  progress: number
  special: SpecialTide | null
}

interface FakePlayer {
  position: THREE.Vector3
  yaw: number
  health: number
  maxHealth: number
}

interface FakeWeapons {
  stats: Record<string, Partial<WeaponStats>>
  slots: (Slot | null)[]
  active: number
  aiming: number
  spread: number
  reloading: number
}

export interface FakeGame {
  ctx: Ctx
  bus: Bus
  fx: { shot: Ctx['fx']['shot']; timeScale: number }
  rules: FakeRules
  player: FakePlayer
  weapons: FakeWeapons
  zombies: { alive: number; list: Drowned[] }
}

export const at = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z)

export function fake(): FakeGame {
  const rules: FakeRules = {
    tide: 0,
    phase: 'slack',
    left: 0,
    scrip: 500,
    kills: 0,
    headshots: 0,
    perks: new Set(),
    boards: new Map([
      ['w1', 6],
      ['w2', 6],
    ]),
    buffs: new Map(),
    prompt: null,
    progress: 0,
    special: null,
  }
  const player: FakePlayer = { position: at(), yaw: 0, health: 100, maxHealth: 100 }
  const weapons: FakeWeapons = {
    stats: {
      sidearm: { id: 'sidearm', name: 'Sidearm', mag: 9 },
      pump: { id: 'pump', name: 'Pump', mag: 6 },
      harpoon: { id: 'harpoon', name: 'Harpoon', mag: 1 },
      machete: { id: 'machete', name: 'Machete', mag: 0, kind: 'melee' },
      saw: { id: 'saw', name: 'Saw', mag: 100, kind: 'melee', fuel: true },
    },
    slots: [{ id: 'sidearm', mag: 9, reserve: 72 }, null],
    active: 0,
    aiming: 0,
    spread: 0.02,
    reloading: 0,
  }
  const zombies: FakeGame['zombies'] = { alive: 0, list: [] },
    input = { device: 'mouse' }
  const world = {
    zones: [
      { id: 'cold', label: 'Cold store' },
      { id: 'slipway', label: 'Slipway' },
    ],
    zoneAt: (p: THREE.Vector3) => (p.x > 5 ? 'slipway' : p.x < -5 ? 'cold' : null),
  }
  const fx: FakeGame['fx'] = { shot: null, timeScale: 1 }
  const ctx = { bus: createBus(), now: 0, fx, rules, player, weapons, zombies, input, world } as unknown as Ctx
  return { ctx, bus: ctx.bus, fx, rules, player, weapons, zombies }
}
