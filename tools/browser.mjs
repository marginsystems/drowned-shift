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
