import type { Browser, Page } from 'playwright-core'
import { createServer, type LogLevel } from 'vite'
import { launch, watch } from '../browser.ts'

export interface Opening {
  port: number
  logLevel: LogLevel
  query?: string
}

export async function onPlayerPage(
  { port, logLevel, query = '' }: Opening,
  work: (page: Page, bad: string[]) => Promise<void>,
): Promise<void> {
  const server = await createServer({ server: { port }, logLevel }),
    bad: string[] = []
  let browser: Browser | undefined
  try {
    await server.listen()
    browser = await launch()
    const page = await browser.newPage({ viewport: { width: 320, height: 200 } })
    watch(page, bad)
    await page.goto(server.resolvedUrls!.local[0] + 'dev/player.html' + query)
    await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 60000 })
    await work(page, bad)
  } finally {
    await browser?.close()
    await server.close()
  }
}
