import assert from 'node:assert/strict'
import { watch } from '../browser.ts'
import type { Game } from './game.ts'

export async function framed({ browser, url, bad, ok }: Game): Promise<void> {
  const outer = await browser.newPage({ viewport: { width: 320, height: 180 } })
  watch(outer, bad)
  await outer.route('**/frame.html', r =>
    r.fulfill({
      contentType: 'text/html',
      body: `<link rel="icon" href="data:,"><iframe sandbox="allow-scripts allow-pointer-lock" src="${url}?check=blind" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe><a href="#">A link of the page around it</a>`,
    }),
  )
  await outer.goto(url + 'frame.html')
  const inner = outer.frames().find(f => f !== outer.mainFrame()) ?? (await outer.waitForEvent('frameattached'))
  await inner.waitForFunction(() => document.body?.dataset.screen === 'menu', null, { timeout: 240000, polling: 50 })
  await inner.evaluate(() => __shift.ctx.ui.on.play())
  await inner.waitForFunction(() => document.body.dataset.screen === 'play', null, { timeout: 20000 })
  await ok('runs in a sandboxed frame')

  const has = () => inner.evaluate(() => [document.body.dataset.screen, document.hasFocus()])
  await outer.locator('iframe').focus()
  await inner.evaluate(() => window.focus())
  assert.deepEqual(await has(), ['play', true])
  await outer.keyboard.press('Tab')
  await outer.keyboard.press('Shift+Tab')
  assert.deepEqual(await has(), ['play', true], 'Tab takes the keyboard away from the game')
  await outer.keyboard.press('KeyP')
  await inner.waitForFunction(() => document.body.dataset.screen === 'pause', null, { timeout: 20000 })
  const at = () => inner.evaluate(() => document.activeElement?.textContent),
    first = await at()
  await outer.keyboard.press('Tab')
  assert.notEqual(await at(), first, 'Tab moves the focus in the pause')
  await ok('keeps the keyboard when somebody presses Tab')
  await outer.close()
}
