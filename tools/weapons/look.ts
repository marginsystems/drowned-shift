// Pictures of a weapon in the hand from dev/player.html, at 1440 x 900: node tools/weapons/look.ts <out folder> [weapon ...]
// Each one at the hip, aimed, on the frame of a shot, in the middle of a reload, sprinting and with the knife out.
import { mkdirSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { createServer } from 'vite'
import { launch, watch } from '../browser.ts'
import type { DevWindow } from './dev.d.ts'
declare const window: DevWindow
const [out = 'shots', ...only] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const server = await createServer({ server: { port: 5212 }, logLevel: 'warn' })
await server.listen()
const browser = await launch(),
  bad: string[] = []
async function pose(page: Page, id: string) {
  const go = page.evaluate.bind(page),
    shot = (name: string) => page.screenshot({ path: `${out}/${id}-${name}.png` })
  await go(id => {
    const { dev } = window
    dev.keys.clear()
    dev.ctx.player.reset()
    dev.ctx.weapons.reset()
    dev.ctx.weapons.give(id)
    dev.run(150)
  }, id)
  await shot('1-hip')
  await go(() => {
    const { dev } = window
    dev.keys.press('aim')
    dev.run(60)
  })
  await shot('2-aim')
  await go(() => {
    const { dev } = window
    dev.keys.press('fire')
    dev.run(1)
  })
  await shot('3-aim-fire')
  await go(() => {
    const { dev } = window
    dev.keys.clear()
    dev.run(150)
    dev.keys.press('fire')
    dev.run(1)
  })
  await shot('4-hip-fire')
  await go(() => {
    const { dev } = window
    dev.run(3)
  })
  await shot('5-kick')
  await go(() => {
    const { dev } = window
    dev.keys.clear()
    if (dev.ctx.weapons.slots[dev.ctx.weapons.active]!.mag) {
      dev.run(60)
      dev.keys.tap('reload')
    }
  })
  for (const [i, part] of [0.2, 0.45, 0.7].entries()) {
    await go(part => {
      const { dev } = window,
        w = dev.ctx.weapons
      for (let i = 0; i < 600 && w.reloading < part; i++) dev.advance(1 / 60, false)
      dev.run(1)
    }, part)
    await shot(`6-reload-${i + 1}`)
  }
  await go(() => {
    const { dev } = window
    dev.run(400)
    dev.keys.press('sprint')
    dev.keys.input.move.y = 1
    dev.run(40)
  })
  await shot('7-sprint')
  await go(() => {
    const { dev } = window
    dev.keys.clear()
    dev.run(90)
    dev.keys.tap('melee')
    dev.run(8)
  })
  await shot('8-knife')
}
try {
  const open = async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    watch(page, bad)
    await page.goto(server.resolvedUrls!.local[0] + 'dev/player.html?hold')
    await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 60000 })
    return page
  }
  const first = await open(),
    guns = only.length ? only : await first.evaluate(() => Object.keys(window.dev.ctx.weapons.stats)),
    left = [...guns]
  // Three at a time: drawing without a graphics card keeps a core busy.
  await Promise.all(
    [first, ...(await Promise.all(Array.from({ length: Math.min(2, left.length - 1) }, open)))].map(async page => {
      for (let id: string | undefined; (id = left.shift());) await pose(page, id)
    }),
  )
  if (bad.length) throw new Error(bad.join('\n'))
  console.log('ok ', guns.join(' '))
} finally {
  await browser.close()
  await server.close()
}
