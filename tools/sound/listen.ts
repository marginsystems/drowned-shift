import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { preview } from 'vite'
import { average, loudest, truePeak, weigh } from '../../src/sound/measure.ts'
import { launch } from '../browser.ts'
import type { Vector3 } from 'three'
import type { Events, Spot, WeaponId } from '../../src/contract.ts'
import type { Bot } from '../../src/core/input.ts'
import type { BusId } from '../../src/sound/cues.ts'
import { Bands } from './bands.ts'
import type { Awake } from './browser.ts'
import { BUSES, openGame, RATE } from './recorder.ts'
import { floats, wav } from './wav.ts'

const MOMENTS: Record<string, number> = { opening: 28, quiet: 60, fight: 60, slow: 45, crane: 66, late: 60, death: 26 }

const [folder = 'shots', ...asked] = process.argv.slice(2),
  names = asked.length ? asked : Object.keys(MOMENTS)

for (const n of names)
  if (!MOMENTS[n]) {
    console.error(`no moment is called ${n}: ${Object.keys(MOMENTS).join(', ')}`)
    process.exit(1)
  }

type Told =
  | [t: number, stage: 'pay', seconds?: undefined, more?: undefined]
  | [t: number, stage: Events['crate']['stage'], seconds: number, more: { weapon?: WeaponId }]

async function play([name, seconds, RATE, BUSES]: [string, number, number, BusId[]]) {
  const s = __shift,
    c = s.ctx as Awake,
    bot: Bot = { held: new Set(), tap: new Set(), yaw: 0, pitch: 0, move: { x: 0, y: 0 } }
  s.hold()
  s.start(1)
  const still = c.rules.step.bind(c.rules),
    hurt = c.player.hurt.bind(c.player),
    nobody = () => {
      c.rules.step = dt => {
        still(dt)
        for (const z of c.zombies.list) z.state = 'gone'
      }
    }
  if (name === 'crane') {
    nobody()
    s.run(16)
  }
  const card = await window.openCard(c.sound, seconds, RATE, BUSES),
    { mixer, crowd } = c.sound,
    log: [at: number, cue: string, bus: BusId][] = []
  const was = mixer.play.bind(mixer)
  mixer.play = (n, ...a) => {
    const x = was(n, ...a)
    if (x) log.push([+(card.currentTime + (a[3] ?? 0)).toFixed(3), n, x.bus!])
    return x
  }
  const say = crowd.say.bind(crowd)
  crowd.say = (id, mood, ...a) => {
    log.push([+card.currentTime.toFixed(3), 'voice.' + mood, 'dead'])
    return say(id, mood, ...a)
  }
  const p = c.player.position,
    to = (at: Spot, back = 1.5) => {
      p.set(at.position.x - Math.sin(at.yaw) * back, at.position.y, at.position.z - Math.cos(at.yaw) * back)
      c.player.yaw = at.yaw + Math.PI
    }
  const use = (on: boolean) => {
    if (on) {
      bot.held.add('use')
      bot.tap.add('use')
    } else bot.held.delete('use')
  }
  let n = 0,
    tick = () => {}
  const slowed: number[] = []

  if (name === 'opening') {
    c.rules.step = () => {}
    Object.defineProperty(c.fx, 'shot', {
      set() {},
      get() {
        const t = n / 60,
          k = t >= 1 && t < 6 ? (t - 1) / 5 : t >= 13 && t < 15 ? (t - 13) / 5 : -1
        return k >= 0 ? { kind: 'opening', seconds: 5, k } : null
      },
    })
    tick = () => {
      if (n === 96 || n === 816) c.bus.emit('lightning', {})
      if (n === 21 * 60) c.bus.emit('tide:start', { tide: 1, total: 6 })
    }
  }

  if (name === 'quiet') {
    c.rules.step = () => {}
    const spots = ['packing', 'cold', 'boiler', 'slipway'].map(
      id =>
        [...c.world.wallWeapons, ...c.world.perks, ...c.world.crates].find(x => x.zone?.startsWith(id)) ??
        c.world.start,
    )
    tick = () => {
      if (n % (seconds * 15) === 0) to(spots[Math.floor(n / (seconds * 15))] ?? spots[0])
    }
  }

  if (name === 'fight' || name === 'slow') {
    s.pilot(true, { help: true, seed: 1 })
    c.player.hurt = (d, from) => {
      hurt(Math.min(d, 20), from)
      c.player.heal?.(100)
    }
    const guns = ['lmg', 'smg', 'pump']
    tick = () => {
      if (n % 1200 === 0 && guns[n / 1200]) c.weapons.give(guns[n / 1200])
      const g = c.weapons.slots[c.weapons.active]
      if (g) g.reserve = 300
      if (n % 12 === 0)
        for (let k = c.zombies.alive; k < 24 && k < c.zombies.alive + 2; k++)
          c.zombies.spawn(c.world.windows[(n / 12 + k) % c.world.windows.length], {
            health: 260,
            gait: (['run', 'walk', 'sprint'] as const)[k % 3],
            damage: 10,
          })
    }
  }

  if (name === 'slow') {
    const fight = tick
    let was = 1
    c.bus.on('zombie:die', e => {
      if (e.by === 'gun' && n > 240 && n - (slowed.at(-1) ?? -9) * 60 > 720 && n < (seconds - 4) * 60)
        c.bus.emit('moment', { kind: 'multi', at: e.point, id: e.id, dir: e.dir, safe: false })
    })
    tick = () => {
      fight()
      if (c.fx.timeScale < 1 && was === 1) slowed.push((n - 1) / 60)
      was = c.fx.timeScale
    }
  }

  if (name === 'crane') {
    c.rules.earn(20000, 'pickup')
    s.input.bot = bot
    const at = c.stations.crateAt,
      wall = (id: WeaponId) => c.world.wallWeapons.some(w => w.weapon === id),
      cost = (id: WeaponId) => c.weapons.stats[id].cost,
      ids = Object.keys(c.weapons.stats),
      tell: Told[] = [],
      pull = (from: number, weapon?: WeaponId) => {
        const more = weapon ? { weapon } : {}
        tell.push(
          [from, 'pay'],
          [from, 'lift', 2.4, more],
          [from + 2.4, 'roll', 3.2, more],
          [from + 5.6, weapon ? 'offer' : 'sunk', weapon ? 10 : 1.6, more],
          [from + 7.2, weapon ? 'taken' : 'move', 4, more],
        )
      }
    const find = (what: string, good: (id: WeaponId) => boolean) => {
      const id = ids.find(good)
      if (!id) throw new Error(`no gun would be a ${what} find`)
      return id
    }
    pull(
      24,
      find('great', id => !wall(id) && c.weapons.stats[id].crateOdds > 0),
    )
    pull(
      33,
      find('good', id => wall(id) && cost(id) >= 900),
    )
    pull(
      42,
      find('poor', id => wall(id) && cost(id) < 900),
    )
    pull(51)
    tick = () => {
      for (const [t, stage, seconds, more] of tell)
        if (n === Math.round(t * 60))
          if (stage === 'pay') c.bus.emit('buy', { kind: 'crate', id: at.id, cost: 900, at: at.position })
          else
            c.bus.emit('crate', {
              stage,
              seconds,
              at: (stage === 'move' ? c.world.crates.find(x => x !== at)! : at).position,
              ...more,
            })
      if (n === 0) to(at, 1.4)
      if (n === 60 || n === 60 * 16) use(true)
      if (n === 90 || n === 60 * 17) use(false)
    }
  }

  if (name === 'late') {
    c.rules.step = () => {}
    const gun = c.world.wallWeapons[0],
      w = c.world.windows.reduce((a, b) => (a.position.distanceTo(p) < b.position.distanceTo(p) ? a : b)),
      dir = { x: w.inside.x - w.outside.x, y: 0, z: w.inside.z - w.outside.z } as Vector3,
      tell: Record<number, () => void> = {}
    for (const k of [1, 2, 3])
      tell[k * 3 - 1] = () =>
        c.bus.emit('buy', {
          kind: 'weapon',
          id: gun.weapon,
          cost: 3000,
          at: { x: p.x, y: 1.3, z: p.z - 1 } as Vector3,
          level: k,
        })
    for (const [t, left] of [
      [12, 3],
      [15, 0],
    ])
      tell[t] = () => c.bus.emit('board:break', { window: w.id, left, at: w.position, dir })
    ;(['planks', 'sides', 'low', 'rest'] as const).forEach((learned, k) => {
      tell[19 + k * 9] = () => c.bus.emit('tide:clear', { tide: 9 + k, slack: k > 2 ? 7 : 14, learned })
    })
    tell[55] = () => c.bus.emit('tide:start', { tide: 15, total: 40 })
    tick = () => {
      if (n % 60 === 0) tell[n / 60]?.()
    }
  }

  if (name === 'death') {
    s.input.bot = bot
    tick = () => {
      if ([120, 240, 360].includes(n)) hurt(28, { x: p.x + 1, y: p.y + 1, z: p.z + 1 } as Vector3)
      if (n === 720)
        while (c.player.alive && c.player.health > 0) hurt(40, { x: p.x - 1, y: p.y + 1, z: p.z } as Vector3)
    }
  }
  const sound = await window.renderSteps(card, seconds, () => {
    tick()
    if (s.screen() === 'play' && name !== 'slow') s.run(1 / 60, 60)
    else s.frame(1 / 60, false)
    n++
  })
  return {
    sound,
    log,
    slowed,
    up: c.zombies.alive,
    screen: s.screen(),
    zone: c.world.zoneAt(p),
  }
}

const RANGES: [name: string, from: number, to: number][] = [
    ['20-60', 20, 60],
    ['60-250', 60, 250],
    ['250-800', 250, 800],
    ['0.8-2k', 800, 2000],
    ['2-5k', 2000, 5000],
    ['5-12k', 5000, 12000],
  ],
  dB = (v: number) => 10 * Math.log10(v + 1e-14)

const server = await preview({ preview: { port: 0 }, logLevel: 'warn' }),
  browser = await launch(),
  bad: string[] = []

mkdirSync(folder, { recursive: true })

try {
  for (const name of names) {
    const page = await openGame(browser, server.resolvedUrls!.local[0], bad)
    const r = await page.evaluate(play, [name, MOMENTS[name], RATE, BUSES] as [string, number, number, BusId[]])
    await page.close()
    const [left, right, ...buses] = r.sound.map(floats),
      x = [left, right]
    writeFileSync(join(folder, `${name}.wav`), wav(x, RATE))
    console.log(
      `\n=== ${name}: ${MOMENTS[name]} s, ${r.up} up at the end, ${r.screen}\n  ${average(x, RATE).toFixed(1)} LUFS, loudest ${loudest(x, RATE, 0.4).toFixed(1)}, peak ${Math.max(...x.map(truePeak)).toFixed(2)} dBTP`,
    )

    const mid = left.map((v, i) => (v + right[i]) / 2),
      ear = new Bands(weigh(mid, RATE), RATE),
      stems = buses.map(b => new Bands(weigh(b, RATE), RATE)),
      total = ear.sum(0, ear.hz.length)
    console.log(
      '  weight    ' +
        RANGES.map(([n, a, b]) => `${n} ${(dB(ear.range(a, b)) - dB(total)).toFixed(0)}`).join('   ') +
        '  dB of the whole',
    )
    console.log(
      '  thirds    ' +
        ear.hz
          .map(
            (hz, k) =>
              `${hz < 1000 ? Math.round(hz) : (hz / 1000).toFixed(1) + 'k'}:${(dB(ear.sum(k, k + 1)) - dB(total)).toFixed(0)}`,
          )
          .join(' '),
    )

    const hz = ear.hz,
      part = (e: Bands, t: number, a: number, b: number) => {
        let v = 0
        for (let k = 0; k < hz.length; k++) if (hz[k] >= a && hz[k] < b) v += e.e[k][t]
        return v
      },
      sharp: [dB: number, at: number, hz: number, bus: BusId][] = []
    let bright = 0,
      thin = 0,
      shots = 0,
      loud = 0
    for (let t = 0; t < ear.n; t++) {
      const now = ear.at(t)
      if (dB(now) < -34) continue
      loud++
      if (part(ear, t, 1900, 5200) > part(ear, t, 20, 1900)) bright++
      if (dB(stems[0].at(t)) > -24) {
        shots++
        if (dB(part(ear, t, 40, 200)) < dB(now) - 12) thin++
      }
      for (let k = 1; k < hz.length - 1; k++) {
        if (hz[k] < 1900 || hz[k] > 5200) continue
        const v = dB(ear.e[k][t]),
          over = v - Math.max(dB(ear.e[k - 1][t]), dB(ear.e[k + 1][t]))
        if (over > 4 && v > dB(now) - 6)
          sharp.push([v, t / 10, hz[k], BUSES[stems.map((s, i) => [s.e[k][t], i]).sort((a, b) => b[0] - a[0])[0][1]]])
      }
    }
    sharp.sort((a, b) => b[0] - a[0])
    console.log(
      `  of ${loud} loud tenths: sharp ${sharp.length}, bright ${bright}, thin ${thin} of ${shots} with a gun` +
        sharp
          .slice(0, 5)
          .map(
            ([v, t, f, who]) =>
              `; ${t.toFixed(1)} s ${(f / 1000).toFixed(1)}k ${v.toFixed(0)} dB ${who} (${[...new Set(r.log.filter(([at]) => at > t - 0.35 && at <= t + 0.1).map(l => l[1]))].slice(-4).join(' ')})`,
          )
          .join(''),
    )

    const out = stems.map((s, i) =>
      Float64Array.from({ length: s.n }, (_, t) => {
        let best = -99
        if (dB(s.at(t)) > -60)
          for (let k = 0; k < hz.length; k++) {
            let rest = 1e-8
            stems.forEach((o, j) => {
              if (j !== i) rest += o.e[k][t]
            })
            best = Math.max(best, dB(s.e[k][t]) - dB(rest))
          }
        return best
      }),
    )
    console.log(
      '  buses     ' +
        BUSES.map((b, i) => {
          const on = [...out[i]].filter(v => v > -99)
          return (
            `${b} ${dB(stems[i].sum(0, hz.length) / ear.n).toFixed(0)}` +
            (on.length
              ? ` out ${Math.round((on.filter(v => v > 0).length / on.length) * 100)} % of ${(on.length / 10).toFixed(0)} s`
              : '')
          )
        }).join('   '),
    )
    if (name === 'opening' || name === 'late')
      for (let t = 0; t < MOMENTS[name] - 2; t++) {
        const e = [
          [20, 250],
          [250, 800],
          [800, 2000],
          [2000, 5000],
          [5000, 12000],
        ].map(([a, b]) => {
          let v = 0
          for (let i = t * 10; i < t * 10 + 10; i++) v += part(ear, i, a, b)
          return dB(v / 10).toFixed(0)
        })
        console.log(
          `  second ${String(t).padStart(2)}  ${average(
            x.map(c => c.subarray(t * RATE, (t + 1) * RATE)),
            RATE,
          ).toFixed(
            1,
          )} LUFS   low to high ${e.join('  ')}   ${[...new Set(r.log.filter(([at]) => at >= t && at < t + 1).map(l => l[1]))].join(' ')}`,
        )
      }

    if (name === 'slow') {
      if (r.slowed.length < 3) bad.push(`only ${r.slowed.length} moments came`)
      const mids = (a: number, b: number) => {
          let e = 0,
            m = 0
          for (const s of [stems[2], stems[4]])
            for (let k = 0; k < hz.length; k++)
              for (let t = Math.round(a * 10); t < b * 10 && t < s.n; t++) {
                e += s.e[k][t]
                m += s.e[k][t] * Math.log2(hz[k])
              }
          return 2 ** (m / e)
        },
        loud = (a: number, b: number) =>
          average(
            x.map(c => c.subarray(a * RATE, b * RATE)),
            RATE,
          )
      const mean = (f: (from: number, to: number) => number, a: number, b: number) =>
          r.slowed.reduce((s, t) => s + f(t + a, t + b), 0) / r.slowed.length,
        gap = r.slowed.map(t => {
          let k = 0
          for (let i = Math.round(t * RATE); i < (t + 0.3) * RATE; i += 48) {
            let p = 0
            for (let j = 0; j < 48; j++) p = Math.max(p, Math.abs(left[i + j]))
            if (p < 0.01) k++
          }
          return k
        })
      console.log(
        `  slow      ${r.slowed.length} moments. ` +
          (
            [
              ['before', -1.2, 0],
              ['in', 0.4, 1.2],
              ['after', 1.8, 3],
            ] as [string, number, number][]
          )
            .map(
              ([w, a, b]) =>
                `${w} ${mean(loud, a, b).toFixed(1)} LUFS, the world around ${mean(mids, a, b).toFixed(0)} Hz, the drowned heard in ${Math.round(
                  mean(
                    (from, to) => {
                      const l = [...out[2].subarray(Math.round(from * 10), Math.round(to * 10))].filter(v => v > -99)
                      return l.length ? (l.filter(v => v > 0).length / l.length) * 100 : 0
                    },
                    a,
                    b,
                  ),
                )} %`,
            )
            .join('; ') +
          `; holes of ${gap.join(', ')} ms`,
      )
    }
    if (name === 'crane')
      for (const end of ['great', 'good', 'poor', 'sits'])
        if (!r.log.some(l => l[1] === `crane.${end}`)) bad.push(`the crane never ended with crane.${end}`)
    const cues: Record<string, number[]> = {}
    for (const [at, cue, bus] of r.log) {
      const i = BUSES.indexOf(bus),
        t = Math.round(at * 10)
      if (i < 0) continue
      const v = Math.max(...[0, 1, 2].map(k => out[i][t + k] ?? -99))
      ;(cues[cue] ??= []).push(v)
    }

    console.log(
      '  its bus   ' +
        Object.entries(cues)
          .filter(([n]) => !/^(crack|body|thump|action|tail|casing|boot|drip)/.test(n))
          .sort((a, b) => b[1].length - a[1].length)
          .map(([n, l]) => `${n} ${l.filter(v => v > 0).length}/${l.length}`)
          .join(', '),
    )
    writeFileSync(join(folder, `${name}.json`), JSON.stringify({ log: r.log }))
  }
  if (bad.length) throw new Error(bad.join('\n'))
} finally {
  await browser.close()
  await server.close()
}
