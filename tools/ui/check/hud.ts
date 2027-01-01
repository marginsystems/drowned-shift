import type { Page } from 'playwright-core'
import type { Events } from '../../../src/contract.ts'
import type { Bench } from './bench.ts'

const seen = (page: Page) =>
  page.evaluate(() => {
    const t = (s: string) => document.querySelector(s)?.textContent,
      on = (s: string) => document.querySelector(s)!.classList.contains('on')
    return {
      scrip: t('.purse > b'),
      health: t('.tin b'),
      tide: t('.plate b'),
      left: t('.float b'),
      gun: t('.gun .name'),
      spare: t('.spare b'),
      mag: document.querySelector('.wheels')!.getAttribute('aria-label'),
      prompt: on('.prompt') ? t('.prompt .what') : null,
      tins: document.querySelectorAll('.tins .on').length,
      finds: document.querySelectorAll('.tag.on').length,
      news: on('.news'),
      card: on('.slot'),
    }
  })

export async function hud({ open, same, soon }: Bench): Promise<void> {
  const page = await open('play')
  await page.evaluate(() => window.fake.busy())
  same('everything at once', await seen(page), {
    scrip: '1,240',
    health: '88',
    tide: '4',
    left: '13',
    gun: 'Gutter',
    spare: '24',
    mag: '2',
    prompt: 'Raise the shutter to the cold store',
    tins: 3,
    finds: 1,
    news: true,
    card: false,
  })
  same(
    'price in red',
    await page.evaluate(() => [
      document.querySelector('.prompt')!.classList.contains('broke'),
      document.querySelector('.prompt em')!.textContent,
      getComputedStyle(document.querySelector('.prompt .price b')!).color,
    ]),
    [true, '260 short', 'rgb(255, 106, 71)'],
  )
  await page.evaluate(() => {
    const { ctx, run } = window.fake
    ctx.rules.scrip = 5000
    run(0.05)
  })
  same(
    'refused for another reason',
    await page.evaluate(() => [
      document.querySelector('.prompt')!.className,
      document.querySelector('.prompt em')!.textContent,
    ]),
    ['prompt on no', 'not now'],
  )
  await page.evaluate(() => {
    const { ctx, run } = window.fake
    ctx.rules.prompt = { ...ctx.rules.prompt!, kind: 'ammo' }
    run(0.05)
  })
  same('nothing left to fill', await page.evaluate(() => document.querySelector('.prompt em')!.textContent), 'full')
  await page.evaluate(() => {
    const { ctx, run } = window.fake
    ctx.rules.prompt = { ...ctx.rules.prompt!, kind: 'door' }
    run(0.05)
  })
  await page.evaluate(() => {
    const { ctx, run } = window.fake
    ctx.rules.scrip = 1240
    run(0.05)
  })
  same(
    'nodes made while playing, and lines of help made twice',
    await page.evaluate(async () => {
      const { fake } = window,
        { ctx, v } = fake
      let made = 0,
        twice = 0
      const help = document.querySelector('.help')!
      const line = help.firstChild!
      let first = line.firstChild,
        text = help.textContent
      const watch = new MutationObserver(all => {
        for (const m of all)
          for (const n of [...m.addedNodes, ...m.removedNodes])
            if (n.nodeType === 1 && !(m.target as Element).closest('.help')) made++
      })
      watch.observe(document.querySelector('#ui')!, { subtree: true, childList: true })
      for (let i = 0; i < 300; i++) {
        ctx.bus.emit('scrip', { amount: 10, total: 0, reason: 'hit' })
        ctx.rules.scrip += 10
        fake.combo(i % 40)
        if (i % 40 === 39) fake.comboOver(39)
        ctx.player.yaw += 0.1
        ctx.bus.emit('player:hurt', { damage: 9, health: 50, from: v(i % 7, 0, 3) })
        ctx.bus.emit('zombie:hit', { part: i % 2 ? 'head' : 'arm' } as Events['zombie:hit'])
        ctx.rules.prompt =
          i % 3 ? ctx.rules.prompt : { id: 'b', kind: 'board', label: 'Nail up a board', cost: 0, can: true, hold: 0.6 }
        fake.run(0.2)
        if (line.firstChild !== first && help.textContent === text) twice++
        first = line.firstChild
        text = help.textContent
      }
      await new Promise(r => setTimeout(r))
      watch.disconnect()
      return [made, twice]
    }),
    [0, 0],
  )
  await page.evaluate(() => {
    window.fake.tide(5, 20)
    window.fake.run(0.1)
  })
  same('no card while a tide comes in', (await seen(page)).card, false)
  await page.evaluate(() => {
    window.fake.run(9)
    window.fake.clear()
    window.fake.run(5)
  })
  same('the card comes once a tide was held', (await seen(page)).card, true)
  const read = () =>
    page.evaluate(() =>
      ['.call .word', '.call .more', '.news b', '.help > span']
        .map(s => document.querySelector(s)!.checkVisibility({ visibilityProperty: true }))
        .concat(
          [...document.querySelectorAll('.call, .news, .help')].every(
            n => n.getAttribute('role') === 'status' && n.checkVisibility({ visibilityProperty: true }),
          ),
        ),
    )
  await page.evaluate(() => {
    window.fake.run(9)
    window.fake.tide(6, 20)
    window.fake.run(0.5)
  })
  await soon('read out with the tide', async () => (await read()).filter((_, i) => i !== 3), [true, true, false, true])
  await page.evaluate(() => {
    window.fake.start()
    window.fake.run(0.1)
  })
  await soon('read out after a restart', read, [false, false, false, false, true])
  same('after a restart', await seen(page), {
    scrip: '500',
    health: '100',
    tide: '0',
    left: '',
    gun: 'Gutter',
    spare: '24',
    mag: '2',
    prompt: null,
    tins: 0,
    finds: 0,
    news: false,
    card: false,
  })
  await page.close()
}
