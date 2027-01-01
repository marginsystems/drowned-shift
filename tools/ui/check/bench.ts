import type { Browser, BrowserContextOptions, Page } from 'playwright-core'
import type { Stage } from '../browser.ts'

export interface Pad extends Gamepad {
  axes: number[]
  buttons: { pressed: boolean; touched: boolean; value: number }[]
}

declare global {
  interface Window {
    early?: boolean
    asked?: string[]
    OWA?: { open(url: string): boolean } | undefined
    pad: Pad
    reads: number
  }
}

export interface Bench {
  readonly browser: Browser
  readonly url: string
  readonly bad: string[]
  readonly open: (screen: string, options?: BrowserContextOptions) => Promise<Page>
  readonly same: (what: string, got: unknown, want: unknown) => void
  readonly soon: (what: string, look: () => Promise<unknown>, want: unknown) => Promise<void>
}

export function createBench({ browser, url }: Stage): Bench {
  const bad: string[] = [],
    base = url + 'dev/ui.html'

  function same(what: string, got: unknown, want: unknown) {
    if (JSON.stringify(got) !== JSON.stringify(want))
      bad.push(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`)
  }

  async function soon(what: string, look: () => Promise<unknown>, want: unknown) {
    let got: unknown
    for (const end = Date.now() + 9000; Date.now() < end;) {
      got = await look()
      if (JSON.stringify(got) === JSON.stringify(want)) return
      await new Promise(r => setTimeout(r, 60))
    }
    same(what, got, want)
  }

  async function open(screen: string, options: BrowserContextOptions = {}) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, ...options })
    page.on('pageerror', e => bad.push(e.message))
    page.on('console', m => {
      if (m.type() === 'error') bad.push(m.text() + ' ' + m.location().url)
    })
    await page.goto(`${base}?screen=${screen}${options.hasTouch ? '&thumbs' : ''}`)
    await page.waitForFunction(() => window.fake)
    await page.evaluate(() => {
      window.fake.hold()
    })
    return page
  }

  return { browser, url, bad, open, same, soon }
}
