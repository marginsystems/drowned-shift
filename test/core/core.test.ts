import { describe, expect, it, vi } from 'vitest'
import { createAssets } from '../../src/core/assets.ts'
import { createClock, LONGEST } from '../../src/core/clock.ts'
import { get } from '../../src/core/fetch.ts'
import { stick } from '../../src/core/input.ts'
import { createDice } from '../../src/core/random.ts'
import { clean, createSettings, DEFAULTS } from '../../src/core/settings.ts'
import { STEP } from '../../src/contract.ts'

describe('clock', () => {
  it('takes 60 steps a second whatever the frame rate', () => {
    for (const fps of [24, 30, 59.94, 60, 75, 144, 240]) {
      const c = createClock()
      let n = 0
      for (let i = 0; i < Math.round(fps * 10); i++) {
        n += c.advance(1 / fps, 0, 1)
        expect(c.alpha).toBeGreaterThanOrEqual(0)
        expect(c.alpha).toBeLessThanOrEqual(1)
      }
      expect(Math.abs(n - 600)).toBeLessThanOrEqual(1)
    }
  })
  it('does not catch up after a hitch', () => {
    expect(createClock().advance(30, 0, 1)).toBe(Math.round(LONGEST / STEP))
  })
  it('stands still for the length of a hit stop, and then goes on', () => {
    const c = createClock()
    c.advance(STEP / 2, 0, 1)
    const at = c.alpha
    expect(c.advance(STEP, 0.05, 1)).toBe(0)
    expect(c.alpha).toBeCloseTo(at) // nothing on screen moves either
    c.advance(STEP, 0, 1)
    c.advance(STEP, 0, 1)
    expect(c.advance(STEP, 0, 1)).toBe(1)
  })
  it('leaves normal frames and other hit stops on the original clock', () => {
    const c = createClock(),
      reference = createClock()
    let ticks = 0
    const tick = () => {
      ticks++
      return true
    }
    for (const hz of [15, 24, 30, 60, 144]) {
      for (const stop of [0, 0.022, 0, 0, 0.045, 0]) {
        ticks = 0
        c.run(1 / hz, stop, 1, false, tick)
        expect(ticks).toBe(reference.advance(1 / hz, stop, 1))
        expect(c.alpha).toBe(reference.alpha)
      }
    }
  })
  it('shows a cleaver contact on any tick in a catch-up frame before moving again', () => {
    for (let hit = 1; hit <= 6; hit++) {
      const c = createClock()
      let ticks = 0
      const tick = () => ++ticks !== hit
      c.run(STEP / 2, 0, 1, false, tick)
      c.run(6 * STEP, 0, 1, false, tick)
      expect(ticks).toBe(hit)
      expect(c.alpha).toBe(0)
      // The rest of that frame has already paid for part of the 98 ms chop pause.
      c.run(0.098 - (6.5 - hit) * STEP, 0.098, 1, false, tick)
      expect(ticks).toBe(hit)
      expect(c.alpha).toBeCloseTo(0)
      c.run(STEP, 0, 1, false, tick)
      expect(ticks).toBe(hit + 1)
    }
  })
  it('counts unused slow-motion time in real seconds and can show another contact on the next frame', () => {
    const c = createClock()
    let ticks = 0
    const tick = () => ++ticks > 2
    c.run(4 * STEP, 0, 0.5, false, tick)
    expect(ticks).toBe(1)
    c.run(STEP, 2 * STEP, 1, false, tick)
    expect(ticks).toBe(2)
    c.run(STEP, STEP, 1, false, tick)
    expect(ticks).toBe(2)
  })
  it('keeps catch-up bounded after a short pause and clears deferred time on restart', () => {
    const c = createClock()
    c.run(LONGEST, 0, 1, false, () => false)
    expect(c.advance(LONGEST, 0.016, 1)).toBe(6)
    expect(c.advance(0.016, 0, 1)).toBe(5)
    c.run(LONGEST, 0, 1, false, () => false)
    c.reset()
    expect(c.advance(STEP, 0, 1)).toBe(1)
  })
  it('carries the excess through a second interrupted draw and a change of pace', () => {
    const c = createClock()
    c.run(LONGEST, 0, 1, false, () => false)
    c.run(LONGEST, STEP, 0.5, false, () => false)
    // 12 real ticks less the first hit, one frozen tick, and two for the slow hit.
    expect(c.advance(0, STEP, 1)).toBe(6)
    expect(c.advance(0, 0, 1)).toBe(1)
    expect(c.advance(0, 0, 1)).toBe(0)
  })
  it('keeps an early press on the clock even when the first tick cuts', () => {
    const c = createClock()
    c.run(STEP, 0, 0.5, true, () => false)
    expect(c.advance(STEP * 2, STEP, 0.5)).toBe(0)
    expect(c.advance(STEP * 2, 0, 0.5)).toBe(1)
  })
  it('gives slow motion fewer steps, not shorter ones', () => {
    const c = createClock()
    let n = 0
    for (let i = 0; i < 100; i++) n += c.advance(STEP, 0, 0.25)
    expect(n).toBe(25)
  })
})

describe('chance', () => {
  it('is the same for the same seed, spread evenly, and starts again', () => {
    const a = createDice(7),
      b = createDice()
    b.seed(7)
    const first = Array.from({ length: 5000 }, () => a.random())
    expect(Array.from({ length: 5000 }, () => b.random())).toEqual(first)
    expect(first.every(v => v >= 0 && v < 1)).toBe(true)
    expect(first.reduce((s, v) => s + v) / 5000).toBeCloseTo(0.5, 1)
    a.seed(8)
    expect(a.random()).not.toBe(first[0])
  })
})

describe('a press in slow motion', () => {
  const steps = (scale: number, press: number, stop = 0) => {
    const c = createClock(),
      out: number[] = []
    for (let i = 0; i < 12; i++)
      out.push(c.advance(1 / 60, i === press ? stop : 0, scale, i >= press && !out.slice(press).some(Boolean)))
    return out
  }
  it('is answered with the next frame, and takes no more time in the end', () => {
    for (let press = 0; press < 8; press++) expect(steps(0.3, press)[press]).toBe(1)
    const calm = steps(0.3, 99).reduce((a, b) => a + b)
    for (let press = 0; press < 8; press++)
      expect(steps(0.3, press).reduce((a, b) => a + b) - calm).toBeLessThanOrEqual(1)
  })
  it('gives no more time to somebody who presses in every frame', () => {
    for (const scale of [0.25, 0.3, 0.7]) {
      const c = createClock()
      let n = 0
      for (let i = 1; i <= 240; i++) {
        n += c.advance(1 / 60, 0, scale, true)
        expect(n).toBeLessThanOrEqual(i * scale + 1 + 1e-6)
        expect(c.alpha).toBeGreaterThanOrEqual(0)
      }
      expect(n).toBeGreaterThanOrEqual(Math.floor(240 * scale))
    }
  })
  it('changes nothing at full speed, and waits for the end of a hit stop', () => {
    expect(steps(1, 3)).toEqual(steps(1, 99))
    const held = steps(0.3, 2, 0.05)
    expect(held.slice(2, 5)).toEqual([0, 0, 0])
    expect(held[5]).toBe(1)
  })
})

describe('settings', () => {
  const store = (held: Record<string, string> = {}) =>
    ({
      getItem: (k: string) => held[k] ?? null,
      setItem: (k: string, v: string) => {
        held[k] = v
      },
    }) as unknown as Storage
  it('comes back as it was saved', () => {
    const held = {},
      saved = vi.fn(),
      a = createSettings(() => store(held), saved)
    a.volume = 0.3
    a.quality = 'low'
    a.fewerFlashes = true
    a.save()
    expect(saved).toHaveBeenCalledOnce()
    const { save, ...values } = createSettings(() => store(held))
    expect(values).toEqual({ ...DEFAULTS, volume: 0.3, quality: 'low', fewerFlashes: true })
    expect(save).toBeTypeOf('function')
  })
  it('does without a store, and with nonsense in it', () => {
    const none = createSettings(() => {
      throw new Error('denied')
    })
    none.fov = 90
    none.save()
    expect(none.fov).toBe(90)
    for (const bad of ['{', '4', 'null', '[]', '{"volume":"loud","fov":null}'])
      expect(createSettings(() => store({ 'drowned-shift': bad })).volume).toBe(DEFAULTS.volume)
  })
  it('flashes as always for who saved before there was a choice, and for nonsense', () => {
    for (const old of ['{"volume":0.5}', '{"fewerFlashes":"yes"}', '{"fewerFlashes":1}'])
      expect(createSettings(() => store({ 'drowned-shift': old })).fewerFlashes).toBe(false)
  })
  it('has slow motion and shots from the start, but not for who wants less motion, and a choice goes before both', () => {
    const cinematic = (held?: string) => createSettings(() => store(held ? { 'drowned-shift': held } : {})).cinematic
    expect(cinematic()).toBe(true)
    expect(cinematic('{"cinematic":false}')).toBe(false)
    expect(cinematic('{"cinematic":"no"}')).toBe(true)
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduced-motion: reduce') }))
    try {
      expect(cinematic()).toBe(false)
      expect(cinematic('{"volume":0.5}')).toBe(false)
      expect(cinematic('{"cinematic":1}')).toBe(false)
      expect(cinematic('{"cinematic":true}')).toBe(true)
      const held = {},
        a = createSettings(() => store(held))
      a.cinematic = true
      a.save()
      a.cinematic = false
      a.save()
      vi.unstubAllGlobals()
      expect(createSettings(() => store(held)).cinematic).toBe(false)
      // Nobody chose: another setting is saved, and later the browser no longer asks for less motion.
      vi.stubGlobal('matchMedia', () => ({ matches: true }))
      const other = {},
        b = createSettings(() => store(other))
      b.volume = 0.2
      b.save()
      expect(b.cinematic).toBe(false)
      vi.unstubAllGlobals()
      const c = createSettings(() => store(other))
      expect([c.volume, c.cinematic]).toEqual([0.2, true])
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('keeps numbers inside what the game can use', () => {
    expect(clean({ volume: 9, fov: 5, sensitivity: -1, quality: 'ultra', gore: 'yes', extra: 1 })).toEqual({
      ...DEFAULTS,
      volume: 1,
      fov: 60,
      sensitivity: 0.1,
    })
  })
})

describe('stick', () => {
  it('rests near the middle, reaches one at the edge and is as fast diagonally', () => {
    expect(stick(0.1, 0.05)).toEqual({ x: 0, y: 0 })
    expect(stick(0, -1).y).toBeCloseTo(-1)
    const d = stick(0.75, 0.75)
    expect(Math.hypot(d.x, d.y)).toBeCloseTo(1)
    expect(stick(0.3, 0).x).toBeLessThan(0.25)
  })
})

describe('downloads', () => {
  const answer = (...with_: (() => Response | Error)[]) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        const r = (with_.length > 1 ? with_.shift()! : with_[0]!)()
        if (r instanceof Error) throw r
        return r
      }),
    )
  it('asks again after a lost connection and counts no byte twice', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {})
    answer(
      () => new Error('gone'),
      () => new Response('busy', { status: 503 }),
      () => new Response('salt'),
    )
    let n = 0
    expect(
      new TextDecoder().decode(
        await get('a', {
          pause: 1,
          onBytes: b => {
            n += b
          },
        }),
      ),
    ).toBe('salt')
    expect(n).toBe(4)
    expect(fetch).toHaveBeenCalledTimes(3)
  })
  it('decodes a picture anew for each who asks, from one download', async () => {
    answer(() => new Response('jpeg'))
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async (b: Blob) => ({ bytes: b.size, close() {} })),
    )
    const assets = createAssets({ capabilities: { getMaxAnisotropy: () => 1 } } as never, () => {})
    const [one, two] = await Promise.all([assets.pixels('a.jpg'), assets.pixels('a.jpg')])
    expect(one).toMatchObject({ bytes: 4 })
    expect(two).not.toBe(one)
    expect(fetch).toHaveBeenCalledTimes(1)
  })
  it('gives up at once on a file that is not there', async () => {
    answer(() => new Response('', { status: 404 }))
    await expect(get('b', { pause: 1 })).rejects.toThrow('Could not load b: 404')
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
