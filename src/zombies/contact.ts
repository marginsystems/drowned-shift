import type { Zombies, ZombieHit } from '../contract.ts'

export interface Contact extends ZombieHit {
  bone?: number | undefined
  intact?: boolean
  dx?: number | undefined
  dy?: number | undefined
  dz?: number | undefined
}

export type How = Parameters<Zombies['damage']>[2]

export const cleaves = (o: How): boolean => o.by === 'melee' && o.weapon === 'cleaver' && !!o.severs
