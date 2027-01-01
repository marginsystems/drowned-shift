// What the HUD shows, without a DOM, so that the tests can run it in node.
//
// Numbers are read from ctx on every frame. Events only add what is over in a moment: a mark, an arc, scrip that drifts
// away, a line of news. So an event that comes twice, late or never cannot leave a wrong number on the screen.
import type { Ctx, Events, Habit, PerkId, PickupId, Prompt } from '../contract.ts'
import { FINDS, HABITS, SPECIALS, TINS, type Past, type Tale } from './words.ts'

export type MarkKind = 'hit' | 'head' | 'kill'
export interface Arc {
  age: number
  x: number
  z: number
  bearing: number
  hard: number
}
export interface Gain {
  age: number
  amount: number
}
export interface Row {
  tide: number
  in: number
  out: number | null
  kills: number
}
export interface Result extends Tale {
  scrip: number
  seconds: number
  streak: number
  combo: number
}

export const MARK_LIFE = { hit: 0.16, head: 0.24, kill: 0.34 } as const
export const ARC_LIFE = 1.6,
  GAIN_LIFE = 1.1,
  NEWS_LIFE = 3.2,
  CARD_LIFE = 3.4,
  NO_LIFE = 0.32
/** The announcement of a tide: how long it stands, how much longer with something to read, and how long after the last kill it comes. */
export const CALL = { life: 2.8, read: 0.8, after: 0.8 } as const
/** A combo is shown from this many on, and its end stands for some seconds. When nobody says that it is over, it is so this long after its time. */
export const COMBO = { from: 3, life: 1.6, late: 0.5 } as const
/** Scrip that comes within this time is one number that grows. Shorter, and a fast gun writes its numbers on top of each other: they need this long to drift clear. */
export const TOGETHER = 0.6
/** Is the magazine nearly empty: a quarter of its rounds or fewer, or the last one? Never while it is full, as a gun that holds a single round is with that one. */
export const fewLeft = (mag: number, full: number) => mag < full && mag <= Math.max(1, full * 0.25)
const RANK = { hit: 0, head: 1, kill: 2 } as const
const GONE = 1e9

/** Pixels from the middle of the picture to the edge of a cone with this half angle. */
export const coneRadius = (spread: number, fovDegrees: number, height: number) =>
  ((Math.tan(Math.min(Math.max(spread, 0), 1.2)) / Math.tan((fovDegrees * Math.PI) / 360)) * height) / 2

/** Where a point is, seen from a player with this yaw: 0 ahead, positive to the right, clockwise, -PI..PI. */
export function bearing(x: number, z: number, px: number, pz: number, yaw: number) {
  const dx = x - px,
    dz = z - pz,
    s = Math.sin(yaw),
    c = Math.cos(yaw)
  return Math.atan2(dx * c - dz * s, -dx * s - dz * c)
}

/** past: what this computer remembers of the last run. keep: called with every run that ends. */
export function createModel(ctx: Ctx, past: Past | null = null, keep: (run: Past) => void = () => {}) {
  const hud = {
    health: 0,
    maxHealth: 100,
    /** On the floor, for good or until Second Wind has done its work: nothing to aim at and nothing to buy. */
    down: false,
    /** null when the hands are empty. */
    weapon: null as string | null,
    mag: 0,
    reserve: 0,
    magSize: 0,
    /** The weapon in hand needs no rounds, so nothing is counted. Or it burns fuel: then mag is what is in the tank, of a hundred. */
    bare: false,
    fuel: false,
    other: null as string | null,
    reload: 0,
    scrip: 0,
    tide: 0,
    rising: false,
    left: 0,
    stamp: '',
    stampAge: GONE,
    bounty: 0,
    chain: 0,
    /** 0 low water .. 1 high water: what is left of a tide, or how close the next one is. */
    level: 0,
    /** Seconds until the next tide, null when nobody has said. */
    slack: null as number | null,
    /** What is special about this tide, or in slack water about the next or what they have learned for it. Empty when nothing is. */
    special: '',
    specialMore: '',
    /** The run is lost, and the simulation goes on for a moment. */
    over: false,
    /** The camera is away from the player's eyes, so nothing of this is to be seen, and nothing runs out meanwhile. */
    away: false,
    /** Bullet time: what does not matter now steps back. */
    slow: false,
    spread: 0,
    aiming: 0,
    hideAim: false,
    prompt: null as Prompt | null,
    broke: false,
    short: 0,
    /** Not possible now, and not because of the price. */
    refused: false,
    progress: 0,
    noAge: GONE,
    noScrip: false,
    mark: 'hit' as MarkKind,
    markAge: GONE,
    news: '',
    newsMore: '',
    newsAge: GONE,
    cardAge: GONE,
    /** A tide has come in or was held: "Tide 7" and "held", and below it what goes with that. */
    call: '',
    callTail: '',
    callHead: '',
    callMore: '',
    callAge: GONE,
    callLife: 0,
  }
  const arcs: Arc[] = Array.from({ length: 4 }, () => ({ age: GONE, x: 0, z: 0, bearing: 0, hard: 0 }))
  const gains: Gain[] = Array.from({ length: 5 }, () => ({ age: GONE, amount: 0 }))
  /** How many went down in a row, 0 when there is nothing to show. left: 1 just after a kill .. 0 the time is up. kick: seconds since the last kill. */
  const combo = { count: 0, left: 0, over: false, paid: 0, kick: GONE, age: GONE }
  let comboEnds = 0,
    comboFor = 1,
    carried = false
  const rows: Row[] = []
  let total = 0,
    seenTide = 0,
    seenRising = false,
    begun: number | null = null,
    killsBefore = 0,
    ends: number | null = null,
    slackFor = 0
  let nextGain = 0,
    version = 0,
    told = '',
    planks = 0,
    learned: Habit | null = null
  let result: Result | null = null
  /** The announcement that is due, in how many seconds, whether one stands, and the headlines that wait for its end. */
  let next: 'in' | 'held' | null = null,
    due = 0,
    calling = false
  const waiting: { head: string; more: string; seconds: number }[] = []

  function clear() {
    hud.stampAge = GONE
    hud.bounty = hud.chain = 0
    carried = false
    hud.markAge = hud.newsAge = hud.cardAge = hud.noAge = hud.callAge = GONE
    hud.news = hud.newsMore = hud.call = hud.callTail = hud.callHead = hud.callMore = ''
    next = null
    calling = false
    waiting.length = 0
    for (const a of arcs) a.age = GONE
    for (const g of gains) g.age = GONE
    combo.count = 0
    combo.over = false
    combo.age = combo.kick = GONE
    rows.length = 0
    total = seenTide = killsBefore = slackFor = nextGain = planks = 0
    seenRising = false
    begun = ends = null
    result = null
    told = ''
    learned = null
    version++
  }
  function mark(kind: MarkKind) {
    // One shot can be a hit and a kill: the stronger one stays, whichever comes first.
    if (hud.markAge < 0.05 && RANK[hud.mark] > RANK[kind]) return
    hud.mark = kind
    hud.markAge = 0
  }
  /** A headline. It stands for NEWS_LIFE, or for so many seconds. */
  function news(head: string, more: string, seconds = NEWS_LIFE) {
    // It stands where a tide is announced, so it waits for that, and for those that wait already.
    if (next || calling || waiting.length) {
      waiting.push({ head, more, seconds })
      return
    }
    say(head, more, seconds)
  }
  function say(head: string, more: string, seconds: number) {
    hud.news = head
    hud.newsMore = more
    hud.newsAge = NEWS_LIFE - seconds
  }
  function call(what: 'in' | 'held') {
    next = null
    calling = true
    // A headline that has only just come is said again afterwards.
    if (hud.newsAge < NEWS_LIFE - 2) waiting.unshift({ head: hud.news, more: hud.newsMore, seconds: NEWS_LIFE })
    hud.newsAge = GONE
    const held = what === 'held',
      special = hud.specialMore !== ''
    if (special) told = hud.specialMore
    hud.call = 'Tide ' + (held ? seenTide : hud.tide)
    hud.callTail = held ? 'held' : ''
    hud.callHead = special ? hud.special : ''
    hud.callMore = special
      ? hud.specialMore
      : held
        ? hud.slack
          ? `Slack water for ${Math.round(slackFor)} seconds`
          : ''
        : hud.left
          ? `${hud.left} ${hud.left === 1 ? 'is' : 'are'} coming in`
          : ''
    hud.callAge = 0
    hud.callLife = CALL.life + (special ? CALL.read : 0)
  }
  function gain(amount: number) {
    if (!amount) return
    for (const g of gains)
      if (g.age < TOGETHER && Math.sign(g.amount) === Math.sign(amount)) {
        g.amount += amount
        return
      }
    const g = gains[nextGain]
    nextGain = (nextGain + 1) % gains.length
    g.age = 0
    g.amount = amount
  }
  function hurt(e: Events['player:hurt']) {
    const x = e.from.x,
      z = e.from.z,
      hard = Math.min(1, e.damage / 50)
    // The same attacker again strengthens its arc, it does not pile a second one on top.
    let use = arcs[0]
    for (const a of arcs) {
      if (a.age < ARC_LIFE && Math.hypot(a.x - x, a.z - z) < 0.8) {
        use = a
        break
      }
      if (a.age > use.age) use = a
    }
    use.x = x
    use.z = z
    use.age = 0
    use.hard = hard
  }

  /** What a gun is called, with how often it was overhauled: Longshoreman +2. */
  const named = (id: string, level = 0) => {
      const name = ctx.weapons.stats[id]?.name ?? id
      if (!level) return name
      // Asked on every frame, so each name is put together once.
      let all = names.get(id)
      if (!all) names.set(id, (all = []))
      return (all[level] ??= `${name} +${level}`)
    },
    names = new Map<string, string[]>()

  const bus = ctx.bus
  bus.on('run:start', clear)
  // A swing can land and the player can swap back to a gun before the next draw.
  bus.on('zombie:hit', e => {
    if (e.weapon !== 'cleaver') mark(e.part === 'head' ? 'head' : 'hit')
  })
  bus.on('zombie:die', e => {
    if (e.by !== 'pickup' && e.weapon !== 'cleaver') mark('kill')
  })
  bus.on('player:hurt', hurt)
  bus.on('combo', e => {
    hud.chain = e.over ? 0 : e.count
    if (e.over) {
      if (combo.count && !combo.over) {
        combo.count = Math.max(combo.count, e.count)
        combo.over = true
        combo.age = 0
      }
      return
    }
    // The end of the last one stands until the next is worth showing.
    if (e.count < COMBO.from) return
    if (!combo.count || combo.over) {
      combo.over = false
      combo.paid = 0
    }
    combo.count = e.count
    combo.kick = 0
    comboFor = e.seconds ?? 2
    comboEnds = ctx.now + comboFor
  })
  bus.on('scrip', e => {
    if (e.reason === 'combo') combo.paid += e.amount
    gain(e.reason === 'spend' ? -Math.abs(e.amount) : e.amount)
    if (e.reason === 'board') planks++
  })
  bus.on('tide:clear', e => {
    ends = ctx.now + e.slack
    slackFor = e.slack
    learned = e.learned ?? null
  })
  bus.on('tide:start', () => {
    learned = null
  })
  // Use the payout itself, so a double, multi-kill or boosted hit is
  // never guessed from the weapon. Fold one blast into one impression.
  bus.on('scrip', e => {
    if (e.reason !== 'kill' && e.reason !== 'headshot' && e.reason !== 'melee') return
    const same = hud.stampAge < 0.12
    hud.bounty = (same ? hud.bounty : 0) + e.amount
    hud.stampAge = 0
    hud.stamp = same ? 'Multi-kill' : e.reason === 'headshot' ? 'Headshot' : e.reason === 'melee' ? 'Cut down' : 'Kill'
  })
  bus.on('door:open', () => {
    carried = false
  })
  bus.on('foreman:down', () => {
    if (!ctx.rules.key || carried) {
      news('Foreman down', 'Ammo replenished')
      return
    }
    carried = true
    const w = ctx.weapons,
      fresh = w.slots.some(s => s && !s.level && w.stats[s.id]?.kind !== 'melee')
    news('Foreman’s key', fresh ? 'Open a door for ammo and a free gun upgrade' : 'Open a door for a free refill')
  })
  bus.on('perk', e => {
    const t = TINS[e.perk as PerkId]
    if (t) news(e.owned ? t.name : t.lost, e.owned ? t.does : '')
  })
  bus.on('pickup:take', e => {
    const f = FINDS[e.pickup as PickupId]
    if (f) news(f.name, f.does)
  })
  bus.on('buy', e => {
    if (e.level) news(named(e.id, e.level), e.cost === 0 ? 'Full ammo · 50% more damage' : 'Overhauled. It hits harder')
  })
  bus.on('buy:refused', e => {
    hud.noAge = 0
    hud.noScrip = e.reason === 'scrip'
  })
  bus.on('crate', e => {
    if (e.stage !== 'move') return
    const id = ctx.world?.zoneAt(e.at),
      place = ctx.world?.zones.find(z => z.id === id)
    news('The crane rolls on', place ? `Now at the ${place.label.toLowerCase()}` : '')
  })
  /** What only this part knows of the end: where it was, what was left in the pocket and whether a plank was nailed. */
  const last = () => ({ zone: ctx.world?.zoneAt(ctx.player.position) ?? null, spare: ctx.rules.scrip, planks })
  bus.on('run:over', e => {
    result = {
      tide: e.tide,
      kills: e.kills,
      headshots: e.headshots,
      scrip: e.scrip,
      seconds: e.seconds,
      streak: e.streak ?? 0,
      combo: e.combo ?? 0,
      left: e.left ?? 0,
      before: e.before ?? null,
      blow: e.blow ?? null,
      ...last(),
      past: ctx.practice ? null : past,
    }
    version++
    if (ctx.practice) return
    past = {
      tide: e.tide,
      seconds: e.seconds,
      scrip: e.scrip,
      kills: e.kills,
      headshots: e.headshots,
      combo: e.combo ?? 0,
      streak: e.streak ?? 0,
    }
    keep(past)
  })

  /** The card is punched from what rules says is going on, not from the events. */
  function punch() {
    const r = ctx.rules,
      rising = r.phase === 'rising' && r.tide > 0
    if (begun === null) {
      begun = ctx.now
      killsBefore = r.kills
    }
    const at = Math.max(0, ctx.now - begun)
    const open = rows.length && rows[rows.length - 1].out === null ? rows[rows.length - 1] : null
    const kills = Math.max(0, r.kills - killsBefore)
    if (open && open.kills !== kills) {
      open.kills = kills
      version++
    }
    if (open && (!rising || open.tide !== r.tide)) {
      open.out = at
      version++
    }
    if (rising && (!seenRising || seenTide !== r.tide)) {
      killsBefore = r.kills
      total = 0
      rows.push({ tide: r.tide, in: at, out: null, kills: 0 })
      ends = null
      version++
      next = 'in'
      due = 0
      hud.cardAge = GONE
    }
    if (!rising && seenRising) {
      total = 0
      next = 'held'
      due = CALL.after
    }
    seenRising = rising
    seenTide = r.tide
  }

  function update(dt: number) {
    const { player, weapons, rules } = ctx
    punch()
    hud.health = Math.max(0, player.health)
    hud.maxHealth = Math.max(1, player.maxHealth)
    hud.down = player.health <= 0
    const slot = weapons.slots[weapons.active] ?? null
    hud.hideAim = slot?.id === 'cleaver'
    if (hud.hideAim) hud.markAge = GONE // Don't bring a previous gun hit back after a quick swap.
    if (slot) {
      const stats = weapons.stats[slot.id]
      hud.weapon = named(slot.id, slot.level)
      hud.mag = Math.ceil(slot.mag)
      hud.reserve = slot.reserve
      hud.magSize = stats?.mag ?? Math.max(hud.magSize, slot.mag)
      hud.fuel = !!stats?.fuel
      hud.bare = stats?.kind === 'melee' && !hud.fuel
    } else {
      hud.weapon = null
      hud.mag = hud.reserve = hud.magSize = 0
      hud.bare = hud.fuel = false
    }
    let other: string | null = null
    for (let i = 0; i < weapons.slots.length; i++) {
      const s = weapons.slots[i]
      if (s && i !== weapons.active) {
        other = named(s.id, s.level)
        break
      }
    }
    hud.other = other
    hud.reload = Math.min(1, Math.max(0, weapons.reloading))
    hud.spread = weapons.spread
    hud.aiming = Math.min(1, Math.max(0, weapons.aiming))
    hud.scrip = rules.scrip
    hud.tide = rules.tide
    hud.left = Math.max(0, rules.left)
    hud.rising = rules.phase === 'rising' && rules.tide > 0
    if (hud.rising) {
      total = Math.max(total, hud.left)
      hud.level = total ? hud.left / total : 0
      hud.slack = null
    } else {
      hud.slack = ends === null ? null : Math.max(0, ends - ctx.now)
      hud.level = hud.slack === null || !slackFor ? 0 : 1 - Math.min(1, hud.slack / slackFor)
    }
    const special = rules.special ? SPECIALS[rules.special] : undefined,
      habit = learned && !special ? HABITS[learned] : undefined
    hud.special = (special ?? habit)?.name ?? ''
    hud.specialMore = (hud.rising ? special?.now : (special ?? habit)?.soon) ?? ''
    hud.over = result !== null
    const { shot = null, timeScale = 1 } = ctx.fx ?? {}
    // Two thresholds, so that nothing flickers between them.
    hud.away = shot !== null && !hud.over
    hud.slow = !hud.over && !hud.away && timeScale < (hud.slow ? 0.85 : 0.6)
    if (calling && hud.callAge >= hud.callLife) {
      calling = false
      if (hud.callTail) hud.cardAge = 0
    }
    if (waiting.length && !next && !calling && hud.newsAge >= NEWS_LIFE) {
      const w = waiting.shift()!
      say(w.head, w.more, w.seconds)
    }
    // Once when it is known and once when it is here, also on a phone, where there is no room for it beside the gauge: with the tide it belongs to, or alone.
    if (next && !hud.away && (due -= dt) <= 0) call(next)
    else if (!next && hud.specialMore !== told) {
      told = hud.specialMore
      if (told) news(hud.special, told)
    }
    const p = hud.down ? null : rules.prompt
    hud.prompt = p
    hud.short = p ? Math.max(0, p.cost - rules.scrip) : 0
    hud.broke = hud.short > 0
    hud.refused = !!p && !p.can && !hud.broke
    hud.progress = p ? Math.min(1, Math.max(0, rules.progress)) : 0

    const seen = hud.away ? 0 : dt
    hud.stampAge += dt
    combo.kick += dt
    combo.age += seen
    if (combo.count && !combo.over) {
      combo.left = Math.min(1, Math.max(0, (comboEnds - ctx.now) / comboFor))
      if (ctx.now > comboEnds + COMBO.late) {
        combo.over = true
        combo.age = 0
      }
    }
    if (combo.over && combo.age >= COMBO.life) {
      combo.count = 0
      combo.over = false
    }
    hud.markAge += dt
    hud.noAge += dt
    hud.newsAge += seen
    hud.cardAge += seen
    hud.callAge += seen
    for (const a of arcs) {
      a.age += dt
      if (a.age < ARC_LIFE) a.bearing = bearing(a.x, a.z, player.position.x, player.position.z, player.yaw)
    }
    for (const g of gains) g.age += seen
  }

  return {
    hud,
    arcs,
    gains,
    combo: combo as Readonly<typeof combo>,
    rows: rows as readonly Row[],
    update,
    clear,
    news,
    /** Goes up when the card or the result has changed, so that the view need not compare rows. */
    get version() {
      return version
    },
    /** The numbers of the run that just ended. Without the event they come from rules, which still has them. */
    result(): Result {
      if (result) return result
      const r = ctx.rules
      return {
        tide: r.tide,
        kills: r.kills,
        headshots: r.headshots,
        scrip: r.scrip,
        seconds: begun === null ? 0 : Math.max(0, ctx.now - begun),
        streak: 0,
        combo: 0,
        left: 0,
        before: null,
        blow: null,
        ...last(),
      }
    },
  }
}
export type Model = ReturnType<typeof createModel>
