// Measures the mix in the whole game. Run `npm run build` first, then: node tools/sound/game.ts [folder] [seconds, 90] [tide, 3] [seed, 1]
// The pilot plays the built game without a picture. When the tide has come, the game gets an offline card in place of the
// real one, and everything it plays goes through it, step by step. Writes game.wav, and says how loud it was in each
// zone and on each bus, how high it peaked, what was heard and how often, and what the sound costs a frame.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { preview } from 'vite'
import { average, loudest, truePeak } from '../../src/sound/measure.ts'
import { launch, watch } from '../browser.ts'
import type { BusId } from '../../src/sound/cues.ts'
import type { Awake } from './browser.ts'
import { floats, wav } from './wav.ts'
const [folder = 'shots', seconds = 90, tide = 3, seed = 1] = process.argv
    .slice(2)
    .map((a, i) => (i ? Number(a) : a)) as [string?, number?, number?, number?],
  RATE = 48000,
  BUSES: BusId[] = ['gun', 'mark', 'dead', 'world', 'place', 'music', 'self']
/** Mean square of one third of an octave, tenth by tenth of a second. */
function band(x: Float32Array, hz: number, rate: number, hop: number) {
  const w = (2 * Math.PI * hz) / rate,
    a = Math.sin(w) / (2 * 4.3),
    n = 1 + a,
    b0 = a / n,
    a1 = (-2 * Math.cos(w)) / n,
    a2 = (1 - a) / n,
    out = new Float64Array(Math.floor(x.length / hop))
  let p1 = 0,
    p2 = 0,
    q1 = 0,
    q2 = 0,
    r1 = 0,
    r2 = 0
  for (let i = 0; i < out.length * hop; i++) {
    const v = x[i],
      y = b0 * (v - p2) - a1 * q1 - a2 * q2
    const z = b0 * (y - q2) - a1 * r1 - a2 * r2
    p2 = p1
    p1 = v
    q2 = q1
    q1 = y
    r2 = r1
    r1 = z
    out[Math.floor(i / hop)] += (z * z) / hop
  }
  return out
}
const server = await preview({ preview: { port: 0 }, logLevel: 'warn' }),
  browser = await launch(),
  bad: string[] = []
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
  watch(page, bad)
  await page.addInitScript(() => {
    ;(window as { AudioContext: unknown }).AudioContext = undefined
  })
  await page.goto(server.resolvedUrls!.local[0] + '?check=blind')
  await page.waitForFunction(() => document.body.dataset.screen === 'menu' && window.__shift, null, { timeout: 120000 })
  // Without a card up to here: as if the browser had none.
  const at = await page.evaluate(
    ([tide, seed]) => {
      const s = __shift,
        c = s.ctx
      s.hold()
      s.start(seed)
      s.pilot(true, { help: true, seed })
      c.rules.earn(20000, 'pickup')
      while (c.rules.tide < tide && c.now < 1500 && s.screen() === 'play') s.run(1)
      return { now: c.now, tide: c.rules.tide, screen: s.screen() }
    },
    [tide, seed],
  )
  console.log(`tide ${at.tide} after ${at.now.toFixed(0)} s`)
  const r = await page.evaluate(
    async ([seconds, RATE, BUSES]) => {
      const s = __shift,
        c = s.ctx as Awake,
        card = new OfflineAudioContext(2 + BUSES.length, seconds * RATE, RATE)
      ;(window as { AudioContext: unknown }).AudioContext = function () {
        return card
      }
      c.sound.setVolume(1, 0.6, false)
      c.sound.wake()
      while (!c.sound.bank.done) await new Promise(r => setTimeout(r, 100))
      // Beside the two channels that a player hears, one for each bus after its ducking.
      const all = card.createChannelMerger(2 + BUSES.length)
      card.destination.channelInterpretation = 'discrete'
      BUSES.forEach((id, i) => c.sound.mixer['dip'][id].connect(all, 0, 2 + i))
      all.connect(card.destination)
      const { mixer } = c.sound,
        heard: Record<string, [number, number]> = {},
        play = mixer.play.bind(mixer)
      mixer.play = (name, ...a) => {
        const h = (heard[name] ??= [0, 0]),
          x = play(name, ...a)
        h[x ? 0 : 1]++
        return x
      }
      const says = c.sound.crowd.say.bind(c.sound.crowd)
      c.sound.crowd.say = (id, mood, ...a) => {
        ;(heard['say ' + mood] ??= [0, 0])[0]++
        return says(id, mood, ...a)
      }
      const steps = c.sound.crowd.step.bind(c.sound.crowd)
      c.sound.crowd.step = (id, gait, ...a) => {
        ;(heard['steps ' + gait] ??= [0, 0])[0]++
        return steps(id, gait, ...a)
      }
      // What the sound costs in a frame: its own step and frame, and whatever the events of other parts make it play.
      let spent = 0,
        deep = 0,
        voices = 0,
        n = 0
      const zones: string[] = [],
        ups: number[] = [],
        near: number[] = [],
        cost: number[] = [],
        back = [0, 0, 0],
        eye = c.camera.getWorldDirection(c.player.position.clone())
      const timed = <K extends string>(o: Record<K, (...a: never[]) => unknown>, k: K) => {
        const was = o[k].bind(o)
        o[k] = (...a) => {
          if (deep++)
            try {
              return was(...a)
            } finally {
              deep--
            }
          const t = performance.now()
          try {
            return was(...a)
          } finally {
            deep--
            spent += performance.now() - t
          }
        }
      }
      for (const k of ['step', 'frame'] as const) timed(c.sound, k)
      timed(mixer, 'play')
      for (const k of ['say', 'step', 'answer'] as const) timed(c.sound.crowd, k)
      const out = await new Promise<AudioBuffer>((done, fail) => {
        const next = () => {
          // After the end of a run only the end screen goes on: that is no cheap frame, and nobody is near.
          const on = s.screen() === 'play'
          spent = 0
          try {
            if (on) s.run(1 / 60, 60)
            else s.frame(1 / 60, false)
          } catch (e) {
            fail(e as Error)
          }
          n++
          if (on) cost.push(spent)
          voices = Math.max(voices, mixer.voices)
          // In the middle of every half second and every second, since that is what the levels are taken over.
          if (n % 30 === 15) {
            const p = c.player.position
            near.push(
              !on
                ? 99
                : Math.min(
                    99,
                    ...c.zombies.list
                      .filter(z => z.state !== 'gone' && z.state !== 'dying')
                      .map(z => z.position.distanceTo(p)),
                  ),
            )
          }
          // Of those behind you and near, how many have a place of their own in the mix.
          if (on && n % 30 === 15) {
            c.camera.getWorldDirection(eye)
            const p = c.player.position,
              flat = Math.hypot(eye.x, eye.z) || 1
            let k = 0
            for (const z of c.zombies.list) {
              const x = z.position.x - p.x,
                w = z.position.z - p.z,
                d = Math.hypot(x, w)
              if (z.state === 'gone' || z.state === 'dying' || d > 10 || x * eye.x + w * eye.z > -0.2 * d * flat)
                continue
              back[1]++
              if (c.sound.crowd.find(z.id)) back[0]++
              k++
            }
            back[2] += Math.max(0, k - 8)
          }
          if (n % 60 === 30) {
            zones.push(!on ? 'over' : (c.world.zoneAt(c.player.position) ?? 'outside'))
            ups.push(c.zombies.list.length)
          }
          if (n / 60 < seconds - 0.01) void card.suspend(n / 60).then(next)
          if (n > 1) void card.resume()
        }
        next()
        card.startRendering().then(done, fail)
      })
      const pack = (x: Float32Array) => {
        const b = new Uint8Array(x.buffer, x.byteOffset, x.byteLength)
        let t = ''
        for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768))
        return btoa(t)
      }
      return {
        sound: [...BUSES, 0, 0].map((_, i) => pack(out.getChannelData(i))),
        heard,
        zones,
        ups,
        voices,
        near,
        cost,
        back,
        tide: c.rules.tide,
        guns: c.weapons.slots.map(x => x?.id),
        screen: s.screen(),
        dropped: mixer.dropped,
        played: mixer.played,
      }
    },
    [seconds, RATE, BUSES] as const,
  )
  const [left, right, ...buses] = r.sound.map(floats),
    x = [left, right]
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, 'game.wav'), wav(x, RATE))
  const slow = r.cost.slice(r.cost.length > 120 ? 60 : 0).sort((a, b) => a - b),
    worst = (p: number) => (slow[Math.floor(p * (slow.length - 1))] ?? 0).toFixed(1)
  const cut = (from: number, to: number) => x.map(c => c.subarray(from * RATE, to * RATE))
  let wrong = 0
  for (const c of x) for (const v of c) if (!Number.isFinite(v)) wrong++
  console.log(
    `${seconds} s, now tide ${r.tide}, ${r.screen}, guns ${r.guns.join(' and ')}, up to ${Math.max(...r.ups)} of them`,
  )
  console.log(
    `peak ${Math.max(...x.map(truePeak)).toFixed(2)} dBTP, average ${average(x, RATE).toFixed(1)} LUFS, loudest ${loudest(x, RATE, 0.4).toFixed(1)} LUFS, ${wrong} bad numbers`,
  )
  console.log(
    `${r.voices} voices at most, ${r.played} played, ${r.dropped} left out, ${(r.cost.reduce((a, b) => a + b, 0) / Math.max(1, r.cost.length)).toFixed(3)} ms a frame, one in a hundred over ${worst(0.99)}, the worst ${worst(1)}`,
  )
  // Can the drowned be heard? A sound is heard as soon as it stands out in one band, whatever rumbles below it. So for every
  // half second: the most by which their bus is over all the others together, in any third of an octave and any tenth of a second.
  const rest = new Float32Array(left.length),
    dead = BUSES.indexOf('dead'),
    hop = RATE / 10
  buses.forEach((b, k) => {
    if (k !== dead) for (let i = 0; i < b.length; i++) rest[i] += b[i]
  })
  const over = new Float64Array(r.near.length).fill(-99)
  for (let hz = 200; hz < 7000; hz *= 2 ** (1 / 3)) {
    const a = band(buses[dead], hz, RATE, hop),
      b = band(rest, hz, RATE, hop)
    for (let i = 0; i < a.length; i++) {
      const k = Math.floor(i / 5)
      if (a[i] > 1e-9) over[k] = Math.max(over[k], 10 * Math.log10(a[i] / (b[i] + 1e-9)))
    }
  }
  const far = [
    [0, 3],
    [3, 6],
    [6, 12],
    [12, 30],
  ]
  for (const [name, is] of [
    ['with shots', true],
    ['without', false],
  ] as const)
    console.log(
      `  the drowned, ${name}: ` +
        far
          .map(([a, b]) => {
            const l = [...over]
              .filter(
                (_, i) =>
                  r.near[i] >= a &&
                  r.near[i] < b &&
                  average([buses[0].subarray((i * RATE) / 2, ((i + 1) * RATE) / 2)], RATE) > -35 === is,
              )
              .sort((x, y) => x - y)
            return (
              `${a} to ${b} m ` +
              (l.length
                ? `${l[l.length >> 1].toFixed(0)} dB over the rest, heard in ${Math.round((l.filter(x => x > 0).length / l.length) * 100)} % of ${l.length / 2} s`
                : '-')
            )
          })
          .join('   '),
    )
  console.log(
    `  behind and within 10 m, counted anew every half second: ${r.back[0]} of ${r.back[1]} had a throat of their own, ${r.back[2]} were too many for the eight there are`,
  )
  const by: Record<string, number[]> = {}
  r.zones.forEach((z, i) => (by[z] ??= []).push(average(cut(i, i + 1), RATE)))
  for (const z in by) {
    const l = by[z].sort((a, b) => a - b),
      q = (p: number) => l[Math.floor(p * (l.length - 1))].toFixed(1)
    console.log(
      `  ${z.padEnd(9)} ${String(l.length).padStart(4)} s   quietest ${q(0)}   half ${q(0.5)}   loudest ${q(1)} LUFS a second`,
    )
  }
  // A second counts as busy when a gun was fired in it. What the dead have over the place is how well they are heard.
  const level = (b: Float32Array, i: number) => average([b.subarray(i * RATE, (i + 1) * RATE)], RATE),
    busy = r.zones.map((_, i) => level(buses[0], i) > -30)
  for (const [k, is] of [
    ['with shots', true],
    ['without', false],
  ] as const)
    console.log(
      `  ${k.padEnd(10)} ` +
        BUSES.map((id, n) => {
          const l = busy.flatMap((b, i) => (b === is ? [level(buses[n], i)] : [])).sort((a, b) => a - b)
          return l.length ? `${id} ${l[l.length >> 1].toFixed(0)}..${l[Math.floor(l.length * 0.9)].toFixed(0)}` : ''
        }).join('  ') +
        '  (half, loudest tenth)',
    )
  console.log(
    Object.entries(r.heard)
      .sort((a, b) => b[1][0] - a[1][0])
      .map(([n, [a, b]]) => `${n} ${a}${b ? ` (-${b})` : ''}`)
      .join(', '),
  )
  if (bad.length) throw new Error(bad.join('\n'))
  if (wrong) throw new Error('not a number in the sound')
} finally {
  await browser.close()
  await server.close()
}
