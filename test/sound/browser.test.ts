// The whole desk through an OfflineAudioContext in a real browser: this is what would reach the loudspeaker.
import { afterAll, beforeAll, expect, it } from 'vitest'
import { openDesk } from '../../tools/sound/browser.ts'
import type { lab as Lab, Measured } from '../../dev/sound.ts'

declare const lab: typeof Lab
let desk: Awaited<ReturnType<typeof openDesk>>
beforeAll(async () => {
  desk = await openDesk()
}, 60000)
afterAll(async () => {
  await desk?.close()
})
type Numbers = Omit<Measured, 'left' | 'right'>
const play = (name: string, o: { seconds?: number; muted?: boolean; rate?: number } = {}): Promise<Numbers> =>
  desk.page.evaluate(
    async ([name, o]) => {
      const { left, right, ...m } = await lab.render(name as string, o as object)
      return m
    },
    [name, o] as const,
  )

it('24 of the drowned and full automatic fire stay under -1 dBTP', async () => {
  const m = await play('worst', { seconds: 12 })
  expect(m.bad).toBe(0)
  expect(m.peak).toBeLessThan(-1)
  expect(m.loudest).toBeLessThan(-8)
  expect(m.played).toBeGreaterThan(1000)
  expect(m.voices).toBeLessThanOrEqual(44)
  expect(m.perFrame).toBeLessThan(1.5)
}, 90000)
it('a card at 44100 sounds the same, rooms too', async () => {
  const [a, b] = [await play('gun.pump', { seconds: 3 }), await play('gun.pump', { seconds: 3, rate: 44100 })]
  expect(b.bad).toBe(0)
  expect(b.peak).toBeLessThan(-1)
  expect(Math.abs(a.average - b.average)).toBeLessThan(1)
}, 60000)
it('muted is silence', async () => {
  const m = await play('gun.lmg', { seconds: 1.5, muted: true })
  expect(m.loudest).toBeLessThan(-100)
}, 60000)
it('a full Tallyman magazine over the Foreman bell, warning and kill leaves headroom', async () => {
  const m = await desk.page.evaluate(async () => {
    let step!: (tick: number) => void
    const { bad, peak, voices, played, loudest } = await lab.render('quiet', {
      seconds: 3,
      only(s, emit) {
        const id = 5,
          at = s.ctx.player.position.clone().set(-1, 0, -2)
        const point = at.clone().setY(1.5),
          dir = point.clone().setY(0).normalize(),
          muzzle = at.clone().set(0.1, 1.5, -0.6)
        s.ctx.rules = { ...s.ctx.rules, foreman: { id, maxHealth: 306 } }
        step = tick => {
          if (tick === 12) emit('foreman:rise', { id, at })
          if (tick === 27) emit('zombie:growl', { id, at, mood: 'scream' })
          // One shot every nine frames at 60 Hz is the pistol's 400 rpm limit.
          if (tick < 18 || tick > 90 || tick % 9) return
          emit('weapon:fire', { weapon: 'sidearm', origin: muzzle, dir, muzzle })
          emit('zombie:hit', { id, part: 'torso', damage: 34, point, dir, weapon: 'sidearm', lethal: tick === 90 })
          if (tick === 90) {
            emit('zombie:die', { id, part: 'torso', point, dir, weapon: 'sidearm', by: 'gun', gibbed: false })
            emit('foreman:down', { id, at })
          }
        }
      },
      look: (_, t) => step(Math.round(t * 60)),
    })
    return { bad, peak, voices, played, loudest }
  })
  console.info('Tallyman and Foreman mix', m)
  expect(m.bad).toBe(0)
  expect(m.played).toBeGreaterThan(45)
  expect(m.voices).toBeLessThanOrEqual(44)
  expect(m.loudest).toBeGreaterThan(-26)
  expect(m.peak).toBeLessThan(-1)
}, 60000)
it('no two shots of a held trigger are the same', async () => {
  const most = await desk.page.evaluate(async () => {
    // From the moment of one shot to the moment of the next, lined up as well as they can be within 2 ms.
    const out: Record<string, number> = {}
    for (const gun of ['smg', 'lmg', 'carbine'] as const) {
      const { left } = await lab.render(`gun.${gun}`, { seconds: 0.75 }),
        gap = 60 / lab.RPM[gun],
        shots: Float32Array[] = []
      for (let t = 0, i = 0; t < 0.7; t = ++i * gap) {
        const from = Math.round((Math.ceil(t * 60 - 1e-6) / 60) * 48000)
        if (i > 0 && from + 3200 < left.length) shots.push(left.slice(from, from + 3000))
      }
      let top = 0
      for (let i = 0; i < shots.length; i++)
        for (let k = 0; k < i; k++)
          for (let lag = -96; lag <= 96; lag += 2) {
            let ab = 0,
              aa = 0,
              bb = 0
            for (let n = 100; n < 2800; n++) {
              const a = shots[i][n],
                b = shots[k][n + lag]
              ab += a * b
              aa += a * a
              bb += b * b
            }
            top = Math.max(top, ab / Math.sqrt(aa * bb))
          }
      out[gun] = top
      out[gun + ' shots'] = shots.length
    }
    return out
  })
  console.info('most alike of a burst:', most)
  for (const gun of ['smg', 'lmg', 'carbine']) {
    expect(most[gun + ' shots']).toBeGreaterThan(3)
    expect(most[gun], gun).toBeLessThan(0.9)
  }
}, 60000)
it('close behind you it is louder and drier than the same one in front', async () => {
  const [front, behind] = await desk.page.evaluate(async () => {
    const one = async (z: number) => {
      let say!: () => void
      const m = await lab.render('quiet', {
        seconds: 4,
        only: (s, emit) => {
          const v = {
            id: 5,
            position: s.ctx.player.position.clone().set(0.05, 0, z),
            yaw: 0,
            gait: 'walk' as const,
            state: 'chase' as const,
            health: 100,
          }
          s.zombies.push(v)
          say = () => emit('zombie:growl', { id: 5, at: v.position, mood: 'attack' })
        },
        look: (_, t) => {
          if (Math.abs(t - 1) < 0.001) say()
        },
      })
      return lab.loudest([m.left, m.right], 48000, 0.4)
    }
    return [await one(-1.5), await one(1.5)]
  })
  console.info(`front ${front.toFixed(1)} LUFS, behind ${behind.toFixed(1)} LUFS`)
  expect(behind - front).toBeGreaterThan(3)
}, 60000)
it('behind you it is darker than in front, and not only louder', async () => {
  const [front, behind] = await desk.page.evaluate(async () => {
    // The same call from both sides, without the building: how much lies over 5 kHz, against 700 Hz to 1.5 kHz.
    const part = (x: Float32Array, lo: number, hi: number) => {
      let s = 0
      for (let hz = lo; hz < hi; hz *= 1.03)
        for (let at = 48000; at < 96000; at += 4800) {
          let re = 0,
            im = 0
          const w = (2 * Math.PI * hz) / 48000
          for (let i = 0; i < 4800; i++) {
            const u = x[at + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 4800))
            re += u * Math.cos(w * i)
            im += u * Math.sin(w * i)
          }
          s += (re * re + im * im) * hz
        }
      return s
    }
    const one = async (z: number) => {
      let say!: () => void
      const m = await lab.render('quiet', {
        seconds: 3,
        only: (s, emit, d) => {
          d.mixer!.bus.place.disconnect()
          d.mixer!.bus.music.disconnect()
          const v = {
            id: 5,
            position: s.ctx.player.position.clone().set(0.05, 0, z),
            yaw: 0,
            gait: 'walk' as const,
            state: 'chase' as const,
            health: 100,
          }
          s.zombies.push(v)
          say = () => emit('zombie:growl', { id: 5, at: v.position, mood: 'attack' })
        },
        look: (_, t) => {
          if (Math.abs(t - 1) < 0.001) say()
        },
      })
      return 10 * Math.log10(part(m.left, 5000, 11000) / part(m.left, 700, 1500))
    }
    return [await one(-2), await one(2)]
  })
  console.info(`over 5 kHz against 1 kHz: front ${front.toFixed(1)} dB, behind ${behind.toFixed(1)} dB`)
  expect(front - behind).toBeGreaterThan(4)
}, 90000)
it('a measurement that fails says so, and does not hang', async () => {
  for (const at of [0, 0.5])
    await expect(
      desk.page.evaluate(
        at =>
          lab.render('quiet', {
            seconds: 1,
            look: async (_, t) => {
              await null
              if (t >= at) throw new Error('no good')
            },
          }),
        at,
      ),
    ).rejects.toThrow('no good')
}, 20000)
it('nothing went wrong in the page', () => {
  expect(desk.errors).toEqual([])
})
