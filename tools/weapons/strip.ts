// How a shot feels, frame by frame: node tools/weapons/strip.ts <out folder> [--no-pictures] [--high] [weapon ...]
// Every gun in the real game, at the hip and aimed: one picture each 16 ms from the click to the end of the recovery, and a table.
//   first    how much of the whole kick the frame of the click shows (gun up, gun back, view up)
//   peak     degrees the gun turns up, millimetres it comes back, degrees the view goes up
//   rest     ms until gun and view stay within a tenth of the peak   swing  how far it falls past its place, in percent of the peak
//   hidden   how much of the target the gun covers: at rest, at most, and when the next shot could go
//   burst    the same just before each of eight shots as fast as the gun can, for someone who pulls the climb down, and how far the sights are off by then
import { mkdirSync, writeFileSync } from 'node:fs'
import type { Browser } from 'playwright-core'
import type { BufferGeometry, Material, Mesh, Object3D, Vector3 } from 'three'
import { createServer } from 'vite'
import { launch, watch } from '../browser.ts'
type Solid = Mesh<BufferGeometry, Material>
interface Job {
  id: string
  aimed: boolean
  plain: boolean
}
/** How far the gun and the view are from rest in one frame. */
interface Frame {
  up: number
  back: number
  view: number
  side: number
  hidden: number
}
type Row = Record<string, string | number> & { gun: string }
const plain = process.argv.includes('--no-pictures'),
  [out = 'shots', ...only] = process.argv.slice(2).filter(a => !a.startsWith('--'))
mkdirSync(out, { recursive: true })
const server = await createServer({ server: { port: 5217 }, logLevel: 'error' })
await server.listen()
const browsers: Browser[] = [],
  bad: string[] = [],
  rows: Row[] = []
const play = ({ id, aimed, plain }: Job) => {
  const { ctx, input } = __shift,
    { player, weapons, zombies, camera } = ctx,
    s = weapons.stats[id],
    every = 60 / s.rpm,
    deg = 180 / Math.PI,
    tick = 1 / 60 + 1e-7 // the loop of the game itself, hit stop and all
  __shift.hold()
  __shift.start(7)
  __shift.hold()
  player.hurt = () => {}
  const bot = (input.bot = { move: { x: 0, y: 0 }, held: new Set(), tap: new Set(), yaw: 0, pitch: 0 })
  if (id !== 'sidearm') weapons.give(id)
  const near = () =>
    zombies.list
      .filter(z => z.state === 'chase' || z.state === 'attack')
      .map(z => z.position.clone().sub(player.position))
      .sort((a, b) => a.length() - b.length())[0]
  for (let i = 0; i < 300 && !(near()?.length() < 7); i++) __shift.run(0.25, 60)
  const face = () => {
    const d = near()
    if (d) {
      player.yaw = Math.atan2(-d.x, -d.z)
      player.pitch = Math.atan2(-0.22, d.length())
    }
  }
  if (aimed) bot.held.add('aim')
  __shift.run(1.4, 60)
  face()
  __shift.run(1 / 60, 60)
  __shift.frame(tick, true)
  const arm = ctx.scene.getObjectByName('gun in hand')!.children[0],
    V = camera.position.constructor as typeof Vector3,
    view = () => camera.getWorldDirection(new V())
  const first = view(),
    rest = { up: arm.rotation.x, back: arm.position.z, side: arm.rotation.y }
  const right = new V().setFromMatrixColumn(camera.matrixWorld, 0),
    high = new V().setFromMatrixColumn(camera.matrixWorld, 1),
    spots: Vector3[] = [],
    seen2 = new Float32Array(200)
  for (let y = -4; y <= 4; y++)
    for (let x = -4; x <= 4; x++)
      if (x * x + y * y <= 17)
        spots.push(
          first
            .clone()
            .addScaledVector(right, (x / 4) * 0.038)
            .addScaledVector(high, (y / 4) * 0.038),
        )
  // Every triangle of the gun on screen, seen with its own field of view, against the points of the target.
  const hidden = (pulled?: boolean) => {
    if (pulled) {
      const now = view(),
        r = new V().setFromMatrixColumn(camera.matrixWorld, 0),
        h = new V().setFromMatrixColumn(camera.matrixWorld, 1)
      let i = 0
      for (let y = -4; y <= 4; y++)
        for (let x = -4; x <= 4; x++)
          if (x * x + y * y <= 17)
            spots[i++]
              .copy(now)
              .addScaledVector(r, (x / 4) * 0.038)
              .addScaledVector(h, (y / 4) * 0.038)
    }
    const grown = Math.tan(camera.fov / deg / 2) / Math.tan(52 / deg / 2),
      back = camera.matrixWorldInverse,
      v = new V(),
      hit = new Set()
    let l = 9,
      r = -9,
      d = 9,
      u = -9
    spots.forEach((p, i) => {
      v.copy(p).transformDirection(back)
      const x = (seen2[i * 2] = v.x / -v.z / grown),
        y = (seen2[i * 2 + 1] = v.y / -v.z / grown)
      l = Math.min(l, x)
      r = Math.max(r, x)
      d = Math.min(d, y)
      u = Math.max(u, y)
    })
    arm.updateWorldMatrix(true, true)
    arm.traverseVisible(((o: Solid) => {
      if (!o.isMesh || o.material.transparent || o.material.blending === 2) return
      const at = o.geometry.attributes.position,
        ix = o.geometry.index,
        m = o.matrixWorld.clone().premultiply(back),
        P = new Float32Array(at.count * 3)
      for (let i = 0; i < at.count; i++) {
        v.fromBufferAttribute(at, i).applyMatrix4(m)
        const z = -v.z
        P[i * 3] = v.x / z
        P[i * 3 + 1] = v.y / z
        P[i * 3 + 2] = z
      }
      for (let i = 0, n = ix ? ix.count : at.count; i < n; i += 3) {
        const a = (ix ? ix.getX(i) : i) * 3,
          b = (ix ? ix.getX(i + 1) : i + 1) * 3,
          c = (ix ? ix.getX(i + 2) : i + 2) * 3
        if (P[a + 2] < 0.02 || P[b + 2] < 0.02 || P[c + 2] < 0.02) continue
        const ax = P[a],
          ay = P[a + 1],
          bx = P[b],
          by = P[b + 1],
          cx = P[c],
          cy = P[c + 1]
        if (
          Math.max(ax, bx, cx) < l ||
          Math.min(ax, bx, cx) > r ||
          Math.max(ay, by, cy) < d ||
          Math.min(ay, by, cy) > u
        )
          continue
        for (let k = 0; k < spots.length; k++) {
          const x = seen2[k * 2],
            y = seen2[k * 2 + 1],
            e = (bx - ax) * (y - ay) - (by - ay) * (x - ax),
            f = (cx - bx) * (y - by) - (cy - by) * (x - bx),
            g = (ax - cx) * (y - cy) - (ay - cy) * (x - cx)
          if ((e >= 0 && f >= 0 && g >= 0) || (e <= 0 && f <= 0 && g <= 0)) hit.add(k)
        }
      }
    }) as (o: Object3D) => void)
    return hit.size / spots.length
  }
  const state = () => ({
    up: (arm.rotation.x - rest.up) * deg,
    back: (arm.position.z - rest.back) * 1000,
    view: Math.asin(Math.max(-1, Math.min(1, view().dot(high)))) * deg,
    side: (arm.rotation.y - rest.side) * deg,
  })
  const start = hidden(),
    list: Frame[] = [],
    tiles: HTMLCanvasElement[] = [],
    canvas = document.querySelector<HTMLCanvasElement>('#world')!,
    W = 300,
    H = Math.round((W * canvas.height) / canvas.width),
    n = Math.ceil(Math.max(0.42, Math.min(every, 1)) * 60) + 4
  bot.tap.add('fire')
  for (let i = 0; i < n; i++) {
    __shift.frame(tick, !plain)
    list.push({ ...state(), hidden: hidden() })
    if (!plain) {
      const c = document.createElement('canvas')
      c.width = W
      c.height = H
      c.getContext('2d')!.drawImage(canvas, 0, 0, W, H)
      tiles.push(c)
    }
  }
  const most = (k: keyof Frame) => list.reduce((m, f) => Math.max(m, Math.abs(f[k])), 0),
    calm = (k: keyof Frame) => {
      const p = most(k)
      let last = 0
      list.forEach((f, i) => {
        if (Math.abs(f[k]) > p * 0.1) last = i + 1
      })
      return Math.round((last * 1000) / 60)
    }
  const swing = (k: keyof Frame) =>
      Math.round((-Math.min(0, ...list.slice(1).map(f => f[k] * Math.sign(list[0][k] || 1))) / most(k)) * 100),
    part = (k: keyof Frame) => Math.round((Math.abs(list[0][k]) / most(k)) * 100)
  const next = list[Math.min(list.length - 1, Math.max(0, Math.ceil(every * 60) - 1))],
    pc = (v: number) => Math.round(v * 100)
  let burst = ''
  if (s.mag >= 5) {
    weapons.refill()
    __shift.run(1.2, 60)
    const seen: number[] = [],
      off: number[] = []
    bot.held.add('fire')
    let at = 0,
      shots = 0
    ctx.bus.on('weapon:fire', () => {
      shots++
    })
    for (let i = 0; i < 900 && shots < Math.min(9, s.mag); i++) {
      const was = shots,
        late = shots && ctx.now - at >= every - 1.6 / 60,
        f = late && state(),
        h = late && hidden(true)
      if (!s.auto) bot.tap.add('fire')
      __shift.frame(tick, false)
      if (shots > was) {
        if (late) {
          seen.push(h as number)
          off.push(Math.abs((f as ReturnType<typeof state>).up))
        }
        at = ctx.now
      }
    }
    bot.held.delete('fire')
    burst = seen.length
      ? `${pc(seen.reduce((a, b) => a + b, 0) / seen.length)}% (most ${pc(Math.max(...seen))}%), ${Math.max(...off).toFixed(1)} deg`
      : 'none'
  }
  const row = {
    gun: id + (aimed ? ' aimed' : ''),
    'next ms': Math.round(every * 1000),
    'first %': `${part('up')}/${part('back')}/${part('view')}`,
    peak: `${most('up').toFixed(1)}/${most('back').toFixed(0)}/${most('view').toFixed(1)}`,
    'rest ms': `${calm('up')}/${calm('back')}/${calm('view')}`,
    'swing %': `${swing('up')}/${swing('back')}/${swing('view')}`,
    'hidden %': `${pc(start)}/${pc(most('hidden'))}/${pc(next.hidden)}`,
    burst,
  }
  if (plain) return { row }
  const wide = 8,
    sheet = document.createElement('canvas')
  sheet.width = W * wide
  sheet.height = H * Math.ceil(tiles.length / wide)
  const g = sheet.getContext('2d')!
  g.font = '13px sans-serif'
  g.fillStyle = '#fff'
  tiles.forEach((t, i) => {
    const x = (i % wide) * W,
      y = Math.floor(i / wide) * H
    g.drawImage(t, x, y)
    g.fillText(`${Math.round(((i + 1) * 1000) / 60)} ms`, x + 6, y + 15)
  })
  return { row, picture: sheet.toDataURL('image/jpeg', 0.88).split(',')[1] }
}
try {
  const open = async () => {
    const browser = await launch()
    browsers.push(browser)
    const page = await browser.newPage({ viewport: { width: 480, height: 300 } })
    watch(page, bad)
    await page.addInitScript(
      q => {
        try {
          localStorage.setItem('drowned-shift', JSON.stringify({ quality: q, muted: true }))
        } catch {}
      },
      process.argv.includes('--high') ? 'high' : 'low',
    )
    await page.goto(server.resolvedUrls!.local[0] + '?check&seed=7')
    await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 200000, polling: 200 })
    return page
  }
  const one = await open(),
    ids = only.length ? only : await one.evaluate(() => Object.keys(__shift.ctx.weapons.stats)),
    left = ids.flatMap((id): [string, boolean][] => [
      [id, false],
      [id, true],
    ])
  await Promise.all(
    [one, ...(await Promise.all(Array.from({ length: Math.min(2, ids.length - 1) }, open)))].map(async page => {
      for (let job: [string, boolean] | undefined; (job = left.shift());) {
        const { row, picture } = await page.evaluate(play, { id: job[0], aimed: job[1], plain })
        rows.push(row)
        if (picture) writeFileSync(`${out}/${row.gun.replace(' ', '-')}.jpg`, Buffer.from(picture, 'base64'))
      }
    }),
  )
  const order = (r: Row) => ids.indexOf(r.gun.split(' ')[0]) * 2 + (r.gun.includes(' ') ? 1 : 0)
  rows.sort((a, b) => order(a) - order(b))
  const heads = Object.keys(rows[0])
  console.log('| ' + heads.join(' | ') + ' |\n|' + heads.map(() => ' --- |').join(''))
  for (const r of rows) console.log('| ' + heads.map(h => r[h]).join(' | ') + ' |')
  if (bad.length) throw new Error([...new Set(bad)].join('\n'))
} finally {
  for (const b of browsers) await b.close()
  await server.close()
}
