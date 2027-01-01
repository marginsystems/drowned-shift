import { describe, expect, it } from 'vitest'
import { createTeacher, type LessonId } from '../../src/ui/teach.ts'
import { at, fake } from './fake.ts'

const DT = 1 / 60
function game(known: LessonId[] = []) {
  const g = fake(),
    learned = new Set<LessonId>(['goal', ...known])
  let kept = 0
  const heads: string[] = [],
    teacher = createTeacher(
      g.ctx,
      learned,
      () => {
        kept++
      },
      (head, more) => heads.push(head + ': ' + more),
    ),
    shown: (LessonId | null)[] = []
  return {
    ...g,
    teacher,
    learned,
    shown,
    heads,
    kept: () => kept,
    run(seconds: number, each?: () => void) {
      for (let i = 0; i < Math.round(seconds / DT); i++) {
        g.ctx.now += DT
        each?.()
        teacher.update(DT)
        if (teacher.current !== shown.at(-1)) shown.push(teacher.current)
      }
    },
    walk() {
      g.player.position.x += 4.2 * DT
      g.player.yaw += 0.02
    },
    die() {
      g.bus.emit('zombie:die', {
        id: 1,
        part: 'head',
        point: at(),
        dir: at(),
        weapon: 'sidearm',
        by: 'gun',
        gibbed: false,
      })
    },
  }
}
const lines = (s: (LessonId | null)[]) => s.filter(x => x !== null)
/** Nobody of tide 3 is left but one, far away, and that one walks. */
const lastOne = (g: ReturnType<typeof game>) => {
  Object.assign(g.rules, { tide: 3, phase: 'rising', left: 1, special: null })
  g.zombies.alive = 1
  g.zombies.list = [{ id: 7, position: at(9, 0, 9), state: 'chase', gait: 'walk' }]
}

describe('first-run help', () => {
  it('begins with walking, and is content once it was done', () => {
    const g = game()
    g.run(2)
    expect(g.teacher.current).toBe('walk')
    expect(g.teacher.line).toContain('{W}')
    g.run(1.5, g.walk)
    expect(g.learned.has('walk')).toBe(true)
    expect(g.kept()).toBe(1)
    g.run(2)
    expect(g.teacher.line).toBe('')
    g.teacher.clear()
    g.run(5)
    expect(g.teacher.line).toBe('')
  })
  it('never takes the look away from the player', () => {
    const g = game()
    g.ctx.input.takeLook = () => {
      throw new Error('taken')
    }
    g.run(3, g.walk)
    expect(g.learned.has('walk')).toBe(true)
  })
  it('speaks of the keys of the device in use', () => {
    const g = game()
    g.run(2)
    const seen = new Set<string>()
    for (const device of ['mouse', 'pad', 'touch'] as const) {
      g.ctx.input.device = device
      g.run(DT)
      seen.add(g.teacher.line)
    }
    expect(seen.size).toBe(3)
  })
  it('does not ask to reload a gun that holds one round and has it', () => {
    const g = game(['walk'])
    g.weapons.slots[0] = { id: 'harpoon', mag: 1, reserve: 16 }
    g.run(3)
    expect(g.shown).not.toContain('reload')
    g.weapons.slots[0].mag = 0
    g.run(2)
    expect(g.teacher.current).toBe('reload')
  })
  it('puts what is urgent first', () => {
    const g = game()
    g.zombies.alive = 3
    g.weapons.slots[0]!.mag = 1
    g.run(2)
    expect(g.teacher.current).toBe('reload')
    g.bus.emit('weapon:reload', { weapon: 'sidearm', seconds: 1, stage: 'start' })
    g.weapons.slots[0]!.mag = 9
    g.run(3)
    expect(g.teacher.current).toBe('shoot')
  })
  it('steps aside after a while and comes back later', () => {
    const g = game()
    g.run(14)
    expect(g.shown.at(-1)).toBeNull()
    expect(g.learned.size).toBe(1)
    g.run(20)
    expect(g.teacher.line).toBe('')
    g.run(25)
    expect(lines(g.shown)).toEqual(['walk', 'walk'])
  })
  it('goes when it is no longer needed, without counting as learned', () => {
    const g = game(['walk'])
    g.weapons.slots[0]!.mag = 1
    g.run(2)
    expect(g.teacher.current).toBe('reload')
    g.weapons.slots[0]!.mag = 9
    g.run(3)
    expect(g.teacher.current).toBeNull()
    expect(g.learned.has('reload')).toBe(false)
  })
  it('can teach every line, one at a time, and then is silent', () => {
    const g = game(),
      order: Record<LessonId, () => void> = {
        cut: () => g.run(9),
        saw: () => g.run(9),
        walk: () => g.run(2, g.walk),
        shoot: () => {
          g.zombies.alive = 0
          g.die()
        },
        reload: () => {
          g.weapons.slots[0]!.mag = 9
          g.bus.emit('weapon:reload', { weapon: 'sidearm', seconds: 1, stage: 'start' })
        },
        aim: () => {
          g.weapons.aiming = 1
          g.run(DT)
          g.weapons.aiming = 0
        },
        run: () =>
          g.run(1, () => {
            g.player.position.x += 6.4 * DT
          }),
        melee: () => {
          g.zombies.list = []
          g.bus.emit('melee', { hit: true })
        },
        spend: () => g.bus.emit('buy', { kind: 'weapon', id: 'pump', cost: 500, at: at() }),
        goal: () => {},
        board: () => {
          g.bus.emit('scrip', { amount: 10, total: 910, reason: 'board' })
          lastOne(g)
        },
        last: () => g.run(7.5),
        swap: () => g.bus.emit('weapon:swap', { from: 'pump', to: 'sidearm' }),
      }
    g.zombies.alive = 2
    g.zombies.list = [{ id: 1, position: at(1, 0, 1), state: 'chase' }]
    g.weapons.slots = [
      { id: 'sidearm', mag: 1, reserve: 9 },
      { id: 'pump', mag: 6, reserve: 9 },
    ]
    Object.assign(g.rules, { tide: 1, phase: 'slack', scrip: 900 })
    g.rules.boards.set('w1', 3)
    g.bus.emit('player:hurt', { damage: 34, health: 66, from: at(1, 0, 1) })
    for (let i = 0; i < 40 && g.learned.size < g.teacher.ids.length; i++) {
      const left = g.teacher.ids.filter(id => !g.learned.has(id))
      if (left.every(id => id === 'cut' || id === 'saw')) {
        g.zombies.alive = 1
        g.weapons.slots[0] = { id: left[0] === 'cut' ? 'machete' : 'saw', mag: left[0] === 'cut' ? 0 : 100, reserve: 0 }
      }
      g.run(2)
      const id = g.teacher.current
      if (id) {
        order[id]()
        expect(g.learned.has(id)).toBe(true)
      }
    }
    expect([...g.learned].sort()).toEqual([...g.teacher.ids].sort())
    expect(new Set(lines(g.shown)).size).toBe(lines(g.shown).length)
    g.run(1)
    g.shown.length = 0
    g.run(30)
    expect(lines(g.shown)).toEqual([])
    g.teacher.forget()
    expect(g.learned.size).toBe(0)
    g.run(2)
    expect(g.heads).toHaveLength(1)
    expect(g.teacher.current).not.toBeNull()
  })
  it('says how a blade is used, and nothing of triggers, sights, rounds or the knife while one is in the hands', () => {
    for (const [id, line, mag] of [
      ['machete', 'cut', 0],
      ['saw', 'saw', 4],
    ] as const) {
      const g = game(['walk', 'spend'])
      g.weapons.slots = [{ id, mag, reserve: 0 }]
      g.zombies.alive = 2
      g.zombies.list = [{ id: 1, position: at(1, 0, 1), state: 'chase' }]
      g.run(2)
      expect(g.teacher.current).toBe(line)
      g.run(9)
      expect(g.learned.has(line)).toBe(true)
      g.zombies.list = []
      g.die()
      g.run(60)
      expect(lines(g.shown)).toEqual([line])
    }
  })
  it('waits behind a prompt, and does not come back with what was done meanwhile', () => {
    const g = game(),
      prompt = { id: 'w', kind: 'weapon' as const, label: 'Sign out the pump', cost: 700, can: true, hold: 0 }
    g.run(2)
    expect(g.teacher.line).toContain('{W}')
    g.rules.prompt = prompt
    g.run(DT)
    expect(g.teacher.line).toBe('')
    g.run(60)
    expect(g.teacher.line).toBe('')
    g.rules.prompt = null
    g.run(DT)
    expect(g.teacher.line).toContain('{W}')
    g.rules.prompt = prompt
    g.run(2, g.walk)
    expect(g.learned.has('walk')).toBe(true)
    g.rules.prompt = null
    g.run(DT)
    expect([g.teacher.line, g.teacher.done]).toEqual(['', false])
    g.run(5)
    expect(g.teacher.line).toBe('')
  })
  it('says what it is all about once, at the start of the first shift', () => {
    const g = game()
    g.learned.clear()
    g.run(0.4)
    expect(g.heads).toEqual([])
    g.run(1)
    expect(g.heads).toEqual(['The night shift: Hold the cannery. Every tide brings more of them'])
    g.run(1)
    expect(g.teacher.current).toBe('walk')
    g.teacher.clear()
    g.run(5)
    expect(g.heads).toHaveLength(1)
  })
  it('says what scrip is for after the first kill, once', () => {
    const g = game(['walk', 'shoot', 'aim'])
    g.run(5)
    expect(g.teacher.line).toBe('')
    g.zombies.list = [{ id: 1, position: at(1, 0, 1), state: 'chase' }]
    g.learned.add('melee')
    g.die()
    g.run(3)
    expect(g.teacher.line).toBe('')
    g.zombies.list = []
    g.run(1)
    expect(g.teacher.current).toBe('spend')
    g.run(8)
    expect([g.teacher.line, g.learned.has('spend')]).toEqual(['', true])
    g.die()
    g.run(60)
    g.teacher.clear()
    g.die()
    g.run(60)
    expect(lines(g.shown)).toEqual(['spend'])
  })
  it('says how to board a window in the first slack water with a plank missing, once', () => {
    const g = game(['walk'])
    g.run(3)
    expect(g.teacher.line).toBe('')
    g.rules.boards.set('w2', 4)
    g.run(3)
    expect(g.teacher.line).toBe('')
    g.rules.tide = 1
    g.rules.phase = 'rising'
    g.run(3)
    expect(g.teacher.line).toBe('')
    g.rules.phase = 'slack'
    g.run(1)
    expect(g.teacher.line).toContain('{E}')
    g.bus.emit('scrip', { amount: 10, total: 510, reason: 'board' })
    g.run(2)
    expect(g.teacher.line).toBe('')
    g.run(60)
    expect(lines(g.shown)).toEqual(['board'])
  })
  it('says once that the last one of a tide can be left alive', () => {
    const known: LessonId[] = ['walk', 'shoot', 'spend'],
      g = game(known)
    lastOne(g)
    g.run(2)
    expect(g.teacher.current).toBe('last')
    expect(g.teacher.line).toContain('while it lives')
    g.run(8)
    expect([g.teacher.line, g.learned.has('last')]).toEqual(['', true])
    g.run(60)
    expect(lines(g.shown)).toEqual(['last'])
    // Shot before anybody could read it: then the next time.
    const h = game(known)
    lastOne(h)
    h.run(2)
    expect(h.teacher.current).toBe('last')
    Object.assign(h.rules, { left: 0, phase: 'slack' })
    h.zombies.alive = 0
    h.zombies.list = []
    h.run(2)
    expect([h.teacher.line, h.learned.has('last')]).toEqual(['', false])
    lastOne(h)
    h.rules.tide = 4
    h.run(3)
    expect(h.teacher.current).toBe('last')
    // Its moment is short, so what can wait makes way, and what is urgent does not.
    const k = game(['walk', 'shoot', 'spend'])
    k.die()
    k.run(3)
    expect(k.teacher.current).toBe('aim')
    lastOne(k)
    k.run(DT * 2)
    expect(k.teacher.current).toBe('last')
    k.weapons.slots[0]!.mag = 1
    k.run(DT * 2)
    expect(k.teacher.current).toBe('reload')
  })
  it('promises that only of one that walks and is waited for', () => {
    const but: [string, (g: ReturnType<typeof game>) => void][] = [
      [
        'tide 2',
        g => {
          g.rules.tide = 2
        },
      ],
      [
        'a special tide',
        g => {
          g.rules.special = 'fog'
        },
      ],
      [
        'slack water',
        g => {
          g.rules.phase = 'slack'
        },
      ],
      [
        'two left',
        g => {
          g.rules.left = 2
          g.zombies.alive = 2
        },
      ],
      [
        'one still to come',
        g => {
          g.zombies.alive = 0
          g.zombies.list = []
        },
      ],
      [
        'one that runs',
        g => {
          g.zombies.list[0]!.gait = 'run'
        },
      ],
      ...['chase', 'window', 'outside', 'stagger'].map((state): [string, (g: ReturnType<typeof game>) => void] => [
        'one that is close: ' + state,
        g => {
          Object.assign(g.zombies.list[0]!, { position: at(1, 0, 1), state })
        },
      ]),
      [
        'a runner beside one that falls',
        g => {
          g.zombies.list = [
            { id: 6, position: at(9, 0, 9), state: 'dying', gait: 'walk' },
            { id: 7, position: at(9, 0, 9), state: 'chase', gait: 'run' },
          ]
        },
      ],
    ]
    for (const [what, change] of but) {
      const g = game(['walk', 'shoot', 'spend', 'melee'])
      lastOne(g)
      change(g)
      g.run(6)
      expect([what, lines(g.shown)]).toEqual([what, []])
    }
  })
  it('finds room for the boards in slack water, whatever else could be said', () => {
    // A kill without aiming, and then slack water: the line about aiming would fill all of it.
    const g = game(['walk', 'shoot', 'spend'])
    g.rules.boards.set('w1', 2)
    Object.assign(g.rules, { tide: 1, phase: 'rising' })
    g.die()
    g.run(3)
    expect(g.teacher.current).toBe('aim')
    g.rules.phase = 'slack'
    g.run(DT * 2)
    expect(g.teacher.current).toBe('board')
    g.run(12)
    expect(g.learned.has('board')).toBe(true)
    expect(g.learned.has('aim')).toBe(false)
    g.rules.phase = 'rising'
    g.run(40)
    expect(lines(g.shown)).toEqual(['aim', 'board', 'aim'])
    // Not over what is urgent.
    const h = game(['walk'])
    h.rules.boards.set('w1', 2)
    h.rules.tide = 1
    h.weapons.slots[0]!.mag = 1
    h.run(3)
    expect(h.teacher.current).toBe('reload')
  })
  it('makes way for what is urgent, and says again only what nobody could read', () => {
    const g = game(['walk', 'aim', 'shoot'])
    g.die()
    g.run(2)
    expect(g.teacher.current).toBe('spend')
    g.weapons.slots[0]!.mag = 1
    g.run(DT * 2)
    expect(g.teacher.current).toBe('reload')
    g.bus.emit('weapon:reload', { weapon: 'sidearm', seconds: 1, stage: 'start' })
    g.weapons.slots[0]!.mag = 9
    g.run(5)
    expect(g.teacher.current).toBe('spend')
    g.zombies.list = [{ id: 1, position: at(1, 0, 1), state: 'chase' }]
    g.run(DT * 2)
    expect(g.teacher.current).toBe('melee')
    expect(g.learned.has('spend')).toBe(true)
  })
  it('starts a new shift without the line of the old one', () => {
    const g = game()
    g.run(3)
    expect(g.teacher.line).not.toBe('')
    g.teacher.clear()
    expect(g.teacher.line).toBe('')
    // The jump back to the start is not a walk, and not a run either.
    g.player.position.x += 30
    g.player.yaw += 3
    g.run(DT)
    expect([...g.learned]).toEqual(['goal'])
  })
  it('never shows a learned line in 200 scrambled shifts', () => {
    for (let seed = 1; seed <= 200; seed++) {
      let s = seed
      const rnd = () => {
          s = (Math.imul(s, 1103515245) + 12345) >>> 0
          return ((s >>> 8) & 0xffff) / 65536
        },
        n = (m: number) => Math.floor(rnd() * m)
      const g = game()
      for (let i = 0; i < 60; i++) {
        ;[
          () => {
            g.zombies.alive = n(4)
          },
          () => {
            g.weapons.slots[0]!.mag = n(10)
          },
          () => g.die(),
          () => g.bus.emit('melee', { hit: false }),
          () => g.bus.emit('buy', { kind: 'door', id: 'd', cost: 750, at: at() }),
          () => {
            g.weapons.aiming = rnd()
          },
          () => {
            g.weapons.slots[1] = rnd() < 0.5 ? null : { id: 'pump', mag: 3, reserve: 3 }
          },
          () => {
            g.rules.phase = rnd() < 0.5 ? 'slack' : 'rising'
            g.rules.tide = n(5)
            g.rules.scrip = n(2000)
          },
          () => g.teacher.clear(),
          () => {
            g.rules.boards.set('w1', n(7))
          },
          () => g.bus.emit('player:hurt', { damage: 9, health: 9, from: at() }),
          () => g.run(1, g.walk),
        ][n(12)]()
        const before = new Set(g.learned),
          was = g.teacher.current
        g.run(rnd() * 3)
        const now = g.teacher.current
        if (now && now !== was) expect(before.has(now)).toBe(false)
        expect(g.teacher.line === '').toBe(now === null)
      }
    }
  })
})
