import { describe, expect, it } from 'vitest'
import type { Events } from '../../src/contract.ts'
import { ARC_LIFE, CALL, CARD_LIFE, COMBO, GAIN_LIFE, MARK_LIFE, NEWS_LIFE, NO_LIFE, TOGETHER, bearing, coneRadius, createModel } from '../../src/ui/model.ts'
import { clock, lastTime, length, money, tell, type Past, type Tale } from '../../src/ui/words.ts'
import { at, fake } from './fake.ts'

const DT = 1 / 60
function game() {
  const g = fake(), model = createModel(g.ctx)
  return {
    ...g, model, hud: model.hud,
    run(seconds: number) { for (let i = 0; i < Math.round(seconds / DT); i++) { g.ctx.now += DT; model.update(DT) } },
    rise(tide: number, total: number, say = true) { Object.assign(g.rules, { tide, phase: 'rising', left: total }); if (say) g.bus.emit('tide:start', { tide, total }) },
    clear(slack: number | null = 12) { Object.assign(g.rules, { phase: 'slack', left: 0 }); if (slack !== null) g.bus.emit('tide:clear', { tide: g.rules.tide, slack }) },
    hit(part: 'head' | 'torso' = 'torso', lethal = false) { g.bus.emit('zombie:hit', { id: 1, part, damage: 40, point: at(), dir: at(), weapon: 'sidearm', lethal }) },
    die(by: 'gun' | 'pickup' = 'gun') { g.bus.emit('zombie:die', { id: 1, part: 'torso', point: at(), dir: at(), weapon: 'sidearm', by, gibbed: false }) },
  }
}
const gains = (m: ReturnType<typeof createModel>) => m.gains.filter(g => g.age < GAIN_LIFE).map(g => g.amount).sort((a, b) => a - b)
/** The announcement that stands now, and the headline that does. */
const said = (h: ReturnType<typeof createModel>['hud']) => h.callAge < h.callLife ? [h.call, h.callTail, h.callHead, h.callMore].filter(Boolean).join(' | ') : ''
const news = (h: ReturnType<typeof createModel>['hud']) => h.newsAge < NEWS_LIFE ? h.news : ''
const arcs = (m: ReturnType<typeof createModel>) => m.arcs.filter(a => a.age < ARC_LIFE)

describe('what cuts', () => {
  it('counts nothing for a blade, and the tank for the saw, which is empty only when it is', () => {
    const g = game(); g.run(DT); expect([g.hud.bare, g.hud.fuel]).toEqual([false, false])
    g.weapons.slots[0] = { id: 'machete', mag: 0, reserve: 0 }; g.run(DT); expect([g.hud.bare, g.hud.fuel, g.hud.weapon]).toEqual([true, false, 'Machete'])
    g.weapons.slots[0] = { id: 'saw', mag: 0.2, reserve: 0 }; g.run(DT); expect([g.hud.bare, g.hud.fuel, g.hud.mag, g.hud.magSize]).toEqual([false, true, 1, 100]); g.weapons.slots[0].mag = 0; g.run(DT); expect(g.hud.mag).toBe(0)
  })
})
describe('aim', () => {
  it('clears the centre for the cleaver alone, including after upgrades and rapid swaps', () => {
    const g = game()
    g.weapons.slots[1] = { id: 'cleaver', level: 2, mag: 0, reserve: 0 }
    g.rules.prompt = { id: 'w1', kind: 'board', label: 'Nail up a plank', cost: 0, can: true, hold: 1 }
    g.die(); g.run(DT)
    expect(g.hud.hideAim).toBe(false)
    expect(g.hud.markAge).toBeLessThan(MARK_LIFE.kill)
    g.weapons.active = 1; g.run(DT)
    expect(g.hud.hideAim).toBe(true)
    expect(g.hud.prompt).toBe(g.rules.prompt)
    g.weapons.active = 0; g.run(DT)
    expect(g.hud.hideAim).toBe(false)
    expect(g.hud.markAge).toBeGreaterThan(MARK_LIFE.kill)
    for (const id of ['machete', 'saw']) {
      g.weapons.slots[0] = { id, mag: 0, reserve: 0 }; g.run(DT)
      expect(g.hud.hideAim).toBe(false)
    }
  })
  it('never shows a cleaver hit or kill at the centre, even when swapping before the next frame', () => {
    const g = game(), hit = { id: 1, part: 'head', point: at(), dir: at(), weapon: 'cleaver' } as const
    g.weapons.slots[1] = { id: 'cleaver', mag: 0, reserve: 0 }; g.weapons.active = 1; g.run(DT)
    g.bus.emit('zombie:hit', { ...hit, damage: 205, lethal: true })
    g.bus.emit('zombie:die', { ...hit, by: 'melee', gibbed: true })
    g.weapons.active = 0; g.run(DT)
    expect(g.hud.markAge).toBeGreaterThan(MARK_LIFE.kill)
    g.hit(); expect(g.hud.mark).toBe('hit'); expect(g.hud.markAge).toBe(0)
  })
  it('draws the true cone', () => {
    // Half of a 90 degree view is 45 degrees and half of the height: a cone of 45 degrees touches the edge.
    expect(coneRadius(Math.PI / 4, 90, 900)).toBeCloseTo(450, 6)
    expect(coneRadius(0, 75, 900)).toBe(0)
    // tan(0.05) / tan(37.5°) * 450 = 0.050042 / 0.767327 * 450
    expect(coneRadius(0.05, 75, 900)).toBeCloseTo(29.347, 2)
    // Aiming narrows the view, so the same cone is wider in the picture.
    expect(coneRadius(0.05, 50, 900)).toBeGreaterThan(coneRadius(0.05, 75, 900))
  })
  it('knows where a hit came from, whichever way the player looks', () => {
    // Yaw 0 looks along -Z, and a positive yaw turns left.
    expect(bearing(0, -5, 0, 0, 0)).toBeCloseTo(0)
    expect(bearing(5, 0, 0, 0, 0)).toBeCloseTo(Math.PI / 2)
    expect(bearing(-5, 0, 0, 0, 0)).toBeCloseTo(-Math.PI / 2)
    expect(Math.abs(bearing(0, 5, 0, 0, 0))).toBeCloseTo(Math.PI)
    expect(bearing(-5, 0, 0, 0, Math.PI / 2)).toBeCloseTo(0)
    expect(bearing(0, -5, 0, 0, Math.PI / 2)).toBeCloseTo(Math.PI / 2)
    expect(bearing(13, 7, 10, 7, 0)).toBeCloseTo(Math.PI / 2)
  })
  it('keeps the arc on the attacker while the player turns', () => {
    const g = game()
    g.bus.emit('player:hurt', { damage: 34, health: 66, from: at(5, 0, 0) }); g.run(DT)
    expect(arcs(g.model)[0].bearing).toBeCloseTo(Math.PI / 2)
    g.player.yaw = -Math.PI / 2; g.run(DT)
    expect(arcs(g.model)[0].bearing).toBeCloseTo(0)
  })
  it('shows one arc per attacker, and copies the place', () => {
    const g = game(), from = at(3, 0, 0)
    g.bus.emit('player:hurt', { damage: 34, health: 66, from }); from.set(0, 0, -9)
    g.bus.emit('player:hurt', { damage: 34, health: 32, from: at(3.2, 0, 0.1) }); g.bus.emit('player:hurt', { damage: 34, health: 10, from: at(-3, 0, 0) }); g.run(DT)
    expect(arcs(g.model).map(a => Math.sign(a.bearing)).sort()).toEqual([-1, 1])
    for (let i = 0; i < 9; i++) g.bus.emit('player:hurt', { damage: 5, health: 5, from: at(i * 4, 0, 9) })
    expect(arcs(g.model)).toHaveLength(4)
    g.run(ARC_LIFE + 0.1); expect(arcs(g.model)).toHaveLength(0)
  })
  it('shows a kill as a kill, in whatever order hit and death are told', () => {
    for (const order of [['hit', 'die'], ['die', 'hit']] as const) {
      const g = game(); for (const what of order) if (what === 'hit') g.hit('head', true); else g.die()
      expect(g.hud.mark).toBe('kill'); expect(g.hud.markAge).toBe(0)
    }
  })
  it('shows the next hit after a kill, and nothing for the ones a find put down', () => {
    const g = game(); g.die(); g.run(0.1); g.hit(); expect(g.hud.mark).toBe('hit')
    g.run(0.5); expect(g.hud.markAge).toBeGreaterThan(MARK_LIFE.kill); g.die('pickup'); expect(g.hud.markAge).toBeGreaterThan(MARK_LIFE.kill)
  })
})

describe('scrip', () => {
  it('adds up what comes in one moment, and keeps spending apart', () => {
    const g = game(), pay = (amount: number, reason: Events['scrip']['reason']) => g.bus.emit('scrip', { amount, total: 0, reason })
    for (let i = 0; i < 8; i++) pay(10, 'hit'); pay(50, 'kill'); expect(gains(g.model)).toEqual([130])
    pay(750, 'spend'); expect(gains(g.model)).toEqual([-750, 130])
    g.run(TOGETHER); pay(10, 'board'); expect(gains(g.model)).toEqual([-750, 10, 130])
    g.run(GAIN_LIFE); expect(gains(g.model)).toEqual([])
  })
  it('never writes two gains on top of each other, however fast the gun is', () => {
    const g = game()
    for (let i = 0; i < 40; i++) {
      g.bus.emit('scrip', { amount: 10, total: 0, reason: 'hit' }); if (i % 7 === 0) g.bus.emit('scrip', { amount: -100, total: 0, reason: 'spend' })
      g.run(0.07); const ages = g.model.gains.filter(x => x.amount > 0 && x.age < GAIN_LIFE).map(x => x.age).sort((a, b) => a - b)
      for (let k = 1; k < ages.length; k++) expect(ages[k] - ages[k - 1]).toBeGreaterThanOrEqual(TOGETHER - 0.001)
    }
  })
  it('spends as a minus whichever sign rules gives it', () => {
    const g = game(); g.bus.emit('scrip', { amount: -900, total: 0, reason: 'spend' }); expect(gains(g.model)).toEqual([-900])
  })
  it('tells how much is missing, and when it is not possible for another reason', () => {
    const g = game(); g.rules.prompt = { id: 'd', kind: 'door', label: 'Freezer door', cost: 750, can: false, hold: 0 }; g.run(DT)
    expect([g.hud.broke, g.hud.short, g.hud.refused]).toEqual([true, 250, false])
    // Enough scrip and still no: that is not about the price, and must not look like it is possible.
    g.rules.scrip = 750; g.run(DT); expect([g.hud.broke, g.hud.short, g.hud.refused]).toEqual([false, 0, true])
    g.rules.prompt = { ...g.rules.prompt, can: true }; g.run(DT); expect([g.hud.broke, g.hud.refused]).toEqual([false, false])
    g.rules.prompt = null; g.run(DT); expect([g.hud.prompt, g.hud.broke, g.hud.refused, g.hud.progress]).toEqual([null, false, false, 0])
  })
})

describe('tides', () => {
  it('counts slack water down, and stands still in the pause', () => {
    const g = game(); g.rise(1, 10); g.run(5); g.clear(12); g.run(4)
    expect(g.hud.rising).toBe(false); expect(g.hud.slack).toBeCloseTo(8, 1); expect(g.hud.level).toBeCloseTo(4 / 12, 2)
    for (let i = 0; i < 300; i++) g.model.update(DT)
    expect(g.hud.slack).toBeCloseTo(8, 1)
    g.run(20); expect(g.hud.slack).toBe(0)
  })
  it('shows no number when nobody said how long, and no old one later', () => {
    const g = game(); g.run(1); expect(g.hud.slack).toBeNull()
    g.rise(1, 10); g.run(1); g.clear(null); g.run(1); expect(g.hud.slack).toBeNull()
    g.rise(2, 14); g.run(1); g.clear(12); g.run(1); g.rise(3, 18); g.run(1); expect(g.hud.slack).toBeNull()
    g.clear(null); g.run(1); expect(g.hud.slack).toBeNull()
  })
  it('warns of a special tide before it comes, and says so while it lasts', () => {
    const g = game(); g.rules.special = 'rush'; g.run(DT); expect(g.hud.specialMore).toContain('next'); expect([g.hud.news, g.hud.newsAge < 0.1]).toEqual(['Spring tide', true])
    g.run(5); expect(g.hud.newsAge).toBeGreaterThan(4)
    g.rise(5, 12); g.run(DT); expect(g.hud.specialMore).not.toContain('next'); expect(g.hud.special).toBe('Spring tide'); expect([said(g.hud), news(g.hud)]).toEqual(['Tide 5 | Spring tide | Fewer, and fast', ''])
    g.clear(); g.rules.special = null; g.run(DT); expect(g.hud.special + g.hud.specialMore).toBe('')
  })
  it('announces a tide that comes in and one that was held, once each, and nothing at the start of a run', () => {
    const g = game(), heard: string[] = []; let last = ''
    const run = (seconds: number) => { for (let i = 0; i < Math.round(seconds / DT); i++) { g.run(DT); const now = said(g.hud); if (now !== last && now) heard.push(now); last = now } }
    run(9); expect(heard).toEqual([])
    g.rise(1, 10); run(DT); expect(heard).toEqual(['Tide 1 | 10 are coming in']); run(40); g.rules.left = 1; run(5); g.clear(12); run(CALL.after - 0.1); expect(heard).toHaveLength(1); run(11)
    g.rise(2, 1, false); run(20); g.rules.special = 'fog'; g.clear(20); run(20); g.rise(3, 9); run(20); g.rules.special = null; g.clear(null); run(12)
    expect(heard).toEqual(['Tide 1 | 10 are coming in', 'Tide 1 | held | Slack water for 12 seconds', 'Tide 2 | 1 is coming in', 'Tide 2 | held | Fog | It comes with the next tide', 'Tide 3 | Fog | You see less far', 'Tide 3 | held'])
  })
  it('lets a headline wait until the tide is announced, and shows the card after one that was held', () => {
    const g = game(), find = () => g.bus.emit('pickup:take', { id: 1, pickup: 'fullcrate', at: at() }); g.rise(1, 10); g.run(20); expect(g.hud.cardAge).toBeGreaterThan(CARD_LIFE)
    // Taken in the pause before it, and while it stands: never two in one place.
    for (const when of [0.3, CALL.after + 1]) {
      g.clear(); for (let t = 0; t < CALL.after + CALL.life - 0.1; t += DT) { if (Math.abs(t - when) < DT / 2) find(); g.run(DT); expect([news(g.hud), g.hud.cardAge > CARD_LIFE]).toEqual(['', true]) }
      g.run(0.2); expect([said(g.hud), news(g.hud)]).toEqual(['', 'Full Crate']); expect(g.hud.cardAge).toBeLessThan(0.3); g.run(9); g.rise(g.rules.tide + 1, 10); g.run(9)
    }
    // One that has just come is said again, one that was read is not.
    for (const [read, again] of [[0.4, 'Full Crate'], [2, '']] as const) { find(); g.run(read); g.rise(g.rules.tide + 1, 10); g.run(DT); expect([said(g.hud) !== '', news(g.hud)]).toEqual([true, '']); g.run(CALL.life + 0.1); expect(news(g.hud)).toBe(again); g.run(5); g.clear(); g.run(12) }
  })
  it('takes the card away when the next tide comes before it was read', () => {
    const g = game(); g.rise(12, 10); g.run(20); g.bus.emit('tide:clear', { tide: 12, slack: 7, learned: 'rest' }); g.clear(null); g.run(6.9); expect(g.hud.cardAge).toBeLessThan(CARD_LIFE)
    g.rise(13, 10); g.run(DT); expect([said(g.hud), g.hud.cardAge > CARD_LIFE]).toEqual(['Tide 13 | 10 are coming in', true])
  })
  it('loses no headline that has to wait, and says them one after the other', () => {
    const g = game(), heard: string[] = [], run = (seconds: number) => { for (let i = 0; i < Math.round(seconds / DT); i++) { g.run(DT); const now = news(g.hud); if (now && now !== heard.at(-1)) heard.push(now) } }
    const take = (pickup: 'fullcrate' | 'boards') => g.bus.emit('pickup:take', { id: 1, pickup, at: at() })
    g.rise(1, 10); run(20); take('fullcrate'); run(0.2); g.clear(20); run(CALL.after + 0.5); expect(said(g.hud)).not.toBe('')
    g.bus.emit('crate', { stage: 'move', at: at(9) }); run(0.5); take('boards'); run(CALL.life); expect(news(g.hud)).toBe('Full Crate')
    // One that comes while others wait takes its turn.
    g.bus.emit('perk', { perk: 'sealegs', owned: true }); run(4 * NEWS_LIFE + 0.5); expect(heard).toEqual(['Full Crate', 'The crane rolls on', 'Fresh Boards', 'Sea Legs']); expect(news(g.hud)).toBe('')
  })
  it('takes nothing of an announcement into the next run', () => {
    for (const wait of [0.2, CALL.after + 0.5]) {
      const g = game(); g.rise(1, 10); g.run(20); g.clear(); g.run(wait); g.bus.emit('pickup:take', { id: 1, pickup: 'boards', at: at() })
      Object.assign(g.rules, { tide: 0, phase: 'slack', left: 0 }); g.bus.emit('run:start', { seed: 2 }); for (let i = 0; i < 300; i++) { g.run(DT); expect(said(g.hud) + news(g.hud)).toBe('') }
      expect(g.hud.cardAge).toBeGreaterThan(CARD_LIFE)
    }
  })
  it('lets the water fall with what is left, without the event too', () => {
    for (const say of [true, false]) { const g = game(); g.rise(3, 20, say); g.run(DT); expect(g.hud.level).toBe(1); g.rules.left = 5; g.run(DT); expect(g.hud.level).toBe(0.25) }
  })
  it('punches one line per tide with its times and its dead', () => {
    const g = game(); g.run(12); g.rise(1, 10); g.run(60); g.rules.kills = 10; g.clear(); g.run(12); g.rise(2, 14); g.run(100); g.rules.kills = 13; g.run(DT)
    const rows = g.model.rows.map(r => ({ ...r, in: Math.round(r.in), out: r.out === null ? null : Math.round(r.out) }))
    expect(rows).toEqual([{ tide: 1, in: 12, out: 72, kills: 10 }, { tide: 2, in: 84, out: null, kills: 3 }])
  })
})

describe('shots and bullet time', () => {
  const shot = { kind: 'last', seconds: 2.4, k: 0 }
  it('lets everything that is due wait for the end of a shot, and stand for its whole time then', () => {
    const g = game(); g.rise(1, 10); g.run(20); g.clear(20); g.bus.emit('scrip', { amount: 50, total: 550, reason: 'kill' }); g.run(0.3)
    g.fx.shot = shot; g.bus.emit('pickup:take', { id: 1, pickup: 'boards', at: at() })
    for (let i = 0; i < 180; i++) { g.run(DT); expect([g.hud.away, said(g.hud), news(g.hud), g.hud.cardAge > CARD_LIFE]).toEqual([true, '', '', true]) }
    expect(gains(g.model)).toEqual([50])
    g.fx.shot = null; g.run(CALL.after - 0.2); expect(said(g.hud)).toContain('Tide 1 | held'); g.run(CALL.life - 0.2); expect(said(g.hud)).not.toBe('')
    g.run(0.3); expect([said(g.hud), news(g.hud), g.hud.cardAge < 0.5]).toEqual(['', 'Fresh Boards', true])
    // One that begins while something stands does not use it up.
    const left = NEWS_LIFE - g.hud.newsAge; g.fx.shot = shot; g.run(9); g.fx.shot = null; g.run(left - 0.1); expect(news(g.hud)).toBe('Fresh Boards'); g.run(0.2); expect(news(g.hud)).toBe('')
  })
  it('knows bullet time by two thresholds, so that nothing flickers between them', () => {
    const g = game(), at = (k: number) => { g.fx.timeScale = k; g.run(DT); return g.hud.slow }
    expect([1, 0.7, 0.59, 0.7, 0.8, 0.86, 0.7, 0.3].map(at)).toEqual([false, false, true, true, true, false, false, true])
    g.fx.shot = shot; expect(at(0.3)).toBe(false); g.fx.shot = null; expect(at(0.3)).toBe(true)
    // After the end of a run time stays slow, and that is no bullet time.
    g.bus.emit('run:over', { tide: 1, kills: 1, headshots: 1, scrip: 1, seconds: 1 }); expect(at(0.3)).toBe(false); g.fx.shot = shot; g.run(DT); expect(g.hud.away).toBe(false)
  })
})

describe('a combo', () => {
  const combo = () => {
    const g = game()
    return { ...g, row: g.model.combo, kill: (count: number, seconds = 3) => g.bus.emit('combo', { count, at: at(), seconds }), end: (count: number) => g.bus.emit('combo', { count, at: at(), over: true }), pay: (amount: number) => g.bus.emit('scrip', { amount, total: 0, reason: 'combo' }) }
  }
  it('shows itself from three on, with what is left of the time', () => {
    const g = combo(); g.kill(1); g.run(0.2); g.kill(2); g.run(0.2); expect(g.row.count).toBe(0); g.end(2); g.run(DT); expect(g.row.count).toBe(0)
    g.kill(3); g.run(0.75); expect(g.row.count).toBe(3); expect(g.row.left).toBeCloseTo(0.75, 2); g.kill(4, 2.6); g.run(DT); expect(g.row.count).toBe(4); expect(g.row.left).toBeGreaterThan(0.98); g.run(1.3); expect(g.row.left).toBeCloseTo(0.5, 1)
    // It goes by the time of the game, so it stands still in the pause and runs slowly in bullet time.
    const { left } = g.row; for (let i = 0; i < 300; i++) g.model.update(DT); expect(g.row.left).toBe(left); expect(g.row.over).toBe(false)
  })
  it('stands for a moment with what it paid, whichever of the two is told first', () => {
    for (const first of ['end', 'pay'] as const) {
      const g = combo(); for (let n = 1; n <= 7; n++) { g.kill(n); g.run(0.3) }
      if (first === 'end') { g.end(7); g.pay(50) } else { g.pay(50); g.end(7) }
      g.run(DT); expect([g.row.count, g.row.over, g.row.paid]).toEqual([7, true, 50]); expect(gains(g.model)).toEqual([50]); g.run(COMBO.life - 0.1); expect(g.row.count).toBe(7); g.run(0.2); expect(g.row.count).toBe(0)
      // The next one does not have it any more.
      g.kill(3); g.run(DT); expect([g.row.count, g.row.over, g.row.paid]).toEqual([3, false, 0]); g.end(3); g.run(DT); expect([g.row.over, g.row.paid]).toEqual([true, 0])
    }
  })
  it('gives its place to the next one only when that is worth showing', () => {
    const g = combo(); g.kill(5); g.run(0.2); g.end(5); g.pay(30); g.run(0.2); g.kill(1); g.kill(2); g.run(DT); expect([g.row.count, g.row.over, g.row.paid]).toEqual([5, true, 30]); g.kill(3); g.run(DT); expect([g.row.count, g.row.over, g.row.paid]).toEqual([3, false, 0])
  })
  it('ends by itself when nobody says so, waits behind a shot, and is not there in the next run', () => {
    const g = combo(); g.kill(4, 2); g.run(2 + COMBO.late - 0.05); expect([g.row.left, g.row.over]).toEqual([0, false]); g.run(0.1); expect(g.row.over).toBe(true); g.run(COMBO.life); expect(g.row.count).toBe(0)
    g.kill(6); g.end(6); g.fx.shot = { kind: 'last', seconds: 2.4, k: 0 }; g.run(4); expect(g.row.count).toBe(6); g.fx.shot = null; g.run(COMBO.life + 0.05); expect(g.row.count).toBe(0)
    g.kill(9); g.run(DT); g.bus.emit('run:start', { seed: 2 }); g.run(DT); expect(g.row.count).toBe(0)
  })
  it('stands in the result', () => { const g = combo(); g.bus.emit('run:over', { tide: 3, kills: 40, headshots: 9, scrip: 900, seconds: 47, combo: 14 }); expect(g.model.result().combo).toBe(14) })
})

/** Everything that can happen to the HUD, from a small generator with a fixed seed. */
function chaos(seed: number) {
  let s = seed >>> 0; const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  return rnd
}
describe('any order', () => {
  it('shows what is true after 200 scrambled runs', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const g = game(), rnd = chaos(seed), n = (m: number) => Math.floor(rnd() * m)
      const acts = [
        () => g.rise(1 + n(20), n(50), rnd() < 0.7), () => g.clear(rnd() < 0.7 ? n(20) : null), () => g.hit(rnd() < 0.5 ? 'head' : 'torso', rnd() < 0.5), () => g.die(rnd() < 0.5 ? 'gun' : 'pickup'),
        () => g.bus.emit('tide:start', { tide: n(9), total: n(90) }), () => g.bus.emit('tide:clear', { tide: n(9), slack: n(12) }), () => g.bus.emit('player:hurt', { damage: n(90), health: 1, from: at(n(9), 0, n(9)) }),
        () => { g.rules.scrip = n(9000) }, () => g.bus.emit('scrip', { amount: n(200), total: n(9000), reason: rnd() < 0.3 ? 'spend' : 'hit' }), () => { g.player.health = n(200); g.player.maxHealth = rnd() < 0.5 ? 100 : 200 },
        () => { g.weapons.slots[1] = rnd() < 0.7 ? { id: 'pump', mag: n(7), reserve: n(40) } : null; g.weapons.active = n(2) }, () => { g.weapons.reloading = rnd() * 1.1 }, () => { g.rules.special = rnd() < 0.5 ? null : 'fog' },
        () => { g.rules.prompt = rnd() < 0.5 ? null : { id: 'p', kind: 'door', label: 'Door', cost: n(3000), can: rnd() < 0.5, hold: n(2) } }, () => g.bus.emit('perk', { perk: 'sealegs', owned: rnd() < 0.5 }), () => g.bus.emit('pickup:take', { id: 1, pickup: 'boards', at: at() }),
        () => g.bus.emit('run:over', { tide: 1, kills: 1, headshots: 1, scrip: 1, seconds: 1 }), () => g.bus.emit('combo', { count: 1 + n(9), at: at(), seconds: 1.5 + rnd() }), () => g.bus.emit('combo', { count: 1 + n(9), at: at(), over: true }), () => { g.rules.left = n(40) }, () => { g.rules.kills += n(5) }, () => { if (rnd() < 0.3) g.bus.emit('run:start', { seed: 1 }) }, () => { if (rnd() < 0.3) g.model.clear() },
      ]
      for (let i = 0; i < 120; i++) { acts[n(acts.length)](); if (rnd() < 0.5) g.run(DT * n(40)) }
      g.run(DT)
      const { hud, rules, player, weapons } = g, slot = weapons.slots[weapons.active], prompt = player.health > 0 ? rules.prompt : null
      expect([hud.health, hud.scrip, hud.tide, hud.left, hud.prompt]).toEqual([player.health, rules.scrip, rules.tide, rules.left, prompt])
      expect([hud.mag, hud.reserve, hud.weapon]).toEqual(slot ? [slot.mag, slot.reserve, slot.id === 'pump' ? 'Pump' : 'Sidearm'] : [0, 0, null])
      expect(hud.rising).toBe(rules.phase === 'rising'); if (hud.rising) expect(hud.slack).toBeNull()
      expect(hud.special === '').toBe(!rules.special)
      expect(hud.short).toBe(Math.max(0, (prompt?.cost ?? 0) - rules.scrip))
      for (const v of [hud.level, hud.reload, hud.progress]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1) }
      const { combo } = g.model; expect(combo.count === 0 || combo.count >= COMBO.from).toBe(true); expect(combo.left).toBeGreaterThanOrEqual(0); expect(combo.left).toBeLessThanOrEqual(1); g.run(5); expect(combo.count).toBe(0)
      expect(g.model.rows.slice(0, -1).every(r => r.out !== null && r.out >= r.in)).toBe(true)
      expect(g.model.rows.at(-1)?.out === null).toBe(hud.rising)
    }
  })
  it('starts a new shift with an empty card and nothing left on the screen', () => {
    for (const again of ['reset', 'event', 'both'] as const) {
      const g = game(); g.rise(1, 10); g.run(30); g.rules.kills = 10; g.clear(); g.run(5); g.rise(2, 14); g.hit(); g.die()
      g.bus.emit('player:hurt', { damage: 34, health: 66, from: at(5, 0, 0) }); g.bus.emit('scrip', { amount: 60, total: 560, reason: 'kill' }); g.bus.emit('pickup:take', { id: 1, pickup: 'boards', at: at() }); g.run(DT)
      g.bus.emit('run:over', { tide: 2, kills: 11, headshots: 0, scrip: 900, seconds: 47 }); g.run(DT); expect(g.hud.over).toBe(true); expect(g.model.result().seconds).toBe(47)
      Object.assign(g.rules, { tide: 0, phase: 'slack', left: 0, kills: 0, scrip: 500 }); g.ctx.now = 0
      if (again !== 'event') g.model.clear(); if (again !== 'reset') g.bus.emit('run:start', { seed: 2 })
      g.run(DT)
      expect(g.hud.over).toBe(false); expect(g.model.rows).toHaveLength(0); expect(arcs(g.model)).toHaveLength(0); expect(gains(g.model)).toEqual([])
      expect(g.hud.markAge).toBeGreaterThan(9); expect(g.hud.newsAge).toBeGreaterThan(9); expect(g.hud.cardAge).toBeGreaterThan(9); expect(g.hud.slack).toBeNull(); expect(g.hud.level).toBe(0)
      expect(g.model.result()).toMatchObject({ tide: 0, kills: 0, scrip: 500 }); expect(g.model.result().seconds).toBeLessThan(0.1)
      g.run(3); g.rise(1, 10); g.run(DT); expect(g.model.rows).toHaveLength(1); expect(g.model.rows[0].in).toBeCloseTo(3, 0); expect(g.hud.level).toBe(1)
    }
  })
  it('asks for a new drawing of the card when the kills of the open tide change, and only then', () => {
    const g = game(); g.rise(1, 10); g.run(1); const before = g.model.version
    g.rules.kills = 1; g.run(DT); expect(g.model.rows[0].kills).toBe(1); expect(g.model.version).toBe(before + 1)
    g.run(1); expect(g.model.version).toBe(before + 1)
  })
  it('says no when use was pressed for nothing, for a moment', () => {
    const g = game(); g.run(1); expect(g.hud.noAge).toBeGreaterThan(NO_LIFE); g.bus.emit('buy:refused', { reason: 'scrip', at: at() }); g.run(DT); expect(g.hud.noAge).toBeLessThan(NO_LIFE); g.run(1); expect(g.hud.noAge).toBeGreaterThan(NO_LIFE)
    for (const reason of ['owned', 'scrip', 'busy'] as const) { g.bus.emit('buy:refused', { reason, at: at() }); g.run(DT); expect([reason, g.hud.noAge < NO_LIFE, g.hud.noScrip]).toEqual([reason, true, reason === 'scrip']) }
    g.bus.emit('buy:refused', { reason: 'scrip', at: at() }); g.bus.emit('run:start', { seed: 2 }); expect(g.hud.noAge).toBeGreaterThan(NO_LIFE)
  })
  it('tells what the drowned have learned for as long as slack water lasts, and once with the tide that was held', () => {
    const g = game(), told = new Set<string>()
    for (const [n, learned] of (['planks', 'sides', 'low', 'rest'] as const).entries()) {
      g.rise(10 + n, 5); g.run(DT); expect(g.hud.special + g.hud.specialMore).toBe('')
      g.rules.phase = 'slack'; g.rules.left = 0; g.bus.emit('tide:clear', { tide: 10 + n, slack: 12, learned }); g.run(CALL.after + 0.1)
      expect(g.hud.special).not.toBe(''); expect(said(g.hud)).toBe(`Tide ${10 + n} | held | ${g.hud.special} | ${g.hud.specialMore}`); told.add(g.hud.specialMore)
      g.run(8); expect(g.hud.special).toBe(g.hud.callHead); expect([said(g.hud), news(g.hud)]).toEqual(['', ''])
    }
    expect(told.size).toBe(4); g.bus.emit('run:start', { seed: 2 }); g.run(DT); expect(g.hud.special + g.hud.specialMore + g.hud.news).toBe('')
  })
  it('names a gun with how often it was overhauled, and says so when it is done', () => {
    const g = game(); g.weapons.slots = [{ id: 'pump', mag: 6, reserve: 9, level: 2 }, { id: 'harpoon', mag: 1, reserve: 4 }]; g.run(DT); expect([g.hud.weapon, g.hud.other]).toEqual(['Pump +2', 'Harpoon'])
    g.weapons.active = 1; g.run(DT); expect([g.hud.weapon, g.hud.other]).toEqual(['Harpoon', 'Pump +2'])
    g.bus.emit('buy', { kind: 'weapon', id: 'harpoon', cost: 500, at: at() }); expect(g.hud.news).toBe('')
    g.bus.emit('buy', { kind: 'weapon', id: 'pump', cost: 12000, at: at(), level: 3 }); expect([g.hud.news, g.hud.newsMore]).toEqual(['Pump +3', 'Overhauled. It hits harder'])
  })
  it('tells where the crane has gone, and nothing about its other stages', () => {
    const g = game(); for (const stage of ['lift', 'roll', 'offer', 'taken', 'sunk'] as const) g.bus.emit('crate', { stage, at: at(9) }); expect(g.hud.news).toBe('')
    g.bus.emit('crate', { stage: 'move', at: at(9) }); expect([g.hud.news, g.hud.newsMore]).toEqual(['The crane rolls on', 'Now at the slipway'])
    g.bus.emit('crate', { stage: 'move', at: at(0) }); expect(g.hud.newsMore).toBe('')
  })
  it('offers nothing to somebody who lies on the floor, and everything again afterwards', () => {
    const g = game(); g.rules.prompt = { kind: 'door', id: 'net', label: 'Net gate', cost: 0, can: true, hold: 0 }
    g.run(DT); expect(g.hud.prompt).not.toBeNull(); expect(g.hud.down).toBe(false)
    g.ctx.player.health = 0; g.run(DT); expect(g.hud.down).toBe(true); expect(g.hud.prompt).toBeNull(); expect(g.hud.broke || g.hud.refused).toBe(false)
    g.ctx.player.health = 100; g.run(DT); expect(g.hud.down).toBe(false); expect(g.hud.prompt).not.toBeNull()
  })
  it('knows at the end where it was, what was not spent and whether a plank was nailed', () => {
    const g = game(), end = { tide: 3, kills: 20, headshots: 9, scrip: 900, seconds: 47, streak: 7, combo: 5, left: 2, before: { tide: 5, scrip: 1 }, blow: { by: 'crawl', near: 1, behind: false } } as const
    g.rise(1, 10); g.bus.emit('scrip', { amount: 10, total: 510, reason: 'board' }); g.rules.scrip = 1450; g.ctx.player.position.x = 9
    g.bus.emit('run:over', end); g.rules.scrip = 0; g.run(DT); expect(g.model.result()).toEqual({ ...end, zone: 'slipway', spare: 1450, planks: 1, past: null })
    g.bus.emit('run:start', { seed: 2 }); g.bus.emit('run:over', { tide: 1, kills: 0, headshots: 0, scrip: 0, seconds: 5 }); expect(g.model.result()).toMatchObject({ planks: 0, blow: null, before: null, streak: 0, combo: 0, left: 0, spare: 0 })
  })
  it('has a result even when nobody announced it', () => {
    const g = game(); g.rise(1, 10); g.run(20); g.rules.kills = 4
    expect(g.model.result()).toMatchObject({ tide: 1, kills: 4, scrip: 500 }); expect(g.model.result().seconds).toBeCloseTo(20, 0)
  })
})

describe('the end of a run', () => {
  const base: Tale = { tide: 5, kills: 30, headshots: 15, left: 12, before: { tide: 7, scrip: 0 }, blow: { by: 'run', near: 1, behind: false }, zone: 'cold', spare: 90, planks: 3 }, say = (t: Partial<Tale>) => tell({ ...base, ...t })
  it('says how far it went, and how close it was', () => {
    expect(say({}).said).toBe('You held four tides. Tide 5 took you.'); expect(say({ tide: 2, left: 1 }).said).toBe('You held one tide. Tide 2 took you with only one left.')
    expect(say({ tide: 1 }).said).toBe('The first tide took you.'); expect(say({ tide: 1, left: 5 }).said).toBe('The first tide took you with only five left.'); expect(say({ tide: 0, left: 0 }).said).toBe('The first tide took you.')
  })
  it('says what it was, and where', () => {
    expect(say({}).how).toBe('A runner got you in the cold store.'); expect(say({ blow: { by: 'walk', near: 7, behind: true }, zone: 'slipway' }).how).toBe('A slow one got you from behind on the slipway, with six more around you.')
    expect(say({ blow: { by: 'crawl', near: 2, behind: true }, zone: null }).how).toBe('A crawler got you from behind.'); expect(say({ blow: { by: 'blast', near: 4, behind: true } }).how).toBe('Your own shot went up too close in the cold store.')
    expect(say({ blow: null }).how).toBe(''); expect(say({ zone: 'attic' }).how).toBe('A runner got you.')
  })
  it('says how far the best was', () => {
    const best = (tide: number, before: number | null) => say({ tide, before: before === null ? null : { tide: before, scrip: 0 } }).mark
    expect([best(1, 0), best(4, 0), best(4, null)]).toEqual(['', 'Tide 4 is the one to beat now.', 'Tide 4 is the one to beat now.']); expect(best(6, 4)).toBe('Your longest shift yet. Until now it was tide 4.')
    expect(best(4, 4)).toBe('As far as your best. One more tide beats it.'); expect(best(4, 5)).toBe('Your best is tide 5. Two more tides beat it.'); expect(best(2, 20)).toBe('Your best is tide 20. 19 more tides beat it.')
  })
  it('says when it was further than the last time', () => {
    const past = (tide: number): Past => ({ tide, seconds: 90, scrip: 400, kills: 9, headshots: 2, combo: 0, streak: 3 }), mark = (tide: number, last: number, before = 9) => say({ tide, before: { tide: before, scrip: 0 }, past: past(last) }).mark
    expect(mark(5, 4)).toBe('One tide further than last time. Your best is tide 9. Five more tides beat it.'); expect(mark(9, 2)).toBe('Seven tides further than last time. As far as your best. One more tide beats it.')
    // Less far, or just as far, goes without a word. A new best says enough.
    expect(mark(5, 5)).toBe('Your best is tide 9. Five more tides beat it.'); expect(mark(3, 5)).toBe('Your best is tide 9. Seven more tides beat it.'); expect(mark(10, 4)).toBe('Your longest shift yet. Until now it was tide 9.'); expect(mark(5, 0)).not.toContain('last time')
  })
  it('says what a number was the last time, if this one is more', () => {
    expect([lastTime(41, 30), lastTime(30, 30), lastTime(12, 30), lastTime(30, 0), lastTime(30, undefined), lastTime(2400, 1200), lastTime(130, 65, length)]).toEqual(['was 30', '', '', '', '', 'was 1,200', 'was 1:05'])
    expect(lastTime(65.9, 65.1, length)).toBe('') // both are 1:05
    // What this computer kept may be anything.
    expect(lastTime(30, '12' as unknown as number)).toBe(''); expect(lastTime(30, NaN)).toBe('')
  })
  it('keeps the last scored shift across weapon practice', () => {
    const g = fake(), kept: Past[] = [], first: Past = { tide: 2, seconds: 61, scrip: 700, kills: 12, headshots: 3, combo: 0, streak: 12 }, model = createModel(g.ctx, first, p => kept.push(p))
    const end = (tide: number) => g.bus.emit('run:over', { tide, kills: tide * 10, headshots: 4, scrip: 900, seconds: 100, streak: 7 })
    g.ctx.practice = true
    end(8); expect(model.result().past).toBeNull(); expect(kept).toEqual([]); model.clear()
    g.ctx.practice = false
    end(3); expect(model.result().past).toEqual(first); model.clear()
    end(5); expect(model.result().past).toEqual({ tide: 3, seconds: 100, scrip: 900, kills: 30, headshots: 4, combo: 0, streak: 7 }); expect(kept.map(p => p.tide)).toEqual([3, 5])
  })
  it('gives one thing to do better, or none', () => {
    expect(say({}).next).toBe(''); expect(say({ spare: 2350, planks: 0, headshots: 0 }).next).toContain('2,350 scrip'); expect(say({ planks: 0, headshots: 0 }).next).toContain('no planks'); expect(say({ tide: 1, planks: 0 }).next).toBe('')
    expect(say({ headshots: 3 }).next).toContain('Only three of 30 in the head'); expect(say({ headshots: 0 }).next).toContain('None of 30'); expect(say({ kills: 6, headshots: 0 }).next).toBe('')
  })
})

it('writes numbers the way the cannery does', () => {
  expect([money(0), money(950), money(1240), money(1234567)]).toEqual(['0', '950', '1,240', '1,234,567'])
  expect([clock(0), clock(59), clock(60), clock(7205)]).toEqual(['22:00', '22:00', '22:01', '00:00'])
  expect([length(0), length(65), length(3729)]).toEqual(['0:00', '1:05', '1:02:09'])
})
