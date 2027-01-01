import { describe, expect, it } from 'vitest'
import type { Events } from '../../src/contract.ts'
import { createDice } from '../../src/core/random.ts'
import { COMBO } from '../../src/ui/combo.ts'
import {
  ARC_LIFE,
  CALL,
  CARD_LIFE,
  GAIN_LIFE,
  MARK_LIFE,
  NEWS_LIFE,
  NO_LIFE,
  TOGETHER,
  createModel,
  type Model,
} from '../../src/ui/model.ts'
import type { Past } from '../../src/ui/words.ts'
import { at, fake } from './fake.ts'
import { DT, gains, game } from './game.ts'

const said = (h: Model['hud']) =>
  h.callAge < h.callLife ? [h.call, h.callTail, h.callHead, h.callMore].filter(Boolean).join(' | ') : ''
const news = (h: Model['hud']) => (h.newsAge < NEWS_LIFE ? h.news : '')
const arcs = (m: Model) => m.arcs.filter(a => a.age < ARC_LIFE)

describe('what cuts', () => {
  it('counts nothing for a blade, and the tank for the saw, which is empty only when it is', () => {
    const g = game()
    g.run(DT)
    expect([g.hud.bare, g.hud.fuel]).toEqual([false, false])
    g.weapons.slots[0] = { id: 'machete', mag: 0, reserve: 0 }
    g.run(DT)
    expect([g.hud.bare, g.hud.fuel, g.hud.weapon]).toEqual([true, false, 'Machete'])
    g.weapons.slots[0] = { id: 'saw', mag: 0.2, reserve: 0 }
    g.run(DT)
    expect([g.hud.bare, g.hud.fuel, g.hud.mag, g.hud.magSize]).toEqual([false, true, 1, 100])
    g.weapons.slots[0].mag = 0
    g.run(DT)
    expect(g.hud.mag).toBe(0)
  })
})
describe('aim', () => {
  it('clears the centre for the cleaver alone, including after upgrades and rapid swaps', () => {
    const g = game()
    g.weapons.slots[1] = { id: 'cleaver', level: 2, mag: 0, reserve: 0 }
    g.rules.prompt = { id: 'w1', kind: 'board', label: 'Nail up a plank', cost: 0, can: true, hold: 1 }
    g.die()
    g.run(DT)
    expect(g.hud.hideAim).toBe(false)
    expect(g.hud.markAge).toBeLessThan(MARK_LIFE.kill)
    g.weapons.active = 1
    g.run(DT)
    expect(g.hud.hideAim).toBe(true)
    expect(g.hud.prompt).toBe(g.rules.prompt)
    g.weapons.active = 0
    g.run(DT)
    expect(g.hud.hideAim).toBe(false)
    expect(g.hud.markAge).toBeGreaterThan(MARK_LIFE.kill)
    for (const id of ['machete', 'saw']) {
      g.weapons.slots[0] = { id, mag: 0, reserve: 0 }
      g.run(DT)
      expect(g.hud.hideAim).toBe(false)
    }
  })
  it('never shows a cleaver hit or kill at the centre, even when swapping before the next frame', () => {
    const g = game(),
      hit = { id: 1, part: 'head', point: at(), dir: at(), weapon: 'cleaver' } as const
    g.weapons.slots[1] = { id: 'cleaver', mag: 0, reserve: 0 }
    g.weapons.active = 1
    g.run(DT)
    g.bus.emit('zombie:hit', { ...hit, damage: 205, lethal: true })
    g.bus.emit('zombie:die', { ...hit, by: 'melee', gibbed: true })
    g.weapons.active = 0
    g.run(DT)
    expect(g.hud.markAge).toBeGreaterThan(MARK_LIFE.kill)
    g.hit()
    expect(g.hud.mark).toBe('hit')
    expect(g.hud.markAge).toBe(0)
  })
  it('keeps the arc on the attacker while the player turns', () => {
    const g = game()
    g.bus.emit('player:hurt', { damage: 34, health: 66, from: at(5, 0, 0) })
    g.run(DT)
    expect(arcs(g.model)[0].bearing).toBeCloseTo(Math.PI / 2)
    g.player.yaw = -Math.PI / 2
    g.run(DT)
    expect(arcs(g.model)[0].bearing).toBeCloseTo(0)
  })
  it('shows one arc per attacker, and copies the place', () => {
    const g = game(),
      from = at(3, 0, 0)
    g.bus.emit('player:hurt', { damage: 34, health: 66, from })
    from.set(0, 0, -9)
    g.bus.emit('player:hurt', { damage: 34, health: 32, from: at(3.2, 0, 0.1) })
    g.bus.emit('player:hurt', { damage: 34, health: 10, from: at(-3, 0, 0) })
    g.run(DT)
    expect(
      arcs(g.model)
        .map(a => Math.sign(a.bearing))
        .sort(),
    ).toEqual([-1, 1])
    for (let i = 0; i < 9; i++) g.bus.emit('player:hurt', { damage: 5, health: 5, from: at(i * 4, 0, 9) })
    expect(arcs(g.model)).toHaveLength(4)
    g.run(ARC_LIFE + 0.1)
    expect(arcs(g.model)).toHaveLength(0)
  })
  it('shows a kill as a kill, in whatever order hit and death are told', () => {
    for (const order of [
      ['hit', 'die'],
      ['die', 'hit'],
    ] as const) {
      const g = game()
      for (const what of order)
        if (what === 'hit') g.hit('head', true)
        else g.die()
      expect(g.hud.mark).toBe('kill')
      expect(g.hud.markAge).toBe(0)
    }
  })
  it('shows the next hit after a kill, and nothing for the ones a find put down', () => {
    const g = game()
    g.die()
    g.run(0.1)
    g.hit()
    expect(g.hud.mark).toBe('hit')
    g.run(0.5)
    expect(g.hud.markAge).toBeGreaterThan(MARK_LIFE.kill)
    g.die('pickup')
    expect(g.hud.markAge).toBeGreaterThan(MARK_LIFE.kill)
  })
})

describe('scrip', () => {
  it('adds up what comes in one moment, and keeps spending apart', () => {
    const g = game(),
      pay = (amount: number, reason: Events['scrip']['reason']) => g.bus.emit('scrip', { amount, total: 0, reason })
    for (let i = 0; i < 8; i++) pay(10, 'hit')
    pay(50, 'kill')
    expect(gains(g.model)).toEqual([130])
    pay(750, 'spend')
    expect(gains(g.model)).toEqual([-750, 130])
    g.run(TOGETHER)
    pay(10, 'board')
    expect(gains(g.model)).toEqual([-750, 10, 130])
    g.run(GAIN_LIFE)
    expect(gains(g.model)).toEqual([])
  })
  it('never writes two gains on top of each other, however fast the gun is', () => {
    const g = game()
    for (let i = 0; i < 40; i++) {
      g.bus.emit('scrip', { amount: 10, total: 0, reason: 'hit' })
      if (i % 7 === 0) g.bus.emit('scrip', { amount: -100, total: 0, reason: 'spend' })
      g.run(0.07)
      const ages = g.model.gains
        .filter(x => x.amount > 0 && x.age < GAIN_LIFE)
        .map(x => x.age)
        .sort((a, b) => a - b)
      for (let k = 1; k < ages.length; k++) expect(ages[k] - ages[k - 1]).toBeGreaterThanOrEqual(TOGETHER - 0.001)
    }
  })
  it('spends as a minus whichever sign rules gives it', () => {
    const g = game()
    g.bus.emit('scrip', { amount: -900, total: 0, reason: 'spend' })
    expect(gains(g.model)).toEqual([-900])
  })
  it('tells how much is missing, and when it is not possible for another reason', () => {
    const g = game()
    g.rules.prompt = { id: 'd', kind: 'door', label: 'Freezer door', cost: 750, can: false, hold: 0 }
    g.run(DT)
    expect([g.hud.broke, g.hud.short, g.hud.refused]).toEqual([true, 250, false])
    g.rules.scrip = 750
    g.run(DT)
    expect([g.hud.broke, g.hud.short, g.hud.refused]).toEqual([false, 0, true])
    g.rules.prompt = { ...g.rules.prompt, can: true }
    g.run(DT)
    expect([g.hud.broke, g.hud.refused]).toEqual([false, false])
    g.rules.prompt = null
    g.run(DT)
    expect([g.hud.prompt, g.hud.broke, g.hud.refused, g.hud.progress]).toEqual([null, false, false, 0])
  })
})

describe('tides', () => {
  it('counts slack water down, and stands still in the pause', () => {
    const g = game()
    g.rise(1, 10)
    g.run(5)
    g.clear(12)
    g.run(4)
    expect(g.hud.rising).toBe(false)
    expect(g.hud.slack).toBeCloseTo(8, 1)
    expect(g.hud.level).toBeCloseTo(4 / 12, 2)
    for (let i = 0; i < 300; i++) g.model.update(DT)
    expect(g.hud.slack).toBeCloseTo(8, 1)
    g.run(20)
    expect(g.hud.slack).toBe(0)
  })
  it('shows no number when nobody said how long, and no old one later', () => {
    const g = game()
    g.run(1)
    expect(g.hud.slack).toBeNull()
    g.rise(1, 10)
    g.run(1)
    g.clear(null)
    g.run(1)
    expect(g.hud.slack).toBeNull()
    g.rise(2, 14)
    g.run(1)
    g.clear(12)
    g.run(1)
    g.rise(3, 18)
    g.run(1)
    expect(g.hud.slack).toBeNull()
    g.clear(null)
    g.run(1)
    expect(g.hud.slack).toBeNull()
  })
  it('warns of a special tide before it comes, and says so while it lasts', () => {
    const g = game()
    g.rules.special = 'rush'
    g.run(DT)
    expect(g.hud.specialMore).toContain('next')
    expect([g.hud.news, g.hud.newsAge < 0.1]).toEqual(['Spring tide', true])
    g.run(5)
    expect(g.hud.newsAge).toBeGreaterThan(4)
    g.rise(5, 12)
    g.run(DT)
    expect(g.hud.specialMore).not.toContain('next')
    expect(g.hud.special).toBe('Spring tide')
    expect([said(g.hud), news(g.hud)]).toEqual(['Tide 5 | Spring tide | Fewer, and fast', ''])
    g.clear()
    g.rules.special = null
    g.run(DT)
    expect(g.hud.special + g.hud.specialMore).toBe('')
  })
  it('announces a tide that comes in and one that was held, once each, and nothing at the start of a run', () => {
    const g = game(),
      heard: string[] = []
    let last = ''
    const run = (seconds: number) => {
      for (let i = 0; i < Math.round(seconds / DT); i++) {
        g.run(DT)
        const now = said(g.hud)
        if (now !== last && now) heard.push(now)
        last = now
      }
    }
    run(9)
    expect(heard).toEqual([])
    g.rise(1, 10)
    run(DT)
    expect(heard).toEqual(['Tide 1 | 10 are coming in'])
    run(40)
    g.rules.left = 1
    run(5)
    g.clear(12)
    run(CALL.after - 0.1)
    expect(heard).toHaveLength(1)
    run(11)
    g.rise(2, 1, false)
    run(20)
    g.rules.special = 'fog'
    g.clear(20)
    run(20)
    g.rise(3, 9)
    run(20)
    g.rules.special = null
    g.clear(null)
    run(12)
    expect(heard).toEqual([
      'Tide 1 | 10 are coming in',
      'Tide 1 | held | Slack water for 12 seconds',
      'Tide 2 | 1 is coming in',
      'Tide 2 | held | Fog | It comes with the next tide',
      'Tide 3 | Fog | You see less far',
      'Tide 3 | held',
    ])
  })
  it('lets a headline wait until the tide is announced, and shows the card after one that was held', () => {
    const g = game(),
      find = () => g.bus.emit('pickup:take', { id: 1, pickup: 'fullcrate', at: at() })
    g.rise(1, 10)
    g.run(20)
    expect(g.hud.cardAge).toBeGreaterThan(CARD_LIFE)
    for (const when of [0.3, CALL.after + 1]) {
      g.clear()
      for (let t = 0; t < CALL.after + CALL.life - 0.1; t += DT) {
        if (Math.abs(t - when) < DT / 2) find()
        g.run(DT)
        expect([news(g.hud), g.hud.cardAge > CARD_LIFE]).toEqual(['', true])
      }
      g.run(0.2)
      expect([said(g.hud), news(g.hud)]).toEqual(['', 'Full Crate'])
      expect(g.hud.cardAge).toBeLessThan(0.3)
      g.run(9)
      g.rise(g.rules.tide + 1, 10)
      g.run(9)
    }
    for (const [read, again] of [
      [0.4, 'Full Crate'],
      [2, ''],
    ] as const) {
      find()
      g.run(read)
      g.rise(g.rules.tide + 1, 10)
      g.run(DT)
      expect([said(g.hud) !== '', news(g.hud)]).toEqual([true, ''])
      g.run(CALL.life + 0.1)
      expect(news(g.hud)).toBe(again)
      g.run(5)
      g.clear()
      g.run(12)
    }
  })
  it('takes the card away when the next tide comes before it was read', () => {
    const g = game()
    g.rise(12, 10)
    g.run(20)
    g.bus.emit('tide:clear', { tide: 12, slack: 7, learned: 'rest' })
    g.clear(null)
    g.run(6.9)
    expect(g.hud.cardAge).toBeLessThan(CARD_LIFE)
    g.rise(13, 10)
    g.run(DT)
    expect([said(g.hud), g.hud.cardAge > CARD_LIFE]).toEqual(['Tide 13 | 10 are coming in', true])
  })
  it('loses no headline that has to wait, and says them one after the other', () => {
    const g = game(),
      heard: string[] = [],
      run = (seconds: number) => {
        for (let i = 0; i < Math.round(seconds / DT); i++) {
          g.run(DT)
          const now = news(g.hud)
          if (now && now !== heard.at(-1)) heard.push(now)
        }
      }
    const take = (pickup: 'fullcrate' | 'boards') => g.bus.emit('pickup:take', { id: 1, pickup, at: at() })
    g.rise(1, 10)
    run(20)
    take('fullcrate')
    run(0.2)
    g.clear(20)
    run(CALL.after + 0.5)
    expect(said(g.hud)).not.toBe('')
    g.bus.emit('crate', { stage: 'move', at: at(9) })
    run(0.5)
    take('boards')
    run(CALL.life)
    expect(news(g.hud)).toBe('Full Crate')
    g.bus.emit('perk', { perk: 'sealegs', owned: true })
    run(4 * NEWS_LIFE + 0.5)
    expect(heard).toEqual(['Full Crate', 'The crane rolls on', 'Fresh Boards', 'Sea Legs'])
    expect(news(g.hud)).toBe('')
  })
  it('takes nothing of an announcement into the next run', () => {
    for (const wait of [0.2, CALL.after + 0.5]) {
      const g = game()
      g.rise(1, 10)
      g.run(20)
      g.clear()
      g.run(wait)
      g.bus.emit('pickup:take', { id: 1, pickup: 'boards', at: at() })
      Object.assign(g.rules, { tide: 0, phase: 'slack', left: 0 })
      g.bus.emit('run:start', { seed: 2 })
      for (let i = 0; i < 300; i++) {
        g.run(DT)
        expect(said(g.hud) + news(g.hud)).toBe('')
      }
      expect(g.hud.cardAge).toBeGreaterThan(CARD_LIFE)
    }
  })
  it('lets the water fall with what is left, without the event too', () => {
    for (const say of [true, false]) {
      const g = game()
      g.rise(3, 20, say)
      g.run(DT)
      expect(g.hud.level).toBe(1)
      g.rules.left = 5
      g.run(DT)
      expect(g.hud.level).toBe(0.25)
    }
  })
  it('punches one line per tide with its times and its dead', () => {
    const g = game()
    g.run(12)
    g.rise(1, 10)
    g.run(60)
    g.rules.kills = 10
    g.clear()
    g.run(12)
    g.rise(2, 14)
    g.run(100)
    g.rules.kills = 13
    g.run(DT)
    const rows = g.model.rows.map(r => ({ ...r, in: Math.round(r.in), out: r.out === null ? null : Math.round(r.out) }))
    expect(rows).toEqual([
      { tide: 1, in: 12, out: 72, kills: 10 },
      { tide: 2, in: 84, out: null, kills: 3 },
    ])
  })
})

describe('shots and bullet time', () => {
  const shot = { kind: 'last', seconds: 2.4, k: 0 }
  it('lets everything that is due wait for the end of a shot, and stand for its whole time then', () => {
    const g = game()
    g.rise(1, 10)
    g.run(20)
    g.clear(20)
    g.bus.emit('scrip', { amount: 50, total: 550, reason: 'kill' })
    g.run(0.3)
    g.fx.shot = shot
    g.bus.emit('pickup:take', { id: 1, pickup: 'boards', at: at() })
    for (let i = 0; i < 180; i++) {
      g.run(DT)
      expect([g.hud.away, said(g.hud), news(g.hud), g.hud.cardAge > CARD_LIFE]).toEqual([true, '', '', true])
    }
    expect(gains(g.model)).toEqual([50])
    g.fx.shot = null
    g.run(CALL.after - 0.2)
    expect(said(g.hud)).toContain('Tide 1 | held')
    g.run(CALL.life - 0.2)
    expect(said(g.hud)).not.toBe('')
    g.run(0.3)
    expect([said(g.hud), news(g.hud), g.hud.cardAge < 0.5]).toEqual(['', 'Fresh Boards', true])
    const left = NEWS_LIFE - g.hud.newsAge
    g.fx.shot = shot
    g.run(9)
    g.fx.shot = null
    g.run(left - 0.1)
    expect(news(g.hud)).toBe('Fresh Boards')
    g.run(0.2)
    expect(news(g.hud)).toBe('')
  })
  it('knows bullet time by two thresholds, so that nothing flickers between them', () => {
    const g = game(),
      at = (k: number) => {
        g.fx.timeScale = k
        g.run(DT)
        return g.hud.slow
      }
    expect([1, 0.7, 0.59, 0.7, 0.8, 0.86, 0.7, 0.3].map(at)).toEqual([
      false,
      false,
      true,
      true,
      true,
      false,
      false,
      true,
    ])
    g.fx.shot = shot
    expect(at(0.3)).toBe(false)
    g.fx.shot = null
    expect(at(0.3)).toBe(true)
    g.bus.emit('run:over', { tide: 1, kills: 1, headshots: 1, scrip: 1, seconds: 1 })
    expect(at(0.3)).toBe(false)
    g.fx.shot = shot
    g.run(DT)
    expect(g.hud.away).toBe(false)
  })
})

describe('any order', () => {
  it('shows what is true after 200 scrambled runs', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const g = game(),
        dice = createDice(seed),
        rnd = () => dice.random(),
        n = (m: number) => Math.floor(rnd() * m)
      const acts = [
        () => g.rise(1 + n(20), n(50), rnd() < 0.7),
        () => g.clear(rnd() < 0.7 ? n(20) : null),
        () => g.hit(rnd() < 0.5 ? 'head' : 'torso', rnd() < 0.5),
        () => g.die(rnd() < 0.5 ? 'gun' : 'pickup'),
        () => g.bus.emit('tide:start', { tide: n(9), total: n(90) }),
        () => g.bus.emit('tide:clear', { tide: n(9), slack: n(12) }),
        () => g.bus.emit('player:hurt', { damage: n(90), health: 1, from: at(n(9), 0, n(9)) }),
        () => {
          g.rules.scrip = n(9000)
        },
        () => g.bus.emit('scrip', { amount: n(200), total: n(9000), reason: rnd() < 0.3 ? 'spend' : 'hit' }),
        () => {
          g.player.health = n(200)
          g.player.maxHealth = rnd() < 0.5 ? 100 : 200
        },
        () => {
          g.weapons.slots[1] = rnd() < 0.7 ? { id: 'pump', mag: n(7), reserve: n(40) } : null
          g.weapons.active = n(2)
        },
        () => {
          g.weapons.reloading = rnd() * 1.1
        },
        () => {
          g.rules.special = rnd() < 0.5 ? null : 'fog'
        },
        () => {
          g.rules.prompt =
            rnd() < 0.5 ? null : { id: 'p', kind: 'door', label: 'Door', cost: n(3000), can: rnd() < 0.5, hold: n(2) }
        },
        () => g.bus.emit('perk', { perk: 'sealegs', owned: rnd() < 0.5 }),
        () => g.bus.emit('pickup:take', { id: 1, pickup: 'boards', at: at() }),
        () => g.bus.emit('run:over', { tide: 1, kills: 1, headshots: 1, scrip: 1, seconds: 1 }),
        () => g.bus.emit('combo', { count: 1 + n(9), at: at(), seconds: 1.5 + rnd() }),
        () => g.bus.emit('combo', { count: 1 + n(9), at: at(), over: true }),
        () => {
          g.rules.left = n(40)
        },
        () => {
          g.rules.kills += n(5)
        },
        () => {
          if (rnd() < 0.3) g.bus.emit('run:start', { seed: 1 })
        },
        () => {
          if (rnd() < 0.3) g.model.clear()
        },
      ]
      for (let i = 0; i < 120; i++) {
        acts[n(acts.length)]()
        if (rnd() < 0.5) g.run(DT * n(40))
      }
      g.run(DT)
      const { hud, rules, player, weapons } = g,
        slot = weapons.slots[weapons.active],
        prompt = player.health > 0 ? rules.prompt : null
      expect([hud.health, hud.scrip, hud.tide, hud.left, hud.prompt]).toEqual([
        player.health,
        rules.scrip,
        rules.tide,
        rules.left,
        prompt,
      ])
      expect([hud.mag, hud.reserve, hud.weapon]).toEqual(
        slot ? [slot.mag, slot.reserve, slot.id === 'pump' ? 'Pump' : 'Sidearm'] : [0, 0, null],
      )
      expect(hud.rising).toBe(rules.phase === 'rising')
      if (hud.rising) expect(hud.slack).toBeNull()
      expect(hud.special === '').toBe(!rules.special)
      expect(hud.short).toBe(Math.max(0, (prompt?.cost ?? 0) - rules.scrip))
      for (const v of [hud.level, hud.reload, hud.progress]) {
        expect(v).toBeGreaterThanOrEqual(0)
        expect(v).toBeLessThanOrEqual(1)
      }
      const { combo } = g.model
      expect(combo.count === 0 || combo.count >= COMBO.from).toBe(true)
      expect(combo.left).toBeGreaterThanOrEqual(0)
      expect(combo.left).toBeLessThanOrEqual(1)
      g.run(5)
      expect(combo.count).toBe(0)
      expect(g.model.rows.slice(0, -1).every(r => r.out !== null && r.out >= r.in)).toBe(true)
      expect(g.model.rows.at(-1)?.out === null).toBe(hud.rising)
    }
  })
  it('starts a new shift with an empty card and nothing left on the screen', () => {
    for (const again of ['reset', 'event', 'both'] as const) {
      const g = game()
      g.rise(1, 10)
      g.run(30)
      g.rules.kills = 10
      g.clear()
      g.run(5)
      g.rise(2, 14)
      g.hit()
      g.die()
      g.bus.emit('player:hurt', { damage: 34, health: 66, from: at(5, 0, 0) })
      g.bus.emit('scrip', { amount: 60, total: 560, reason: 'kill' })
      g.bus.emit('pickup:take', { id: 1, pickup: 'boards', at: at() })
      g.run(DT)
      g.bus.emit('run:over', { tide: 2, kills: 11, headshots: 0, scrip: 900, seconds: 47 })
      g.run(DT)
      expect(g.hud.over).toBe(true)
      expect(g.model.result().seconds).toBe(47)
      Object.assign(g.rules, { tide: 0, phase: 'slack', left: 0, kills: 0, scrip: 500 })
      g.ctx.now = 0
      if (again !== 'event') g.model.clear()
      if (again !== 'reset') g.bus.emit('run:start', { seed: 2 })
      g.run(DT)
      expect(g.hud.over).toBe(false)
      expect(g.model.rows).toHaveLength(0)
      expect(arcs(g.model)).toHaveLength(0)
      expect(gains(g.model)).toEqual([])
      expect(g.hud.markAge).toBeGreaterThan(9)
      expect(g.hud.newsAge).toBeGreaterThan(9)
      expect(g.hud.cardAge).toBeGreaterThan(9)
      expect(g.hud.slack).toBeNull()
      expect(g.hud.level).toBe(0)
      expect(g.model.result()).toMatchObject({ tide: 0, kills: 0, scrip: 500 })
      expect(g.model.result().seconds).toBeLessThan(0.1)
      g.run(3)
      g.rise(1, 10)
      g.run(DT)
      expect(g.model.rows).toHaveLength(1)
      expect(g.model.rows[0].in).toBeCloseTo(3, 0)
      expect(g.hud.level).toBe(1)
    }
  })
  it('asks for a new drawing of the card when the kills of the open tide change, and only then', () => {
    const g = game()
    g.rise(1, 10)
    g.run(1)
    const before = g.model.version
    g.rules.kills = 1
    g.run(DT)
    expect(g.model.rows[0].kills).toBe(1)
    expect(g.model.version).toBe(before + 1)
    g.run(1)
    expect(g.model.version).toBe(before + 1)
  })
  it('says no when use was pressed for nothing, for a moment', () => {
    const g = game()
    g.run(1)
    expect(g.hud.noAge).toBeGreaterThan(NO_LIFE)
    g.bus.emit('buy:refused', { reason: 'scrip', at: at() })
    g.run(DT)
    expect(g.hud.noAge).toBeLessThan(NO_LIFE)
    g.run(1)
    expect(g.hud.noAge).toBeGreaterThan(NO_LIFE)
    for (const reason of ['owned', 'scrip', 'busy'] as const) {
      g.bus.emit('buy:refused', { reason, at: at() })
      g.run(DT)
      expect([reason, g.hud.noAge < NO_LIFE, g.hud.noScrip]).toEqual([reason, true, reason === 'scrip'])
    }
    g.bus.emit('buy:refused', { reason: 'scrip', at: at() })
    g.bus.emit('run:start', { seed: 2 })
    expect(g.hud.noAge).toBeGreaterThan(NO_LIFE)
  })
  it('tells what the drowned have learned for as long as slack water lasts, and once with the tide that was held', () => {
    const g = game(),
      told = new Set<string>()
    for (const [n, learned] of (['planks', 'sides', 'low', 'rest'] as const).entries()) {
      g.rise(10 + n, 5)
      g.run(DT)
      expect(g.hud.special + g.hud.specialMore).toBe('')
      g.rules.phase = 'slack'
      g.rules.left = 0
      g.bus.emit('tide:clear', { tide: 10 + n, slack: 12, learned })
      g.run(CALL.after + 0.1)
      expect(g.hud.special).not.toBe('')
      expect(said(g.hud)).toBe(`Tide ${10 + n} | held | ${g.hud.special} | ${g.hud.specialMore}`)
      told.add(g.hud.specialMore)
      g.run(8)
      expect(g.hud.special).toBe(g.hud.callHead)
      expect([said(g.hud), news(g.hud)]).toEqual(['', ''])
    }
    expect(told.size).toBe(4)
    g.bus.emit('run:start', { seed: 2 })
    g.run(DT)
    expect(g.hud.special + g.hud.specialMore + g.hud.news).toBe('')
  })
  it('names a gun with how often it was overhauled, and says so when it is done', () => {
    const g = game()
    g.weapons.slots = [
      { id: 'pump', mag: 6, reserve: 9, level: 2 },
      { id: 'harpoon', mag: 1, reserve: 4 },
    ]
    g.run(DT)
    expect([g.hud.weapon, g.hud.other]).toEqual(['Pump +2', 'Harpoon'])
    g.weapons.active = 1
    g.run(DT)
    expect([g.hud.weapon, g.hud.other]).toEqual(['Harpoon', 'Pump +2'])
    g.bus.emit('buy', { kind: 'weapon', id: 'harpoon', cost: 500, at: at() })
    expect(g.hud.news).toBe('')
    g.bus.emit('buy', { kind: 'weapon', id: 'pump', cost: 12000, at: at(), level: 3 })
    expect([g.hud.news, g.hud.newsMore]).toEqual(['Pump +3', 'Overhauled. It hits harder'])
  })
  it('tells where the crane has gone, and nothing about its other stages', () => {
    const g = game()
    for (const stage of ['lift', 'roll', 'offer', 'taken', 'sunk'] as const) g.bus.emit('crate', { stage, at: at(9) })
    expect(g.hud.news).toBe('')
    g.bus.emit('crate', { stage: 'move', at: at(9) })
    expect([g.hud.news, g.hud.newsMore]).toEqual(['The crane rolls on', 'Now at the slipway'])
    g.bus.emit('crate', { stage: 'move', at: at(0) })
    expect(g.hud.newsMore).toBe('')
  })
  it('offers nothing to somebody who lies on the floor, and everything again afterwards', () => {
    const g = game()
    g.rules.prompt = { kind: 'door', id: 'net', label: 'Net gate', cost: 0, can: true, hold: 0 }
    g.run(DT)
    expect(g.hud.prompt).not.toBeNull()
    expect(g.hud.down).toBe(false)
    g.ctx.player.health = 0
    g.run(DT)
    expect(g.hud.down).toBe(true)
    expect(g.hud.prompt).toBeNull()
    expect(g.hud.broke || g.hud.refused).toBe(false)
    g.ctx.player.health = 100
    g.run(DT)
    expect(g.hud.down).toBe(false)
    expect(g.hud.prompt).not.toBeNull()
  })
  it('knows at the end where it was, what was not spent and whether a plank was nailed', () => {
    const g = game(),
      end = {
        tide: 3,
        kills: 20,
        headshots: 9,
        scrip: 900,
        seconds: 47,
        streak: 7,
        combo: 5,
        left: 2,
        before: { tide: 5, scrip: 1 },
        blow: { by: 'crawl', near: 1, behind: false },
      } as const
    g.rise(1, 10)
    g.bus.emit('scrip', { amount: 10, total: 510, reason: 'board' })
    g.rules.scrip = 1450
    g.ctx.player.position.x = 9
    g.bus.emit('run:over', end)
    g.rules.scrip = 0
    g.run(DT)
    expect(g.model.result()).toEqual({ ...end, zone: 'slipway', spare: 1450, planks: 1, past: null })
    g.bus.emit('run:start', { seed: 2 })
    g.bus.emit('run:over', { tide: 1, kills: 0, headshots: 0, scrip: 0, seconds: 5 })
    expect(g.model.result()).toMatchObject({
      planks: 0,
      blow: null,
      before: null,
      streak: 0,
      combo: 0,
      left: 0,
      spare: 0,
    })
  })
  it('has a result even when nobody announced it', () => {
    const g = game()
    g.rise(1, 10)
    g.run(20)
    g.rules.kills = 4
    expect(g.model.result()).toMatchObject({ tide: 1, kills: 4, scrip: 500 })
    expect(g.model.result().seconds).toBeCloseTo(20, 0)
  })
})

describe('the end of a run', () => {
  it('keeps the last scored shift across weapon practice', () => {
    const g = fake(),
      kept: Past[] = [],
      first: Past = { tide: 2, seconds: 61, scrip: 700, kills: 12, headshots: 3, combo: 0, streak: 12 },
      model = createModel(g.ctx, first, p => kept.push(p))
    const end = (tide: number) =>
      g.bus.emit('run:over', { tide, kills: tide * 10, headshots: 4, scrip: 900, seconds: 100, streak: 7 })
    g.ctx.practice = true
    end(8)
    expect(model.result().past).toBeNull()
    expect(kept).toEqual([])
    model.clear()
    g.ctx.practice = false
    end(3)
    expect(model.result().past).toEqual(first)
    model.clear()
    end(5)
    expect(model.result().past).toEqual({
      tide: 3,
      seconds: 100,
      scrip: 900,
      kills: 30,
      headshots: 4,
      combo: 0,
      streak: 7,
    })
    expect(kept.map(p => p.tide)).toEqual([3, 5])
  })
})
