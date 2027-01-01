import type { Browser, Page } from 'playwright-core'
import type { Screen } from '../../src/contract.ts'

type Ok = (name: string, page?: Page) => Promise<void>

export interface Game {
  browser: Browser
  url: string
  bad: string[]
  shots: boolean
  drowned: boolean
  part: number
  parts: number
  ok: Ok
}

export type Step = (game: Game) => Promise<void>

export function createOk(shots: boolean): Ok {
  let n = 0
  return async (name, page) => {
    console.log('ok  ' + name)
    if (shots && page)
      await page.screenshot({ path: `shots/${String(++n).padStart(2, '0')}-${name.replace(/\W+/g, '-')}.png` })
  }
}

export const at = (page: Page, screen: Screen): Promise<unknown> =>
  page.waitForFunction(s => document.body.dataset.screen === s, screen, { timeout: 240000, polling: 50 })
