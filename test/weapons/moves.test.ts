import { afterEach, describe, expect, it } from 'vitest'
import { CUES, MOVES, differ, paced, type Frame, type Now, type Offset, type Own } from '../../src/weapons/moves.ts'
import { pose } from '../../src/weapons/assemble.ts'
import { FAN, TWIN, SEAT } from '../../src/weapons/gullscare.ts'
import { EJECT, LOCK, RELEASE, UNLOCK } from '../../src/weapons/twinload.ts'
import { GUNS, needsRack } from '../../src/weapons/table.ts'
import { pause } from './handled.ts'

afterEach(pause)

function at(id: string, now: Partial<Now>) {
  const parts = new Map<string, Offset>(),
    hidden = new Set<string>(),
    holds = new Map<string, number>(),
    open = new Map<string, number>(),
    off = new Map<string, number[]>()
  let spun = 0
  const frame: Frame = {
    gun: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 },
    part(name, ...by) {
      const p = parts.get(name) ?? [0, 0, 0, 0, 0, 0]
      by.forEach((v, i) => {
        p[i] += v ?? 0
      })
      parts.set(name, p)
    },
    hide(name, on) {
      if (on) hidden.add(name)
      else hidden.delete(name)
    },
    swap(name, other, on) {
      this.hide(name, on)
      this.hide(other, !on)
    },

    hold(hand, grip, k, x = 0, y = 0, z = 0) {
      holds.set(`${hand} ${grip}`, k)
      off.set(`${hand} ${grip}`, [x * k, y * k, z * k])
    },
    open(hand, k) {
      open.set(hand, k)
    },
    spin(angle) {
      spun = angle
    },
  }
  MOVES[id]({ stage: 'none', part: 0, empty: true, since: 9, mag: 0, interval: 0.8, cycle: 0.27, ...now }, frame)
  return { p: (name: string) => parts.get(name) ?? [0, 0, 0, 0, 0, 0], hidden, holds, open, off, spun, gun: frame.gun }
}
const through = (f: (part: number) => void) => {
  for (let i = 0; i <= 100; i++) f(i / 100)
}

describe('moves', () => {
  it('opens the two bores together, lifts only fired cases and locks before the next shot', () => {
    const { swing, half, axis, shellZ, hinge } = TWIN
    const chamber = (m: ReturnType<typeof at>, part: string, side: number) => {
      const [x, y, z, angle] = m.p(part),
        a = m.p('pump')[3]
      expect(angle).toBeCloseTo(a, 7)
      expect(x - 0.03).toBeCloseTo(side * half, 7)
      expect(y - 0.12).toBeCloseTo(axis * Math.cos(a) - (shellZ - hinge[2]) * Math.sin(a), 7)
      expect(z - 0.08).toBeCloseTo(hinge[2] + axis * Math.sin(a) + (shellZ - hinge[2]) * Math.cos(a), 7)
    }
    for (const level of [0, 1, 2])
      through(part => {
        const idle = at('pump', { level, since: part, mag: 1, spent: 1 })
        expect(
          idle
            .p('pump')
            .slice(0, 4)
            .every(v => v === 0),
        ).toBe(true)
        const m = at('pump', { stage: 'open', part, level, mag: 1, spent: 1 })
        chamber(m, 'starboard', 1)
        if (part < 0.58) chamber(m, 'port', -1)
        if (part < UNLOCK) expect(m.p('lever')[4]).toBe(0)
        if (part >= EJECT) expect(m.p('pump')[3]).toBeCloseTo(swing, 7)
        const shut = at('pump', { stage: 'close', part, level, mag: 2 })
        chamber(shut, 'port', -1)
        chamber(shut, 'starboard', 1)
        if (part >= LOCK) expect(shut.p('pump')[3]).toBeCloseTo(0, 7)
      })
  })
  it('inserts the right round first, keeping it seated all the way through the left stroke', () => {
    for (const mag of [0, 1])
      through(part => {
        const m = at('pump', { stage: 'each', part, mag }),
          left = mag === 1
        expect(m.hidden.has('shell')).toBe(part >= SEAT)
        expect(m.hidden.has('starboard')).toBe(!left && part < SEAT)
        expect(m.hidden.has('port')).toBe(!left || part < SEAT)
        if (part < 0.6 || part >= SEAT) return
        const [x, y, z, angle] = m.p('shell')
        expect(angle).toBeCloseTo(TWIN.swing, 7)
        expect(x - 0.03).toBeCloseTo(left ? -TWIN.half : TWIN.half, 7)
        expect((y - 0.12) * Math.cos(angle) + (z - 0.08 - TWIN.hinge[2]) * Math.sin(angle)).toBeCloseTo(TWIN.axis, 7)
      })
  })
  it('casts from the fingertips and brings both rims to rest in their own chambers', () => {
    const point = (part: number, name = 'shell') => at('pump', { stage: 'each', part, pair: true }).p(name)
    const gap = (a: Offset, b: Offset) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    const speed = (t: number) => gap(point(t - 0.001), point(t)) / 0.001
    expect(speed(RELEASE)).toBeGreaterThan(speed(0.29))
    expect(speed(SEAT - 0.001)).toBeLessThan(speed(RELEASE) / 5)

    let previous = Math.hypot(FAN.spread, FAN.trail)
    for (let i = 0; i < SEAT * 200; i++) {
      const t = i / 200,
        m = at('pump', { stage: 'each', part: t, pair: true })
      expect([...m.hidden]).not.toContain('port')
      const right = m.p('shell'),
        left = m.p('port')
      const spacing = gap(left, right)
      expect(spacing).toBeLessThanOrEqual(previous + 1e-8)
      expect(spacing).toBeGreaterThanOrEqual(2 * TWIN.half - 1e-8)
      previous = spacing
      if (t <= RELEASE) {
        expect(right).toEqual(m.p('cast'))
        expect(spacing).toBeCloseTo(Math.hypot(FAN.spread, FAN.trail), 8)
        expect(spacing).toBeGreaterThan(0.032)
        expect(Math.hypot(left[3] - right[3], left[4] - right[4], left[5] - right[5])).toBeGreaterThan(0.18)
      }
      if (t >= 0.6) {
        expect(left[3]).toBeCloseTo(TWIN.swing, 7)
        expect(left[4]).toBeCloseTo(0, 7)
        if (t === 0.6) expect(spacing).toBeCloseTo(Math.hypot(2 * TWIN.half, FAN.trail), 8)
        expect(gap(right, m.p('cast'))).toBeGreaterThan(0.07)
        expect(left[0] - 0.03).toBeCloseTo(-TWIN.half, 7)
        expect(right[3]).toBeCloseTo(TWIN.swing, 7)
      }
    }
    const shut = at('pump', { stage: 'each', part: SEAT, pair: true })
    expect(shut.hidden.has('shell')).toBe(true)
    expect(gap(shut.p('port'), shut.p('starboard'))).toBeCloseTo(2 * TWIN.half, 8)
    for (const name of ['port', 'starboard']) {
      expect(shut.hidden.has(name)).toBe(false)
      expect(gap(shut.p(name), point(SEAT - 0.0001, name === 'port' ? name : 'shell'))).toBeLessThan(1e-5)
    }
  })
  it('holds the lever stroke steady against a wall and loses the rock of the rifle', () => {
    for (const id of ['lever']) {
      const stroke = (tuck: number | undefined, stage = 'none') => {
        const by: number[] = [],
          rock: number[] = []
        for (let i = 0; i <= 160; i++) {
          const m = at(id, { stage, part: stage === 'none' ? 0 : i / 160, since: i / 120, mag: 3, tuck })
          by.push(m.p('lever')[3])
          rock.push(Math.abs(m.gun.rx) + Math.abs(m.gun.rz))
        }
        return {
          by,
          most: Math.max(...by),
          when: by.indexOf(Math.max(...by)),
          moves: by.filter(v => v > 1e-6).length,
          rock: Math.max(...rock),
        }
      }
      const free = stroke(0),
        held = stroke(1),
        half = stroke(0.5)
      expect(stroke(undefined)).toEqual(free)
      expect(held.when).toBe(free.when)
      expect(held.moves).toBe(free.moves)
      expect(free.rock).toBeGreaterThan(0.05)
      expect(held.rock).toBe(0)
      expect(half.rock).toBeCloseTo(free.rock / 2, 6)
      expect(held.by).toEqual(free.by)

      expect(stroke(1, 'close')).toEqual(stroke(0, 'close'))
    }
  })
  it('a round is seen only between the fingers that carry it, and goes in further than they do', () => {
    for (const id of ['lever']) {
      for (const stage of ['none', 'open', 'close'])
        through(part => {
          const m = at(id, { stage, part })
          expect(m.hidden.has('shell')).toBe(true)
          expect(m.hidden.has('pinch')).toBe(true)
          expect(m.hidden.has('left')).toBe(false)
        })
      through(part => {
        const m = at(id, { stage: 'each', part })
        expect(m.hidden.has('left')).toBe(true)
        expect(m.hidden.has('pinch')).toBe(false)
        if (m.hidden.has('shell')) return
        const hand = m.p('pinch'),
          far = Math.hypot(...m.p('shell').map((v, i) => v - hand[i]))
        if (part <= 0.42) expect(far).toBe(0)
        if (part < 0.5) expect(far, `${id} at ${part}`).toBeLessThan(0.02)
      })

      const end = at(id, { stage: 'each', part: 0.6 }),
        late = at(id, { stage: 'each', part: 0.73 })
      expect(late.hidden.has('shell')).toBe(false)
      expect(late.p('shell')).toEqual(end.p('shell'))
    }
  })
  it('the two left hands change places at the far end of the way, out of the picture', () => {
    for (const [id, far] of [['lever', 0.2]] as const) {
      const gate = at(id, { stage: 'each', part: 0.42 }),
        from = (name: string, stage: string, part: number, base: Offset) =>
          Math.hypot(
            ...at(id, { stage, part })
              .p(name)
              .slice(0, 3)
              .map((v, i) => v - base[i]),
          )
      for (const part of [0, 1])
        expect(from('pinch', 'each', part, gate.p('pinch')), `${id} ${part}`).toBeGreaterThan(far)
      for (const [stage, part] of [
        ['open', 1],
        ['each', 0],
        ['each', 1],
        ['close', 0],
      ] as const)
        expect(from('left', stage, part, gate.p('left')), `${id} ${stage} ${part}`).toBeGreaterThan(far)
    }
  })
  it('the last round leaves the gun open, and what makes it ready shuts it', () => {
    const open = {
      sidearm: (m: ReturnType<typeof at>) => m.p('bolt')[2] / 0.034,
      carbine: (m: ReturnType<typeof at>) => m.p('bolt')[2] / 0.062,
      lever: (m: ReturnType<typeof at>) => m.p('lever')[3] / 0.95,
    }
    for (const [id, how] of Object.entries(open)) {
      const one = id === 'lever',
        shut = one ? 'close' : 'rack'
      expect(how(at(id, { since: 2, mag: 3 })), id).toBe(0)
      expect(how(at(id, { since: 2 })), id).toBeCloseTo(1, 6)
      for (const stage of one ? ['open', 'each'] : ['out', 'in'])
        through(part => expect(how(at(id, { stage, part })), `${id} ${stage} ${part}`).toBeCloseTo(1, 6))
      expect(how(at(id, { stage: shut, part: 0.4, mag: 5 })), id).toBeGreaterThan(0.9)
      expect(how(at(id, { stage: shut, part: 0.8, mag: 5 })), id).toBeGreaterThan(0.03)
      expect(how(at(id, { stage: shut, part: 1, mag: 5 })), id).toBe(0)

      if (one)
        for (const stage of ['open', 'each'])
          through(part => expect(how(at(id, { stage, part, empty: false, mag: 2 }))).toBe(0))
      else through(part => expect(how(at(id, { stage: 'end', part, empty: false, mag: 5 }))).toBe(0))
    }
  })
  it('what is told of a movement is told at the moment when it happens', () => {
    const shut = (id: string, m: ReturnType<typeof at>) =>
      id === 'pump' ? m.p('pump')[3] : id === 'lever' ? m.p('lever')[3] : m.p('barrel')[3]
    for (const id in GUNS)
      for (const c of CUES[id]) {
        const m = (part: number) =>
            at(id, { stage: c.stage, part, empty: c.bare ?? false, mag: c.bare ? 0 : 5, level: 1 }),
          name = `${id} ${c.what}`,
          one = m(c.at),
          after = m(c.at + 0.05)
        if (id === 'pump' && c.what === 'knock') {
          expect(one.p('lever')[4]).toBe(0)
          expect(after.p('lever')[4]).toBeGreaterThan(0.1)
          continue
        }
        if (id === 'pump' && c.what === 'drop') {
          const fired = (part: number) => at(id, { stage: c.stage, mag: 0, spent: 3, part })
          for (const side of ['port', 'starboard'])
            expect(fired(c.at + 0.11).p(side)[1] - fired(c.at).p(side)[1]).toBeGreaterThan(0.04)
          continue
        }
        if (c.what === 'drop') {
          expect(Math.hypot(...one.p('mag')), name).toBe(0)
          expect(after.p('mag')[1], name).toBeLessThan(-0.01)
        }
        if (id === 'pump' && c.what === 'spin') {
          expect(one.p('cast')).toEqual(one.p('shell'))
          expect(at('pump', { stage: 'each', part: c.at + 0.12 }).p('shell')).not.toEqual(one.p('shell'))
          continue
        }
        if (c.what === 'spin') {
          expect(one.spun, name).toBe(0)
          expect(after.spun, name).toBeGreaterThan(0.01)
        }
        if (c.what === 'throw') {
          expect(Math.abs(shut(id, m(c.at - 0.05))), name).toBeGreaterThan(0.01)
          expect(shut(id, one), name).toBeCloseTo(0, 9)
          expect(shut(id, after), name).toBeCloseTo(0, 9)
        }

        if (c.what === 'knock') {
          const [grip, by] = [...one.off].find(
            ([hand]) => hand === `left ${id === 'smg' ? 'foot' : id === 'lmg' ? 'shut' : 'slap'}`,
          )!
          expect(one.holds.get(grip), name).toBeGreaterThan(0.95)
          expect(Math.abs(by[id === 'smg' || id === 'lmg' ? 1 : 0]), name).toBeLessThan(1e-9)
          const shove = (k: ReturnType<typeof at>) =>
            Math.hypot(k.gun.x - m(c.at - 0.03).gun.x, k.gun.y - m(c.at - 0.03).gun.y)
          expect(shove(after), name).toBeGreaterThan(0.002)
        }
      }
  })

  const OWN: Own[] = [0, 1, -1].map(v => ({ tip: v, roll: v, x: v, y: -v, pace: v }))
  it.each([
    ['as it was bought', 0],
    ['overhauled', 1],
  ] as const)('nothing jumps in a reload of a gun %s, from empty or not', (_, level) => {
    for (const id in GUNS)
      for (const empty of [true, false])
        for (const own of OWN) {
          const r = GUNS[id].feel.reload,
            full = GUNS[id].stats.mag,
            left = empty ? 0 : full - 2,
            stages: [string, number, number][] =
              r.kind === 'single'
                ? [
                    ['open', r.open, left],
                    ['each', r.each, left],
                    ['each', r.each, left + 1],
                    ['close', r.close, full],
                  ]
                : [
                    ['out', r.out, left],
                    ['in', r.in - r.out, left],
                    ...(needsRack(r, empty) && r.rack ? [['rack', r.rack, full] as [string, number, number]] : []),
                    ['end', r.end - r.in, full],
                  ]
          if (full === 1 && !empty) continue
          let was: ReturnType<typeof at> | null = null,
            clock = 3,
            before = ''
          for (const [stage, long, mag] of [...stages, ['none', 0.1, full] as [string, number, number]])
            for (let t = 0; t <= long; t += 1 / 240) {
              const now = at(id, {
                stage,
                part: stage === 'none' ? 0 : paced(t / long, own),
                own,
                level,
                empty,
                mag,
                since: (clock += 1 / 240),
              })
              if (was)
                for (const name of [
                  'left',
                  'right',
                  'mag',
                  'pump',
                  'lever',
                  'cover',
                  'barrel',
                  'round',
                  'shell',
                  'lid',
                  'next',
                ]) {
                  if (now.hidden.has(name) || was.hidden.has(name)) continue
                  const a = was.p(name),
                    b = now.p(name),
                    where = `${id}${empty ? ' empty' : ''} ${name}: ${before} to ${stage} ${(t / long).toFixed(2)}`

                  expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), where).toBeLessThan(0.03)
                  expect(Math.hypot(a[3] - b[3], a[4] - b[4], a[5] - b[5]), where).toBeLessThan(0.2)
                }

              if (was)
                for (const k of new Set([...was.holds.keys(), ...now.holds.keys()]))
                  expect(
                    Math.abs((was.holds.get(k) ?? 0) - (now.holds.get(k) ?? 0)),
                    `${id}${empty ? ' empty' : ''} ${k}: ${before} to ${stage} ${(t / long).toFixed(2)}`,
                  ).toBeLessThan(0.08)

              if (was)
                for (const [k, v] of now.off) {
                  const o = was.off.get(k) ?? [0, 0, 0]
                  expect(
                    Math.hypot(v[0] - o[0], v[1] - o[1], v[2] - o[2]),
                    `${id}${empty ? ' empty' : ''} off ${k}: ${before} to ${stage} ${(t / long).toFixed(2)}`,
                  ).toBeLessThan(0.02)
                }
              if (was)
                for (const c of ['rx', 'ry', 'rz', 'x', 'y', 'z'] as const)
                  expect(
                    Math.abs(now.gun[c] - was.gun[c]),
                    `${id}${empty ? ' empty' : ''} gun ${c}: ${before} to ${stage} ${(t / long).toFixed(2)}`,
                  ).toBeLessThan(0.1)

              if (was) {
                const d = Math.abs(now.spun - was.spun)
                expect(Math.min(d, Math.abs(d - Math.PI * 2)), `${id} spin: ${before} to ${stage}`).toBeLessThan(0.17)
              }
              was = now
              before = `${stage} ${(t / long).toFixed(2)}`
            }
        }
  })
  for (const id of Object.keys(GUNS))
    it(`takes the ${id} out of the picture for its reload with fewer flashes, and only then, and brings it back to where it was`, () => {
      const mag = GUNS[id].feel.reload.kind === 'mag',
        [first, load, last] = mag ? (['out', 'in', 'end'] as const) : (['open', 'each', 'close'] as const),
        y = (stage: Now['stage'], part: number, calm: boolean) =>
          at(id, { stage, part, calm, mag: stage === last ? 1 : 0 }).gun.y
      for (const [stage, part] of [
        [first, 1],
        [load, 0.5],
        [last, 0.3],
      ] as const)
        expect(y(stage, part, true), stage).toBeLessThan(-0.35)
      expect(y(last, 1, true)).toBeCloseTo(y(last, 1, false), 2)
      expect(y(first, 0, true)).toBeCloseTo(y(first, 0, false), 6)
      expect(y('none', 0, true)).toBeCloseTo(y('none', 0, false), 6)
      for (const stage of [first, load, last])
        through(part => expect(y(stage, part, false), `${stage} ${part}`).toBeGreaterThan(-0.08))
    })
  it('nothing jumps when a jam is racked, or goes with the old magazine, and the bolt comes from half open', () => {
    for (const id of Object.keys(GUNS).filter(k => GUNS[k].feel.jam))
      for (const own of OWN)
        for (const level of [0, 1]) {
          const { reload: r, jam } = GUNS[id].feel
          if (r.kind !== 'mag') throw new Error('no magazine')
          const ways: [string, number, boolean][][] = [
            [
              ['none', 0.1, true],
              ['clear', jam!.clear, true],
              ['back', jam!.back, false],
              ['none', 0.1, false],
            ],
            [
              ['none', 0.1, true],
              ['out', r.out, true],
              ['in', r.in - r.out, false],
            ],
          ]
          for (const way of ways) {
            let was: ReturnType<typeof at> | null = null,
              clock = 3,
              most = 0
            const all = at(id, { mag: 5, empty: false, since: 0 }).p('bolt')[2]
            expect(at(id, { mag: 5, empty: false, jam: true }).p('bolt')[2], id).toBeCloseTo(all / 2, 9)
            for (const [stage, long, jams] of way)
              for (let t = 0; t <= long; t += 1 / 240) {
                const now = at(id, {
                    stage,
                    part: stage === 'none' ? 0 : paced(t / long, own),
                    own,
                    level,
                    empty: false,
                    jam: jams,
                    mag: 5,
                    since: (clock += 1 / 240),
                  }),
                  where = `${id} ${stage} ${(t / long).toFixed(2)}`
                most = Math.max(most, now.p('bolt')[2])
                if (was)
                  for (const name of ['bolt', 'left', 'right', 'mag', 'next'])
                    expect(
                      Math.hypot(
                        ...now
                          .p(name)
                          .slice(0, 3)
                          .map((v, i) => v - was!.p(name)[i]),
                      ),
                      `${where} ${name}`,
                    ).toBeLessThan(0.03)
                if (was)
                  for (const [k, v] of now.holds) {
                    expect(Math.abs(v - (was.holds.get(k) ?? 0)), `${where} ${k}`).toBeLessThan(0.08)
                    const a = now.off.get(k)!,
                      b = was.off.get(k) ?? [0, 0, 0]
                    expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), `${where} off ${k}`).toBeLessThan(0.02)
                  }
                if (was)
                  for (const c of ['rx', 'ry', 'rz', 'x', 'y', 'z'] as const)
                    expect(Math.abs(now.gun[c] - was.gun[c]), `${where} gun ${c}`).toBeLessThan(0.1)
                was = now
              }
            expect(was!.p('bolt')[2], id).toBe(0)
            expect(most, id).toBeCloseTo(way === ways[0] ? all : all / 2, 3)
          }
        }
  })
  it('what makes a reload different leaves the ends of every stage where they are, and never comes twice in a row', () => {
    for (const id in GUNS)
      for (const level of [0, 1])
        for (const empty of [true, false])
          for (const stage of ['out', 'in', 'rack', 'end', 'open', 'each', 'close'])
            for (const part of [0, 1]) {
              const [plain, ...odd] = OWN.map(own =>
                at(id, { stage, part: paced(part, own), own, level, empty, mag: empty ? 0 : 3, since: 5 }),
              )
              for (const m of odd)
                for (const name of [
                  'left',
                  'right',
                  'mag',
                  'pump',
                  'lever',
                  'cover',
                  'barrel',
                  'round',
                  'shell',
                  'next',
                ])
                  m.p(name).forEach((v, i) =>
                    expect(v, `${id} ${stage} ${part} ${name}`).toBeCloseTo(plain.p(name)[i], 9),
                  )
            }
    const a: Own = { ...OWN[0] },
      b: Own = { ...OWN[0] }
    for (let n = 1; n < 400; n++) {
      differ(n, a)
      differ(n + 1, b)
      let far = 0
      for (const k in a) {
        const v = a[k as keyof Own]
        expect(Math.abs(v)).toBeLessThanOrEqual(1)
        far = Math.max(far, Math.abs(v - b[k as keyof Own]))
      }
      expect(far, `${n}`).toBeGreaterThan(0.15)
      expect(differ(n, { ...b })).toEqual(a)
    }

    for (const own of OWN)
      for (let i = 0; i < 100; i++) expect(paced((i + 1) / 100, own)).toBeGreaterThan(paced(i / 100, own))
  })
  it('the Tallyman hand carries out even the empty magazine, long guns fling empties', () => {
    for (const id of ['sidearm', 'carbine', 'smg']) {
      const apart = (empty: boolean, part: number) => {
        const m = at(id, { stage: 'out', part, empty, mag: empty ? 0 : 4 }),
          a = m.p('mag'),
          b = m.p('next')
        return { far: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), m }
      }
      through(part => expect(apart(false, part).far, `${id} ${part}`).toBe(0))
      expect(apart(false, 0.5).m.holds.get('left mag')).toBeGreaterThan(0.99)
      if (id === 'sidearm') {
        through(part => expect(apart(true, part).far).toBe(0))
        expect(apart(true, 0.95).m.hidden.has('mag')).toBe(false)
        expect(apart(true, 1).m.holds.get('left mag')).toBe(1)
        continue
      }
      expect(apart(true, 0.88).far, id).toBeGreaterThan(0.12)
      expect(apart(true, 0.95).m.hidden.has('mag')).toBe(true)
      expect(apart(true, 1).m.holds.get('left mag')).toBe(1)
      expect(at(id, { stage: 'in', part: 0 }).hidden.has('mag')).toBe(false)
    }
  })
  it('only an overhauled gun gets a flourish, and it ends where the reload ends', () => {
    const last = (id: string) => (GUNS[id].feel.reload.kind === 'single' ? 'close' : 'end')
    for (const id in GUNS)
      for (const empty of [true, false]) {
        let differs = 0
        const show = (level: number, part: number) => at(id, { stage: last(id), part, level, empty, mag: 5 })
        through(part => {
          const a = show(0, part),
            b = show(2, part)
          expect(a.spun).toBe(0)
          for (const c of ['rx', 'ry', 'rz', 'x', 'y', 'z'] as const)
            differs = Math.max(differs, Math.abs(a.gun[c] - b.gun[c]))
          for (const [k, v] of b.holds) differs = Math.max(differs, v - (a.holds.get(k) ?? 0))
        })
        expect(differs, id).toBeGreaterThan(0.06)
        const done = show(2, 1)
        for (const name of ['left', 'right', 'mag', 'pump', 'lever', 'cover', 'barrel', 'round', 'shell', 'bolt'])
          if (!done.hidden.has(name))
            expect(Math.hypot(...done.p(name)), `${id} ${name}`).toBeCloseTo(
              name === 'bolt' && id === 'harpoon' ? 0.03 : 0,
              6,
            )
        expect(done.spun, id).toBeCloseTo(id === 'sidearm' ? Math.PI * 2 : 0, 9)
        for (const c of ['rx', 'ry', 'rz', 'x', 'y', 'z'] as const) expect(done.gun[c], `${id} ${c}`).toBeCloseTo(0, 9)

        for (const stage of ['out', 'in', 'open', 'each', ...(id === 'sidearm' ? [] : ['rack'])])
          for (const part of [0.2, 0.7])
            expect(at(id, { stage, part, level: 2, empty }).gun, `${id} ${stage}`).toEqual(
              at(id, { stage, part, empty }).gun,
            )
      }
  })
  it('while the left hand is away for a magazine, the gun never stands still', () => {
    for (const id of ['sidearm', 'carbine', 'smg', 'lmg'])
      for (const [stage, from, to] of [
        ['out', 0.85, 1],
        ['in', 0, 0.3],
      ] as const)
        for (let part = from; part < to - 0.049; part += 0.05) {
          const a = at(id, { stage, part }).gun,
            b = at(id, { stage, part: part + 0.05 }).gun
          expect(
            Math.abs(a.rz - b.rz) + Math.abs(a.rx - b.rx) + Math.abs(a.ry - b.ry),
            `${id} ${stage} ${part.toFixed(2)}`,
          ).toBeGreaterThan(0.002)
        }
  })
  it('the new flare lies straight in the barrel and slides in along it', () => {
    through(part => {
      const [x, y, , turn] = at('flare', { stage: 'in', part }).p('shell')
      expect(turn).toBe(0)
      if (part >= 0.5) {
        expect(x).toBeCloseTo(0, 9)
        expect(y).toBeCloseTo(0, 9)
      }
    })
    expect(at('flare', { stage: 'in', part: 1 }).p('shell')[2]).toBeCloseTo(0, 9)
  })
  it('one hand takes one thing at a time, and lets go of everything in the end', () => {
    for (const id in GUNS)
      for (const empty of [true, false])
        for (const level of [0, 1]) {
          for (const stage of [
            'out',
            'in',
            'rack',
            'end',
            'open',
            'each',
            'close',
            ...(GUNS[id].feel.jam ? ['clear', 'back'] : []),
          ])
            through(part => {
              const m = at(id, { stage, part, level, empty, mag: empty ? 0 : 3 })
              for (const hand of ['left', 'right'])
                expect(
                  [...m.holds].filter(([k]) => k.startsWith(hand)).reduce((s, [, v]) => s + v, 0),
                  `${id} ${hand} ${stage} ${part}`,
                ).toBeLessThanOrEqual(1 + 1e-9)
            })
          const rest = at(id, { stage: 'none', mag: 3 }),
            racked = at(id, { stage: GUNS[id].feel.jam ? 'back' : 'none', part: 1, mag: 3, level, empty }),
            done = at(id, {
              stage: GUNS[id].feel.reload.kind === 'single' ? 'close' : 'end',
              part: 1,
              mag: 3,
              level,
              empty,
            })
          for (const m of [rest, racked, done]) {
            expect(
              [...m.holds.values()].every(v => v === 0),
              id,
            ).toBe(true)
            expect(
              [...m.open.values()].every(v => v === 0),
              id,
            ).toBe(true)
          }
        }
  })
})

describe('in the hand', () => {
  it('a hand never jumps while a reload goes from one stage to the next', () => {
    const at = (id: string, stage: string, part: number, empty: boolean) => {
      const v = [0, 0, 0],
        far = new Map<string, number>()
      MOVES[id](
        { stage, part, empty, since: 9, mag: empty ? 0 : 3, interval: 0.1, cycle: 0 },
        {
          gun: pose(),
          hide() {},
          swap() {},
          open() {},
          spin() {},
          hold(hand, grip, k) {
            if (hand === 'left') far.set(grip, k * 0.3)
          },
          part(name, x = 0, y = 0, z = 0) {
            if (name === 'left') {
              v[0] += x
              v[1] += y
              v[2] += z
            }
          },
        },
      )
      return {
        distanceTo: (o: { v: number[]; far: Map<string, number> }) =>
          Math.hypot(
            ...v.map((a, i) => a - o.v[i]),
            ...[...new Set([...far.keys(), ...o.far.keys()])].map(g => (far.get(g) ?? 0) - (o.far.get(g) ?? 0)),
          ),
        v,
        far,
      }
    }
    for (const [id, gun] of Object.entries(GUNS)) {
      const steps =
        gun.feel.reload.kind === 'single'
          ? [
              ['open', 'each'],
              ['each', 'close'],
            ]
          : gun.feel.reload.rack
            ? [
                ['out', 'in'],
                ['in', 'rack'],
                ['rack', 'end'],
              ]
            : [
                ['out', 'in'],
                ['in', 'end'],
              ]
      for (const [a, b] of steps)
        expect(at(id, a, 1, true).distanceTo(at(id, b, 0, true)), `${id} ${a} to ${b}`).toBeLessThan(0.05)
      if (gun.feel.reload.kind === 'mag') {
        const partial = gun.feel.reload.alwaysRack ? steps : [['in', 'end']]
        for (const [a, b] of partial)
          expect(at(id, a, 1, false).distanceTo(at(id, b, 0, false)), `${id} partial ${a} to ${b}`).toBeLessThan(0.05)
      }
    }
  })
})
