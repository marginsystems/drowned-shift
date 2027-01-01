import type { Fake } from '../../../dev/ui.ts'
import type { Bench } from './bench.ts'

export async function film({ bad, open, same, soon }: Bench): Promise<void> {
  await Promise.all(
    [
      [1440, 900],
      [768, 480],
      [844, 390],
      [390, 844],
    ].map(async ([width, height]) => {
      const phone = width === 844 || width === 390,
        name = `a shot at ${width} by ${height}`,
        page = await open('play', { viewport: { width, height }, hasTouch: phone, isMobile: phone })
      const look = () =>
        page.evaluate(() => {
          const clear = (s: string) => {
              let o = 1
              for (let n = document.querySelector(s); n; n = n.parentElement) {
                const c = getComputedStyle(n)
                o *= c.visibility === 'hidden' && n.matches('.film') ? 0 : +c.opacity
              }
              return +o.toFixed(2)
            },
            bars = [...document.querySelectorAll('.film i')].map(n => n.getBoundingClientRect()),
            line = document.querySelector('.film i span')!.getBoundingClientRect()
          return {
            hud: clear('.hud'),
            glass: clear('.touch'),
            bars:
              clear('.film') && bars[0].bottom > 1
                ? [
                    Math.round(bars[0].top),
                    Math.round((bars[0].bottom / innerHeight) * 100),
                    Math.round(((innerHeight - bars[1].top) / innerHeight) * 100),
                    Math.round(innerHeight - bars[1].bottom),
                  ]
                : 0,
            says: clear('.film') ? document.querySelector('.film i span')!.textContent : '',
            fits: line.right <= innerWidth && line.top >= bars[1].top && line.bottom <= bars[1].bottom,
          }
        })
      const bars = [0, 9, 9, 0],
        says = phone ? 'Tap to skip' : 'Click to skip',
        plain = { hud: 1, glass: 1, bars: 0, says: '', fits: true }
      await soon(`before ${name}`, look, plain)
      await page.evaluate(() => {
        window.fake.shot()
        window.fake.run(0.1)
      })
      await soon(name, look, { hud: 0, glass: 0, bars, says, fits: true })
      if (phone) {
        await page.evaluate(() => {
          window.fake.fed.length = 0
        })
        const { x, y, width: w, height: h } = (await page.locator('.fire').boundingBox())!
        await page.touchscreen.tap(x + w / 2, y + h / 2)
        same(`${name}, a tap still arrives`, await page.evaluate(() => window.fake.fed), [
          ['fire', true],
          ['fire', false],
        ])
      }
      for (const other of ['pause', 'menu', 'over'] as const) {
        await page.evaluate(s => window.fake.ui.show(s), other)
        await soon(
          `${name}, during ${other}`,
          async () => {
            const { bars, says } = await look()
            return [bars, says]
          },
          [0, ''],
        )
      }
      await page.evaluate(() => {
        window.fake.ui.show('play')
        window.fake.run(0.1)
      })
      await soon(`${name}, after them`, async () => (await look()).hud, 0)
      await page.evaluate(() => {
        window.fake.shot(false)
        window.fake.run(0.02)
      })
      await soon(`after ${name}`, look, plain)
      const slowest = await page.evaluate(() =>
        Math.max(
          ...['.hud', '.touch', '.film', '.film i'].flatMap(s => {
            const c = getComputedStyle(document.querySelector(s)!),
              all = (v: string) => v.split(',').map(parseFloat),
              late = all(c.transitionDelay)
            return all(c.transitionDuration).map((t, i) => t + late[i % late.length])
          }),
        ),
      )
      if (!(slowest <= 0.2)) bad.push(`${name}: the display takes ${slowest} s to come back`)
      const title = () =>
        page.evaluate(() => {
          const film = document.querySelector('.film')!,
            top = film.querySelector('i')!.getBoundingClientRect().bottom,
            low = film.querySelector('i + i')!.getBoundingClientRect().top
          if (getComputedStyle(film).visibility === 'hidden') return []
          return [...film.querySelectorAll('.where > *')]
            .filter(n => +getComputedStyle(n).opacity > 0)
            .map(n => {
              const r = n.getBoundingClientRect()
              return (
                n.textContent +
                (+getComputedStyle(n).opacity < 1 ? ', not all there' : '') +
                (r.left >= 12 && r.right <= innerWidth - 12 && r.top >= top && r.bottom <= low
                  ? ''
                  : ', not in the picture')
              )
            })
        })
      const titled = async (what: string, shot: Parameters<Fake['shot']>, lines: string[]) => {
        await page.evaluate(shot => {
          window.fake.shot(...shot)
          window.fake.run(0.02)
          for (const a of document.querySelector('.film')!.getAnimations({ subtree: true })) a.finish()
        }, shot)
        same(`the title at ${width}, ${what}`, await title(), lines)
      }
      const place = 'Kelpholm Cannery',
        hour = 'Night shift, 22:00'
      for (const [kind, k, lines] of [
        ['opening', 0.03, []],
        ['opening', 0.2, [place]],
        ['opening', 0.5, [place, hour]],
        ['opening', 0.63, [place, hour]],
        ['opening', 0.65, []],
        ['opening', 0.8, []],
        ['last', 0.5, []],
        ['opening', 0.5, [place, hour]],
      ] as [string, number, string[]][])
        await titled(`${kind} at ${k}`, [true, kind, k], lines)
      if ((await look()).says !== (phone ? 'Tap to skip' : 'Any key skips'))
        bad.push(`the opening at ${width} says ${(await look()).says}`)
      same(
        `the title at ${width}, in the picture after a press`,
        await page.evaluate(() => {
          window.fake.shot(false)
          window.fake.run(0.02)
          return getComputedStyle(document.querySelector('.where b')!).visibility
        }),
        'hidden',
      )
      await titled('after a press', [false], [])
      await titled('as the next opening starts', [true, 'opening', 0], [])
      await page.evaluate(() => {
        window.fake.shot(false)
        window.fake.run(0.02)
      })
      await soon(`after the openings at ${width}`, look, plain)
      await page.evaluate(() => {
        window.fake.ctx.fx.timeScale = 0.3
        window.fake.run(0.05)
      })
      const strength = () =>
        page.evaluate(() =>
          Object.fromEntries(
            ['.staff', '.purse', '.finds', '.gun', '.wheels', '.tin', '.cross', '.prompt', '.desk .card'].map(
              s => [s, +getComputedStyle(document.querySelector(s)!).opacity] as const,
            ),
          ),
        )
      await soon(
        `bullet time at ${width}`,
        async () =>
          Object.entries(await strength())
            .filter(([, v]) => v < 0.5)
            .map(([s, v]) => s + ' ' + v),
        ['.staff 0.25', '.purse 0.25', '.finds 0.25'],
      )
      await page.evaluate(() => {
        window.fake.over()
        window.fake.run(0.1)
      })
      await soon(
        `the card of the end at ${width}`,
        () =>
          page.evaluate(() => {
            let o = 1
            for (let n = document.querySelector('.desk .card'); n; n = n.parentElement)
              o *= +getComputedStyle(n).opacity
            return o
          }),
        1,
      )
      await page.close()
    }),
  )
}
