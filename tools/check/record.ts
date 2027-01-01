interface Recorded {
  sum: unknown[][]
  steps: number
}
declare global {
  interface Window {
    record(row: (place: unknown[]) => unknown[]): Recorded
  }
}

export function addRecord(): void {
  window.record = row => {
    const s = __shift,
      c = s.ctx,
      step = c.rules.step.bind(c.rules),
      kept: Recorded = { sum: [], steps: 0 }
    s.hold()
    c.settings.quality = 'high'
    c.rules.step = dt => {
      step(dt)
      if (++kept.steps % 120 === 0)
        kept.sum.push(
          row([
            ...c.player.position.toArray(),
            c.rules.scrip,
            c.rules.tide,
            c.rules.left,
            c.weapons.slots[c.weapons.active]?.mag,
          ]),
        )
    }
    return kept
  }
}
