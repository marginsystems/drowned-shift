import { expect, it } from 'vitest'
import { SURFACES } from '../../src/sound/cues.ts'
import { type Note, type Param, v } from './card.ts'
import { room } from './room.ts'

it('mute and volume act on the last gain at once', () => {
  const { desk, wake } = room()
  wake()
  const out = desk.mixer!.out.gain
  desk.setVolume(1, 1, false)
  expect(out.value).toBe(1)
  desk.setVolume(1, 1, true)
  expect(out.value).toBe(0)
  desk.setVolume(0.5, 0, false)
  expect(out.value).toBeGreaterThan(0.2)
  expect(out.value).toBeLessThan(0.5)
  expect(desk.mixer!.bus.music.gain.value).toBe(0)
})

it('only sources are new while it plays, and never too many at once', () => {
  const { ctx, desk, made, sources, wake, run, shot } = room()
  wake()
  run(1)
  const nodes = made.length - sources().length
  for (let i = 0; i < 600; i++) {
    shot()
    for (let k = 0; k < 8; k++)
      ctx.bus.emit('weapon:impact', { point: v(k, 1, -4), normal: v(0, 0, 1), surface: 'metal', weapon: 'pump' })
    run(1 / 60)
    expect(desk.mixer!.voices).toBeLessThanOrEqual(44)
  }
  expect(made.length - sources().length).toBe(nodes)
  expect(desk.mixer!.dropped).toBeGreaterThan(0)
})

it('a wall is there for every sound of a frame, though only a few rays are sent', () => {
  const { ctx, made, spots, wake, run } = room()
  let rays = 0
  ctx.world.ray = () => {
    rays++
    return { point: v(), normal: v(), distance: 2, surface: 'brick' }
  }
  wake()
  run(1)
  rays = 0
  const was = new Set(made.filter(n => n.kind === 'BufferSource'))
  SURFACES.forEach((surface, k) =>
    ctx.bus.emit('weapon:impact', { point: v(k - 4, 1, -6), normal: v(0, 0, 1), surface, weapon: 'carbine' }),
  )
  ctx.bus.emit('zombie:spawn', { id: 9, gait: 'walk', at: v(3, 0, -6) })
  ctx.bus.emit('zombie:swing', { id: 9, at: v(3, 0, -6), hit: false })
  ctx.bus.emit('board:break', { window: 'w', left: 2, at: v(0, 1, -6), dir: v() })
  const strips = spots().filter(s => s.src && !was.has(s.src as unknown as Note))
  expect(rays).toBeLessThanOrEqual(6)
  expect(strips.length).toBeGreaterThan(8)
  for (const s of strips) expect(s.low.frequency.value).toBeLessThan(2000)
})

it('a voice that has to make room is faded where it is, and not moved to another bus while it sounds', () => {
  const { ctx, desk, card, spots, wake, run } = room()
  wake()
  run(1)
  let moved = 0
  for (const s of spots()) {
    const go = () => {
      moved++
      expect(s.until).toBeLessThanOrEqual(card.currentTime)
    }
    ;(s.pan as unknown as Note).disconnect = go
  }
  for (let i = 0; i < 120; i++) {
    for (let k = 0; k < 4; k++) {
      ctx.bus.emit('weapon:impact', {
        point: v(k, 1, -9),
        normal: v(0, 0, 1),
        surface: (['metal', 'wood', 'brick', 'glass'] as const)[k],
        weapon: 'smg',
      })
      ctx.bus.emit('zombie:step', { id: 50 + k, at: v(k, 0, -9), gait: 'walk' })
    }
    ctx.bus.emit('board:break', { window: 'w', left: 3, at: v(0, 1, -4), dir: v() })
    ctx.bus.emit('zombie:hit', {
      id: 1,
      part: 'head',
      damage: 9,
      point: v(0, 1, -2),
      dir: v(),
      weapon: 'smg',
      lethal: false,
    })
    run(1 / 60)
  }
  expect(moved).toBeGreaterThan(10)
  expect(desk.mixer!.voices).toBeLessThanOrEqual(44)
})

it('a sound that found no voice may try again at once, and one that was heard may not', () => {
  const { desk, wake, run } = room()
  wake()
  run(1)
  const m = desk.mixer!,
    own = m as unknown as { lend?: () => null }
  own.lend = () => null
  expect(m.play('kill', v(1, 1, 0))).toBeNull()
  delete own.lend
  expect(m.play('kill', v(1, 1, 0))).not.toBeNull()
  expect(m.play('kill', v(1, 1, 0))).toBeNull()
  run(0.1)
  expect(m.play('kill', v(1, 1, 0))).not.toBeNull()
})

it('a shot does not end what a scream or a blast has pushed down', () => {
  const { desk, card, wake, run } = room()
  wake()
  run(1)
  const plan: [at: number, to: number][] = [],
    p = (desk.mixer as unknown as { dip: { place: { gain: Param } } }).dip.place.gain,
    m = desk.mixer!,
    dB = (v: number) => Math.round(20 * Math.log10(v) * 10) / 10
  p.cancelScheduledValues = (t: number) => {
    while (plan.length && plan.at(-1)![0] >= t) plan.pop()
  }
  p.setTargetAtTime = (v: number, t: number) => {
    plan.push([t, dB(v)])
  }
  const down = (after: number) => 0 - (plan.filter(([t]) => t <= t0 + after).at(-1)?.[1] ?? 0)
  const t0 = card.currentTime
  m.duck('place', 5, 0.9, 0.5)
  for (let i = 1; i <= 6; i++) {
    card.currentTime = t0 + i * 0.08
    m.duck('place', 7, 0.09, 0.22)
  }
  expect([0.04, 0.5, 0.62, 0.89, 0.91].map(down)).toEqual([5, 7, 5, 5, 0])
  card.currentTime = t0 + 2
  m.duck('place', 18, 0.35, 0.5)
  m.duck('place', 7, 0.09, 0.22)
  expect([2.01, 2.2, 2.36].map(down)).toEqual([18, 18, 0])
  card.currentTime = t0 + 3
  m.duck('place', 7, 0.09, 0.2)
  m.duck('place', 5, 0.9, 0.5)
  m.duck('place', 8, 0.1, 0.4)
  expect([3.05, 3.2, 3.95].map(down)).toEqual([8, 5, 0])
})
