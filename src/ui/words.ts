// Everything the interface says about things that other parts own by id.
import type { PerkId, PickupId, SpecialTide } from '../contract.ts'

export const TINS: Record<PerkId, { name: string; does: string; lost: string }> = {
  ironbelly: { name: 'Ironbelly', does: 'Twice the health', lost: 'Ironbelly has worn off' },
  quickhands: { name: 'Quick Hands', does: 'Reload and nail boards 45% faster', lost: 'Quick Hands has worn off' },
  sealegs: { name: 'Sea Legs', does: 'Run faster and for longer', lost: 'Sea Legs has worn off' },
  secondwind: { name: 'Second Wind', does: 'Get up once where you fall', lost: 'Second Wind is used up' },
}
export const TIN_ORDER: readonly PerkId[] = ['ironbelly', 'quickhands', 'sealegs', 'secondwind']

export const FINDS: Record<PickupId, { name: string; does: string }> = {
  fullcrate: { name: 'Full Crate', does: 'All your ammunition is back' },
  deadcalm: { name: 'Dead Calm', does: 'Every one of them drops' },
  doublescrip: { name: 'Double Scrip', does: 'Everything pays twice' },
  boards: { name: 'Fresh Boards', does: 'Every window is nailed up' },
}
export const FIND_ORDER: readonly PickupId[] = ['doublescrip', 'fullcrate', 'deadcalm', 'boards']

export const SPECIALS: Record<SpecialTide, { name: string; now: string; soon: string }> = {
  fog: { name: 'Fog', now: 'You see less far', soon: 'It comes with the next tide' },
  rush: { name: 'Spring tide', now: 'Fewer, and fast', soon: 'The next one: fewer, and fast' },
}

/** 1240 is 1,240. Not toLocaleString: the numbers must look the same everywhere. */
export const money = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',')
/** Seconds on shift as a length: 14:05, 1:02:09. */
export function length(seconds: number) {
  const s = Math.max(0, Math.floor(seconds)), h = Math.floor(s / 3600), two = (n: number) => String(n).padStart(2, '0')
  return (h ? h + ':' + two(Math.floor(s / 60) % 60) : String(Math.floor(s / 60))) + ':' + two(s % 60)
}
/** What the time clock on the wall prints. The night shift starts at 22:00, and a minute is a minute. */
export function clock(seconds: number) {
  const m = Math.max(0, Math.floor(seconds / 60)), two = (n: number) => String(n).padStart(2, '0')
  return two((22 + Math.floor(m / 60)) % 24) + ':' + two(m % 60)
}
