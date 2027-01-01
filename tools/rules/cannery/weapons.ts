import type { WeaponId, Weapons } from '../../../src/contract.ts'
import { GUNS, QUICK } from './guns.ts'
import { idle, type CanneryCtx } from './parts.ts'

interface Slot {
  id: WeaponId
  mag: number
  reserve: number
  level?: number
  times?: number
}

export interface CanneryWeapons extends Weapons {
  slots: (Slot | null)[]
  busy: boolean
  cool: number
  reload(): void
  ready(): boolean
}

const fresh = (id: WeaponId): Slot => ({ id, mag: GUNS[id].mag, reserve: GUNS[id].reserve })

export function createWeapons(ctx: CanneryCtx): CanneryWeapons {
  const weapons: CanneryWeapons = {
    ...idle,
    stats: GUNS,
    slots: [fresh('sidearm'), null],
    active: 0,
    aiming: 0,
    spread: 0.02,
    reloading: 0,
    busy: false,
    cool: 0,
    give(id) {
      const free = weapons.slots.indexOf(null)
      weapons.active = free >= 0 ? free : weapons.active
      weapons.slots[weapons.active] = fresh(id)
      weapons.reloading = 0
    },
    has: id => weapons.slots.some(s => s?.id === id),
    refill(id) {
      for (const s of weapons.slots) if (s && (!id || s.id === id)) Object.assign(s, fresh(s.id))
    },
    overhaul(id, damage) {
      const s = weapons.slots.find(o => o?.id === id)
      if (s) {
        s.level = (s.level ?? 0) + 1
        s.times = damage
      }
    },
    setPerks() {},
    setBusy(on) {
      weapons.busy = on
    },
    model: () => {
      throw new Error('no meshes here')
    },
    reset() {
      weapons.slots = [fresh('sidearm'), null]
      weapons.active = 0
      weapons.reloading = weapons.cool = 0
      weapons.busy = false
    },
    step(dt) {
      weapons.cool -= dt
      const s = weapons.slots[weapons.active]
      if (weapons.reloading > 0 && s && (weapons.reloading -= dt) <= 0) {
        const n = Math.min(GUNS[s.id].mag - s.mag, s.reserve)
        s.mag += n
        s.reserve -= n
        weapons.reloading = 0
      }
    },
    reload() {
      const s = weapons.slots[weapons.active]
      if (s && weapons.reloading <= 0 && s.reserve > 0 && s.mag < GUNS[s.id].mag)
        weapons.reloading = GUNS[s.id].reload / (ctx.player.perks.has('quickhands') ? QUICK : 1)
    },
    ready() {
      const s = weapons.slots[weapons.active]
      return !!s && s.mag > 0 && weapons.cool <= 0 && weapons.reloading <= 0 && !weapons.busy
    },
  }
  return weapons
}
