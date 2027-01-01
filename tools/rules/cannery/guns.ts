import type { WeaponId, WeaponStats } from '../../../src/contract.ts'

const gun = (
  id: WeaponId,
  name: string,
  kind: WeaponStats['kind'],
  damage: number,
  head: number,
  pellets: number,
  rpm: number,
  mag: number,
  reserve: number,
  reload: number,
  range: number,
  pierce: number,
  cost: number,
  crateOdds: number,
): WeaponStats => ({
  id,
  name,
  kind,
  damage,
  head,
  pellets,
  rpm,
  auto: rpm > 450,
  mag,
  reserve,
  reload,
  range,
  pierce,
  spread: 0.03,
  aimSpread: 0.01,
  recoil: { pitch: 0.01, yaw: 0.005 },
  cost,
  ammoCost: cost / 2,
  crateOdds,
})

export const GUNS: Record<string, WeaponStats> = Object.fromEntries(
  [
    gun('sidearm', 'Tallyman', 'pistol', 34, 2.8, 1, 400, 9, 72, 1.35, 22, 1, 500, 0),
    gun('pump', 'Gullscare', 'shotgun', 25, 1.6, 8, 72, 6, 42, 3.48, 7, 2, 700, 2),
    gun('carbine', 'Breakwater', 'rifle', 68, 2.4, 1, 390, 15, 120, 1.9, 42, 2, 1200, 2),
    gun('smg', 'Netmender', 'smg', 24, 2, 1, 840, 34, 204, 1.75, 13, 1, 1000, 3),
    gun('lever', 'Longshoreman', 'rifle', 150, 2.6, 1, 76, 7, 42, 3.66, 50, 2, 500, 3),
    gun('lmg', 'Foghorn', 'heavy', 54, 1.8, 1, 560, 90, 270, 4.4, 34, 2, 1800, 2),
    gun('harpoon', 'Gaffer', 'special', 900, 1.5, 1, 90, 1, 16, 1.5, 40, 6, 1800, 1.5),
    gun('flare', 'Distress Call', 'special', 120, 1.5, 1, 90, 1, 18, 1.45, 40, 1, 1800, 1.5),
  ].map(g => [g.id, g]),
)

interface Feel {
  push: number
  far: number
  through: number
  raise: number
  lower: number
}

export const FEEL: Record<string, Feel> = {
  sidearm: { push: 2.2, far: 0.55, through: 0.6, raise: 0.24, lower: 0.13 },
  pump: { push: 6.5, far: 0.16, through: 0.45, raise: 0.38, lower: 0.18 },
  carbine: { push: 3, far: 0.7, through: 0.65, raise: 0.34, lower: 0.17 },
  smg: { push: 1.2, far: 0.45, through: 0.6, raise: 0.27, lower: 0.14 },
  lever: { push: 7, far: 0.8, through: 0.8, raise: 0.36, lower: 0.18 },
  lmg: { push: 3.4, far: 0.65, through: 0.7, raise: 0.62, lower: 0.28 },
  harpoon: { push: 10, far: 0.9, through: 0.85, raise: 0.42, lower: 0.2 },
  flare: { push: 4, far: 1, through: 1, raise: 0.28, lower: 0.15 },
}
export const QUICK = 1.45
export const BLAST: Record<string, { radius: number; damage: number }> = { flare: { radius: 3.4, damage: 700 } }
export const KNIFE = { damage: 160, push: 3.2, reach: 1.9, all: 0.56 }
