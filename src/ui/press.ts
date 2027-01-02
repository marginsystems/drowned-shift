interface Held {
  kind: string
  stale: boolean
}

interface Press {
  down(pointer: number, kind: string, first: boolean): void
  up(pointer: number): void
  opened(): void
  click(detail: number): boolean
}

export function createPress(): Press {
  const held = new Map<number, Held>()
  let lifted = false
  let stale = false
  return {
    down(pointer, kind, first) {
      if (first) for (const [other, press] of held) if (press.kind === kind) held.delete(other)
      held.set(pointer, { kind, stale: false })
      lifted = stale = false
    },
    up(pointer) {
      stale = held.get(pointer)?.stale ?? false
      held.delete(pointer)
      lifted = true
    },
    opened() {
      for (const press of held.values()) press.stale = true
      if (lifted) stale = true
    },
    click(detail) {
      if (!detail) return true
      const old = lifted ? stale : [...held.values()].some(press => press.stale)
      if (!lifted) held.clear()
      lifted = stale = false
      return !old
    },
  }
}
