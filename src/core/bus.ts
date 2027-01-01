import type { Bus, Events } from '../contract.ts'
type Fn = (e: never) => void
export function createBus(): Bus {
  const all = new Map<keyof Events, Set<Fn>>()
  return {
    on(name, fn) {
      let set = all.get(name)
      if (!set) all.set(name, (set = new Set()))
      set.add(fn)
      return () => {
        set.delete(fn)
      }
    },
    emit(name, e) {
      const set = all.get(name)
      if (set) for (const fn of set) (fn as (e: unknown) => void)(e)
    },
  }
}
