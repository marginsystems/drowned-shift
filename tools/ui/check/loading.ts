import type { BrowserContextOptions } from 'playwright-core'
import type { Bench } from './bench.ts'

export async function warm({ open, same }: Bench): Promise<void> {
  for (const [name, options] of [
    ['1280', {}],
    ['phone', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }],
    ['still', { reducedMotion: 'reduce' }],
  ] as [string, BrowserContextOptions][]) {
    const page = await open('loading', options),
      seen = (part: number, label: string, failed?: boolean) =>
        page.evaluate(
          ([part, label, failed]) => {
            if (failed) document.body.dataset.failed = ''
            window.fake.ui.setProgress(part, label)
            const [b, span] = document.querySelector('.tidemark')!.children,
              r = span.getBoundingClientRect()
            return [
              b.getClientRects().length ? b.textContent : '',
              span.textContent,
              span.getAnimations().some(a => a.playState === 'running'),
              r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
            ]
          },
          [part, label, failed] as const,
        )
    same(name + ': nearly there', await seen(0.97, 'Oiling the crane'), ['97%', 'Oiling the crane', false, true])
    same(name + ': the last bytes', await seen(0.996, 'Oiling the crane'), ['99%', 'Oiling the crane', false, true])
    same(name + ': all is here', await seen(1, 'Unlocking the gate'), [
      '',
      'Warming up the lamps',
      name !== 'still',
      true,
    ])
    same(name + ': something did not load', await seen(1, 'Something did not load.', true), [
      '100%',
      'Something did not load.',
      false,
      true,
    ])
    await page.close()
  }
}

export async function flashes({ open, same }: Bench): Promise<void> {
  const phone = { hasTouch: true, isMobile: true },
    sizes: [number, number, BrowserContextOptions?][] = [
      [1440, 900],
      [960, 600],
      [800, 600],
      [640, 480],
      [700, 700],
      [844, 390, phone],
      [667, 375, phone],
      [390, 844, phone],
      [360, 640, phone],
      [320, 568, phone],
      [568, 320, phone],
      [480, 320],
      [480, 270],
      [366, 229],
      [320, 200],
      [340, 460],
      [500, 400],
      [440, 470],
      [600, 500],
      [500, 490],
      [720, 600],
      [799, 700],
      [800, 500],
      [375, 553],
      [320, 520, phone],
      [480, 200],
      [600, 720, phone],
      [568, 232, phone],
      [412, 785, phone],
    ]
  const look = () => {
    const box = document.querySelector('.flashes')!,
      less = box.querySelector('button')!,
      r = box.getBoundingClientRect(),
      seen = (n: Element) => n.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    const hits = [
      ...document.querySelectorAll(
        '.menus button, .menus .maker, .menus .record, .menus .turn, .menus .tidemark b, .menus .tidemark span, .air .title span',
      ),
    ]
      .filter(seen)
      .filter(n => {
        const line = document.createRange()
        line.selectNodeContents(n)
        const o = n.matches('button, .maker, .title span') ? n.getBoundingClientRect() : line.getBoundingClientRect()
        return (
          n !== less &&
          n.textContent + n.className &&
          o.width &&
          [box, less]
            .filter(seen)
            .map(n => n.getBoundingClientRect())
            .some(r => o.left < r.right && o.right > r.left && o.top < r.bottom && o.bottom > r.top)
        )
      })
      .map(n => 'over ' + (n.textContent || n.className))
    for (const n of document.querySelectorAll('.flashes b, .flashes span, .turn svg, .turn span'))
      if (seen(n) && n.getClientRects().length) {
        const o = n.getBoundingClientRect()
        if (o.left < 56 && o.top < 56)
          hits.push(`${n.textContent || 'the picture of the phone'} in the corner of the arcade`)
      }
    if (seen(less)) {
      const q = less.getBoundingClientRect(),
        line = document.createRange()
      if (q.left < 0 || q.top < 0 || q.right > innerWidth || q.bottom > innerHeight)
        hits.push('the switch not wholly in the window')
      if (matchMedia('(pointer:coarse)').matches && Math.min(q.width, q.height) < 43.9)
        hits.push('the switch too small for a finger')
      for (const n of box.querySelectorAll(':scope > b, :scope > span')) {
        line.selectNodeContents(n)
        for (const o of line.getClientRects())
          if (o.left < q.right - 1 && o.right > q.left + 1 && o.top < q.bottom - 3 && o.bottom > q.top + 3) {
            hits.push('the switch on the words')
            break
          }
      }
    }
    const words = document.querySelector('.turn span')!,
      sound = document.querySelector('.menus .sound')!
    if (seen(words) && seen(sound)) {
      const o = words.getBoundingClientRect(),
        q = sound.getBoundingClientRect()
      if (o.right > q.left && o.left < q.right && o.bottom > q.top && o.top < q.bottom)
        hits.push('the turned phone on the sound')
    }
    const lies = (p: DOMRect, q: DOMRect) =>
      p.width && q.width && p.left < q.right && p.right > q.left && p.top < q.bottom && p.bottom > q.top
    for (const n of document.querySelectorAll('.tidemark b, .tidemark span'))
      if (seen(n))
        for (const t of document.querySelectorAll('.air .title span'))
          if (t.textContent && lies(n.getBoundingClientRect(), t.getBoundingClientRect()))
            hits.push(`${n.textContent} on ${t.textContent}`)
    const cover = getComputedStyle(document.querySelector('.shade')!, ':before'),
      dark = [cover.content !== 'none', cover.opacity, cover.backgroundColor].join(' ')
    if (document.querySelector<HTMLElement>('.menus')!.dataset.page === 'loading' && dark !== 'true 1 rgb(5, 8, 10)')
      hits.push('the canvas shows through')
    if (!seen(box)) hits.push('not to be seen')
    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) hits.push('not wholly in the window')
    return { hits, at: [r.left, r.top, r.right, r.bottom].map(Math.round) }
  }
  const one = async ([width, height, more]: [number, number, BrowserContextOptions?]) => {
    const name = `the warning at ${width} by ${height}`,
      page = await open('loading', { viewport: { width, height }, reducedMotion: 'reduce', ...more })
    let first: number[] | undefined
    for (const part of [0, 0.25, 0.5, 0.75, 0.97, 1]) {
      await page.evaluate(part => window.fake.ui.setProgress(part, 'Oiling the crane'), part)
      await page.waitForTimeout(60)
      const { hits, at } = await page.evaluate(look)
      first ??= at
      same(`${name}, ${part * 100}% loaded`, [hits, at], [[], first])
    }
    const words = () =>
      page.evaluate(() => {
        const box = document.querySelector<HTMLElement>('.flashes')!,
          said = box.closest('[role=progressbar], [aria-hidden], [inert]') ? '' : box.innerText
        return [/flashing lights/.test(said), /photosensitive epilepsy/.test(said)]
      })
    same(`${name}, its words while it loads`, await words(), [true, true])
    await page.evaluate(() => {
      window.fake.ctx.rules.best = { tide: 14, scrip: 148210 }
      window.fake.ui.show('menu')
    })
    await page.waitForTimeout(250)
    same(`${name}, its switch`, await page.locator('.flashes button').isVisible(), height >= 340 && width >= 340)
    const { hits, at } = await page.evaluate(look)
    same(`${name}, in the menu`, [hits, at], [[], height > 300 ? first : at])
    same(`${name}, its words in the menu`, await words(), [true, height > 300])
    for (const screen of ['play', 'pause', 'over'] as const) {
      await page.evaluate(s => window.fake.ui.show(s), screen)
      await page.waitForTimeout(60)
      same(`${name}, during ${screen}`, (await page.evaluate(look)).hits.includes('not to be seen'), true)
    }
    await page.close()
  }
  await Promise.all(
    [0, 1].map(async () => {
      for (let next: (typeof sizes)[number] | undefined; (next = sizes.shift());) await one(next)
    }),
  )
}
