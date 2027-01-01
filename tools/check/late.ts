import assert from 'node:assert/strict'
import type { Request } from 'playwright-core'
import type { Bot } from '../../src/core/input.ts'
import { guard, watch } from '../browser.ts'
import { at, type Game } from './game.ts'

export async function late({ browser, url, drowned, ok }: Game): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } }),
    wrong: string[] = []
  watch(page, wrong)
  await guard(page, wrong)
  let last = performance.now(),
    held = 0
  const map = /\/world\//,
    rest = (r: Request) => {
      if (!map.test(r.url())) last = performance.now()
    }
  page.on('request', rest)
  page.on('requestfinished', rest)
  await page.route(map, async route => {
    held++
    while (performance.now() - last < 1500) await new Promise(r => setTimeout(r, 100))
    await route.fallback()
  })
  await page.goto(url + '?check')
  await at(page, 'menu')
  const r = await page.evaluate(() => {
    const s = __shift,
      c = s.ctx,
      guns = Object.keys(c.weapons.stats).filter(w => w !== 'knife')
    s.hold()
    s.start(5)
    s.run(8)
    const bot: Bot = (s.input.bot = { move: { x: 0, y: 0 }, held: new Set(), tap: new Set(), yaw: 0, pitch: 0 })
    for (const gun of guns) {
      c.weapons.give(gun)
      bot.yaw = (Math.PI * 2) / guns.length
      s.run(1 / 60)
      bot.yaw = 0
      s.run(1)
      s.frame(1 / 60, true)
    }
    return { guns: guns.length, drowned: c.zombies.alive }
  })
  assert.ok(
    held && r.guns && (r.drowned || !drowned),
    `${held} files of the map held back, ${r.guns} guns, ${r.drowned} drowned`,
  )
  assert.deepEqual(
    wrong.map(e => {
      const name = /Material Name: (.*)/.exec(e)
      return name ? `${name[1]}: ${/ERROR: .*/.exec(e)?.[0]}` : e
    }),
    [],
    'an error when the map comes last',
  )
  await ok('draws every gun and the room when the map comes last', page)
  await page.close()
}
