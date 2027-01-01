// Plays the game by itself, with the same buttons as a person: for the checks and for looking at a long run. Loaded with the hatch only.
// It finds out whether the parts hold together. It is no measure of how hard the game feels.
import { Vector3 } from 'three'
import { MAX_BOARDS, STEP, type Ctx, type Prompt, type Spot, type WeaponStats, type ZombieView } from '../contract.ts'
import type { Bot } from './input.ts'
import { createDice } from './random.ts'

export interface TideLog {
  tide: number
  seconds: number
  earned: number
  spent: number
  kills: number
  hurt: number
  planks: number
  broken: number
}
export interface PilotReport {
  tides: TideLog[]
  /** The tide of every death that was called off, the first one is where an honest run would have ended. */
  saves: number[]
  over: { tide: number; kills: number; scrip: number; seconds: number } | null
  shots: number
  hits: number
  bought: { at: number; tide: number; kind: string; id: string; cost: number }[]
  /** Places without a way to them, places where nothing was offered, and where the pilot itself hung. */
  toured: number
  unreachable: string[]
  silent: string[]
  blocked: string[]
  /** Drowned that did not move although they should. */
  stuck: { id: number; state: string; at: number[]; player: number[]; tide: number; seconds: number }[]
}
type Kind = 'board' | 'weapon' | 'ammo' | 'door' | 'perk' | 'crate' | 'take' | 'pickup' | 'seek' | 'post'
interface Goal {
  kind: Kind
  id: string
  stand: Vector3
  face: Vector3 | null
}

const TURN = 7,
  WOBBLE = 0.014 // rad/s of a quick wrist, rad that the hand is off
const STILL = 25 // seconds without a step after which a drowned counts as stuck
const UP: Record<ZombieView['gait'], number> = { walk: 1.45, run: 1.4, sprint: 1.35, crawl: 0.35 }
const TRY = [0, -0.25, -0.5, 0.15]
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
const flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z)
const round = (v: Vector3) => v.toArray().map(n => Math.round(n * 10) / 10)

/** help: a blow that would end the run is called off and counted. tour: nobody comes, all doors are open, and the pilot walks to every place of the map. */
export function createPilot(ctx: Ctx, seed: number, { help = false, tour = false } = {}) {
  const dice = createDice(seed).random,
    eye = new Vector3(),
    look = new Vector3(),
    to = new Vector3(),
    aim = new Vector3(),
    probe = new Vector3()
  const report: PilotReport = {
    tides: [],
    saves: [],
    over: null,
    shots: 0,
    hits: 0,
    bought: [],
    toured: 0,
    unreachable: [],
    silent: [],
    blocked: [],
    stuck: [],
  }
  const bot: Bot = { move: { x: 0, y: 0 }, held: new Set(), tap: new Set(), yaw: 0, pitch: 0, think }
  const note = (list: string[], what: string) => {
    if (!list.includes(what)) list.push(what)
  }

  // ---------------------------------------------------------------- what happens, written down
  let log: TideLog | null = null,
    since = 0
  const off = [
    ctx.bus.on('tide:start', e => {
      const last = log
      if (last) last.seconds = ctx.now - since
      since = ctx.now
      report.tides.push(
        (log = { tide: e.tide, seconds: 0, earned: 0, spent: 0, kills: 0, hurt: 0, planks: 0, broken: 0 }),
      )
    }),
    ctx.bus.on('scrip', e => {
      if (log) {
        if (e.amount > 0) log.earned += e.amount
        else log.spent -= e.amount
      }
    }),
    ctx.bus.on('zombie:die', e => {
      if (log) log.kills++
      still.delete(e.id)
    }),
    ctx.bus.on('zombie:hit', () => {
      report.hits++
    }),
    ctx.bus.on('weapon:fire', () => {
      report.shots++
    }),
    ctx.bus.on('player:hurt', e => {
      if (log) log.hurt += e.damage
    }),
    ctx.bus.on('board:fix', () => {
      if (log) log.planks++
    }),
    ctx.bus.on('board:break', () => {
      if (log) log.broken++
      for (const s of still.values()) if (s.state === 'window') s.since = ctx.now
    }),
    ctx.bus.on('buy', e => {
      report.bought.push({ at: Math.round(ctx.now), tide: ctx.rules.tide, kind: e.kind, id: e.id, cost: e.cost })
      goal = null
    }),
    ctx.bus.on('crate', e => {
      offer = e.stage === 'offer' && e.weapon ? { weapon: e.weapon, at: e.at.clone() } : null
      crane = e.stage === 'lift' || e.stage === 'roll' || e.stage === 'offer'
    }),
    ctx.bus.on('pickup:drop', e => {
      loot.set(e.id, e.at.clone())
    }),
    ctx.bus.on('pickup:take', e => {
      loot.delete(e.id)
    }),
    ctx.bus.on('pickup:gone', e => {
      loot.delete(e.id)
    }),
    ctx.bus.on('run:over', e => {
      if (log) log.seconds = ctx.now - since
      report.over = e
    }),
  ]
  // A blow that would end the run is called off and counted, so that one run shows both how far it goes and what comes after.
  const { player, zombies } = ctx,
    { hurt } = player,
    { spawn } = zombies
  if (help)
    player.hurt = (damage, from) => {
      if (damage >= player.health && !ctx.rules.perks.has('secondwind')) {
        report.saves.push(ctx.rules.tide)
        player.heal(player.maxHealth)
      } else hurt.call(player, damage, from)
    }

  const places = [
    ...ctx.world.windows.filter(w => !w.open),
    ...ctx.world.doors,
    ...ctx.world.wallWeapons,
    ...ctx.world.perks,
    ...ctx.world.crates,
  ]
  if (tour) {
    zombies.spawn = () => null
    for (const d of ctx.world.doors) ctx.world.setDoor(d.id, true)
  }

  // ---------------------------------------------------------------- memory
  const still = new Map<number, { x: number; y: number; z: number; since: number; state: string }>(),
    loot = new Map<number, Vector3>(),
    later = new Map<string, number>(),
    costs = new Map<string, number>()
  let goal: Goal | null = null,
    offer: { weapon: string; at: Vector3 } | null = null,
    crane = false
  let target: ZombieView | null = null,
    onIt = 0,
    missed = 0,
    offX = 0,
    offY = 0,
    nextShot = 0,
    nextUse = 0,
    nextBlow = 0,
    swapped = -9
  let route: Vector3[] = [],
    routeAt = -9,
    arrived = 0,
    bumps = 0,
    bumpUntil = 0,
    side = 1,
    fleeUntil = 0,
    wants = false
  const head = { id: -1, off: new Vector3(), seen: false, next: 0 }
  const routeTo = new Vector3(1e9, 0, 0),
    was = new Vector3(),
    dodge = new Vector3()
  let wasAt = 0,
    n = 0

  function think() {
    n++
    bot.move.x = bot.move.y = 0
    bot.held.clear()
    if (n % 30 === 0) watch()
    if (!player.alive || report.over) return
    if (n % 18 === 0) {
      offX = (dice() - 0.5) * 2 * WOBBLE
      offY = (dice() - 0.5) * 2 * WOBBLE
    }
    player.eye(eye)
    player.look(look)
    wants = false
    if (tour) return walk()
    if (n % 6 === 0) pick()
    const near = nearest()
    hands(near)
    if (ctx.now < fleeUntil && goal && follow(goal.stand, true)) return bump()
    if (goal && ctx.now < fleeUntil) {
      fleeUntil = 0
      goal = null
    }
    if (near < 2.4 && crowd(4.5) >= 3 && flee()) return
    // Rounds are fetched while the drowned are after him, or there will be none when they have him.
    if (n % 30 === 0 && (!goal || goal.kind !== 'ammo') && short()) goal = short()
    const dry = ctx.weapons.slots.every(s => !rounds(s))
    if (goal?.kind === 'ammo' && short() && near > 1.6) {
      if (target && !dry && flat(goal.stand, player.position) > 1.5) shoot(target)
      else target = null
      pursue(goal)
      return bump()
    }
    if (target && !dry) {
      shoot(target)
      if (near < 5.5) back()
      return bump()
    }
    if (target && near < 4 && !(goal?.kind === 'ammo' || goal?.kind === 'weapon')) {
      knife(target)
      return bump()
    }
    // Nobody in sight. Something close behind a corner is let come.
    if (n % 30 === 0 || !goal) goal = plan(near) ?? goal
    if (goal) pursue(goal)
    bump()
  }

  // ---------------------------------------------------------------- the drowned
  const up = (z: ZombieView) => z.state !== 'dying' && z.state !== 'gone'
  function nearest() {
    let d = Infinity
    for (const z of ctx.zombies.list)
      if (up(z) && z.state !== 'outside' && Math.abs(z.position.y - player.position.y) < 2)
        d = Math.min(d, flat(z.position, player.position))
    return d
  }
  function crowd(r: number) {
    let c = 0
    for (const z of ctx.zombies.list)
      if (up(z) && z.state !== 'outside' && z.position.distanceTo(player.position) < r) c++
    return c
  }
  function height(z: ZombieView) {
    return z.position.y + UP[z.gait] + TRY[missed % TRY.length]!
  }
  /** Would a bullet towards p get to this body's head? The ray through the drowned knows nothing of walls. */
  function meets(z: ZombieView, p: Vector3) {
    to.copy(p).sub(eye)
    const d = to.length(),
      hit = ctx.zombies.ray(eye, to.divideScalar(d), d + 1).find(h => h.id === z.id && h.part === 'head')
    if (!hit) return false
    const wall = ctx.world.ray(eye, to, d + 1)
    return !wall || wall.distance > hit.distance
  }
  /** Where its head is, into `aim`. How low and how far to the front they carry it depends on the motion, so it is looked for with
   *  rays, as a bullet flies: the middle of all that meet it, kept beside the body until a ray through it meets no head any more. */
  function sight(z: ZombieView) {
    if (head.id !== z.id) {
      head.id = z.id
      head.seen = false
      head.next = 0
    }
    if (head.seen && meets(z, aim.copy(z.position).add(head.off))) return
    head.seen = false // a plank or the head has moved: until the next look the body is what there is
    if (ctx.now >= head.next) {
      head.next = ctx.now + 0.1
      head.off.set(0, 0, 0)
      let n = 0
      const x = z.position.x - eye.x,
        w = z.position.z - eye.z,
        l = Math.hypot(x, w) || 1
      for (let up = 0.1; up < 2; up += 0.07)
        for (let side = -0.42; side < 0.43; side += 0.07) {
          probe.set((-w / l) * side, up, (x / l) * side)
          if (meets(z, aim.copy(z.position).add(probe))) {
            head.off.add(probe)
            n++
          }
        }
      head.seen = n > 0
      if (n) head.off.divideScalar(n)
    }
    aim.copy(z.position)
    if (head.seen) aim.add(head.off)
    else aim.setY(height(z))
  }
  function clear(p: Vector3) {
    to.copy(p).sub(eye)
    const d = to.length()
    const hit = ctx.world.ray(eye, to.divideScalar(d), d)
    return !hit || hit.distance > d - 0.3
  }
  function pick() {
    const reach = Math.min(28, (ctx.weapons.stats[gun()?.id ?? '']?.range ?? 20) * 1.2)
    let best: ZombieView | null = null,
      low = Infinity
    for (const z of ctx.zombies.list) {
      if (!up(z)) continue
      const d = z.position.distanceTo(player.position)
      if (d > (z.state === 'outside' ? Math.min(12, reach) : reach)) continue
      // Whoever is close goes first, then whoever is already looked at.
      const score =
        d +
        (z.state === 'outside' ? 8 : z.state === 'window' ? 3 : 0) +
        Math.abs(wrap(Math.atan2(player.position.x - z.position.x, player.position.z - z.position.z) - player.yaw)) *
          1.5 -
        (z.id === target?.id ? 2 : 0)
      if (score < low && clear(aim.copy(z.position).setY(height(z)))) {
        best = z
        low = score
      }
    }
    if (best?.id !== target?.id) {
      onIt = 0
      missed = 0
    }
    target = best
  }
  /** Notes who stands still although the player is somewhere else. */
  function watch() {
    for (const z of ctx.zombies.list) {
      if (!up(z)) {
        still.delete(z.id)
        continue
      }
      const p = z.position,
        s = still.get(z.id)
      if (
        !s ||
        s.state !== z.state ||
        Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) > 0.35 ||
        z.state === 'attack' ||
        !player.alive ||
        p.distanceTo(player.position) < 2
      ) {
        still.set(z.id, { x: p.x, y: p.y, z: p.z, since: ctx.now, state: z.state })
        continue
      }
      if (ctx.now - s.since < STILL) continue
      report.stuck.push({
        id: z.id,
        state: z.state,
        at: round(p),
        player: round(player.position),
        tide: ctx.rules.tide,
        seconds: STILL,
      })
      s.since = Infinity
    }
  }

  // ---------------------------------------------------------------- hands
  const gun = () => ctx.weapons.slots[ctx.weapons.active] ?? null
  /** What cuts has no rounds, and this one keeps its distance: it neither buys a blade nor counts on one, so that the balance stays that of the guns. */
  const cuts = (id: string | undefined) => ctx.weapons.stats[id ?? '']?.kind === 'melee'
  const rounds = (s: { id: string; mag: number; reserve: number } | null | undefined) =>
    s && !cuts(s.id) ? s.mag + s.reserve : 0
  /** How much a gun does in a second, in the hands of somebody who has to aim. */
  const worth = (s: WeaponStats | undefined) =>
    s && s.kind !== 'melee'
      ? (s.damage * s.pellets * Math.min(s.rpm, s.auto ? 1e9 : 200) * Math.min(2, 1 + (s.pierce - 1) * 0.3)) / 60
      : 0
  const power = (id: string | undefined) => worth(ctx.weapons.stats[id ?? ''])
  function turn(yaw: number, pitch: number) {
    const max = TURN * STEP,
      dy = wrap(yaw - player.yaw),
      dp = pitch - player.pitch
    bot.yaw = Math.max(-max, Math.min(max, dy * 0.3))
    bot.pitch = Math.max(-max, Math.min(max, dp * 0.3))
    return Math.hypot(dy, dp)
  }
  function face(p: Vector3) {
    return turn(
      Math.atan2(player.position.x - p.x, player.position.z - p.z),
      Math.max(-0.7, Math.min(0.5, Math.atan2(p.y - eye.y, flat(p, eye)))),
    )
  }
  function hands(near: number) {
    const g = gun(),
      { weapons } = ctx
    if (near < 1.7 && ctx.now > nextBlow && (!g || !g.mag || weapons.reloading > 0)) {
      bot.tap.add('melee')
      nextBlow = ctx.now + 0.8
    }
    if (!g || weapons.reloading > 0 || ctx.now - swapped < 1) return
    // The better gun as long as it has rounds.
    const other = weapons.slots.findIndex((s, i) => i !== weapons.active && s && rounds(s) > 0)
    // In front of a new gun the worse one stays in the hand, loaded or not: the new one takes its place.
    const swapping = (goal?.kind === 'weapon' || goal?.kind === 'take') && flat(goal.stand, player.position) < 2
    if (other >= 0 && !swapping && (!rounds(g) || power(weapons.slots[other]!.id) > power(g.id) * 1.1)) {
      bot.tap.add('swap')
      swapped = ctx.now
      return
    }
    const mag = weapons.stats[g.id]?.mag ?? 1
    if (g.reserve > 0 && (g.mag === 0 || (g.mag < mag * 0.45 && near > 9) || (g.mag < mag && !target && near > 14))) {
      if (n % 20 === 0) bot.tap.add('reload')
    }
  }
  function shoot(z: ZombieView) {
    sight(z)
    aim.sub(eye)
    const d = aim.length(),
      stats = ctx.weapons.stats[gun()?.id ?? '']
    const err = turn(Math.atan2(-aim.x, -aim.z) + offX, Math.asin(Math.max(-1, Math.min(1, aim.y / d))) + offY)
    if (d > 7) bot.held.add('aim')
    onIt = err < 0.05 ? onIt + STEP : 0
    if (!stats || !gun()?.mag || ctx.weapons.reloading > 0) return
    // As the shot flies: what stands behind a wall is not hit, and not on the cross either.
    const reach = Math.min(d + 1.5, ctx.world.ray(eye, look, d + 1.5)?.distance ?? Infinity),
      [hit] = err < 0.25 ? ctx.zombies.ray(eye, look, reach) : []
    // The cross is on it and nothing is there: it holds its head somewhere else.
    if (!hit) {
      if (onIt > 0.35) {
        missed++
        onIt = 0
      }
      return
    }
    if (stats.auto) {
      bot.held.add('fire')
      if (ctx.now > nextShot) {
        bot.tap.add('fire')
        nextShot = ctx.now + 0.4
      }
    } else if (ctx.now > nextShot) {
      bot.tap.add('fire')
      nextShot = ctx.now + Math.max(60 / stats.rpm, 0.17 + dice() * 0.08)
    }
  }

  /** No rounds left: in, one blow, and out of reach until the next. */
  function knife(z: ZombieView) {
    aim.copy(z.position).setY(height(z)).sub(eye)
    turn(Math.atan2(-aim.x, -aim.z), Math.atan2(aim.y, Math.hypot(aim.x, aim.z)))
    const d = flat(z.position, player.position)
    if (ctx.now < nextBlow - 0.35) return back()
    if (d > 1.3) go(z.position.x - player.position.x, z.position.z - player.position.z)
    if (d < 1.8 && ctx.now > nextBlow) {
      bot.tap.add(cuts(gun()?.id) ? 'fire' : 'melee')
      nextBlow = ctx.now + 0.9
    }
  }

  // ---------------------------------------------------------------- feet
  function go(x: number, z: number, run = false) {
    const l = Math.hypot(x, z)
    if (l < 1e-4) return
    x /= l
    z /= l
    wants = true
    const s = Math.sin(player.yaw),
      c = Math.cos(player.yaw)
    bot.move.x = x * c - z * s
    bot.move.y = -x * s - z * c
    if (run && bot.move.y > 0.8) bot.held.add('sprint')
  }
  /** Steps away from whoever is close, to where there is room. */
  function back() {
    if (n % 9 === 0 || dodge.lengthSq() === 0) {
      let best = -Infinity
      const p = player.position,
        first = dice() * Math.PI
      for (let i = 0; i < 16; i++) {
        const a = first + (i / 16) * Math.PI * 2,
          x = Math.sin(a),
          z = Math.cos(a)
        const room = Math.min(3, ctx.world.ray(probe.set(p.x, p.y + 0.6, p.z), to.set(x, 0, z), 3)?.distance ?? 3)
        if (room < 0.8) continue
        const go = Math.min(2, room - 0.4)
        let gap = 9
        for (const o of ctx.zombies.list)
          if (up(o) && o.state !== 'outside')
            gap = Math.min(gap, Math.hypot(o.position.x - p.x - x * go, o.position.z - p.z - z * go))
        const score = gap + room * 0.7 + (x * dodge.x + z * dodge.z) * 0.6
        if (score > best) {
          best = score
          probe.set(x, 0, z)
          aim.copy(probe)
        }
      }
      if (best > -Infinity) dodge.copy(aim)
    }
    go(dodge.x, dodge.z)
  }
  /** Runs to the place that is furthest from all of them and whose way does not lead through them. */
  function flee() {
    let best: Vector3 | null = null,
      most = 6
    const spots = [ctx.world.start.position, ...ctx.world.windows.map(w => w.inside), ...ctx.world.crates.map(front)]
    for (let i = 0; i < 6; i++) {
      const at = spots[Math.floor(dice() * spots.length)]!
      let gap = Infinity
      for (const z of ctx.zombies.list) if (up(z)) gap = Math.min(gap, z.position.distanceTo(at))
      if (gap < most) continue
      const way = ctx.world.path(player.position, at)
      if (
        way.length &&
        way.slice(0, 4).every((p, k) => k === 0 || ctx.zombies.list.every(z => !up(z) || flat(z.position, p) > 1.3))
      ) {
        most = gap
        best = at
      }
    }
    if (!best) return false
    goal = { kind: 'post', id: 'away', stand: best, face: null }
    fleeUntil = ctx.now + 3.5
    target = null
    return true
  }
  /** True while there is a way and it is not at its end. */
  function follow(p: Vector3, run = false) {
    if (ctx.now - routeAt > 0.7 || routeTo.distanceToSquared(p) > 0.1) {
      route = ctx.world.path(player.position, p).slice()
      routeAt = ctx.now
      routeTo.copy(p)
      if (!route.length) {
        lost(p)
        return false
      }
    }
    while (route.length && flat(route[0]!, player.position) < 0.35) route.shift()
    const next = route[0]
    if (!next) return false
    go(next.x - player.position.x, next.z - player.position.z, run)
    if (!target) {
      const far = route[1] && flat(next, player.position) < 1 ? route[1] : next
      turn(Math.atan2(player.position.x - far.x, player.position.z - far.z), 0)
    }
    return true
  }
  function lost(p: Vector3) {
    if (goal) {
      if (goal.stand === p && goal.kind !== 'seek' && goal.id !== 'away')
        note(report.unreachable, `${goal.id} from ${round(player.position)}`)
      drop(20)
    }
  }
  function drop(seconds: number) {
    if (goal) later.set(goal.id, ctx.now + seconds)
    goal = null
    arrived = 0
    bumps = 0
  }
  /** Pushing against something for a second: a jump and a step aside. */
  function bump() {
    if (ctx.now < bumpUntil) {
      const { x, y } = bot.move
      bot.move.x = y * side || side
      bot.move.y = x * -side * 0.3
      return
    }
    if (!wants) {
      was.copy(player.position)
      wasAt = ctx.now
      return
    }
    if (ctx.now - wasAt < 1) return
    if (was.distanceTo(player.position) < 0.2) {
      side = -side
      bumpUntil = ctx.now + 0.45
      bot.tap.add('jump')
      // With one of them in the way it is a fight, and not a wall.
      if (target && target.position.distanceTo(player.position) < 4) bumps = 0
      else if (++bumps >= 4 && goal) {
        note(report.blocked, `${goal.id} at ${round(player.position)}`)
        drop(20)
      }
    } else bumps = 0
    was.copy(player.position)
    wasAt = ctx.now
  }

  // ---------------------------------------------------------------- errands
  function front(s: Spot) {
    return new Vector3(s.position.x - Math.sin(s.yaw) * 1.1, s.position.y, s.position.z - Math.cos(s.yaw) * 1.1)
  }
  const free = (id: string) => (later.get(id) ?? 0) <= ctx.now
  /** Is there a way to this place? Asked for every place of the map twice a second, so an answer stays good for a while. */
  function way(p: Vector3) {
    const k = round(p).join(),
      old = ways.get(k)
    if (old && ctx.now - old.at < 4 && old.doors === ctx.rules.openDoors.size) return old.yes
    const yes = ctx.world.path(player.position, p).length > 0
    ways.set(k, { at: ctx.now, doors: ctx.rules.openDoors.size, yes })
    return yes
  }
  const ways = new Map<string, { at: number; doors: number; yes: boolean }>()
  function errand(kind: Kind, s: Spot, stand = front(s)): Goal {
    return { kind, id: s.id, stand, face: s.position.clone().setY(s.position.y + 1.25) }
  }

  function plan(near: number): Goal | null {
    const { world, rules, weapons, stations } = ctx,
      { scrip } = rules,
      dry = weapons.slots.every(s => !rounds(s)),
      calm = rules.phase === 'slack' || near > (dry ? 3 : 11)
    if (goal?.kind === 'board' && calm && (rules.boards.get(goal.id) ?? MAX_BOARDS) < MAX_BOARDS) return goal
    if (calm) {
      for (const [id, at] of loot)
        if (free('loot' + id) && way(at)) return { kind: 'pickup', id: 'loot' + id, stand: at, face: null }
      const mine = weapons.slots.map(s => power(s?.id)),
        top = Math.max(...mine),
        low = weapons.slots.includes(null) ? 0 : Math.min(...mine)
      if (offer && power(offer.weapon) > low * 1.1) return errand('take', stations.crateAt)
      if (crane && free('crane')) return errand('take', stations.crateAt)
      const walls = world.wallWeapons.filter(w => free(w.id) && way(front(w)))
      const better = walls
        .filter(
          w =>
            !weapons.has(w.weapon) && power(w.weapon) > top * 1.2 && scrip >= (weapons.stats[w.weapon]?.cost ?? 1000),
        )
        .sort((a, b) => power(b.weapon) - power(a.weapon))[0]
      if (better) return errand('weapon', better)
      const empty = walls.find(w => {
        const s = weapons.slots.find(o => o?.id === w.weapon),
          t = weapons.stats[w.weapon]
        return s && t && rounds(s) < (t.mag + t.reserve) * 0.35 && scrip >= t.ammoCost
      })
      if (empty) return errand('ammo', empty)
      const armed =
        rules.tide > 3 ||
        !world.wallWeapons.some(
          w => power(w.weapon) > top * 1.2 && !weapons.has(w.weapon) && free(w.id) && way(front(w)),
        )
      if (armed) {
        // The side of the door that can be stood on is the one with a way to it.
        for (const d of [...world.doors].sort((a, b) => a.cost - b.cost)) {
          if (rules.openDoors.has(d.id) || !free(d.id) || scrip < d.cost) continue
          const a = front(d),
            b = d.position.clone().multiplyScalar(2).sub(a),
            stand = way(a) ? a : way(b) ? b : null
          if (stand) return errand('door', d, stand)
        }
        for (const p of world.perks)
          if (!rules.perks.has(p.perk) && free(p.id) && scrip >= (costs.get(p.id) ?? 2000) && way(front(p)))
            return errand('perk', p)
        const c = stations.crateAt
        if (c && free(c.id) && !crane && scrip >= (costs.get(c.id) ?? 950) + 400 && way(front(c)))
          return errand('crate', c)
      }
      let win: Goal | null = null,
        dist = rules.phase === 'slack' ? 40 : 14
      for (const w of world.windows)
        if (!w.open && (rules.boards.get(w.id) ?? MAX_BOARDS) < MAX_BOARDS && free(w.id)) {
          const d = w.position.distanceTo(player.position)
          if (d < dist && way(front(w))) {
            dist = d
            win = errand('board', w)
          }
        }
      if (win) return win
    }
    // Somebody is up and does not show: go and look. Else wait where the shift began.
    let z: ZombieView | null = null,
      d = Infinity
    if (rules.phase === 'rising')
      for (const o of ctx.zombies.list)
        if (up(o) && o.state !== 'outside' && o.position.distanceTo(player.position) < d) {
          z = o
          d = o.position.distanceTo(player.position)
        }
    if (z && d > 6) {
      const w =
        z.state === 'window'
          ? world.windows.reduce((a, b) =>
              a.position.distanceTo(z.position) < b.position.distanceTo(z.position) ? a : b,
            )
          : null
      return { kind: 'seek', id: 'seek' + z.id, stand: w ? w.inside.clone() : z.position.clone(), face: null }
    }
    return { kind: 'post', id: 'start', stand: world.start.position, face: null }
  }

  /** The best gun is nearly empty, and the rounds can be paid for. */
  function short(): Goal | null {
    const { weapons, rules, world } = ctx
    let best: { id: string; mag: number; reserve: number } | null = null
    for (const s of weapons.slots) if (s && power(s.id) > power(best?.id)) best = s
    const t = weapons.stats[best?.id ?? '']
    if (!best || !t || rounds(best) > Math.max(t.mag, (t.mag + t.reserve) * 0.15) || rules.scrip < t.ammoCost)
      return null
    const w = world.wallWeapons.find(w => w.weapon === best.id && free(w.id) && way(front(w)))
    return w ? errand('ammo', w) : null
  }
  let stop = 0
  function walk() {
    if (!goal) {
      const p = places[stop++]
      if (!p) return
      goal = { kind: 'post', id: p.id, stand: front(p), face: null }
      arrived = 0
    }
    if (!follow(goal.stand, true) && goal) {
      if (flat(goal.stand, player.position) < 0.6) report.toured++
      else note(report.unreachable, `${goal.id} from ${round(player.position)}`)
      goal = null
    }
    bump()
  }

  const fits = (g: Goal, p: Prompt) =>
    g.kind === 'take'
      ? p.kind === 'take'
      : g.kind === 'crate'
        ? p.kind === 'crate'
        : p.id === g.id && (p.kind === g.kind || (g.kind === 'weapon' && p.kind === 'ammo'))
  function pursue(g: Goal) {
    const p = ctx.rules.prompt,
      there = p !== null && fits(g, p) && flat(g.stand, player.position) < 1.2
    if (!there && follow(g.stand, flat(g.stand, player.position) > 4)) {
      arrived = 0
      return
    }
    if (goal !== g) return // there was no way
    if (!g.face) {
      if (g.kind !== 'post') drop(2)
      return
    }
    const err = face(g.face)
    if (!p || !fits(g, p)) {
      if ((arrived += STEP) < 3) return
      if (g.kind !== 'take') note(report.silent, `${g.kind} ${g.id}`)
      if (g.kind === 'take') later.set('crane', ctx.now + 12)
      return drop(60)
    }
    costs.set(g.id, p.cost)
    if (!p.can) return drop(12)
    if (p.hold > 0) {
      bot.held.add('use')
      if (n % 30 === 0) bot.tap.add('use')
    } else if (err < 0.4 && ctx.now > nextUse) {
      // The new gun takes the place of the one in the hand: that must not be the good one.
      const { slots, active } = ctx.weapons
      if (
        (p.kind === 'weapon' || p.kind === 'take') &&
        !slots.includes(null) &&
        slots.some((s, i) => i !== active && power(s?.id) < power(slots[active]?.id)) &&
        ctx.now - swapped > 1
      ) {
        bot.tap.add('swap')
        swapped = ctx.now
        nextUse = ctx.now + 0.6
        return
      }
      bot.tap.add('use')
      nextUse = ctx.now + 0.5
    }
  }

  return {
    bot,
    report,
    /** The tour is over. */
    get done() {
      return tour && !goal && stop > places.length
    },
    get doing() {
      return {
        goal: goal?.kind ?? null,
        id: goal?.id ?? null,
        target: target?.id ?? null,
        at: round(player.position),
        fleeing: ctx.now < fleeUntil,
      }
    },
    stop() {
      for (const f of off) f()
      player.hurt = hurt
      zombies.spawn = spawn
    },
  }
}
export type Pilot = ReturnType<typeof createPilot>
