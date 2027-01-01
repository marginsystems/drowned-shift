// Every number of the rules, in one place. docs/DESIGN.md says where they started.
import type { Gait, Habit, PerkId, PickupId, SpecialTide, WeaponId } from '../contract.ts'

export const TIDE = {
  /** Seconds before the first tide, and of slack water after tide n: short while there is little to buy and nobody was hurt yet. */
  first: 6,
  slack: (n: number) => Math.min(6 + n, 12),
  /** How many drowned come in on tide n. */
  count: (n: number) => Math.min(6 + 4 * n + Math.floor((n * n) / 6), 90),
  /** 90 + 55 a tide up to the ninth, then 9% more each. */
  health: (n: number) => Math.round(n <= 9 ? 90 + 55 * (n - 1) : 530 * 1.09 ** (n - 9)),
  /** A hit takes a third of a fresh player, later more. */
  damage: (n: number) => Math.min(34 + Math.max(0, n - 9) * 1.5, 50),
  /** Most that are up at once. zombies.max is the hard limit. */
  crowd: (n: number) => Math.min(6 + 2 * n, 24),
  /** World.setTide while the water is up. */
  level: (n: number) => 0.55 + 0.45 * Math.min(1, n / 10),
  /** How fast the water rises and falls, per second. */
  rise: 0.1,
  fall: 0.12,
}

// Take one place in the second burst on Tide 1. A careful pair of headshots can
// stop him, and there is always someone still to come after him.
export const FOREMAN = {
  place: (total: number) => Math.max(2, Math.round(total * 0.6)),
  health: (base: number) => base + Math.min(base, 280),
}

/** Chance of each gait. What is left walks: never less than one in twenty. */
export function GAIT(n: number): { sprint: number; run: number } {
  const sprint = n < 9 ? 0 : Math.min(0.1 + 0.04 * (n - 9), 0.45)
  return { sprint, run: n < 3 ? 0 : n < 6 ? 0.15 * (n - 2) : Math.min(0.65, 0.95 - sprint) }
}
/** low: some crawl, whatever else this tide is. In fog nobody comes faster than they can be heard. */
export function pickGait(n: number, roll: number, special?: SpecialTide | null, low = false): Gait {
  const { sprint, run } = GAIT(n)
  if (low && roll >= 1 - LEARN.low) return 'crawl'
  if (special === 'rush') return roll < sprint + SPECIAL.sprint ? 'sprint' : 'run'
  if (special === 'fog') return roll < (sprint + run) * SPECIAL.slow ? 'run' : 'walk'
  return roll < sprint ? 'sprint' : roll < sprint + run ? 'run' : 'walk'
}

/** They come in bursts, close together, and leave a lull after each. */
export const BURST = {
  size: (n: number) => Math.min(3 + Math.floor(n / 3), 8),
  /** Seconds between two of a burst, and of the lull. */
  gap: (n: number) => Math.max(0.3, 1.1 * 0.92 ** (n - 1)),
  lull: (n: number) => Math.max(2.5, 7 - 0.35 * n),
  /** With fewer than this many up a lull is over after a breath. */
  few: 3,
  breath: 1.5,
}

/** What the drowned learn late in a run and keep, one thing at a time and in this order, each for this tide at the earliest.
 *  Before a special tide nobody learns anything: then it is a tide later. */
export const HABITS: readonly { habit: Habit; from: number }[] = [
  { habit: 'planks', from: 10 },
  { habit: 'sides', from: 11 },
  { habit: 'low', from: 13 },
  { habit: 'rest', from: 15 },
]
export const LEARN = {
  /** Planks that go at one pull, the share of them that crawl in, and the seconds of slack water that are left. */
  planks: 2,
  low: 0.12,
  rest: 7,
}

/** A player who stays within `room` metres for `after` seconds has settled. */
export const SETTLED = { room: 4, after: 10, near: 22 }

/** The second half of these tides comes in one go. Between the first door and the first special tide that is the first time it is a lot. */
export const CREST = {
  from: 4,
  to: 5,
  share: 0.5,
  /** Seconds of quiet before it, so many times as close together as usual, and so many more up at once. */
  lull: 3,
  gap: 0.25,
  more: 6,
}
/** From this tide on the very last one sets out behind the others and always walks: one that can be left alive for a breath. */
export const STRAGGLER = { from: 3 }

/** The last of a tide run, so that nobody has to look for them. Where all of them walk only the very last do, after a while. */
export const HURRY = { last: 4, early: 2, wait: 20 }

export const SPECIAL = {
  /** The first one comes on tide 5 to 7, the next four to six tides later. */
  from: 5,
  first: 3,
  every: 4,
  spread: 3,
  slack: 18,
  count: { fog: 0.9, rush: 0.6 } as Record<SpecialTide, number>,
  health: { fog: 1, rush: 0.7 } as Record<SpecialTide, number>,
  /** So many more of a rush sprint than usual. The others run. Of those who would run or sprint in fog only this part runs. */
  sprint: 0.1,
  slow: 0.5,
  /** A rush comes in packs, each on one side: so many times the size of a burst, so many times as close together, and seconds between two. */
  pack: { size: 2, gap: 0.5, lull: 7 },
}

export const DIRECTOR = {
  /** Windows this near are the likeliest: the weight falls by e every so many metres. */
  near: 11,
  /** Nobody climbs in right in front of you when there is another way in. */
  tooNear: 3.5,
  tooNearWeight: 0.25,
  /** The same window twice in a row is this much less likely. */
  again: 0.35,
  /** Another floor counts as so many metres. */
  floor: 8,
  /** Seconds until a refused spawn is tried again, and until the rest of a tide is given up when every one is refused. */
  retry: 0.25,
  giveUp: 20,
  /** Seconds without anybody coming in, a plank, a hit, a death or a wound, after which the sea takes back whoever is up. */
  stuck: 75,
  /** But the last one of a tide is not stuck while it keeps going so many metres. Then it is so many seconds. */
  roam: 3,
  patience: 300,
  /** Whoever is this low has fallen out of the world and is not waited for. Nobody comes from deeper than 5.2 m below the floor. */
  lost: -8,
  /** Seconds in which a player who is getting up again may count as not alive. */
  getUp: 10,
}

/** Planks on the windows when a run starts, one window after the other: the last shift left before it was done. */
export const LEFT = [3, 4, 2, 5, 3, 4]

export const SCRIP = {
  start: 500,
  hit: 10,
  kill: 50,
  head: 40,
  melee: 70,
  board: 10,
  /** For a kill with a blade that was bought. The knife is short and slow, so nothing pays more than that. */
  blade: 30,
  /** Boards pay at most this much for one tide and the slack water before it. */
  boardsPerTide: 60,
  /** One body pays for so many hits, so that a weak gun is not worth more than a good one. */
  hitsPerBody: 10,
}

/** Kills in a row, each soon after the one before. All times are ctx.now. */
export const COMBO = {
  /** Seconds there are for the next one after n of them. */
  window: (n: number) => Math.max(1.5, 3 - 0.1 * (n - 1)),
  /** Scrip when it ends. */
  pay: (n: number) => 10 * Math.max(0, n - 2),
}
/** What earns a moment of slow motion or a shot from elsewhere. fx decides what it looks like. */
export const MOMENT = {
  /** A combo of so many, and then of every ten. */
  first: 5,
  every: 10,
  /** So many down within so many seconds. */
  multi: 3,
  span: 0.4,
  /** A kill this near, in metres, with this much health or less. A blow lands from 1.6 m. */
  near: 2,
  health: 35,
  /** Seconds between two. Slow motion only stretches time, so for the player it is never less. */
  apart: 12,
  /** The end of tide n is not to go without one because of another shortly before: with so few left the others are left out. */
  keep: (n: number) => (n < 4 ? 0 : Math.min(n, 10)),
  /** Seconds in which nobody may come when the camera leaves the eyes of the player. */
  safe: 4,
}

export const PRICE = {
  /** Only used when the weapons part gives no price. */
  weapon: { pump: 700, smg: 1000, lever: 500, carbine: 1200, lmg: 1800, harpoon: 1500, flare: 1500 } as Record<
    WeaponId,
    number
  >,
  otherWeapon: 1000,
  /** Ammo costs this part of the weapon. */
  ammo: 0.5,
}

/**
 * A gun that one owns is overhauled at its own tool board, once its rounds are full. What each level costs, and how many times
 * the damage it came with it does from then on. A gun that is given up takes its levels with it.
 */
export const OVERHAUL = { price: [3000, 6000, 12000], damage: [1.5, 2.2, 3.2] }

export const USE = {
  /** Metres from the feet to the nearest point of the thing. */
  reach: { weapon: 1.9, door: 2, perk: 1.9, crate: 2.6, board: 1.7 },
  /** Metres wide, for the things that do not say it themselves. */
  width: { weapon: 0.9, perk: 0.9, crate: 2 },
  /** Cosine of the widest angle between the look and the thing, seen from above. */
  cone: 0.72,
  /** Another floor starts here. */
  height: 1.5,
  /** Where the eye looks to see whether something is in the way, above the floor, and how far short of it a wall may be. */
  aim: 1.25,
  slack: 0.75,
  /** Seconds a look through world.ray stays true. */
  fresh: 0.2,
  /** Seconds of holding use. */
  hold: { board: 0.75, perk: 1.4, overhaul: 1.8 },
}

export const CRANE = {
  price: 900,
  /** Seconds of each stage. move is how long it takes to get to its new place. */
  lift: 2.4,
  roll: 3.2,
  offer: 10,
  sunk: 1.6,
  move: 4,
  /** So many pulls at one spot are safe. After that the chance of something drowned grows by step, up to most. */
  safe: 3,
  step: 0.12,
  most: 0.5,
}

export const TIN = {
  price: { secondwind: 1500, sealegs: 2000, quickhands: 2500, ironbelly: 3000 } as Record<PerkId, number>,
  name: { secondwind: 'Second Wind', sealegs: 'Sea Legs', quickhands: 'Quick Hands', ironbelly: 'Ironbelly' } as Record<
    PerkId,
    string
  >,
  /** Every Second Wind of a run costs this much more than the one before. */
  again: 1500,
  /** Boarding takes this part of the time with Quick Hands. */
  quick: 0.55,
}

export const FIND = {
  /** Finds are spread evenly over the dead of a tide so that about this many turn up, and never more than most() of them.
   *  The long tides have more: with two on every tide there was only one in two minutes from the eighth on. */
  hope: (n: number) => 2 + Math.min(2, Math.max(0, n - 6) * 0.35),
  most: (n: number) => (n < 3 ? 1 : n < 8 ? 3 : n < 11 ? 4 : 5),
  /** Seconds between two, and how long one lies there. */
  apart: 8,
  life: 25,
  /** Metres in which it is taken by walking over it. */
  reach: 1.3,
  height: 1.6,
  weight: { fullcrate: 1, deadcalm: 0.7, doublescrip: 1, boards: 0.7 } as Record<PickupId, number>,
  /** Nobody sells rounds for what the crane brings up. Who carries only such guns, each with less than this part of its rounds,
   *  gets a Full Crate from the next one down, one a tide, and another if that one could not be reached. It is one of the finds of its tide and does not come on top. */
  low: 0.15,
  /** Fresh Boards only turn up when so many planks are missing. */
  missing: 6,
  double: 30,
  calm: 20,
}
