import { writeFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import type { DirectionalLight, SpotLight, Vector3 } from 'three'
import { preview } from 'vite'
import type { ZombieHit, Zombies } from '../src/contract.ts'
import type { Bot } from '../src/core/input.ts'
import { arg } from './arg.ts'
import { launch, watch } from './browser.ts'

type At = string | number[]
type Row =
  | { place: string; scene: string; missing: true }
  | {
      place: string
      scene: string
      missing?: never
      flashes: number
      red: number
      reds: number[]
      one: number
      over: number
      share: number[]
      mean: [number, number]
      fine: boolean
    }
interface Dealings {
  near: Zombies['near']
  ray: Zombies['ray']
  pin: Zombies['pin']
  damage: Zombies['damage']
}
declare global {
  interface Window {
    counter: typeof counter
    stood: Vector3
    bot: Bot
    scene(name: string, place: string): number
    begin(): void
    bleed(i: number): void
    own?: Dealings
  }
}

const [width, height] = arg('size', '256x160').split('x').map(Number),
  fewer = process.argv.includes('--fewer'),
  light = process.argv.includes('--light'),
  moment = process.argv.includes('--moment'),
  shake = light ? 0 : Number(arg('shake', 1)),
  only = arg('only')?.split(','),
  where = arg('at')?.split(',')
const BLADES = ['machete', 'cleaver', 'saw'],
  GUNS = ['smg', 'sidearm', 'lmg', 'carbine', 'pump', 'lever', 'harpoon', 'flare'],
  SCENES = [
    'storm',
    'power',
    'stutter',
    'blast',
    'last',
    'opening',
    'blood',
    'sidearm-tapped',
    'tide',
    'smg-tide',
    'smg-wet',
    'pump-wet',
    ...GUNS.flatMap(g => [g, g + '-aimed']),
    ...BLADES.flatMap(g => [g, g + '-meat']),
  ].filter(s => !only || only.includes(s))
const PLACES = Object.entries<At>({
  start: 'start',
  table: [-14.2, -2.5, 0.15],
  wall: [0.82, -10.5, -0.59],
  hall: [-15, -11, 0.35],
  cold: [-12, 14, 0.3],
  pale: [-13.1, 9.7, 0.6],
  boiler: [10, 11, 0.6],
  slip: [12, -3, 0.4],
  quay: [17.7, -10, -1.57],
  metal: [15.2, 10.2, 1.18],
  rail: [13.2, -9.8, -2.36, -0.81],
  stair: [9.52, 2.85, -2.45],
  chain: [12, -10.6, 0.5, -1],
  post: [12.74, 4.68, 2.66],
  near: [12.97, 4.24, 2.66],
  step: [13.3, 3.62, 2.66],
  crane: [14.6, 1.2, 3.14],
  shutter: [-3.2, -2.4, -1.75],
  window: 'packing',
  sea: 'slip',
}).filter(([n]) => !where || where.includes(n))
if (!SCENES.length || !PLACES.length) {
  console.error('nothing to look at')
  process.exit(1)
}

function counter(rate: number) {
  const canvas = __shift.ctx.renderer.domElement,
    gl = __shift.ctx.renderer.getContext(),
    w = gl.drawingBufferWidth,
    h = gl.drawingBufferHeight,
    all = w * h
  const raw = new Uint8Array(all * 4),
    line = new Float32Array(256)
  const kind = (far: number) => ({
    far,
    hi: new Float32Array(all).fill(-1e9),
    lo: new Float32Array(all).fill(1e9),
    hiMark: new Uint8Array(all),
    loMark: new Uint8Array(all),
    way: new Int8Array(all),
    past: Array.from({ length: rate }, () => new Uint8Array(all)),
    sum: new Uint8Array(all),
  })
  const light = kind(0.1),
    red = kind(20)
  function change(k: typeof light, now: Uint8Array, i: number, v: number, mark: number) {
    if (v > k.hi[i]) {
      k.hi[i] = v
      k.hiMark[i] = mark
    }
    if (v < k.lo[i]) {
      k.lo[i] = v
      k.loMark[i] = mark
    }
    if (k.way[i] <= 0 && v - k.lo[i] >= k.far && (mark || k.loMark[i])) {
      if (n > 1) now[i] = 1
      k.way[i] = 1
      k.hi[i] = v
      k.hiMark[i] = mark
    } else if (k.way[i] >= 0 && k.hi[i] - v >= k.far && (mark || k.hiMark[i])) {
      if (n > 1) now[i] = 1
      k.way[i] = -1
      k.lo[i] = v
      k.loMark[i] = mark
    }
  }
  for (let i = 0; i < 256; i++) {
    const c = i / 255
    line[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const ww = Math.round((w * 341) / 1024),
    wh = Math.round((h * 256) / 768),
    table = new Uint32Array((w + 1) * (h + 1))
  const worst = (sum: Uint8Array, least: number) => {
    for (let y = 0; y < h; y++)
      for (let x = 0, row = 0; x < w; x++) {
        if (sum[y * w + x] >= least) row++
        table[(y + 1) * (w + 1) + x + 1] = table[y * (w + 1) + x + 1] + row
      }
    let most = 0
    for (let y = 0; y + wh <= h; y += 2)
      for (let x = 0; x + ww <= w; x += 2)
        most = Math.max(
          most,
          table[(y + wh) * (w + 1) + x + ww] -
            table[y * (w + 1) + x + ww] -
            table[(y + wh) * (w + 1) + x] +
            table[y * (w + 1) + x],
        )
    return most / (ww * wh)
  }
  let n = 0
  const result = {
    share: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    red: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    frames: 0,
    mean: [] as number[],
  }
  return {
    result,
    canvas,
    look() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, raw)
      const a = light.past[n % rate],
        b = red.past[n++ % rate]
      let mean = 0
      for (let i = 0; i < all; i++) {
        light.sum[i] -= a[i]
        red.sum[i] -= b[i]
        a[i] = b[i] = 0
        const R = line[raw[i * 4]],
          G = line[raw[i * 4 + 1]],
          B = line[raw[i * 4 + 2]],
          l = 0.2126 * R + 0.7152 * G + 0.0722 * B
        mean += l
        change(light, a, i, l, l < 0.8 ? 1 : 0)
        change(red, b, i, Math.max(0, R - G - B) * 320, R > 0.8 * (R + G + B) ? 1 : 0)
        light.sum[i] += a[i]
        red.sum[i] += b[i]
      }
      result.frames++
      result.mean.push(mean / all)
      for (const [sum, share] of [
        [light.sum, result.share],
        [red.sum, result.red],
      ] as const)
        for (let k = 1; k < share.length; k++) {
          const s = worst(sum, k * 2)
          if (s > share[k]) share[k] = s
          if (!s) break
        }
    },
  }
}

const server = await preview({
    build: { outDir: arg('dist', 'dist') },
    preview: { port: 5000 + Math.floor(Math.random() * 900) },
    logLevel: 'error',
  }),
  bad: string[] = [],
  rows: Row[] = [],
  began = performance.now()
const visit = async ([place, at]: [string, At]) => {
  const browser = await launch()
  try {
    await look(await browser.newPage({ viewport: { width, height } }), place, at)
  } finally {
    await browser.close()
  }
}
async function look(page: Page, place: string, at: At) {
  watch(page, bad)
  page.setDefaultTimeout(300000)
  await page.addInitScript(o => localStorage.setItem('drowned-shift', JSON.stringify({ quality: 'high', ...o })), {
    fewerFlashes: fewer,
    shake,
  })
  await page.addInitScript(`window.counter = ${counter.toString()}`)
  await page.goto(server.resolvedUrls!.local[0] + '?check')
  await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 300000, polling: 100 })
  await page.evaluate(
    ([at, fewer, light]) => {
      const s = __shift,
        c = s.ctx,
        moon = c.scene
          .getObjectByName('lamps')!
          .children.find((l): l is DirectionalLight => (l as DirectionalLight).isDirectionalLight)!,
        spots = c.scene.getObjectByName('lamps')!.children.filter((l): l is SpotLight => (l as SpotLight).isSpotLight)
      s.hold()
      c.rules.step = () => {}
      const hide = () => {
        if (light) c.scene.getObjectByName('gun in hand')!.traverse(o => o.layers.set(9))
      }
      if (light) Object.defineProperty(c.weapons, 'zoom', { get: () => 1, set() {} })
      const stand = () => {
        s.start(5)
        c.world.setTide(0)
        hide()
        for (const d of c.world.doors) c.world.setDoor(d.id, true)
        let yaw = at[2] as number
        if (at === 'start') {
          c.player.position.copy(c.world.start.position)
          yaw = c.world.start.yaw
        } else if (typeof at === 'string') {
          const w = (c.world.windows.find(w => w.zone.startsWith(at) && (at !== 'slip' || w.open)) ??
              c.world.windows.find(w => w.open))!,
            x = w.inside.x - w.outside.x,
            z = w.inside.z - w.outside.z,
            l = Math.hypot(x, z)
          c.player.position.set(w.inside.x + (x / l) * 1.2, w.inside.y, w.inside.z + (z / l) * 1.2)
          yaw = Math.atan2(x, z)
        } else c.player.position.set(at[0], at[3] ?? 0, at[1])
        window.stood = c.player.position.clone()
        s.input.bot = window.bot = { move: { x: 0, y: 0 }, held: new Set(), tap: new Set(), yaw, pitch: 0 }
      }
      const until = (tide: number, found: () => boolean, most: number, before = 0.1) => {
        stand()
        c.world.setTide(tide)
        s.run(1)
        s.draw(0)
        s.run(15)
        let n = 0
        while (!found() && n++ < most * 60) s.run(1 / 60, 60)
        if (n > most * 60) return false
        const t = c.now
        stand()
        c.world.setTide(tide)
        s.run(t - before, 20)
        return true
      }
      window.scene = (name, place) => {
        window.begin = () => {}
        if (name === 'storm') {
          let dark = 1e9,
            was = 1e9
          return until(
            1,
            () => {
              const l = moon.intensity,
                up = l > dark * (fewer ? 1.3 : 4) && was < dark * 1.3
              dark = Math.min(dark, l)
              was = l
              return up
            },
            240,
            fewer ? 0.8 : 0.1,
          )
            ? fewer
              ? 80
              : 40
            : 0
        }
        if (name === 'stutter') {
          let last = 0,
            turns: number[] = []
          return until(
            1,
            () => {
              const l = spots.reduce((a, b) =>
                b.intensity && b.position.distanceTo(c.player.position) < a.position.distanceTo(c.player.position)
                  ? b
                  : a,
              ).intensity
              if (last && Math.abs(l - last) > last * 0.3) turns.push(c.now)
              last = l
              turns = turns.filter(t => c.now - t < 1)
              return turns.length >= 4
            },
            240,
            1.1,
          )
            ? 66
            : 0
        }
        stand()
        s.run(1.5)
        if (name === 'power') {
          window.begin = () => c.bus.emit('tide:start', { tide: 1, total: 0 })
          return 104
        }
        if (name === 'tide') {
          c.world.setTide(1)
          s.run(8)
          return 250
        }
        if (name === 'blast') {
          const e = c.player.eye(c.player.position.clone()),
            d = c.player.look(c.player.position.clone()),
            hit = c.world.ray(e, d, 5)
          e.addScaledVector(d, hit ? hit.distance - 0.4 : 5)
          e.y = 0.6
          window.begin = () => c.bus.emit('blast', { at: e, radius: 3.4, weapon: 'flare' })
          return 100
        }
        if (name === 'last') {
          const e = c.player.eye(c.player.position.clone()),
            d = e.clone()
          let far = 0,
            way = 0
          for (let i = 0; i < 24; i++) {
            const a = (i * Math.PI) / 12,
              hit = c.world.ray(e, d.set(-Math.sin(a), 0, -Math.cos(a)), 11),
              l = Math.min(8, (hit ? hit.distance : 11) - 1.5)
            if (l > far && c.world.zoneAt(e.clone().addScaledVector(d, l)) !== null) {
              far = l
              way = a
            }
          }
          window.bot.yaw = way - c.player.yaw
          s.run(0.5)
          s.draw(0)
          e.x -= Math.sin(way) * far
          e.z -= Math.cos(way) * far
          e.y -= 0.2
          c.settings.cinematic = true
          window.begin = () => c.bus.emit('moment', { kind: 'last', at: e, safe: true })
          return 190
        }
        if (name === 'blood') {
          const e = c.player.eye(c.player.position.clone()),
            dir = c.player.look(c.player.position.clone()),
            point = e.clone().addScaledVector(dir, 1.4),
            hit = { id: 1, part: 'head' as const, point, dir, weapon: 'smg' }
          const down = c.world.ray(e.clone().addScaledVector(dir, 2.6), dir.clone().set(0, -1, 0), 4),
            land = down && { id: 1, at: down.point, surface: down.surface, speed: 6 }
          window.begin = () => {}
          window.bleed = i => {
            if (i % 4) return
            const lethal = i % 20 === 16
            c.bus.emit('zombie:hit', { ...hit, damage: 30, lethal })
            if (lethal) c.bus.emit('zombie:die', { ...hit, by: 'gun', gibbed: true })
            if (land && i > 20 && i % 20 === 8)
              for (const part of ['body', 'hand', 'hand', 'knee', 'knee'] as const)
                c.bus.emit('zombie:land', { ...land, part })
          }
          return 80
        }
        if (name === 'opening') {
          if (place !== 'hall') return 0
          c.settings.cinematic = true
          window.begin = () => s.start(5, true)
          return 340
        }
        const own = (window.own ??= {
          near: c.zombies.near.bind(c.zombies),
          ray: c.zombies.ray.bind(c.zombies),
          pin: c.zombies.pin?.bind(c.zombies),
          damage: c.zombies.damage.bind(c.zombies),
        })
        Object.assign(c.zombies, own)
        if (name.endsWith('-meat')) {
          const e = c.player.eye(c.player.position.clone()),
            d = c.player.look(c.player.position.clone()),
            v = () => e.clone(),
            one: ZombieHit = {
              id: 1,
              part: 'torso',
              point: e.clone().addScaledVector(d, 1.05),
              normal: d.clone().negate(),
              distance: 1.05,
            }
          let cuts = 0
          c.zombies.near = c.zombies.ray = () => [
            { ...one, part: cuts % 5 === 4 ? 'head' : 'torso', point: v().copy(one.point) },
          ]
          c.zombies.pin = () => {}
          c.zombies.damage = (h, damage, o) => {
            const lethal = ++cuts % 10 === 0,
              hit = { id: 1, part: h.part, point: h.point, dir: o.dir, weapon: o.weapon }
            c.bus.emit('zombie:hit', { ...hit, damage, lethal })
            if (lethal) c.bus.emit('zombie:die', { ...hit, by: 'melee', gibbed: true })
          }
        }
        const [gun, aimed] = name.split('-')
        c.weapons.give(gun)
        if (aimed === 'aimed') window.bot.held.add('aim')
        if (aimed === 'tide') {
          c.world.setTide(1)
          s.run(6)
        }
        if (aimed === 'wet') {
          if (!/^slip/.test(c.world.zoneAt(c.player.position) ?? '')) return 0
          s.run(20)
        }
        s.run(1.5)
        hide()
        return aimed === 'tide' ? 250 : c.weapons.stats[gun].kind === 'melee' ? 150 : gun === 'flare' ? 160 : 72
      }
    },
    [at, fewer, light] as const,
  )
  for (const scene of SCENES) {
    const r = await page.evaluate(
      async ([scene, moment, place]) => {
        const s = __shift,
          frames = window.scene(scene, place)
        const at = s.ctx.player.position,
          where = (p: Vector3) =>
            p
              .toArray()
              .map(v => v.toFixed(2))
              .join()
        if (at.distanceTo(window.stood) > 0.5)
          throw new Error(`the player was put at ${where(window.stood)} and is at ${where(at)}`)
        if (!frames) return null
        const stats = s.ctx.weapons.stats[scene.split('-')[0]],
          gun = !!stats,
          tap = scene.endsWith('-tapped') ? 31 : 8,
          still = scene === 'last' || scene === 'opening',
          slow = !gun && scene !== 'blast' && scene !== 'blood' && !still,
          count = window.counter(slow ? 30 : 60)
        if (!gun && scene !== 'power' && scene !== 'blast' && !still) s.draw(0)
        for (let i = 0; i < 3; i++) s.draw(0.001)
        let shown = 0
        const began = s.ctx.now
        count.look()
        window.begin()
        for (let i = 0; i < frames; i++) {
          if (gun) {
            if (i === 4 || (!stats.auto && i % tap === 4)) {
              window.bot.held.add('fire')
              window.bot.tap.add('fire')
            } else if (!stats.auto) window.bot.held.delete('fire')
          }
          if (gun && moment && i === 5) s.ctx.bus.emit('moment', { kind: 'multi', at, safe: false })
          if (scene === 'blood') window.bleed(i)
          if (slow) s.run(1 / 60, 60)
          s.draw(1 / 60)
          if (s.ctx.fx.shot) shown++
          count.look()
          if (i % 10 === 9) await new Promise(r => setTimeout(r))
        }
        const took = s.ctx.now - began
        if (scene.endsWith('tide') && took < 4)
          throw new Error(`${scene} took ${took.toFixed(2)} s, and the red lamp needs 4 for one turn`)
        window.bot.held.clear()
        return still && !shown ? null : count.result
      },
      [scene, moment, place] as const,
    )
    if (!r) {
      rows.push({ place, scene, missing: true })
      continue
    }
    if (Math.min(...r.mean) === 0) bad.push(`${place}, ${scene}: a picture was black, so this counts for nothing`)
    const most = (share: number[]) => share.reduce((m, v, k) => (k && v >= 0.25 ? k : m), 0),
      flashes = most(r.share),
      red = most(r.red)
    if (process.argv.includes('--loud'))
      console.log(
        `  ${((performance.now() - began) / 1000).toFixed(0)} s: ${place} ${scene} ${flashes} ${r.share.map(v => Math.round(v * 100)).join(' ')}, red ${red} ${r.red.map(v => Math.round(v * 100)).join(' ')}`,
      )
    rows.push({
      place,
      scene,
      flashes,
      red,
      reds: r.red,
      one: r.share[1],
      over: r.share[4],
      share: r.share,
      mean: [Math.min(...r.mean), Math.max(...r.mean)],
      fine: flashes <= 3 && red <= 3,
    })
  }
}
try {
  const next = [...PLACES]
  await Promise.all(
    [0, 1, 2].map(async () => {
      while (next.length) await visit(next.shift()!)
    }),
  )
} finally {
  await server.close()
}

const pc = (v: number) => String(Math.round(v * 100)).padStart(4) + ' %'
console.log(
  `${fewer ? 'fewer flashes, ' : ''}${light ? 'light only, ' : shake === 1 ? '' : `camera shake ${shake}, `}${width} by ${height}. In the worst second and the worst window of 10 degrees: how many flashes a quarter of it gets (3 at most), and how much of it gets one, and more than three`,
)
for (const s of SCENES)
  for (const [p] of PLACES) {
    const r = rows.find(r => r.scene === s && r.place === p)
    if (r)
      console.log(
        r.missing
          ? `--   ${s.padEnd(15)}${p.padEnd(8)} did not happen`
          : `${r.fine ? 'ok ' : 'OVER'} ${s.padEnd(15)}${p.padEnd(8)}${String(r.flashes).padStart(2)}   one ${pc(r.one)}   more than three ${pc(r.over)}   red ${r.red}, more than three ${pc(r.reds[4])}   light of the picture ${r.mean.map(m => m.toFixed(3)).join(' to ')}`,
      )
  }
if (arg('json')) writeFileSync(arg('json')!, JSON.stringify(rows, null, 1))
if (bad.length) console.log('errors:\n' + bad.slice(0, 5).join('\n'))
process.exitCode = bad.length || rows.some(r => !r.missing && !r.fine) ? 1 : 0
