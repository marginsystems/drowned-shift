import { statSync } from 'node:fs'
import { chromium, type Browser, type Page } from 'playwright-core'

const own = ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser']
export function launch(more: readonly string[] = []): Promise<Browser> {
  const at = process.env.CHROME ?? own.find(p => statSync(p, { throwIfNoEntry: false })?.isFile())
  return chromium.launch({
    ...(at ? { executablePath: at } : { channel: 'chrome' }),
    args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...more],
  })
}
export function watch(page: Page, bad: string[]): void {
  page.setDefaultNavigationTimeout(240000)
  page.on('pageerror', e => bad.push(e.stack ?? e.message))
  page.on('console', m => {
    if (m.type() === 'error') bad.push(`${m.text()} ${m.location().url}`)
  })
}
export async function openBlind(browser: Browser, url: string, bad: string[], timeout = 240000): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
  watch(page, bad)
  await guard(page, bad)
  await page.goto(url + '?check=blind')
  await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout, polling: 50 })
  return page
}
interface Beat {
  calls: number
  what: string
  since: number
  beat: number
}
interface Frame {
  functionName: string
  location: { scriptId: string; lineNumber: number; columnNumber?: number }
}
export async function guard(page: Page, bad: string[], every = 3000): Promise<void> {
  await page.addInitScript(() => {
    window.__beat = 0
    setInterval(() => window.__beat!++, 200)
  })
  const cdp = await page.context().newCDPSession(page)
  let last: Beat | null = null,
    same = 0,
    timer: NodeJS.Timeout | undefined
  const next = () => {
    timer = setTimeout(() => {
      cdp.send('Debugger.pause').catch(() => {})
    }, every)
  }
  await cdp.send('Debugger.enable')
  const hangs = async (callFrames: Frame[]) => {
    const { result } = await cdp.send('Runtime.evaluate', {
        expression:
          '(b => b ? { calls: b.calls, what: b.what, since: b.since, beat: window.__beat } : null)(window.__shift?.busy)',
        returnByValue: true,
      }),
      b = result.value as Beat | null
    same =
      b !== null &&
      last !== null &&
      b.calls === last.calls &&
      b.what === last.what &&
      b.since === last.since &&
      b.beat === last.beat
        ? same + 1
        : 0
    last = b
    const stuck = !!b && callFrames.length > 0 && same >= (b?.what ? 1 : 2)
    if (stuck) {
      const code = await Promise.all(
        callFrames.slice(0, 3).map(async ({ location: l, functionName }) => {
          try {
            const { scriptSource } = await cdp.send('Debugger.getScriptSource', { scriptId: l.scriptId }),
              line = scriptSource.split('\n')[l.lineNumber],
              column = l.columnNumber ?? 0
            return line.slice(Math.max(0, column - 90), column + 90)
          } catch {
            return `${functionName || 'a function'}, whose code cannot be read`
          }
        }),
      )
      bad.push(
        `${b?.what ? b.what + ', or what it calls,' : 'Something outside the steps'} does not come back. It goes round here:\n  ${code.join('\n  called from ')}`,
      )
      cdp.send('Runtime.terminateExecution').catch(() => {})
    }
    return stuck
  }
  const look = async ({ callFrames }: { callFrames: Frame[] }) => {
    const stuck = await hangs(callFrames).catch(() => false)
    await cdp.send('Debugger.resume').catch(() => {})
    if (!stuck) next()
  }
  cdp.on('Debugger.paused', e => {
    void look(e)
  })
  next()
  page.on('close', () => clearTimeout(timer))
}
