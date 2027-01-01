import { createModel, GAIN_LIFE, type Model } from '../../src/ui/model.ts'
import { at, fake, type FakeGame } from './fake.ts'

export const DT = 1 / 60

interface Game extends FakeGame {
  model: Model
  hud: Model['hud']
  run(seconds: number): void
  rise(tide: number, total: number, say?: boolean): void
  clear(slack?: number | null): void
  hit(part?: 'head' | 'torso', lethal?: boolean): void
  die(by?: 'gun' | 'pickup'): void
}

export function game(): Game {
  const g = fake(),
    model = createModel(g.ctx)
  return {
    ...g,
    model,
    hud: model.hud,
    run(seconds) {
      for (let i = 0; i < Math.round(seconds / DT); i++) {
        g.ctx.now += DT
        model.update(DT)
      }
    },
    rise(tide, total, say = true) {
      Object.assign(g.rules, { tide, phase: 'rising', left: total })
      if (say) g.bus.emit('tide:start', { tide, total })
    },
    clear(slack = 12) {
      Object.assign(g.rules, { phase: 'slack', left: 0 })
      if (slack !== null) g.bus.emit('tide:clear', { tide: g.rules.tide, slack })
    },
    hit(part = 'torso', lethal = false) {
      g.bus.emit('zombie:hit', { id: 1, part, damage: 40, point: at(), dir: at(), weapon: 'sidearm', lethal })
    },
    die(by = 'gun') {
      g.bus.emit('zombie:die', { id: 1, part: 'torso', point: at(), dir: at(), weapon: 'sidearm', by, gibbed: false })
    },
  }
}

export const gains = (m: Model): number[] =>
  m.gains
    .filter(g => g.age < GAIN_LIFE)
    .map(g => g.amount)
    .sort((a, b) => a - b)
