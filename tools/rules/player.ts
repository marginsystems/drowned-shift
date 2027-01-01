import { Vector3 } from 'three'
import type { PerkId, Spot, WeaponId, ZoneId } from '../../src/contract.ts'
import { createDice } from '../../src/core/random.ts'
import { OVERHAUL } from '../../src/rules/table.ts'
import type { Cannery } from './cannery.ts'
import type { Body } from './cannery/drowned.ts'
import { BLAST, GUNS, KNIFE, FEEL } from './cannery/guns.ts'
import { ROOMS, roomAt } from './cannery/map.ts'

export interface Skill {
  name: string
  react: number
  hit: number
  far: number
  head: number
  click: number
  give: number
  hear: number
  lead: number
  bump: number
  boards: boolean
  keep: number
  wish: Wish[]
  only?: 'circle' | 'corner' | 'melee'
}

type Wish = { door: string } | { gun: WeaponId } | { tin: PerkId } | { crane: number } | { overhaul: number }

export const SKILLS: Record<'beginner' | 'decent' | 'good', Skill> = {
  beginner: {
    name: 'beginner',
    react: 0.6,
    hit: 0.46,
    far: 11,
    head: 0.1,
    click: 2.6,
    give: 2.6,
    hear: 2,
    lead: 0.15,
    bump: 0.5,
    boards: true,
    keep: 0,
    wish: [
      { gun: 'lever' },
      { door: 'freezer' },
      { gun: 'pump' },
      { door: 'shutter' },
      { crane: 2 },
      { tin: 'quickhands' },
      { overhaul: 1 },
      { crane: 9 },
    ],
  },
  decent: {
    name: 'decent',
    react: 0.36,
    hit: 0.66,
    far: 16,
    head: 0.25,
    click: 4,
    give: 3.8,
    hear: 4,
    lead: 0.42,
    bump: 0.44,
    boards: true,
    keep: 250,
    wish: [
      { gun: 'lever' },
      { door: 'freezer' },
      { gun: 'smg' },
      { door: 'shutter' },
      { crane: 2 },
      { tin: 'sealegs' },
      { door: 'hatch' },
      { tin: 'ironbelly' },
      { tin: 'quickhands' },
      { overhaul: 1 },
      { tin: 'secondwind' },
      { crane: 4 },
      { overhaul: 2 },
      { door: 'net' },
      { overhaul: 3 },
      { crane: 99 },
    ],
  },
  good: {
    name: 'very good',
    react: 0.18,
    hit: 0.86,
    far: 28,
    head: 0.5,
    click: 5.5,
    give: 5,
    hear: 6,
    lead: 0.95,
    bump: 0.1,
    boards: false,
    keep: 300,
    wish: [
      { gun: 'lever' },
      { door: 'freezer' },
      { door: 'hatch' },
      { gun: 'carbine' },
      { door: 'shutter' },
      { gun: 'lmg' },
      { tin: 'ironbelly' },
      { door: 'net' },
      { crane: 3 },
      { tin: 'quickhands' },
      { overhaul: 1 },
      { tin: 'sealegs' },
      { tin: 'secondwind' },
      { overhaul: 3 },
      { crane: 99 },
    ],
  },
}

const DIRS = Array.from({ length: 16 }, (_, i) => ({ x: Math.sin((i * Math.PI) / 8), z: Math.cos((i * Math.PI) / 8) }))

export function createPlayer(c: Cannery, skill: Skill, seed: number): (dt: number) => void {
  const dice = createDice(seed ^ 0x5bd1e995),
    { player, zombies, weapons, play, rules, world } = c
  let think = 0,
    trigger = 0,
    blade = 0,
    stuck = 0,
    wish = 0,
    pulls = 0,
    goal: Vector3 | null = null,
    use = false,
    dir = { x: 0, z: 1 },
    moving = false,
    sprint = false
  let shop: Spot | null = null,
    last: unknown = null,
    nearby = Infinity
  const finds = new Map<number, Vector3>(),
    offers: { at: Vector3 | null; weapon: WeaponId } = { at: null, weapon: '' }
  c.bus.on('pickup:drop', e => {
    finds.set(e.id, e.at)
  })
  c.bus.on('pickup:take', e => {
    finds.delete(e.id)
  })
  c.bus.on('pickup:gone', e => {
    finds.delete(e.id)
  })
  c.bus.on('crate', e => {
    offers.at = e.stage === 'offer' ? e.at : null
    offers.weapon = e.weapon ?? ''
    if (e.stage === 'lift') pulls++
  })
  const crates = { at: world.crates[0], busy: false }
  c.bus.on('crate', e => {
    crates.busy = e.stage !== 'taken' && !(e.stage === 'sunk' && e.weapon) && e.stage !== 'move'
  })
  c.bus.on('crate', e => {
    if (e.stage === 'move') crates.at = world.crates.find(s => s.position.equals(e.at))!
  })

  const chasing = (b: Body) => b.state === 'chase' || b.state === 'attack'
  const open = (z: ZoneId) =>
    z === 'packing' ||
    world.doors.some(
      d => rules.openDoors.has(d.id) && d.joins.includes(z) && world.path(player.position, spotIn(z)).length > 0,
    )
  const spotIn = (z: ZoneId) => {
    const r = ROOMS.find(x => x.id === z)!
    return new Vector3((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2)
  }

  function next(): { spot: Spot; cost: number } | null {
    for (let i = 0; i < wish; i++) {
      const w = skill.wish[i],
        at = 'overhaul' in w ? workshop(w.overhaul) : null
      if (at) return at
    }
    for (; wish < skill.wish.length; wish++) {
      const w = skill.wish[wish]
      if ('door' in w) {
        if (!rules.openDoors.has(w.door)) {
          const d = world.doors.find(x => x.id === w.door)!
          return d.joins.some(open) ? { spot: d, cost: d.cost } : null
        }
      } else if ('gun' in w) {
        if (!weapons.has(w.gun) && !better(w.gun))
          return { spot: world.wallWeapons.find(x => x.weapon === w.gun)!, cost: GUNS[w.gun].cost }
      } else if ('tin' in w) {
        if (!rules.perks.has(w.tin) && open(world.perks.find(p => p.perk === w.tin)!.zone))
          return { spot: world.perks.find(p => p.perk === w.tin)!, cost: rules.priceOf!(w.tin) }
      } else if ('overhaul' in w) {
        const at = workshop(w.overhaul)
        if (at) return at
      } else if (pulls < w.crane && mine(worst()) < 3000)
        return open(crates.at.zone) && !crates.busy ? { spot: crates.at, cost: 900 } : null
    }
    const lost = skill.wish.find(w => 'tin' in w && !rules.perks.has(w.tin))
    if (lost) wish = skill.wish.indexOf(lost)
    return null
  }

  const worth = (id: WeaponId) => {
    const g = GUNS[id]
    if (!g) return 0
    const lands = BLAST[id] ? BLAST[id].damage * 2.5 : g.damage * g.pellets * Math.min(2, 1 + 0.35 * (g.pierce - 1))
    return Math.sqrt(((g.mag * lands) / ((g.mag * 60) / g.rpm + g.reload)) * lands * (g.mag + g.reserve))
  }
  const mine = (id: WeaponId) => worth(id) * (weapons.slots.find(s => s?.id === id)?.times ?? 1)
  const worst = () => weapons.slots.reduce((w, s) => (!s ? w : w && mine(w) <= mine(s.id) ? w : s.id), '' as WeaponId)
  const better = (id: WeaponId) => weapons.slots.every(s => s && mine(s.id) >= worth(id))

  function workshop(level: number): { spot: Spot; cost: number } | null {
    let best: { spot: Spot; cost: number } | null = null,
      value = 0
    for (const s of weapons.slots) {
      const at = s && world.wallWeapons.find(w => w.weapon === s.id),
        has = s?.level ?? 0,
        g = GUNS[s?.id ?? '']
      if (!s || !at || !g || !open(at.zone) || mine(s.id) <= value) continue
      value = mine(s.id)
      best =
        has < level
          ? { spot: at, cost: OVERHAUL.price[has] + (s.mag < g.mag || s.reserve < g.reserve ? g.ammoCost : 0) }
          : null
    }
    return best
  }

  function ammo(share: number): { spot: Spot; cost: number } | null {
    for (const s of weapons.slots)
      if (s && s.reserve + s.mag < GUNS[s.id].reserve * share && worth(s.id) > 600) {
        const at = world.wallWeapons.find(w => w.weapon === s.id)
        if (at && open(at.zone)) return { spot: at, cost: GUNS[s.id].ammoCost }
      }
    return null
  }

  function nearest(): { away: number; crowd: number } {
    let away = Infinity,
      crowd = 0
    const p = player.position
    for (const b of zombies.bodies)
      if (chasing(b)) {
        const d = Math.hypot(b.position.x - p.x, b.position.z - p.z)
        if (d < away) away = d
        if (d < 7) crowd++
      }
    return { away, crowd }
  }

  const known = new Float64Array(4 * 64)
  let knows = 0

  function look() {
    const p = player.position,
      sin = -Math.sin(player.yaw),
      cos = -Math.cos(player.yaw)
    knows = 0
    for (const b of zombies.bodies) {
      if (!chasing(b)) continue
      const bx = b.position.x - p.x,
        bz = b.position.z - p.z,
        now = Math.hypot(bx, bz)
      if (now > 14 || (now > skill.hear && bx * sin + bz * cos < 0)) continue
      known[knows++] = bx
      known[knows++] = bz
      known[knows++] = now
      known[knows++] = b.speed
    }
  }

  function threat(x: number, z: number, ahead: number) {
    x -= player.position.x
    z -= player.position.z
    let sum = 0
    for (let i = 0; i < knows; i += 4) {
      const now = known[i + 2],
        k = now > 0.1 ? Math.max(0, 1 - (known[i + 3] * ahead * 0.7) / now) : 1,
        dx = known[i] * k - x,
        dz = known[i + 1] * k - z
      sum += 5 / (0.5 + dx * dx + dz * dz)
    }
    return sum
  }

  function steer(target: Vector3 | null, danger: number) {
    const p = player.position,
      here = roomAt(p),
      far = target ? Math.hypot(target.x - p.x, target.z - p.z) : Infinity
    if (target && danger < 1) {
      dir = { x: (target.x - p.x) / Math.max(far, 0.01), z: (target.z - p.z) / Math.max(far, 0.01) }
      return
    }
    let best = -Infinity,
      pick = dir
    look()
    for (const d of DIRS) {
      const x = p.x + d.x * 1.5,
        z = p.z + d.z * 1.5
      let lx = p.x + d.x * 5,
        lz = p.z + d.z * 5
      if (here) {
        const door = world.doors.some(
          o =>
            rules.openDoors.has(o.id) &&
            o.joins.includes(here.id) &&
            Math.hypot(x - o.position.x, z - o.position.z) < 1.6,
        )
        if (!door && Math.min(x - here.x0, here.x1 - x, z - here.z0, here.z1 - z) < 0.3) continue
        if (!door) {
          lx = Math.max(here.x0 + 0.5, Math.min(here.x1 - 0.5, lx))
          lz = Math.max(here.z0 + 0.5, Math.min(here.z1 - 0.5, lz))
        }
      }
      let score =
        (dice.random() - 0.5) * (1.1 - skill.lead) -
        threat(x, z, 0.35) +
        (d.x * dir.x + d.z * dir.z) * (0.1 + 0.3 * skill.lead)
      if (skill.lead > 0.3) score -= skill.lead * threat(lx, lz, 1.1)
      if (target && far > 0.3) score += ((d.x * (target.x - p.x) + d.z * (target.z - p.z)) / far) * 1.1
      if (score > best) {
        best = score
        pick = d
      }
    }
    dir = pick
  }

  function choose() {
    let best = weapons.active,
      value = -1
    weapons.slots.forEach((s, i) => {
      if (s && s.mag + s.reserve > 0) {
        const v = mine(s.id) * (s.mag > 0 || GUNS[s.id].mag === 1 ? 1 : 0.35)
        if (v > value) {
          value = v
          best = i
        }
      }
    })
    if (best !== weapons.active && weapons.reloading <= 0) {
      const old = weapons.slots[weapons.active]
      weapons.cool = Math.max(weapons.cool, (old ? FEEL[old.id].lower : 0) + FEEL[weapons.slots[best]!.id].raise)
      weapons.active = best
    }
  }

  function target() {
    const p = player.position,
      here = roomAt(p)
    let best: Body | null = null,
      value = Infinity,
      away = 0
    for (const b of zombies.bodies) {
      if (b.state === 'outside') continue
      const d = Math.hypot(b.position.x - p.x, b.position.z - p.z)
      if (roomAt(b.state === 'window' ? b.at.inside : b.position) !== here && d > 2) continue
      const v = d + (b.state === 'window' ? 3 : 0)
      if (v < value) {
        value = v
        best = b
        away = d
      }
    }
    return best && { b: best, d: away }
  }

  const at = new Vector3()

  function shoot(b: Body, d: number) {
    const s = weapons.slots[weapons.active]!,
      g = GUNS[s.id],
      times = s.times ?? 1
    s.mag--
    weapons.cool = 60 / Math.min(g.rpm, g.auto ? g.rpm : skill.click * 60)
    let chance = skill.hit * 2 ** -Math.max(0, (d - 6) / skill.far) * (moving ? 0.88 : 1) * (g.auto ? 0.85 : 1)
    if (g.kind === 'shotgun') chance = Math.min(1, chance * 1.25)
    const { push, far, through } = FEEL[s.id],
      fade = d <= g.range ? 1 : d >= g.range * 2 ? far : 1 - ((1 - far) * (d - g.range)) / g.range
    const way = at.copy(b.position).sub(player.position).normalize().clone()
    let left = g.pierce,
      share = 1
    const line = [b, ...zombies.bodies.filter(o => o !== b && chasing(o) && behind(b, o, way))].slice(0, g.pierce)
    for (const o of line) {
      if (left-- <= 0 || dice.random() > chance) break
      const head = dice.random() < skill.head,
        pellets = g.pellets > 1 ? Math.max(1, Math.round(g.pellets * Math.min(1, 1.15 - d / g.range))) : 1
      zombies.damage(
        c.aim(o, head ? 'head' : 'torso'),
        g.damage * times * pellets * fade * share * (head ? g.head : 1),
        { weapon: s.id, dir: way, push, by: 'gun' },
      )
      share *= through
    }
    const boom = BLAST[s.id]
    if (boom)
      for (const o of [...zombies.bodies]) {
        const f = 1 - (0.75 * o.position.distanceTo(b.position)) / boom.radius
        if (chasing(o) && f > 0.25)
          zombies.damage(c.aim(o), boom.damage * times * f, { weapon: s.id, dir: way, push: 9 * f, by: 'blast' })
      }
  }

  const behind = (a: { position: Vector3 }, o: { position: Vector3 }, way: Vector3) => {
    const dx = o.position.x - a.position.x,
      dz = o.position.z - a.position.z,
      along = dx * way.x + dz * way.z
    return along > 0 && along < 9 && Math.abs(dx * way.z - dz * way.x) < 0.45
  }

  function cut(d: number, b: Body) {
    if (blade > 0 || d > 1.9) return
    blade = KNIFE.all
    if (dice.random() < 0.55 + skill.hit * 0.4)
      zombies.damage(c.aim(b), KNIFE.damage, { weapon: 'knife', dir: at.set(0, 0, -1), push: KNIFE.push, by: 'melee' })
  }

  return function step(dt) {
    if (!player.alive) return
    think -= dt
    blade -= dt
    trigger -= dt
    const slack = rules.phase === 'slack'
    if (think <= 0) {
      think = skill.react * (0.7 + 0.6 * dice.random())
      const { away, crowd } = nearest()
      nearby = away
      const calm = away > (skill.only ? 4 : 5 + skill.give * 0.4)
      choose()
      goal = null
      shop = null
      use = false
      if (
        offers.at &&
        away > 3 &&
        (weapons.slots.includes(null) || skill.lead < 0.3 || worth(offers.weapon) > mine(worst()))
      ) {
        shop = crates.at
        goal = offers.at
      }
      if (!goal && skill.only !== 'corner')
        for (const f of finds.values()) {
          const d = f.distanceTo(player.position)
          if (d < (crowd > 3 ? 6 : 16) && world.path(player.position, f).length) {
            goal = f
            break
          }
        }
      if (!goal && skill.lead > 0.3 && !skill.only) {
        const dry = weapons.slots.every(s => !s || s.mag + s.reserve < GUNS[s.id].reserve * 0.12),
          buy =
            ammo(dry ? 1 : 0.15) ??
            (dry && open(crates.at.zone) && !crates.busy ? { spot: crates.at, cost: 900 } : null)
        if (buy && rules.scrip >= buy.cost) {
          shop = buy.spot
          goal = front(buy.spot)
        }
      }
      if (!goal && (slack || calm)) {
        const short = ammo(slack ? 0.6 : 0.3),
          buy = short ?? next()
        if (buy && rules.scrip >= buy.cost + (short ? 0 : skill.keep)) {
          shop = buy.spot
          goal = front(buy.spot)
        } else if (skill.boards && (slack || away > 9)) {
          const w = world.windows.find(
            x =>
              (rules.boards.get(x.id) ?? 6) < 5 &&
              open(x.zone) &&
              x.inside.distanceTo(player.position) < 16 &&
              !zombies.bodies.some(b => b.at === x && b.state === 'window'),
          )
          if (w) {
            shop = w
            goal = front(w)
          }
        }
      }
      if (!goal && skill.only === 'corner') goal = CORNER
      const near = goal && goal.distanceTo(player.position) < (shop ? 0.7 : 0.25) && (slack || away > skill.give * 0.8)
      const way =
        goal && !near
          ? (world
              .path(player.position, goal)
              .find(p => Math.hypot(p.x - player.position.x, p.z - player.position.z) > 0.05) ?? null)
          : null
      const danger = away < skill.give * 2.2 ? 1 : 0.15
      moving = !near && (way !== null || away < skill.give || skill.only === 'circle')
      if (skill.only === 'corner' && player.position.distanceTo(CORNER) < 1) moving = false
      if (moving) steer(way, danger)
      sprint = moving && (away < 1.7 || (slack && !!way))
      use =
        !!shop &&
        (Math.hypot(shop.position.x - player.position.x, shop.position.z - player.position.z) < 1.8 || !!near) &&
        (away > 2.2 || slack || (!('sill' in shop) && !('perk' in shop)))
    }
    if (moving && nearby < 6 && dice.random() < skill.bump * dt) stuck = 0.35 + 0.4 * dice.random()
    const go = moving && (stuck -= dt) <= 0
    play.move.x = go ? dir.x : 0
    play.move.z = go ? dir.z : 0
    play.sprint = sprint
    const t = target()
    if (use && shop) {
      play.lookAt = shop.position
      const p = rules.prompt
      if (p && p.hold === 0 && (p.kind === 'take' || p.kind === 'weapon')) {
        const w = worst(),
          i = weapons.slots.findIndex(s => s?.id === w)
        if (skill.lead > 0.3 && i >= 0) weapons.active = i
      }
      if (p && p.can) play.use = p.hold > 0 ? true : !play.use
      else play.use = false
      if (!t || t.d > 2 || (p?.can && p.hold === 0)) return
    }
    play.use = false
    if (!t) {
      const s = weapons.slots[weapons.active]!
      if (s.mag < GUNS[s.id].mag * 0.6) weapons.reload()
      if (moving) play.lookAt = at.set(player.position.x + dir.x * 3, 0, player.position.z + dir.z * 3).clone()
      return
    }
    if (last !== t.b) {
      trigger = Math.max(trigger, skill.react * 0.5)
      last = t.b
    }
    if (trigger > 0) return
    if (sprint && t.d > 1.9) return
    play.lookAt = t.b.position
    const s = weapons.slots[weapons.active]!
    if (skill.only === 'melee' || s.mag + s.reserve === 0) {
      cut(t.d, t.b)
      if (skill.only === 'melee' && t.d > 1.7 && !moving) {
        moving = true
        steer(t.b.position, 0)
      }
      return
    }
    if (s.mag === 0) {
      weapons.reload()
      cut(t.d, t.b)
      return
    }
    if (weapons.ready() && t.d < GUNS[s.id].range * 1.3) shoot(t.b, t.d)
  }

  function front(s: Spot) {
    const fx = -Math.sin(s.yaw),
      fz = -Math.cos(s.yaw),
      at = (side: number) => new Vector3(s.position.x + fx * side, 0, s.position.z + fz * side)
    if (!('joins' in s)) return at(1.1)
    const side = (player.position.x - s.position.x) * fx + (player.position.z - s.position.z) * fz < 0 ? -1.1 : 1.1
    return world.path(player.position, at(side)).length ? at(side) : at(-side)
  }
}

const CORNER = new Vector3(-21, 0, 1)
