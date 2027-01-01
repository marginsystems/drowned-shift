// How long a picture takes on the graphics card of this machine. Run `npm run build` first, plug a laptop in and leave the window in front.
//   node tools/frames.ts [--size 1440x900] [--sharp 1] [--quality high,low] [--play 60] [--software] [--json file]
// First still scenes: each picture is waited for until the card has really drawn it, so the time is that of the game and the card one after
// the other, and a little more than in play. Then the pilot plays for --play seconds of real time, and every picture that comes late is counted.
// --sharp is the number of points of the canvas for each point of the window: 2 on most laptops of Apple. --software tries the tool out
// on a machine without a card.
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { launch, watch } from './browser.ts'

interface Row {
  name: string
  middle: number
  slow: number
  calls: number
  triangles: number
  up: number
  inside: number
}
interface Played {
  quality: string
  pictures: number
  middle: number
  slow: number
  longest: number
  late: string[]
  away: number
}

const arg = <T extends string | number | undefined = undefined>(name: string, or?: T) => {
  const i = process.argv.indexOf('--' + name)
  return (i < 0 ? or : process.argv[i + 1]) as string | T
}
const software = process.argv.includes('--software'),
  [width, height] = arg('size', '1440x900').split('x').map(Number),
  sharp = Number(arg('sharp', 1)),
  play = Number(arg('play', 60))
const server = await preview({ preview: { port: 5214 }, logLevel: 'warn' }),
  bad: string[] = [],
  out = {
    size: `${width}x${height}`,
    sharp,
    card: '',
    still: [] as { quality: string; menu: number; rows: Row[] }[],
    play: [] as Played[],
  }
const browser = software
  ? await launch()
  : await chromium
      .launch({
        ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
        headless: false,
        args: ['--mute-audio', '--ignore-gpu-blocklist'],
      })
      .catch((e: Error) => {
        console.error(
          `Chrome does not open a window here. It needs a screen, and CHROME says where it is if it is not found by itself.\n${e.message.split('\n')[0]}`,
        )
        process.exit(1)
      })

for (const quality of arg('quality', 'high,low').split(',')) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: sharp })
  watch(page, bad)
  await page.addInitScript(q => {
    try {
      localStorage.setItem('drowned-shift', JSON.stringify({ quality: q, muted: true }))
    } catch {
      /* then it stays as it is */
    }
  }, quality)
  const began = Date.now()
  await page.goto(server.resolvedUrls!.local[0] + '?check&seed=2')
  await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 180000, polling: 50 })
  const menu = (Date.now() - began) / 1000
  out.card ||= await page.evaluate(() => {
    const gl = __shift.ctx.renderer.getContext(),
      x = gl.getExtension('WEBGL_debug_renderer_info')
    return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  })
  if (/swiftshader|llvmpipe|software|basic render/i.test(out.card) && !software) {
    console.error(`This browser draws in software (${out.card}). The numbers would say nothing about a graphics card.`)
    process.exitCode = 1
    break
  }
  console.log(`\n${out.card}\n${quality}, ${width} x ${height} at ${sharp}, menu after ${menu.toFixed(1)} s\n`)

  const still = await page.evaluate(software => {
    const s = __shift,
      c = s.ctx,
      gl = c.renderer.getContext(),
      one = new Uint8Array(4),
      rows: Row[] = [],
      warm = software ? 1 : 40,
      count = software ? 3 : 160
    // Reading a point of the canvas waits until the card is done with everything before it.
    const picture = () => {
      const t = performance.now()
      s.draw(1 / 60)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one)
      return performance.now() - t
    }
    const scene = (name: string, x: number, z: number, yaw: number, more?: () => (i: number) => void) => {
      s.hold()
      s.start(2)
      for (const d of c.world.doors) c.world.setDoor(d.id, true)
      const stay = () => {
        c.player.position.set(x, 0, z)
        c.player.velocity.set(0, 0, 0)
        c.player.yaw = yaw
        c.player.pitch = 0
        c.player.health = c.player.maxHealth
      }
      stay()
      s.run(0.3)
      const each = more?.() ?? (() => {}),
        ms: number[] = []
      for (let i = 0; i < warm + count; i++) {
        stay()
        each(i)
        const t = picture()
        if (i >= warm) ms.push(t)
      }
      ms.sort((a, b) => a - b)
      const { calls, triangles } = c.renderer.info.render
      rows.push({
        name,
        middle: ms[ms.length >> 1],
        slow: ms[Math.floor(ms.length * 0.95)],
        calls,
        triangles,
        up: c.zombies.alive,
        inside: c.zombies.list.filter(z => ['chase', 'attack', 'stagger'].includes(z.state)).length,
      })
    }
    // Two dozen of them. The boards are gone, or they would stand outside and hardly be seen, and after half a minute most are in the rooms.
    const crowd = () => {
      let n = 0
      const w = c.world.windows,
        top = () => {
          while (
            c.zombies.alive < 24 &&
            c.zombies.spawn(w[n++ % w.length], { health: 1e6, gait: n % 3 ? 'walk' : 'run', damage: 0 }) !== null
          );
        }
      for (const id of c.rules.boards.keys()) (c.rules.boards as Map<string, number>).set(id, 0)
      for (let i = 0; i < 30; i++) {
        c.player.health = c.player.maxHealth
        top()
        s.run(1)
      }
      return top
    }
    scene('packing floor', -6, -4, 0.6)
    scene('cold store', -15.5, 6, 2.65)
    scene('boiler house', 10, 11, 0.6)
    scene('slipway', 12, 0, 0.4)
    scene('packing floor, 24 of them', -6, -4, 0.6, crowd)
    scene('slipway, 24 of them', 12, 0, 0.4, crowd)
    return rows
  }, software)
  console.log(
    '| scene | middle | slowest twentieth | draw calls | triangles | up, inside |\n| --- | --- | --- | --- | --- | --- |',
  )
  for (const r of still)
    console.log(
      `| ${r.name} | ${r.middle.toFixed(1)} ms | ${r.slow.toFixed(1)} ms | ${r.calls} | ${r.triangles} | ${r.up ? `${r.up}, ${r.inside}` : 0} |`,
    )
  out.still.push({ quality, menu, rows: still })

  if (play > 0) {
    const r = await page.evaluate(async play => {
      const s = __shift
      s.start(3)
      s.pilot(true, { help: true, seed: 3 })
      s.hold(false)
      const gaps: number[] = [],
        late: string[] = []
      let away = 0
      const from = performance.now()
      let last = from
      await new Promise<void>(done =>
        requestAnimationFrame(function next() {
          const now = performance.now(),
            gap = now - last
          last = now
          gaps.push(gap)
          if (document.body.dataset.screen !== 'play') away++
          if (gap > 34) late.push(`${gap.toFixed(0)} ms at ${s.ctx.now.toFixed(0)} s, tide ${s.ctx.rules.tide}`)
          if (now - from < play * 1000) requestAnimationFrame(next)
          else done()
        }),
      )
      s.hold()
      s.pilot(false)
      gaps.shift()
      gaps.sort((a, b) => a - b)
      return {
        pictures: gaps.length,
        middle: gaps[gaps.length >> 1],
        slow: gaps[Math.floor(gaps.length * 0.99)],
        longest: gaps.at(-1)!,
        late,
        away,
      }
    }, play)
    console.log(
      `\n${play} s of play: ${(r.pictures / play).toFixed(0)} pictures a second, middle ${r.middle.toFixed(1)} ms, slowest hundredth ${r.slow.toFixed(1)} ms, longest ${r.longest.toFixed(0)} ms`,
    )
    if (r.away)
      console.log(
        `The game stood in another screen for ${r.away} of these pictures, so do not use this line. Leave the window in front, and run it again.`,
      )
    console.log(
      r.late.length
        ? `${r.late.length} came later than two pictures of 60 a second: ${r.late.slice(0, 12).join('; ')}`
        : 'none came later than two pictures of 60 a second',
    )
    out.play.push({ quality, ...r })
  }
  await page.close()
}
await browser.close()
await server.close()
if (arg('json')) writeFileSync(arg('json')!, JSON.stringify(out, null, 1))
if (bad.length) {
  console.error(bad.join('\n'))
  process.exitCode = 1
}
