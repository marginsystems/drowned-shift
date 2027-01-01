import { guard, watch } from '../browser.ts'
import { limits } from '../limits.ts'
import { phoneCheck } from '../mobile.ts'
import type { Game } from './game.ts'

export async function light({ browser, url, bad, part, parts, ok }: Game): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
  watch(page, bad)
  await guard(page, bad)
  const r = await limits(page, url, part, parts)
  await ok(`is light enough: ${r}`)
  await page.close()
}

export async function mobile({ browser, url, shots, ok }: Game): Promise<void> {
  const summary = await phoneCheck(browser, url, { shots })
  await ok(summary)
}
