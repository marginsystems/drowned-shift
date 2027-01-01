// Everything the interface says about things that other parts own by id.
import type { Best, Habit, LastBlow, PerkId, PickupId, SpecialTide, ZoneId } from '../contract.ts'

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
/** What the drowned learn on late tides and keep. Told in the slack water before it first shows. */
export const HABITS: Record<Habit, { name: string; soon: string }> = {
  planks: { name: 'They have learned', soon: 'They pull planks off in pairs' },
  sides: { name: 'From two sides', soon: 'They come in at two ends at once' },
  low: { name: 'Look down', soon: 'Some crawl in from now on' },
  rest: { name: 'No rest', soon: 'Slack water is short from now on' },
}

const PLACES: Record<ZoneId, string> = {
  packing: 'on the packing floor',
  cold: 'in the cold store',
  boiler: 'in the boiler house',
  slipway: 'on the slipway',
}
const KINDS: Record<LastBlow['by'], string> = {
  walk: 'A slow one',
  run: 'A runner',
  sprint: 'A sprinter',
  crawl: 'A crawler',
  blast: 'Your own shot',
}
const NUMBERS = [
    'none',
    'one',
    'two',
    'three',
    'four',
    'five',
    'six',
    'seven',
    'eight',
    'nine',
    'ten',
    'eleven',
    'twelve',
  ],
  count = (n: number) => NUMBERS[n] ?? String(n)
const tides = (n: number) => (n === 1 ? 'one tide' : count(n) + ' tides'),
  capital = (s: string) => s[0].toUpperCase() + s.slice(1)

/** What the end of a run is told from. */
/** The run before this one, as far as this computer remembers it. */
export type Past = Readonly<{
  tide: number
  seconds: number
  scrip: number
  kills: number
  headshots: number
  combo: number
  streak: number
}>
export interface Tale {
  tide: number
  kills: number
  headshots: number
  left: number
  before: Best | null
  blow: LastBlow | null
  zone: ZoneId | null
  /** Scrip that was not spent, and planks that were paid for. */
  spare: number
  planks: number
  past?: Past | null
}
/** What a number was the time before, but only where this one is more. Whoever did worse is not told so. */
export function lastTime(now: number, before: number | undefined, say: (n: number) => string = money) {
  return typeof before === 'number' && before > 0 && Math.floor(now) > Math.floor(before) ? `was ${say(before)}` : ''
}
/** How far it went, how it ended, how that compares, and one thing to do better. Every sentence may be empty but the first. */
export function tell(t: Tale) {
  const held = Math.max(0, t.tide - 1),
    close = t.left > 0 && t.left <= 5 ? ` with only ${count(t.left)} left` : ''
  const said = held ? `You held ${tides(held)}. Tide ${t.tide} took you${close}.` : `The first tide took you${close}.`
  let how = ''
  if (t.blow) {
    const place = t.zone && PLACES[t.zone] ? ' ' + PLACES[t.zone] : '',
      others = t.blow.near - 1
    how =
      t.blow.by === 'blast'
        ? `${KINDS.blast} went up too close${place}.`
        : `${KINDS[t.blow.by]} got you${t.blow.behind ? ' from behind' : ''}${place}${others > 1 ? `, with ${count(others)} more around you` : ''}.`
  }
  const best = t.before?.tide ?? 0,
    more = best - t.tide + 1
  // Further than last time is good news of its own, while the best is still ahead.
  const on = t.past && t.past.tide > 0 ? t.tide - t.past.tide : 0,
    further = on > 0 && more > 0 ? `${capital(tides(on))} further than last time. ` : ''
  const mark =
    further +
    (!best
      ? held
        ? `Tide ${t.tide} is the one to beat now.`
        : ''
      : more <= 0
        ? `Your longest shift yet. Until now it was tide ${best}.`
        : more === 1
          ? `As far as your best. One more tide beats it.`
          : `Your best is tide ${best}. ${capital(count(more))} more tides beat it.`)
  const next =
    t.spare >= 1000
      ? `You went under with ${money(t.spare)} scrip in your pocket. Doors, guns and tins take it.`
      : t.tide > 1 && !t.planks
        ? 'You nailed up no planks. They hold the windows a little longer, and they pay.'
        : t.kills >= 12 && t.headshots * 4 < t.kills
          ? `${t.headshots ? 'Only ' + count(t.headshots) : 'None'} of ${t.kills} in the head. It takes fewer rounds and pays more.`
          : ''
  return { said, how, mark, next }
}

/** 1240 is 1,240. Not toLocaleString: the numbers must look the same everywhere. */
export const money = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',')
/** Seconds on shift as a length: 14:05, 1:02:09. */
export function length(seconds: number) {
  const s = Math.max(0, Math.floor(seconds)),
    h = Math.floor(s / 3600),
    two = (n: number) => String(n).padStart(2, '0')
  return (h ? h + ':' + two(Math.floor(s / 60) % 60) : String(Math.floor(s / 60))) + ':' + two(s % 60)
}
/** What the time clock on the wall prints. The night shift starts at 22:00, and a minute is a minute. */
export function clock(seconds: number) {
  const m = Math.max(0, Math.floor(seconds / 60)),
    two = (n: number) => String(n).padStart(2, '0')
  return two((22 + Math.floor(m / 60)) % 24) + ':' + two(m % 60)
}
