import { describe, expect, it } from 'vitest'
import { clock, lastTime, length, money, readPast, tell, type Past, type Tale } from '../../src/ui/words.ts'

it('reads the last run back from whatever this computer kept', () => {
  const run = { tide: 4, seconds: 65, scrip: 1240, kills: 30, headshots: 9, combo: 6, streak: 12 }
  expect(readPast(JSON.parse(JSON.stringify(run)))).toEqual(run)
  for (const nothing of [null, undefined, 'yes', 7, true]) expect(readPast(nothing)).toBeNull()
  const none = { tide: 0, seconds: 0, scrip: 0, kills: 0, headshots: 0, combo: 0, streak: 0 }
  expect(readPast({ tide: 'four', seconds: null, scrip: [1240], other: 3 })).toEqual(none)
  expect(readPast(JSON.parse('{"tide":-1,"seconds":1e999,"kills":-1e999}'))).toEqual(none)
  expect(readPast({ tide: NaN, kills: 2.5 })).toEqual(none)
  expect(readPast({ seconds: 65.5 })?.seconds).toBe(65.5)
})

describe('the end of a run', () => {
  const base: Tale = {
      tide: 5,
      kills: 30,
      headshots: 15,
      left: 12,
      before: { tide: 7, scrip: 0 },
      blow: { by: 'run', near: 1, behind: false },
      zone: 'cold',
      spare: 90,
      planks: 3,
    },
    say = (t: Partial<Tale>) => tell({ ...base, ...t })
  it('says how far it went, and how close it was', () => {
    expect(say({}).said).toBe('You held four tides. Tide 5 took you.')
    expect(say({ tide: 2, left: 1 }).said).toBe('You held one tide. Tide 2 took you with only one left.')
    expect(say({ tide: 1 }).said).toBe('The first tide took you.')
    expect(say({ tide: 1, left: 5 }).said).toBe('The first tide took you with only five left.')
    expect(say({ tide: 0, left: 0 }).said).toBe('The first tide took you.')
  })
  it('says what it was, and where', () => {
    expect(say({}).how).toBe('A runner got you in the cold store.')
    expect(say({ blow: { by: 'walk', near: 7, behind: true }, zone: 'slipway' }).how).toBe(
      'A slow one got you from behind on the slipway, with six more around you.',
    )
    expect(say({ blow: { by: 'crawl', near: 2, behind: true }, zone: null }).how).toBe('A crawler got you from behind.')
    expect(say({ blow: { by: 'blast', near: 4, behind: true } }).how).toBe(
      'Your own shot went up too close in the cold store.',
    )
    expect(say({ blow: null }).how).toBe('')
    expect(say({ zone: 'attic' }).how).toBe('A runner got you.')
  })
  it('says how far the best was', () => {
    const best = (tide: number, before: number | null) =>
      say({ tide, before: before === null ? null : { tide: before, scrip: 0 } }).mark
    expect([best(1, 0), best(4, 0), best(4, null)]).toEqual([
      '',
      'Tide 4 is the one to beat now.',
      'Tide 4 is the one to beat now.',
    ])
    expect(best(6, 4)).toBe('Your longest shift yet. Until now it was tide 4.')
    expect(best(4, 4)).toBe('As far as your best. One more tide beats it.')
    expect(best(4, 5)).toBe('Your best is tide 5. Two more tides beat it.')
    expect(best(2, 20)).toBe('Your best is tide 20. 19 more tides beat it.')
  })
  it('says when it was further than the last time', () => {
    const past = (tide: number): Past => ({
        tide,
        seconds: 90,
        scrip: 400,
        kills: 9,
        headshots: 2,
        combo: 0,
        streak: 3,
      }),
      mark = (tide: number, last: number, before = 9) =>
        say({ tide, before: { tide: before, scrip: 0 }, past: past(last) }).mark
    expect(mark(5, 4)).toBe('One tide further than last time. Your best is tide 9. Five more tides beat it.')
    expect(mark(9, 2)).toBe('Seven tides further than last time. As far as your best. One more tide beats it.')
    expect(mark(5, 5)).toBe('Your best is tide 9. Five more tides beat it.')
    expect(mark(3, 5)).toBe('Your best is tide 9. Seven more tides beat it.')
    expect(mark(10, 4)).toBe('Your longest shift yet. Until now it was tide 9.')
    expect(mark(5, 0)).not.toContain('last time')
  })
  it('says what a number was the last time, if this one is more', () => {
    expect([
      lastTime(41, 30),
      lastTime(30, 30),
      lastTime(12, 30),
      lastTime(30, 0),
      lastTime(30, undefined),
      lastTime(2400, 1200),
      lastTime(130, 65, length),
    ]).toEqual(['was 30', '', '', '', '', 'was 1,200', 'was 1:05'])
    expect(lastTime(65.9, 65.1, length)).toBe('')
    expect(lastTime(30, '12' as unknown as number)).toBe('')
    expect(lastTime(30, NaN)).toBe('')
  })
  it('gives one thing to do better, or none', () => {
    expect(say({}).next).toBe('')
    expect(say({ spare: 2350, planks: 0, headshots: 0 }).next).toContain('2,350 scrip')
    expect(say({ planks: 0, headshots: 0 }).next).toContain('no planks')
    expect(say({ tide: 1, planks: 0 }).next).toBe('')
    expect(say({ headshots: 3 }).next).toContain('Only three of 30 in the head')
    expect(say({ headshots: 0 }).next).toContain('None of 30')
    expect(say({ kills: 6, headshots: 0 }).next).toBe('')
  })
})

it('writes numbers the way the cannery does', () => {
  expect([money(0), money(950), money(1240), money(1234567)]).toEqual(['0', '950', '1,240', '1,234,567'])
  expect([clock(0), clock(59), clock(60), clock(7205)]).toEqual(['22:00', '22:00', '22:01', '00:00'])
  expect([length(0), length(65), length(3729)]).toEqual(['0:00', '1:05', '1:02:09'])
})
