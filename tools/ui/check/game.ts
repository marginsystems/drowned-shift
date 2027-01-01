import type { Bench, Pad } from './bench.ts'

export async function pad({ browser, url, bad }: Bench): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } }),
    on = (screen: string) =>
      page.waitForFunction(s => document.body.dataset.screen === s, screen, { timeout: 90000, polling: 30 }),
    until = (what: string, f: () => boolean) =>
      page.waitForFunction(f, null, { timeout: 8000, polling: 30 }).catch(() => bad.push('gamepad: ' + what))
  page.on('pageerror', e => bad.push(e.message))
  await page.addInitScript(() => {
    window.pad = {
      connected: true,
      mapping: 'standard',
      index: 0,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    } as Pad
    window.reads = 0
    navigator.getGamepads = () => {
      window.reads++
      return [window.pad]
    }
  })
  const hold = (i: number, down: boolean) =>
      page.evaluate(
        ([i, down]) => {
          Object.assign(window.pad.buttons[i], { pressed: down, value: Number(down) })
          return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
        },
        [i, down] as const,
      ),
    tap = async (...all: number[]) => {
      for (const i of all) {
        await hold(i, true)
        await hold(i, false)
      }
    }
  const A = 0,
    B = 1,
    START = 9,
    UP = 12,
    DOWN = 13,
    RIGHT = 15
  await page.goto(url)
  await on('menu')
  await page.waitForFunction(() => window.reads > 2, null, { timeout: 45000, polling: 30 })
  await tap(DOWN, DOWN, A)
  await until('the settings open', () => document.querySelector<HTMLElement>('.menus')!.dataset.page === 'settings')
  const range = () =>
    page.evaluate(() => {
      const at = document.activeElement as HTMLInputElement
      return at.type === 'range' ? Number(at.value) : null
    })
  for (let i = 0; i < 12 && (await range()) === null; i++) await tap(DOWN)
  const was = await range()
  await page.evaluate(() => {
    const at = document.activeElement as HTMLInputElement
    if (Number(at.value) >= Number(at.max)) {
      at.value = at.min
      at.dispatchEvent(new Event('input', { bubbles: true }))
    }
  })
  const low = await range(),
    kept = await page.evaluate(() => JSON.stringify(__shift.ctx.settings))
  await tap(RIGHT)
  if (was === null || !((await range())! > low!)) bad.push('gamepad: a slider does not move')
  if (kept === (await page.evaluate(() => JSON.stringify(__shift.ctx.settings))))
    bad.push('gamepad: the slider changes no setting')
  await tap(B)
  await until('back to the menu', () => document.querySelector<HTMLElement>('.menus')!.dataset.page === 'menu')
  await tap(UP, UP, A)
  await on('play')
  await page.evaluate(() => {
    window.pad.axes[1] = -1
  })
  await until('the stick walks', () => __shift.ctx.input.move.y > 0.9 && __shift.ctx.input.device === 'pad')
  await page.evaluate(() => {
    window.pad.axes[1] = 0
  })
  await tap(START)
  await on('pause')
  await tap(B)
  await on('play')
  await tap(START)
  await on('pause')
  await page.evaluate(() => {
    document.hasFocus = () => false
    ;(document.activeElement as HTMLElement).blur()
  })
  await tap(A)
  await on('play')
  await page.close()
}

export async function real({ browser, url, bad, same }: Bench): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }),
    on = (screen: string) =>
      page.waitForFunction(s => document.body.dataset.screen === s, screen, { timeout: 90000, polling: 50 })
  page.on('pageerror', e => bad.push(e.message))
  await page.goto(url)
  await on('menu')
  await page.tap('.page.menu .main')
  await on('play')
  await page.waitForFunction(() => document.querySelector('.touch')!.classList.contains('on'))
  const cdp = await page.context().newCDPSession(page),
    touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: number[][]) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y]) => ({ x, y })) })
  await page.waitForTimeout(500)
  if (await page.evaluate(() => document.querySelector('.slot')!.getBoundingClientRect().left < innerWidth))
    bad.push('the card shows before a tide has come')
  await touch('touchStart', [120, 300])
  await touch('touchMove', [120, 200])
  await page.waitForFunction(() => __shift.ctx.input.move.y > 0.9 && __shift.ctx.input.held('sprint'), null, {
    timeout: 5000,
  })
  await touch('touchEnd')
  await page.waitForFunction(() => __shift.ctx.input.move.y === 0, null, { timeout: 5000 })
  await page.tap('.halt')
  await on('pause')
  await page.waitForTimeout(100)
  same('the tap on the pause mutes nothing', await page.evaluate(() => __shift.ctx.settings.muted), false)
  await page.tap('.sound')
  same('a tap on the sound does', await page.evaluate(() => __shift.ctx.settings.muted), true)
  await page.tap('.page.pause .main')
  await on('play')
  await page.setViewportSize({ width: 390, height: 844 })
  await on('pause')
  await page.close()
}
