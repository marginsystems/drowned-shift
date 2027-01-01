import { existsSync } from 'node:fs'
import { chromium, type Browser } from 'playwright-core'
import type { Fake } from '../../dev/ui.ts'

declare global {
  interface Window {
    /** The pretend game behind the interface. Only on dev/ui.html. */
    fake: Fake
  }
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
