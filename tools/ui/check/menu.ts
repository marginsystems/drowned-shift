import type { Page } from 'playwright-core'
import type { Bench } from './bench.ts'

export async function keys({ open, same }: Bench): Promise<void> {
  const page = await open('menu'),
    at = () =>
      page.evaluate(() => {
        const a = document.activeElement!
        return a.closest('.line')?.querySelector('.name')!.textContent ?? a.textContent
      })
  const press = async (...all: string[]) => {
    for (const k of all) await page.keyboard.press(k)
  }
  same('focus in the menu', await at(), 'Start the shift')
  await press('ArrowDown')
  same(
    'practice next to start',
    await page.evaluate(() => document.activeElement!.querySelector('span')!.textContent),
    'Try cleaver + double barrel',
  )
  await press('ArrowDown', 'Enter')
  same('settings by keys', await at(), 'Volume')
  await press('ArrowRight')
  same('volume up at once', await page.evaluate(() => window.fake.ctx.settings.volume), 0.85)
  await press('ArrowDown', 'ArrowDown', 'Enter')
  same('mute at once', await page.evaluate(() => window.fake.ctx.settings.muted), true)
  await press('ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown')
  same('under the flashes', await at(), 'Cinematic moments')
  await press('Enter')
  same(
    'no cinematic moments, at once',
    await page.evaluate(() => [
      window.fake.ctx.settings.cinematic,
      document.activeElement!.closest('.line')!.querySelector('output')!.textContent,
    ]),
    [false, 'Off'],
  )
  await press('ArrowDown')
  same('last line', await at(), 'Picture quality')
  for (const width of [320, 340, 360, 390]) {
    await page.setViewportSize({ width, height: 700 })
    await page.waitForTimeout(60)
    same(
      `the settings at ${width}`,
      await page.evaluate(() =>
        [...document.querySelectorAll('.page.settings *, .page.on *')]
          .filter(
            n =>
              n.getClientRects().length && !n.matches('.choice input') && n.getBoundingClientRect().right > innerWidth,
          )
          .map(n => n.textContent),
      ),
      [],
    )
  }
  await page.setViewportSize({ width: 1280, height: 720 })
  await press('ArrowRight', 'ArrowRight')
  same('quality at once', await page.evaluate(() => window.fake.ctx.settings.quality), 'low')
  same(
    'a ring around the focus',
    await page.evaluate(() => getComputedStyle(document.activeElement!.nextElementSibling!).outlineStyle),
    'solid',
  )
  await press('Escape')
  same('back where it came from', await at(), 'Settings')
  for (const [name, down, has] of [
    ['Controls', 1, 'Gutting knife'],
    ['Credits', 1, 'CC BY 4.0'],
  ] as const) {
    for (let i = 0; i < down; i++) await press('ArrowDown')
    await press('Enter')
    await page.waitForTimeout(900)
    same(
      `the page ${name}`,
      await page.evaluate(has => {
        const p = document.querySelector<HTMLElement>('.page.on')!,
          w = document.querySelector('.water')!.getBoundingClientRect().top
        return [
          p.querySelector('h2')!.textContent,
          p.innerText.includes(has),
          [...document.querySelectorAll('.title')].map(t => getComputedStyle(t).opacity).join(),
          w < innerHeight * 0.1,
        ]
      }, has),
      [name, true, '0,0', true],
    )
    await press('Escape')
    same(`back from ${name}`, await at(), name)
  }
  await press('ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'Enter')
  same(
    'started',
    await page.evaluate(() => [
      document.body.dataset.screen,
      document.querySelector<HTMLElement>('.menus')!.dataset.page,
    ]),
    ['play', 'none'],
  )
  await page.close()
}

export async function maker({ open, same }: Bench): Promise<void> {
  const sizes = [
    [1440, 900],
    [1280, 720],
    [960, 600],
    [800, 600],
    [640, 480],
    [700, 700],
    [844, 390],
    [667, 375],
    [480, 270],
    [366, 229],
    [390, 844],
    [360, 640],
    [375, 553],
    [320, 568],
    [320, 454],
    [320, 200],
  ]
  const one = async ([width, height]: number[]) => {
    const phone = width < 640 || height < 480,
      page = await open('menu', { viewport: { width, height }, hasTouch: phone, isMobile: phone })
    await page.waitForTimeout(1500)
    same(
      `the maker at ${width} by ${height}`,
      await page.evaluate(() => {
        const line = document.querySelector('.maker')!,
          seen = (n: Element) => n.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
          wrong: string[] = [],
          range = document.createRange(),
          texts = document.createTreeWalker(document.querySelector('.menus')!, NodeFilter.SHOW_TEXT)
        if (!seen(line)) return 'hidden'
        const r = line.getBoundingClientRect(),
          on = (q: DOMRect, what: string) => {
            if (
              Math.min(r.right, q.right) - Math.max(r.left, q.left) > 0 &&
              Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 0
            )
              wrong.push('lies on ' + what)
          }
        if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) wrong.push('leaves the window')
        for (let t: Text | null; (t = texts.nextNode() as Text | null);)
          if (t.data.trim() && !line.contains(t) && seen(t.parentElement!)) {
            range.selectNodeContents(t)
            on(range.getBoundingClientRect(), t.data)
          }
        for (const b of document.querySelectorAll('.menus button'))
          if (seen(b)) on(b.getBoundingClientRect(), 'the button ' + (b.textContent || b.className))
        return wrong
      }),
      height < 220 || (width < 344 && height <= 480) ? 'hidden' : [],
    )
    await page.close()
  }
  await Promise.all(
    [0, 1, 2].map(async () => {
      for (let next: number[] | undefined; (next = sizes.shift());) await one(next)
    }),
  )
  const page = await open('menu'),
    link = 'https://mergestorm.ai/?utm_source=drowned-shift&utm_medium=game&utm_campaign=built-by',
    now = () =>
      page.evaluate(() => [
        window.asked?.splice(0),
        document.body.dataset.screen,
        document.querySelector<HTMLElement>('.menus')!.dataset.page,
      ]),
    tabs: Page[] = []
  await page.context().route('https://mergestorm.ai/**', r => r.fulfill({ contentType: 'text/html', body: '' }))
  page.context().on('page', p => {
    tabs.push(p)
  })
  await page.evaluate(() => {
    window.asked = []
    window.OWA = { open: url => window.asked!.push(url) > 0 }
  })
  await page.click('.maker')
  same('a click on the maker', await now(), [[link], 'menu', 'menu'])
  await page.focus('.maker')
  await page.keyboard.press('Enter')
  same('Enter on the maker', await now(), [[link], 'menu', 'menu'])
  same('tabs in the arcade', tabs.length, 0)
  await page.evaluate(() => {
    window.OWA = undefined
  })
  const [tab] = await Promise.all([page.waitForEvent('popup', { timeout: 8000 }), page.click('.maker')])
  await tab.waitForURL(link, { timeout: 8000 })
  same('and without the arcade', [tabs.length, (await now())[1]], [1, 'menu'])
  await tab.close()
  await page.bringToFront()
  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'))
  })
  const at = () => page.evaluate(() => document.activeElement!.textContent)
  same('back from the maker', await at(), 'Start the shift')
  await page.keyboard.press('ArrowUp')
  same('the last stop of the keys', await at(), 'Fewer flashes: off')
  await page.keyboard.press('Enter')
  same(
    'the switch under the warning',
    [await at(), await page.evaluate(() => window.fake.ctx.settings.fewerFlashes)],
    ['Fewer flashes: on', true],
  )
  await page.click('text=Settings')
  await page.focus('label:has-text("Fewer flashes") input')
  same(
    'the same switch in the settings',
    await page.evaluate(() => (document.activeElement as HTMLInputElement).checked),
    true,
  )
  await page.keyboard.press('Escape')
  await page.click('.flashes button', { timeout: 5000 })
  same(
    'and back with the mouse',
    await page.evaluate(() => [
      document.querySelector('.flashes button')!.textContent,
      window.fake.ctx.settings.fewerFlashes,
    ]),
    ['Fewer flashes: off', false],
  )
  const next = async () => {
    await page.keyboard.press('Tab')
    return page.evaluate(() => document.activeElement!.textContent || document.activeElement!.className)
  }
  await page.focus('.page.menu .main')
  same(
    'Tab through the menu',
    [await next(), await next(), await next(), await next(), await next(), await next()],
    [
      'Try cleaver + double barrelPractice · No score',
      'Settings',
      'Controls',
      'Credits',
      'Built by Mergestorm',
      'Fewer flashes: off',
    ],
  )
  for (const screen of ['loading', 'play', 'pause', 'over', 'settings'] as const)
    same(
      'the maker in ' + screen,
      await page.evaluate(screen => {
        const { fake } = window,
          line = document.querySelector('.maker')!
        if (screen === 'settings') {
          fake.show('menu')
          ;[...document.querySelectorAll<HTMLElement>('.page.menu button')]
            .find(b => b.textContent === 'Settings')!
            .click()
        } else fake.show(screen)
        return new Promise(r => {
          const from = performance.now()
          ;(function look() {
            const there = line.checkVisibility({ visibilityProperty: true })
            if (there && performance.now() - from < 5000) setTimeout(look, 50)
            else r([there, !!line.closest('[inert]')])
          })()
        })
      }, screen),
      [false, true],
    )
  await page.close()
}
