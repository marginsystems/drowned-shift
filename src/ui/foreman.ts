import type { Ctx, DoorSpot } from '../contract.ts'
import { counter, el, styler, svg, toggler, writer } from './dom.ts'
import { bearing } from './model.ts'

// The needle points through the next opening. Never send somebody through
// a wall to a nearer shutter in another room. Search only when rooms change.
type KeyStep = { waypoint: DoorSpot; destination: DoorSpot; hint: string }
export function keyRoute(doors: DoorSpot[], open: ReadonlySet<string>, start: string): KeyStep[] {
  const seen = new Set([start])
  const queue: { zone: string; first?: DoorSpot }[] = [{ zone: start }]
  for (const { zone, first } of queue) {
    const exits = doors.filter(d => d.joins.includes(zone) && !open.has(d.id))
    if (exits.length)
      return exits.map(destination => ({
        waypoint: first ?? destination,
        destination,
        hint: first ? `Via ${first.label.toLowerCase()}` : destination.label,
      }))
    for (const door of doors) {
      if (!open.has(door.id) || !door.joins.includes(zone)) continue
      const next = door.joins[door.joins[0] === zone ? 1 : 0]
      if (!seen.has(next)) {
        seen.add(next)
        queue.push({ zone: next, first: first ?? door })
      }
    }
  }
  return []
}

const bell =
  '<svg viewBox="0 0 28 28" fill="currentColor"><path d="M12 5V2h4v3c7 2 6 10 7 12l3 3v1H2v-1l3-3c1-2 0-10 7-12M10 23h8a4 4 0 0 1-8 0"/></svg>'
const needle =
  '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor"><circle cx="16" cy="16" r="15"/><path fill="currentColor" stroke="none" d="M16 3 24 26 16 20 8 26Z"/></svg>'

export function createForeman(ctx: Ctx) {
  const name = el('strong'),
    hint = el('span'),
    distance = el('b')
  const head = el('div', 'foreman-name', svg(bell), name, distance)
  const bar = el('div', 'foreman-life', el('i'), el('i'))
  const dial = svg(needle)
  const root = el('div', 'foreman', head, bar, el('div', 'route', dial, hint))
  const setName = writer(name),
    setHint = writer(hint),
    setDistance = counter(distance, n => (n < 0 ? '' : n + ' m'))
  const on = toggler(root, 'on'),
    armed = toggler(root, 'armed')
  const hp = styler(bar, '--hp', 0.001, String),
    drag = styler(bar, '--lag', 0.001, String)
  const angle = styler(dial, 'transform', 0.01, n => 'rotate(' + n.toFixed(3) + 'rad)')
  let zone = '',
    opened = -1,
    choices: KeyStep[] = [],
    lag = 0,
    last = -1
  ctx.bus.on('run:start', () => {
    opened = last = -1
  })
  function draw(dt: number, clear: boolean) {
    const { rules, zombies, world, player } = ctx
    const boss = rules.foreman
    if (!clear || (!boss && !rules.key)) {
      on(false)
      return
    }
    if (boss) {
      for (const z of zombies.list)
        if (z.id === boss.id) {
          const now = Math.max(0, Math.min(1, z.health / boss.maxHealth))
          lag = last === z.id ? Math.max(now, lag - dt * 0.93) : now
          last = z.id
          on(true)
          armed(false)
          setName('The Foreman')
          setDistance(-1)
          hp(now)
          drag(lag)
          angle(bearing(z.position.x, z.position.z, player.position.x, player.position.z, player.yaw))
          setHint(
            z.state === 'outside' || z.state === 'window'
              ? 'Watch the mist'
              : z.gait === 'crawl'
                ? 'Still crawling'
                : 'Hit to stop the rush',
          )
          return
        }
    }
    if (!rules.key) {
      on(false)
      return
    }
    const p = player.position,
      here = world.zoneAt(p) ?? world.start.zone
    if (opened !== rules.openDoors.size || zone !== here) {
      opened = rules.openDoors.size
      zone = here
      choices = keyRoute(world.doors, rules.openDoors, zone)
    }
    let target: KeyStep | undefined,
      nearest = Infinity
    for (const d of choices) {
      const range = d.waypoint.position.distanceToSquared(p)
      if (range < nearest) {
        nearest = range
        target = d
      }
    }
    if (!target) {
      on(false)
      return
    }
    const { waypoint, destination } = target
    on(true)
    armed(true)
    setName(waypoint === destination ? 'Foreman’s key' : destination.label)
    setDistance(Math.round(Math.sqrt(nearest)))
    setHint(target.hint)
    angle(bearing(waypoint.position.x, waypoint.position.z, p.x, p.z, player.yaw))
  }
  return { root, draw }
}
