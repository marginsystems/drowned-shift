import { existsSync } from 'node:fs'
import { chromium, type Browser, type Page } from 'playwright-core'
import { createServer } from 'vite'
import type { Fake } from '../../dev/ui.ts'
import type { Screen } from '../../src/contract.ts'

declare global {
  interface Window {
    fake: Fake
  }
}

export interface Stage {
  browser: Browser
  url: string
  close(): Promise<void>
}

export function launch(): Promise<Browser> {
  const at =
    process.env.CHROME ??
    ['/usr/bin/google-chrome', '/usr/bin/chromium', '/opt/pw-browsers/chromium'].find(p => existsSync(p))
  return chromium.launch({
    ...(at ? { executablePath: at } : { channel: 'chrome' }),
    args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  })
}

export async function openStage(port: number, logLevel: 'warn' | 'error' = 'warn'): Promise<Stage> {
  const server = await createServer({ server: { port }, logLevel })
  const browser = await server
    .listen()
    .then(launch)
    .catch(async (e: unknown) => {
      await server.close()
      throw e
    })
  return {
    browser,
    url: server.resolvedUrls!.local[0],
    async close() {
      await browser.close()
      await server.close()
    },
  }
}

export async function onScreen(page: Page, screen: Screen, timeout = 60000): Promise<void> {
  await page.waitForFunction(s => document.body.dataset.screen === s, screen, { timeout, polling: 50 })
}

export async function playInHigh(stage: Stage, seed: string, width: number, height: number): Promise<Page> {
  const page = await stage.browser.newPage({ viewport: { width, height } })
  page.on('pageerror', e => console.error(e.message))
  await page.addInitScript(() => {
    try {
      localStorage.setItem('drowned-shift', JSON.stringify({ quality: 'high' }))
    } catch {
      return
    }
  })
  await page.goto(`${stage.url}?seed=${seed}`)
  await onScreen(page, 'menu', 90000)
  await page.keyboard.press('Enter')
  await onScreen(page, 'play', 90000)
  return page
}
