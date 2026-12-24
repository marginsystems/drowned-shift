import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
export function launch() {
  const at = process.env.CHROME ?? ['/usr/bin/google-chrome', '/usr/bin/chromium', '/opt/pw-browsers/chromium'].find(p => existsSync(p))
  return chromium.launch({ ...(at ? { executablePath: at } : { channel: 'chrome' }), args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
}
