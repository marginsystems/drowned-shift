// The rules of a run: tides, scrip, what can be bought, boards, start and end. Numbers only: no meshes, and it runs in node.
import { Vector3 } from 'three'
import { MAX_BOARDS } from '../contract.ts'
import type {
  Best,
  Ctx,
  DoorId,
  DoorSpot,
  Habit,
  PerkId,
  PickupId,
  Prompt,
  Rules,
  SpecialTide,
  Spot,
  WeaponId,
  WindowId,
  WindowSpot,
  ZombieView,
  ZoneId,
} from '../contract.ts'
import { createCombo, type Water } from './combo.ts'
import { createCrane } from './crane.ts'
import { createDirector } from './director.ts'
import { createFinds } from './finds.ts'
import { beat, readBest, report } from './record.ts'
import { CRANE, DIRECTOR, FIND, HABITS, LEARN, LEFT, OVERHAUL, PRICE, SCRIP, SPECIAL, TIDE, TIN, USE } from './table.ts'
import { createTale } from './tale.ts'
import { lookedAt, thing, type Thing } from './use.ts'

type WeaponSpot = Spot & { weapon: WeaponId }
type PerkSpot = Spot & { perk: PerkId }

export function createRules(ctx: Ctx): Rules {
  const perks = new Set<PerkId>(),
    boards = new Map<WindowId, number>(),
    openDoors = new Set<DoorId>(),
    buffs = new Map<PickupId, number>()
  const openZones = new Set<ZoneId>()
  /** What the drowned have learned in this run. */
  const learned = new Set<Habit>()
  const director = createDirector(ctx, openZones, learned),
    crane = createCrane(ctx),
    finds = createFinds(ctx, openZones, boards, found, starved),
    tale = createTale(ctx)
  const combo = createCombo(ctx, (scrip, at) => {
      rules.earn(scrip, 'combo', at)
    }),
    sea: Water = { tide: 0, left: 0, slack: 0 }
  let things: Thing[] = [],
    target: Thing | null = null
  /** How many Second Winds this run has had, and whether one has just been used up. */
  let winds = 0,
    spent = false
  /** The number of the next special tide, 0 until it is drawn. */
  let specialAt = 0
  /** The world is known and the boards are up. The world fills its lists in init, so not before the first frame. */
  let laid = false
  /** Somebody has sent run:start, and the run is over. */
  let started = false,
    over = false
  /** Until then a player who is not alive is getting up again. */
  let upBy = -1
  let startedAt = 0,
    slack = TIDE.first as number,
    level = 0,
    sentLevel = -1
  /** All scrip earned in this run, what boards paid in this tide, and seconds since anything last happened. */
  let earned = 0,
    boardPay = 0,
    quiet = 0
  /** Where the last one of a tide was when it last moved on, and when. */
  const roamed = new Vector3()
  let movedAt = -Infinity
  /** use is down since a press that has not bought anything yet. */
  let armed = false,
    busy = false
  /** Steps since the start, and in which of them a body last paid for a hit, and how often it did. */
  let steps = 0
  const paid = new Map<number, { step: number; hits: number }>()
  /** True while rules itself puts bodies down: nobody earns that. */
  let tidying = false
  let key = false,
    supply = false

  const rules: Rules = {
    get foreman() {
      return director.foreman
    },
    get key() {
      return key
    },
    tide: 0,
    phase: 'slack',
    special: null as SpecialTide | null,
    left: 0,
    scrip: SCRIP.start,
    kills: 0,
    headshots: 0,
    best: { tide: 0, scrip: 0, streak: 0 } as Best,
    perks,
    boards,
    openDoors,
    buffs,
    prompt: null,
    progress: 0,
    earn(amount, reason, at) {
      if (over || !(amount > 0) || !Number.isFinite(amount)) return
      amount = Math.round(amount) * (buffs.has('doublescrip') ? 2 : 1)
      rules.scrip += amount
      earned += amount
      ctx.bus.emit('scrip', { amount, total: rules.scrip, reason, at })
    },
    spend(amount) {
      if (over || !(amount >= 0) || amount > rules.scrip) return false
      if (amount === 0) return true
      rules.scrip -= amount
      ctx.bus.emit('scrip', { amount: -amount, total: rules.scrip, reason: 'spend' })
      return true
    },
    priceOf: perk => tinPrice(perk),
    asks(spot) {
      for (let i = 0; i < things.length; i++) {
        const t = things[i]!
        if (t.spot.id === spot) return t.kind !== 'board' && usable(t) ? askedAt(t) : -1
      }
      return -1
    },
    breakBoard(id, dir) {
      let left = boards.get(id) ?? 0
      for (let n = learned.has('planks') ? LEARN.planks : 1; n > 0 && left > 0; n--) {
        boards.set(id, --left)
        quiet = 0
        ctx.bus.emit('board:break', { window: id, left, at: plank(id, left), dir: dir.clone() })
      }
      return left
    },
    async init() {
      rules.best = readBest()
      ctx.bus.on('run:start', () => {
        started = true
      })
      ctx.bus.on('zombie:spawn', e => {
        quiet = 0
        if (laid && !over) director.came(e.id)
      })
      ctx.bus.on('zombie:hit', e => {
        quiet = 0
        if (e.damage > 0) hit(e.id, e.point)
      })
      ctx.bus.on('zombie:die', e => {
        paid.delete(e.id)
        quiet = 0
        const marked = director.foreman?.id === e.id
        if (!director.died(e.id) || over || tidying) return
        if (marked && e.by !== 'pickup') {
          // Once the route is open, or if the last key went unused, take just
          // the ammunition. Wait for the shot to finish before filling a gun.
          supply = key || openDoors.size >= ctx.world.doors.length
          if (!supply) key = true
          ctx.bus.emit('foreman:down', { id: e.id, at: e.point })
        }
        const last = director.pending + director.alive.size === 0
        rules.kills++
        tale.kill()
        // Dead Calm is luck and no deed, but it may end a tide.
        if (e.by !== 'pickup') combo.kill(e)
        if (last) combo.last(e)
        // The last one of a special tide leaves something for certain, inside the window when it fell outside.
        if (e.by !== 'pickup') finds.died(e.id, e.point, rules.special && last ? 'fullcrate' : undefined)
        if (e.part === 'head' && e.by === 'gun') rules.headshots++
        if (e.by === 'melee')
          rules.earn(
            SCRIP.kill + (ctx.weapons.stats[e.weapon]?.kind === 'melee' ? SCRIP.blade : SCRIP.melee),
            'melee',
            e.point,
          )
        else if (e.by === 'gun' && e.part === 'head') rules.earn(SCRIP.kill + SCRIP.head, 'headshot', e.point)
        else if (e.by !== 'pickup') rules.earn(SCRIP.kill, 'kill', e.point)
      })
      ctx.bus.on('blast', e => {
        tale.blast(e.at)
      })
      ctx.bus.on('player:hurt', e => {
        quiet = 0
        tale.hurt(e.from, e.health)
        if (!over) combo.end()
      })
      ctx.bus.on('player:down', e => {
        if (e.revives) {
          spent = true
          upBy = ctx.now + DIRECTOR.getUp
        } else end()
      })
    },
    reset() {
      key = supply = false
      rules.tide = specialAt = 0
      rules.phase = 'slack'
      rules.special = null
      rules.left = 0
      rules.scrip = SCRIP.start
      rules.kills = rules.headshots = 0
      rules.prompt = null
      rules.progress = 0
      perks.clear()
      boards.clear()
      openDoors.clear()
      openZones.clear()
      buffs.clear()
      paid.clear()
      learned.clear()
      director.reset()
      crane.reset()
      finds.reset()
      tale.reset()
      combo.reset()
      things = []
      target = null
      laid = started = over = armed = tidying = spent = false
      winds = 0
      upBy = -1
      handTins()
      slack = TIDE.first
      level = 0
      sentLevel = -1
      earned = boardPay = quiet = steps = 0
      movedAt = -Infinity
      setBusy(false)
      layOut()
    },
    step(dt) {
      if (over) return
      layOut()
      if (steps++ === 0) {
        startedAt = ctx.now
        if (!started) ctx.bus.emit('run:start', { seed: Math.floor(ctx.random() * 2 ** 32) })
      }
      if (spent) loseTins()
      if (supply) {
        supply = false
        ctx.weapons.refill()
      }
      tick(dt)
      crane.step(dt)
      finds.step(dt)
      water(dt)
      sea.tide = rules.tide
      sea.left = director.pending + director.alive.size
      sea.slack = rules.phase === 'slack' ? slack : 0
      combo.step(sea)
      use(dt)
      if (!ctx.player.alive && ctx.now > upBy) end()
    },
    frame() {
      layOut()
    },
  }

  function layOut() {
    const { world } = ctx
    if (laid || !world.windows.length) return
    laid = true
    const boarded = world.windows.filter(w => !w.open)
    boarded.forEach((w, i) => boards.set(w.id, LEFT[i % LEFT.length]!))
    findZones()
    things = [
      ...boarded.map(w => thing('board', w, w.width)),
      ...world.doors.map(d => thing('door', d, d.size.w)),
      ...world.wallWeapons.map(w => thing('weapon', w, USE.width.weapon)),
      ...world.perks.map(p => thing('perk', p, USE.width.perk)),
      ...world.crates.map(c => thing('crate', c, USE.width.crate)),
    ]
  }

  /** Every zone that can be reached from the start through doors that are open, and the one the player is in. */
  function findZones() {
    const { doors, start } = ctx.world
    openZones.add(start.zone)
    for (let grew = true; grew;) {
      grew = false
      for (const d of doors) {
        if (!openDoors.has(d.id)) continue
        const [a, b] = d.joins
        if (openZones.has(a) !== openZones.has(b)) {
          openZones.add(a).add(b)
          grew = true
        }
      }
    }
  }

  // ---------------------------------------------------------------- tides
  function water(dt: number) {
    if (rules.phase === 'slack') {
      if (laid && director.ready() && (slack -= dt) <= 0) rise()
    } else {
      director.step(dt)
      stuck(dt)
      if (director.pending + director.alive.size === 0) ebb()
    }
    rules.left = rules.phase === 'rising' ? director.pending + director.alive.size : 0
    const goal = rules.phase === 'rising' ? TIDE.level(rules.tide) : 0
    level = goal > level ? Math.min(goal, level + TIDE.rise * dt) : Math.max(goal, level - TIDE.fall * dt)
    if (Math.abs(level - sentLevel) > 0.002 || (level === goal && level !== sentLevel))
      ctx.world.setTide((sentLevel = level))
  }
  function rise() {
    rules.tide++
    rules.phase = 'rising'
    quiet = 0
    director.start(rules.tide, rules.special)
    finds.tide(rules.tide)
    rules.left = director.pending
    ctx.bus.emit('tide:start', {
      tide: rules.tide,
      total: director.pending,
      ...(rules.special ? { special: rules.special } : {}),
    })
  }
  function ebb() {
    // Planks nailed up from now on are already for the next tide.
    rules.phase = 'slack'
    rules.left = boardPay = 0
    if (!specialAt) specialAt = SPECIAL.from + Math.floor(ctx.random() * SPECIAL.first)
    const next = rules.tide + 1 === specialAt ? (ctx.random() < 0.5 ? 'fog' : 'rush') : null
    if (next) specialAt += SPECIAL.every + Math.floor(ctx.random() * SPECIAL.spread)
    const lesson = next ? undefined : HABITS[learned.size],
      news = lesson && rules.tide + 1 >= lesson.from ? lesson.habit : null
    if (news) learned.add(news)
    rules.special = next
    slack = next ? SPECIAL.slack : learned.has('rest') ? LEARN.rest : TIDE.slack(rules.tide)
    ctx.bus.emit('tide:clear', {
      tide: rules.tide,
      slack,
      ...(next ? { next } : {}),
      ...(news ? { learned: news } : {}),
    })
  }
  /** When nothing happens any more, whoever is up hangs somewhere and goes back into the sea, unpaid. The last one may be led around for longer.
   *  Somebody who fell out of the world goes at once: nobody can find them. */
  function stuck(dt: number) {
    for (const z of ctx.zombies.list)
      if (z.position.y < DIRECTOR.lost && director.alive.has(z.id)) {
        takeBack(z)
        break
      }
    if (director.pending === 0 && director.alive.size === 1)
      for (const z of ctx.zombies.list)
        if (director.alive.has(z.id) && z.position.distanceTo(roamed) > DIRECTOR.roam) {
          roamed.copy(z.position)
          movedAt = ctx.now
        }
    if ((quiet += dt) < DIRECTOR.stuck || (ctx.now - movedAt < DIRECTOR.stuck && quiet < DIRECTOR.patience)) return
    quiet = 0
    for (const z of [...ctx.zombies.list]) if (director.alive.has(z.id)) takeBack(z)
    // Whoever is not even in the list is not waited for any longer.
    for (const id of director.alive) director.died(id)
  }
  function takeBack(z: ZombieView) {
    tidying = true
    const point = z.position.clone().setY(z.position.y + 1)
    ctx.zombies.damage({ id: z.id, part: 'torso', point, normal: new Vector3(0, 1, 0), distance: 0 }, 1e9, {
      weapon: '',
      dir: new Vector3(0, -1, 0),
      push: 0,
      by: 'pickup',
    })
    tidying = false
    // And if that does not reach them, nobody waits for them either.
    director.died(z.id)
  }
  function end() {
    if (over) return
    combo.end()
    over = true
    rules.prompt = null
    rules.progress = 0
    target = null
    setBusy(false)
    const before = rules.best!,
      blow = tale.blow(),
      { streak } = tale,
      rising = rules.phase === 'rising'
    if (rules.tide > 0 && !ctx.practice) {
      rules.best = beat(before, rules.tide, earned, streak)
      report(earned)
    }
    ctx.bus.emit('run:over', {
      tide: rules.tide,
      kills: rules.kills,
      headshots: rules.headshots,
      scrip: earned,
      seconds: ctx.now - startedAt,
      streak,
      combo: combo.best,
      before,
      left: rising ? director.pending + director.alive.size : 0,
      // In slack water rules.special is about the next tide, and the run did not end in that one.
      ...(rising && rules.special ? { special: rules.special } : {}),
      ...(blow ? { blow } : {}),
    })
  }

  // ---------------------------------------------------------------- scrip
  /** One shot is one hit on a body, however many pellets of it land. */
  function hit(id: number, at: Vector3) {
    if (over || tidying || !director.alive.has(id)) return
    let p = paid.get(id)
    if (!p) paid.set(id, (p = { step: -1, hits: 0 }))
    if (p.step === steps || p.hits >= SCRIP.hitsPerBody) return
    p.step = steps
    p.hits++
    rules.earn(SCRIP.hit, 'hit', at)
  }

  // ---------------------------------------------------------------- using things
  const priceOf = (id: WeaponId) => ctx.weapons.stats[id]?.cost || PRICE.weapon[id] || PRICE.otherWeapon
  /** A blade has no rounds that could be sold. */
  const bare = (id: WeaponId) => {
    const s = ctx.weapons.stats[id]
    return s?.kind === 'melee' && !s.fuel
  }
  const ammoOf = (id: WeaponId) =>
    bare(id) ? 0 : ctx.weapons.stats[id]?.ammoCost || Math.round((priceOf(id) * PRICE.ammo) / 10) * 10
  const nameOf = (id: WeaponId) => ctx.weapons.stats[id]?.name ?? id
  const slotOf = (id: WeaponId) => {
    for (const slot of ctx.weapons.slots) if (slot?.id === id) return slot
    return null
  }
  /** Nothing left to fill up. */
  function full(id: WeaponId) {
    const s = ctx.weapons.stats[id],
      slot = slotOf(id)
    return !!s && !!slot && slot.mag >= s.mag && slot.reserve >= s.reserve
  }
  /** What the next level of a gun that is owned costs, 0 when there is none or the weapons part cannot do it. */
  const workOn = (id: WeaponId) =>
    ctx.weapons.overhaul && ctx.weapons.stats[id]?.kind !== 'melee' ? (OVERHAUL.price[slotOf(id)?.level ?? 0] ?? 0) : 0
  function usable(t: Thing) {
    if (t.kind === 'board') return (boards.get(t.spot.id) ?? MAX_BOARDS) < MAX_BOARDS
    if (t.kind === 'door') return !openDoors.has(t.spot.id)
    if (t.kind === 'perk') return !perks.has((t.spot as PerkSpot).perk)
    return t.kind === 'weapon' || t.spot === crane.spot
  }
  const tinPrice = (p: PerkId) => TIN.price[p] + (p === 'secondwind' ? winds * TIN.again : 0)

  /** What is asked at a spot that can be used, or -1 when there is nothing for sale. One price for the prompt, for asks and for the purse. */
  function askedAt(t: Thing): number {
    if (t.kind === 'door') return key ? 0 : (t.spot as DoorSpot).cost
    if (t.kind === 'perk') return tinPrice((t.spot as PerkSpot).perk)
    if (t.kind === 'crate') return crane.stage === 'idle' && crane.stocked() ? CRANE.price : -1
    const { weapon } = t.spot as WeaponSpot
    if (!ctx.weapons.has(weapon)) return priceOf(weapon)
    return full(weapon) ? workOn(weapon) || -1 : ammoOf(weapon)
  }

  /** A new object only when something has changed: this runs in every step. */
  function setPrompt(t: Thing, kind: Prompt['kind'], cost: number, can: boolean, hold: number) {
    const p = rules.prompt,
      { id } = t.spot
    if (p && p.kind === kind && p.id === id && p.cost === cost && p.can === can && p.hold === hold) return
    rules.prompt = { kind, id, label: labelOf(kind, t.spot), cost, can, hold }
  }
  function labelOf(kind: Prompt['kind'], spot: Spot) {
    if (kind === 'weapon') {
      const { weapon } = spot as WeaponSpot
      return ctx.weapons.has(weapon) ? `Overhaul the ${nameOf(weapon)} to hit harder` : `Sign out the ${nameOf(weapon)}`
    }
    if (kind === 'ammo') {
      const { weapon } = spot as WeaponSpot,
        name = nameOf(weapon)
      return bare(weapon)
        ? `The ${name} gets no sharper`
        : ctx.weapons.stats[weapon]?.fuel
          ? `Fill the tank of the ${name}`
          : `Take rounds for the ${name}`
    }
    if (kind === 'perk') return `Open a tin of ${TIN.name[(spot as PerkSpot).perk]}`
    if (kind === 'take') return `Take the ${nameOf(crane.weapon!)}`
    if (kind === 'crate') return crane.stage === 'idle' ? 'Work the salvage crane' : 'The crane is at work'
    if (kind === 'board') return 'Nail up a plank'
    // A door is called what it is, "Freezer door".
    const { label } = spot as DoorSpot
    return key
      ? `Unlock ${label.toLowerCase()} · resupply`
      : `Open the ${label.charAt(0).toLowerCase()}${label.slice(1)}`
  }
  function describe(t: Thing) {
    if (t.kind === 'board') setPrompt(t, 'board', 0, true, USE.hold.board * (perks.has('quickhands') ? TIN.quick : 1))
    else if (t.kind === 'door') {
      const cost = askedAt(t)
      setPrompt(t, 'door', cost, rules.scrip >= cost, 0)
    } else if (t.kind === 'perk') {
      const cost = askedAt(t)
      setPrompt(t, 'perk', cost, rules.scrip >= cost, USE.hold.perk)
    } else if (t.kind === 'crate') {
      if (crane.weapon) setPrompt(t, 'take', 0, true, 0)
      else if (crane.stage !== 'idle') setPrompt(t, 'crate', 0, false, 0)
      else {
        const cost = askedAt(t)
        setPrompt(t, 'crate', CRANE.price, cost >= 0 && rules.scrip >= cost, 0)
      }
    } else {
      const { weapon } = t.spot as WeaponSpot,
        owned = ctx.weapons.has(weapon),
        cost = askedAt(t),
        can = cost >= 0 && rules.scrip >= cost
      // Held and not pressed: a second press for rounds must not spend thousands.
      if (owned && cost >= 0 && full(weapon)) setPrompt(t, 'weapon', cost, can, USE.hold.overhaul)
      else setPrompt(t, owned ? 'ammo' : 'weapon', cost < 0 ? ammoOf(weapon) : cost, can, 0)
    }
  }

  function use(dt: number) {
    const pressed = ctx.input.pressed('use'),
      held = ctx.input.held('use')
    if (pressed) armed = true
    // Nobody buys anything on the floor: getting up again counts as alive with no health.
    const next = ctx.player.alive && ctx.player.health > 0 ? lookedAt(ctx, things, usable, target) : null
    if (next !== target) rules.progress = 0
    target = next
    if (!target) {
      rules.prompt = null
      rules.progress = 0
    } else describe(target)
    const p = rules.prompt
    if (target && p && armed && (p.hold === 0 ? pressed : held || pressed)) {
      if (p.hold === 0 || !p.can) {
        armed = false
        if (pressed) buy(target, p)
      } else if ((rules.progress += dt / p.hold) >= 1) {
        rules.progress = 0
        if (target.kind === 'board') nail(target.spot as WindowSpot)
        else {
          armed = false
          buy(target, p)
        }
      }
    } else rules.progress = 0
    if (!held) armed = false
    // A nail resets progress to zero for a single tick. With more boards to go the
    // hands are still occupied, even if the next picture lands on exactly that tick.
    setBusy(rules.progress > 0 || !!(held && armed && target?.kind === 'board' && usable(target)))
  }
  function setBusy(on: boolean) {
    if (busy !== on) ctx.weapons.setBusy((busy = on))
  }

  // The first overhaul of one gun is on the house. Prefer the one in
  // hand, then the other slot (including a gun carried behind a cleaver).
  function service(at: Vector3) {
    const w = ctx.weapons
    w.refill()
    if (!w.overhaul) return
    for (let i = 0; i < w.slots.length; i++) {
      const slot = w.slots[(w.active + i) % w.slots.length]
      if (!slot || slot.level || !workOn(slot.id)) continue
      w.overhaul(slot.id, OVERHAUL.damage[0]!)
      ctx.bus.emit('buy', { kind: 'weapon', id: slot.id, cost: 0, at, level: 1 })
      break
    }
  }

  function buy(t: Thing, p: Prompt) {
    const at = t.spot.position.clone()
    if (!p.can) {
      ctx.bus.emit('buy:refused', {
        reason: rules.scrip < p.cost ? 'scrip' : t.kind === 'crate' && crane.stage !== 'idle' ? 'busy' : 'owned',
        at,
      })
      return
    }
    if (!rules.spend(p.cost)) return
    if (t.kind === 'door') {
      const earned = key
      key = false
      openDoors.add(t.spot.id)
      findZones()
      ctx.bus.emit('buy', { kind: 'door', id: t.spot.id, cost: p.cost, at })
      ctx.bus.emit('door:open', { door: t.spot.id, at })
      if (earned) service(at)
    } else if (t.kind === 'perk') {
      const { perk } = t.spot as PerkSpot
      if (perk === 'secondwind') winds++
      perks.add(perk)
      handTins()
      ctx.bus.emit('buy', { kind: 'perk', id: perk, cost: p.cost, at })
      ctx.bus.emit('perk', { perk, owned: true })
    } else if (p.kind === 'take') {
      const weapon = crane.take()!
      // Bought off a wall while the crane was at work: then it is rounds for it.
      if (ctx.weapons.has(weapon)) ctx.weapons.refill(weapon)
      else ctx.weapons.give(weapon)
    } else if (t.kind === 'crate') {
      ctx.bus.emit('buy', { kind: 'crate', id: t.spot.id, cost: p.cost, at })
      crane.start()
    } else {
      const { weapon } = t.spot as WeaponSpot
      if (p.kind === 'weapon' && ctx.weapons.has(weapon)) {
        const level = (slotOf(weapon)!.level ?? 0) + 1
        ctx.weapons.overhaul!(weapon, OVERHAUL.damage[level - 1]!)
        ctx.bus.emit('buy', { kind: 'weapon', id: weapon, cost: p.cost, at, level })
      } else {
        if (p.kind === 'ammo') ctx.weapons.refill(weapon)
        else ctx.weapons.give(weapon)
        ctx.bus.emit('buy', { kind: p.kind === 'ammo' ? 'ammo' : 'weapon', id: weapon, cost: p.cost, at })
      }
    }
    // What it says now is already another thing: the next press must not read the old one.
    if (usable(t)) describe(t)
    else {
      target = null
      rules.prompt = null
    }
  }

  /** Both hands full of guns that nobody sells rounds for, and next to nothing left in either. */
  function starved() {
    for (const slot of ctx.weapons.slots) {
      const s = slot && ctx.weapons.stats[slot.id]
      if (
        !s ||
        slot.mag + slot.reserve >= (s.mag + s.reserve) * FIND.low ||
        ctx.world.wallWeapons.some(w => w.weapon === slot.id)
      )
        return false
    }
    return true
  }

  // ---------------------------------------------------------------- tins and finds
  function handTins() {
    ctx.player.setPerks(perks)
    ctx.weapons.setPerks(perks)
  }
  /** Second Wind has got the player up. It is used up, and the others are gone with it. */
  function loseTins() {
    spent = false
    const lost = [...perks]
    perks.clear()
    handTins()
    for (const perk of lost) ctx.bus.emit('perk', { perk, owned: false })
  }
  function tick(dt: number) {
    const double = buffs.get('doublescrip')
    if (double !== undefined) {
      if (double > dt) buffs.set('doublescrip', double - dt)
      else buffs.delete('doublescrip')
    }
  }
  function found(pickup: PickupId) {
    if (pickup === 'fullcrate') ctx.weapons.refill()
    else if (pickup === 'doublescrip') buffs.set('doublescrip', FIND.double)
    else if (pickup === 'boards') {
      for (const [id, n] of boards)
        if (n < MAX_BOARDS) {
          boards.set(id, MAX_BOARDS)
          ctx.bus.emit('board:fix', { window: id, left: MAX_BOARDS, at: plank(id, MAX_BOARDS - 1) })
        }
    } else {
      const { kills } = rules
      ctx.zombies.killAll('pickup')
      rules.earn((rules.kills - kills) * FIND.calm, 'pickup')
    }
  }

  // ---------------------------------------------------------------- boards
  /** Where plank n of a window hangs, the first one lowest. */
  function plank(id: WindowId, n: number) {
    const w = ctx.world.windows.find(x => x.id === id),
      at = new Vector3()
    return w ? at.copy(w.position).setY(w.position.y + w.sill + 0.12 + n * 0.2) : at
  }
  function nail(w: WindowSpot) {
    const left = (boards.get(w.id) ?? MAX_BOARDS) + 1
    if (left > MAX_BOARDS) return
    boards.set(w.id, left)
    const at = plank(w.id, left - 1)
    ctx.bus.emit('board:fix', { window: w.id, left, at })
    if (boardPay + SCRIP.board <= SCRIP.boardsPerTide) {
      boardPay += SCRIP.board
      rules.earn(SCRIP.board, 'board', at)
    }
  }
  return rules
}
