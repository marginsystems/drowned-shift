import { MAX, SLOTS } from '../tuning.ts'
import { Drowned, revive } from './drowned.ts'
import { leaveWindow } from './windows.ts'

export interface Roster {
  readonly all: Drowned[]
  readonly list: Drowned[]
  readonly alive: number
  take: () => Drowned | null
  join: (z: Drowned) => void
  died: () => void
  free: (z: Drowned) => void
  find: (id: number) => Drowned | undefined
  reset: () => void
}

export function createRoster(): Roster {
  const all = Array.from({ length: SLOTS }, () => new Drowned()),
    list: Drowned[] = []
  let ids = 0,
    alive = 0

  function free(z: Drowned) {
    leaveWindow(z)
    z.body = -1
    z.fall.on = false
    z.state = 'gone'
    z.over = z.perched = false
    z.lift = 0
    const i = list.indexOf(z)
    if (i >= 0) {
      list[i] = list[list.length - 1]
      list.pop()
    }
  }

  function take() {
    if (alive >= MAX) return null
    let z = all.find(a => a.body < 0)
    if (!z) {
      const dead = list.filter(a => !a.alive).sort((a, b) => a.deadAt - b.deadAt)[0]
      if (!dead) return null
      free(dead)
      z = dead
    }
    revive(z)
    z.id = ++ids
    return z
  }

  return {
    all,
    list,
    get alive() {
      return alive
    },
    take,
    join(z) {
      list.push(z)
      alive++
    },
    died() {
      alive--
    },
    free,
    find: id => list.find(a => a.id === id),
    reset() {
      for (const z of [...list]) free(z)
      list.length = 0
      for (const z of all) {
        z.body = -1
        z.win = null
      }
      ids = 0
      alive = 0
    },
  }
}
