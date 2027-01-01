import type { Bench } from './bench.ts'
import { overlaps } from './overlaps.ts'

export async function end({ open, same }: Bench): Promise<void> {
  const page = await open('over')
  same(
    'the card',
    await page.evaluate(() =>
      [...document.querySelectorAll('.page.over .row:not(.blank)')]
        .map(r => [...r.children].map(c => c.textContent).join(' '))
        .slice(-2),
    ),
    ['8 22:15 22:19 38', '9 22:19  9'],
  )
  same(
    'the words',
    await page.evaluate(() =>
      ['.said', '.how', '.mark-to-beat', '.hint'].map(s => document.querySelector(s)!.textContent),
    ),
    [
      'You held eight tides. Tide 9 took you with only three left.',
      'A sprinter got you from behind, with five more around you.',
      'Your best is tide 11. Three more tides beat it.',
      'You nailed up no planks. They hold the windows a little longer, and they pay.',
    ],
  )
  const numbers = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('.sums > div')].map(n => [...n.children].map(c => c.textContent).join(' ')),
      ),
    plain = await numbers()
  await page.evaluate(() => {
    const { fake } = window
    fake.show('play')
    fake.ctx.bus.emit('run:over', {
      tide: 1,
      kills: 12,
      headshots: 3,
      scrip: 2150,
      seconds: 65,
      streak: 11,
      combo: 0,
    })
    fake.over()
  })
  same(
    'the numbers beside the last run',
    [plain.map(s => s.replace(/ [\d,:]+$/, '')), (await numbers()).map(s => s.split(' was ')[1] ?? '')],
    [
      ['On shift', 'Scrip', 'Put down', 'In the head', 'Best combo', 'Longest streak'],
      ['1:05', '2,150', '12', '3', '', '11'],
    ],
  )
  same(
    'further than the last run',
    await page.evaluate(() => document.querySelector('.mark-to-beat')!.textContent),
    'Eight tides further than last time. Your best is tide 11. Three more tides beat it.',
  )
  const order = (ms: number) =>
    page.evaluate(ms => {
      for (const a of document.getAnimations())
        if (/^(come|punch|slam)$/.test((a as CSSAnimation).animationName)) {
          a.pause()
          a.currentTime = ms
        }
      return [
        '.said',
        '.how',
        '.mark-to-beat',
        '.sums > :first-child',
        '.sums > :last-child',
        '.hint',
        '.over .acts',
        '.over .stamp',
      ].filter(s => Number(getComputedStyle(document.querySelector(s)!).opacity) > 0.8)
    }, ms)
  same(
    'the end after 0.6 s',
    [await order(600), await page.evaluate(() => document.activeElement!.textContent)],
    [[], 'Start another shift'],
  )
  same('after 1.1 s', await order(1100), ['.said', '.over .acts'])
  same('after 1.95 s', await order(1950), ['.said', '.how', '.mark-to-beat', '.sums > :first-child', '.over .acts'])
  same('after 3 s', await order(3000), [
    '.said',
    '.how',
    '.mark-to-beat',
    '.sums > :first-child',
    '.sums > :last-child',
    '.hint',
    '.over .acts',
    '.over .stamp',
  ])
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 480],
    [844, 390],
    [667, 375],
    [740, 360],
    [640, 360],
    [568, 320],
    [390, 844],
    [360, 640],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(60)
    const { parts, off } = await page.evaluate(() => {
      const parts = [
          '.said',
          '.how',
          '.mark-to-beat',
          '.sums',
          '.hint',
          '.page.over .main',
          '.page.over .plain',
          '.desk .card',
          '.sound',
        ]
          .map(s => [s, document.querySelector(s)!] as const)
          .filter(([, n]) => n.checkVisibility())
          .map(([s, n]) => {
            const { left, top, right, bottom } = n.getBoundingClientRect()
            return [s, { left, top, right, bottom }] as const
          }),
        off: string[] = []
      for (const [s, r] of parts)
        if (
          r.left < 0 ||
          r.top < 0 ||
          r.right > innerWidth ||
          (r.bottom > innerHeight && !(s === '.desk .card' && (innerHeight > innerWidth || innerHeight < 340)))
        )
          off.push(s + ' leaves the screen')
      return { parts, off }
    })
    same(`the end at ${width} by ${height}`, [...off, ...overlaps(parts)], [])
  }
  const top = () =>
      page.evaluate(() => {
        const r = document.querySelector('.air .title')!.getBoundingClientRect()
        return [r.top, r.height].map(Math.round)
      }),
    stood = await top()
  await page.evaluate(() => window.fake.show('play'))
  same('the title on its way out', await top(), stood)
  for (const key of ['Space', 'Enter', 'KeyW', 'KeyS']) {
    await page.keyboard.down(key)
    await page.evaluate(() => window.fake.show('over'))
    await page.keyboard.down(key)
    await page.keyboard.down(key)
    await page.keyboard.up(key)
    same(
      `${key} held over the end`,
      await page.evaluate(() => [document.body.dataset.screen, document.activeElement!.textContent]),
      ['over', 'Start another shift'],
    )
    await page.evaluate(() => window.fake.show('play'))
  }
  for (const key of ['Space', 'Enter']) {
    await page.evaluate(() => window.fake.show('over'))
    await page.keyboard.press(key)
    same(key + ' starts again', await page.evaluate(() => document.body.dataset.screen), 'play')
  }
  await page.close()
}
