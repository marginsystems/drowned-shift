import assert from 'node:assert/strict'
import { watch } from '../browser.ts'
import type { Game } from './game.ts'

export async function refused({ browser, url, ok }: Game): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
    wrong: string[] = []
  watch(page, wrong)
  await page.addInitScript(() => {
    type Get = (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) => RenderingContext | null
    const all = HTMLCanvasElement.prototype as { getContext: Get },
      get = all.getContext
    all.getContext = function (kind, ...rest) {
      return /webgl/.test(kind) ? null : get.call(this, kind, ...rest)
    }
  })
  await page.goto(url)
  const text = page.getByRole('alert')
  await text.waitFor({ timeout: 60000 })
  assert.match(await text.innerText(), /hardware acceleration/)
  assert.equal(await page.evaluate(() => document.body.dataset.failed), 'graphics')
  assert.ok(wrong.length)
  assert.deepEqual(
    wrong.filter(e => !/Error creating WebGL context/.test(e)),
    [],
  )
  await ok('says so when the browser gives no graphics', page)
  await page.close()
}
