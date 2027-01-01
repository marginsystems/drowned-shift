import type { Bench } from './bench.ts'

export async function thumbs({ bad, open, same }: Bench): Promise<void> {
  const page = await open('play', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }),
    cdp = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: number[][]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) })
  const fed = () => page.evaluate(() => window.fake.fed.splice(0)),
    fire = await page.evaluate(() => {
      const r = document.querySelector('.fire')!.getBoundingClientRect()
      return [r.x + r.width / 2, r.y + r.height / 2]
    })
  await touch('touchStart', [1, 120, 300])
  await touch('touchMove', [1, 120, 200])
  await touch('touchStart', [1, 120, 200], [2, 500, 150])
  await touch('touchMove', [1, 120, 200], [2, 450, 150])
  await touch('touchStart', [1, 120, 200], [2, 450, 150], [3, ...fire])
  let all = await fed()
  const last = (k: string) => all.filter(f => f[0] === k).at(-1)
  same(
    'walks ahead',
    last('move')!.map(v => (typeof v === 'number' ? Math.round(v * 100) / 100 + 0 : v)),
    ['move', 0, 1],
  )
  same('runs at the edge', last('sprint'), ['sprint', true])
  same('shoots', last('fire'), ['fire', true])
  if (!((last('look')![1] as number) > 0.2)) bad.push('a swipe to the left turns left: ' + String(last('look')))
  await touch('touchMove', [1, 120, 200], [2, 450, 150], [3, fire[0] + 20, fire[1]])
  await page
    .waitForFunction(() => window.fake.fed.some(f => f[0] === 'look'), null, { timeout: 8000, polling: 30 })
    .catch(() => {})
  all = await fed()
  if (!((last('look')?.[1] as number) < 0)) bad.push('dragging on the trigger looks')
  await touch('touchEnd')
  await fed()
  const finger = (type: string, id: number) =>
      page.evaluate(
        ([type, id]) => {
          document
            .querySelector('.fire')!
            .dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', bubbles: true }))
        },
        [type, id] as const,
      ),
    shots = async () => (await fed()).filter(f => f[0] === 'fire').map(f => f[1])
  await finger('pointerdown', 71)
  await finger('pointerdown', 72)
  await shots()
  await finger('pointerup', 71)
  same('one of two fingers leaves the trigger', await shots(), [])
  await finger('pointerup', 72)
  same('and then the other', await shots(), [false])
  await touch('touchStart', [1, 120, 300])
  await touch('touchMove', [1, 120, 200])
  await touch('touchStart', [1, 120, 200], [3, ...fire])
  await fed()
  await page.evaluate(() => window.fake.show('pause'))
  all = await fed()
  same(
    'let go in the pause',
    [last('fire'), last('sprint'), last('move')],
    [
      ['fire', false],
      ['sprint', false],
      ['move', 0, 0],
    ],
  )
  await touch('touchEnd')
  await page.evaluate(() => {
    window.fake.show('play')
    window.fake.run(0.1)
  })
  await fed()
  await page.tap('.aim')
  same(
    'a tap aims',
    (await fed()).filter(f => f[0] === 'aim'),
    [['aim', true]],
  )
  await page.tap('.aim')
  same(
    'another one stops',
    (await fed()).filter(f => f[0] === 'aim'),
    [['aim', false]],
  )
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForFunction(() => document.body.dataset.screen === 'pause', null, { timeout: 5000 })
  same(
    'asks to turn it back',
    await page.evaluate(() => getComputedStyle(document.querySelector('.turn')!).display),
    'flex',
  )
  await page.close()
}
