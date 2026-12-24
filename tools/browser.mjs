// Opens a muted browser without a graphics card, the same one for every tool.
import { statSync } from 'node:fs'
import { chromium } from 'playwright-core'

const own = ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser']
export function launch(more = []) {
  const at = process.env.CHROME ?? own.find(p => statSync(p, { throwIfNoEntry: false })?.isFile())
  return chromium.launch({ ...(at ? { executablePath: at } : { channel: 'chrome' }), args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...more] })
}
/** Collects everything that went wrong on a page into `bad`. */
export function watch(page, bad) {
  page.on('pageerror', e => bad.push(e.stack ?? e.message))
  page.on('console', m => { if (m.type() === 'error') bad.push(`${m.text()} ${m.location().url}`) })
}
/**
 * Notices code that never comes back. A page in an endless loop answers nothing, so this looks in through the debugger:
 * it says which part it is, shows the code it goes round in, and ends it. For pages with window.__shift.
 */
export async function guard(page, bad, every = 3000) {
  const cdp = await page.context().newCDPSession(page)
  let calls = 0, same = 0
  await cdp.send('Debugger.enable')
  cdp.on('Debugger.paused', async ({ callFrames }) => {
    try {
      const { result: { value: b } } = await cdp.send('Runtime.evaluate', { expression: '(b => b ? { calls: b.calls, what: b.what, age: performance.now() - b.since } : null)(window.__shift?.busy)', returnByValue: true })
      // Either one step of a part takes this long, or something beside them does, and no part gets its turn any more.
      same = b?.calls && b.calls === calls ? same + 1 : 0; calls = b?.calls ?? 0
      if (b && callFrames.length && (b.what ? b.age > 2000 : same >= 2)) {
        const code = await Promise.all(callFrames.slice(0, 3).map(async ({ location: l }) => (await cdp.send('Debugger.getScriptSource', { scriptId: l.scriptId })).scriptSource.split('\n')[l.lineNumber].slice(Math.max(0, l.columnNumber - 90), l.columnNumber + 90)))
        clearInterval(timer)
        bad.push(`${b.what ? b.what + ', or what it calls,' : 'Something outside the steps'} does not come back. It goes round here:\n  ${code.join('\n  called from ')}`)
        cdp.send('Runtime.terminateExecution').catch(() => {}) // answers only after the page goes on
      }
      await cdp.send('Debugger.resume')
    } catch { /* the page has been closed */ }
  })
  const timer = setInterval(() => cdp.send('Debugger.pause').catch(() => clearInterval(timer)), every)
  page.on('close', () => clearInterval(timer))
}
