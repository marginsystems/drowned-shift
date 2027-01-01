import type { BrowserContextOptions } from 'playwright-core'
import type { Bench } from './bench.ts'

export async function pale({ open, same }: Bench): Promise<void> {
  for (const [name, options] of [
    ['1280', {}],
    ['phone', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }],
  ] as [string, BrowserContextOptions][]) {
    const page = await open('play', { ...options, deviceScaleFactor: 2 })
    await page.evaluate(() => {
      const { fake } = window
      fake.busy()
      const s = document.createElement('style')
      s.textContent = '#world{background:#d9d4c4!important}'
      document.head.append(s)
    })
    for (const [when, act, parts] of [
      [
        'a tide comes in',
        () => {
          window.fake.tide(5, 20)
          window.fake.run(0.6)
        },
        { '.call .word > span': 3, '.call .lo .word > span': 3, '.call .more b': 3, '.call .more > span': 3 },
      ],
      [
        'a tide was held',
        () => {
          window.fake.run(9)
          window.fake.clear(18)
          window.fake.run(1.2)
        },
        { '.call .word > span + span': 3, '.call .more > span': 3 },
      ],
      [
        'slack water',
        () => {
          const { ctx, run, v } = window.fake
          ctx.bus.emit('pickup:take', { id: 1, pickup: 'doublescrip', at: v() })
          window.fake.combo(88, 8)
          run(4)
        },
        {
          '.float b': 4,
          '.float span': 4,
          '.purse > b': 3,
          '.news b': 3,
          '.news span': 3,
          '.gun .name': 3,
          '.disc > b': 3,
          '.combo > span': 3,
          '.spare b': 3,
          '.spare span': 3,
          '.prompt .what': 6,
          '.cross i': 3,
        },
      ],
      [
        'the opening',
        () => {
          window.fake.shot(true, 'opening', 0.5)
          window.fake.run(0.02)
        },
        { '.where b': 3, '.where span': 3 },
      ],
    ] as [string, () => void, Record<string, number>][]) {
      await page.evaluate(act)
      await page.evaluate(() => {
        for (const part of document.querySelectorAll('.call, .film'))
          for (const a of part.getAnimations({ subtree: true })) a.finish()
      })
      await page.waitForTimeout(2000)
      const weak = await page.evaluate(
        async ([png, parts]) => {
          const picture = new Image()
          picture.src = 'data:image/png;base64,' + png
          await picture.decode()
          const pen = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!
          pen.drawImage(picture, 0, 0)
          const linear = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
            light = (r: number, g: number, b: number) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b),
            weak: string[] = []
          for (const [what, least] of Object.entries(parts)) {
            const node = document.querySelector(what)!,
              box = node.getBoundingClientRect(),
              style = getComputedStyle(node),
              ink = (what === '.cross i' ? style.backgroundColor : style.color).match(/[\d.]+/g)!.map(Number) as [
                number,
                number,
                number,
              ]
            const w = Math.ceil(box.width * 2) + 12,
              h = Math.ceil(box.height * 2) + 12,
              { data } = pen.getImageData(Math.floor(box.x * 2) - 6, Math.floor(box.y * 2) - 6, w, h),
              is = (i: number) =>
                Math.abs(data[i * 4] - ink[0]) +
                  Math.abs(data[i * 4 + 1] - ink[1]) +
                  Math.abs(data[i * 4 + 2] - ink[2]) <
                24
            const line =
              (document.querySelector(/disc|flood/.test(what) ? '.flood' : '.call.on .top')?.getBoundingClientRect()
                .top ?? -99) *
                2 -
              Math.floor(box.y * 2) +
              6
            let sum = 0,
              n = 0
            for (let y = 3; y < h - 3; y++)
              if (y < line - 8 || y > line + 12)
                for (let x = 3; x < w - 3; x++) {
                  const i = y * w + x
                  if (!is(i) && (is(i - 3) || is(i + 3) || is(i - 3 * w) || is(i + 3 * w))) {
                    sum += light(data[i * 4], data[i * 4 + 1], data[i * 4 + 2])
                    n++
                  }
                }
            if (!n) {
              weak.push(`${what} is not to be seen in the picture`)
              continue
            }
            const both = [light(...ink) + 0.05, sum / n + 0.05],
              contrast = Math.max(...both) / Math.min(...both)
            if (contrast < least) weak.push(`${what} ${contrast.toFixed(1)}, not ${least}`)
          }
          return weak
        },
        [(await page.screenshot()).toString('base64'), parts] as const,
      )
      same(`${name}, ${when}: too weak in front of a bright wall`, weak, [])
    }
    await page.close()
  }
}
