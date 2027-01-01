import type { ZombieView } from '../../../src/contract.ts'
import type { Bench } from './bench.ts'
import { overlaps } from './overlaps.ts'

export async function room({ open, same }: Bench): Promise<void> {
  await Promise.all(
    [
      [844, 390],
      [667, 375],
      [932, 430],
      [1024, 768],
      [1280, 720],
      [1440, 900],
      [768, 480],
      [420, 700],
      [320, 568],
      [360, 640],
      [390, 844],
      [412, 915],
      [768, 1024],
    ].map(async ([width, height]) => {
      const phone = width !== 1280 && width !== 1440 && height !== 480 && width !== 420,
        page = await open('play', { viewport: { width, height }, hasTouch: phone, isMobile: phone })
      await page.evaluate(() => {
        const { fake } = window,
          { ctx } = fake
        fake.busy()
        fake.combo(15, 99)
        Object.assign(ctx.weapons.slots[1]!, { mag: 0, level: 3 })
        ctx.rules.prompt = {
          id: 'x',
          kind: 'weapon',
          label: 'Overhaul the Longshoreman to hit harder',
          cost: 12000,
          can: false,
          hold: 1.8,
        }
        fake.run(0.6)
      })
      await page.waitForTimeout(700)
      for (const what of [
        'news and card',
        'help',
        'something learned',
        'a tide comes in',
        'a tide was held',
        'the last one',
        'the longest line',
      ]) {
        if (what === 'something learned') {
          await page.evaluate(() => {
            const { fake } = window
            fake.run(8)
            fake.ctx.rules.special = null
            fake.clear(12, 'sides')
            fake.run(1.2)
          })
          await page.waitForTimeout(500)
        }
        if (what === 'a tide comes in') {
          await page.evaluate(() => {
            const { fake } = window
            fake.run(10)
            fake.ctx.rules.buffs.set('doublescrip', 20)
            fake.ctx.rules.special = 'rush'
            fake.tide(28, 46)
            fake.run(0.6)
          })
          await page.waitForTimeout(500)
        }
        if (what === 'a tide was held') {
          await page.evaluate(() => {
            const { fake } = window
            fake.run(10)
            fake.ctx.rules.special = 'fog'
            fake.clear(20)
            fake.run(0.9)
            fake.combo(124)
            fake.comboOver(124)
            fake.run(0.5)
          })
          await page.waitForTimeout(500)
        }
        if (what === 'the last one') {
          await page.evaluate(() => {
            const { fake } = window,
              { ctx } = fake
            fake.run(12)
            fake.tide(29, 46)
            ctx.rules.prompt = null
            fake.run(9)
            Object.assign(ctx.weapons.slots[1]!, { mag: 6 })
            Object.assign(ctx.rules, { special: null, left: 1 })
            ctx.rules.buffs.set('doublescrip', 20)
            ctx.zombies.alive = 1
            ctx.zombies.list = [{ id: 7, position: { x: 9, y: 0, z: 9 }, state: 'chase', gait: 'walk' } as ZombieView]
            fake.run(2)
            fake.combo(88, 9)
            fake.run(0.3)
          })
          await page.waitForTimeout(500)
          same(
            `${width} by ${height}, its line`,
            await page.evaluate(() => document.querySelector('.help.on')?.textContent.slice(0, 8)),
            'The last',
          )
        }
        if (what === 'the longest line') {
          await page.evaluate(
            line => {
              document.querySelector('.help > span')!.textContent = line
            },
            phone
              ? 'They are at the windows. Hold the big button to shoot, drag on it to aim'
              : 'Hits and kills pay scrip, for doors and the guns on the walls',
          )
        }
        if (what === 'help')
          await page
            .evaluate(() => {
              window.fake.run(4)
              const early = document.querySelector('.help.on')
              window.fake.ctx.rules.prompt = null
              window.fake.run(4)
              window.early = !!early
            })
            .then(() => page.waitForTimeout(400))
        const { parts, off, hits } = await page.evaluate(
          ([phone, what]) => {
            const parts = [
                '.plate',
                '.float',
                '.special',
                '.purse',
                '.tin',
                '.tins',
                '.gun',
                '.tag.on',
                '.news.on',
                '.call.on .big',
                '.call.on .more',
                '.help.on',
                '.prompt.on',
                '.slot.on',
                '.combo.on',
                '.fire',
                '.aim',
                '.reload',
                '.swap',
                '.knife',
                '.use',
                '.halt',
                '.stick i',
              ]
                .map(s => [s, document.querySelector(s)] as const)
                .filter(([, n]) => n && n.checkVisibility({ opacityProperty: true }))
                .map(([s, n]) => {
                  const { left, top, right, bottom } = n!.getBoundingClientRect()
                  return [s, { left, top, right, bottom }] as const
                }),
              off: string[] = [],
              hits: string[] = []
            for (const [s, r] of parts) {
              if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
                off.push(s + ' leaves the screen')
              if (r.left < 56 && r.top < 56) off.push(s + ' is in the corner of the arcade')
            }
            if (window.early) hits.push('help beside a prompt')
            const bar = document.querySelector('.prompt.on, .help.on')
            if (!bar && /news|help/.test(what)) hits.push('neither prompt nor help')
            else if (bar && !phone && bar.getBoundingClientRect().top < innerHeight * (innerWidth < 600 ? 0.65 : 0.85))
              hits.push('a bar over the middle')
            const call = document.querySelector('.call.on')
            if (/learned|tide/.test(what) !== !!call) hits.push(call ? 'a tide is announced' : 'no tide is announced')
            if (call && call.getBoundingClientRect().bottom > innerHeight / 2 - 16)
              hits.push('the announcement lies on the crosshair')
            if (!document.querySelector('.help.on, .news.on, .call.on')) hits.push('neither news nor help')
            return { parts, off, hits }
          },
          [phone, what] as const,
        )
        same(`${width} by ${height}, ${what}`, [...off, ...overlaps(parts), ...hits], [])
      }
      await page.close()
    }),
  )
}
