// Opens a muted browser without a graphics card, the same one for every tool.
import { statSync } from 'node:fs'
import { chromium } from 'playwright-core'

const own = ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser']
export function launch(more = []) {
  const at = process.env.CHROME ?? own.find(p => statSync(p, { throwIfNoEntry: false })?.isFile())
  return chromium.launch({ ...(at ? { executablePath: at } : { channel: 'chrome' }), args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...more] })
}
/** Collects everything that went wrong on a page into `bad`. Without a graphics card a page waits for the pictures of the others while it opens, so it has time for that. */
export function watch(page, bad) {
  page.setDefaultNavigationTimeout(240000)
  page.on('pageerror', e => bad.push(e.stack ?? e.message))
  page.on('console', m => { if (m.type() === 'error') bad.push(`${m.text()} ${m.location().url}`) })
}
/**
 * Notices code that never comes back. A page in an endless loop answers nothing, so this looks in through the debugger:
 * it says which part it is, shows the code it goes round in, and ends it. For pages with window.__shift.
 * Call it before the page is opened. It never goes by how long a step has taken: the clock runs on while the page is paused, and a busy machine answers late.
 */
export async function guard(page, bad, every = 3000) {
  // A page that is held gives no part its turn and is well all the same. This goes on as long as nothing keeps the page.
  await page.addInitScript(() => { window.__beat = 0; setInterval(() => window.__beat++, 200) })
  const cdp = await page.context().newCDPSession(page)
  let last = null, same = 0, timer = 0
  const next = () => { timer = setTimeout(() => cdp.send('Debugger.pause').catch(() => {}), every) }
  await cdp.send('Debugger.enable')
  cdp.on('Debugger.paused', async ({ callFrames }) => {
    let stuck = false
    try {
      const { result: { value: b } } = await cdp.send('Runtime.evaluate', { expression: '(b => b ? { calls: b.calls, what: b.what, since: b.since, beat: window.__beat } : null)(window.__shift?.busy)', returnByValue: true })
      // Either the page is still in the very same call, or it is in something beside the steps and no part gets its turn any more.
      same = b && last && b.calls === last.calls && b.what === last.what && b.since === last.since && b.beat === last.beat ? same + 1 : 0; last = b
      stuck = !!b && callFrames.length > 0 && same >= (b.what ? 1 : 2)
      if (stuck) {
        // The report comes with or without the code.
        const code = await Promise.all(callFrames.slice(0, 3).map(async ({ location: l, functionName }) => {
          try { return (await cdp.send('Debugger.getScriptSource', { scriptId: l.scriptId })).scriptSource.split('\n')[l.lineNumber].slice(Math.max(0, l.columnNumber - 90), l.columnNumber + 90) } catch { return `${functionName || 'a function'}, whose code cannot be read` }
        }))
        bad.push(`${b.what ? b.what + ', or what it calls,' : 'Something outside the steps'} does not come back. It goes round here:\n  ${code.join('\n  called from ')}`)
        cdp.send('Runtime.terminateExecution').catch(() => {}) // answers only after the page goes on
      }
    } catch { /* the page has been closed, or is on its way to another one */ }
    await cdp.send('Debugger.resume').catch(() => {})
    if (!stuck) next() // from now on, so that the page has this long to get on
  })
  next()
  page.on('close', () => clearTimeout(timer))
}
