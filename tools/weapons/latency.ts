// How long from a real click to the frame with the flash, in dev/player.html with the clock running: node tools/weapons/latency.ts
// Without a graphics card a frame is slow, so the picture is small. What counts is the second number: frames drawn after the click without the flash.
import { createServer } from 'vite'
import { launch, watch } from '../browser.ts'
import type { DevWindow } from './dev.d.ts'
declare const window: DevWindow
const server = await createServer({ server: { port: 5213 }, logLevel: 'warn' })
await server.listen()
const browser = await launch(),
  bad: string[] = []
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 200 } })
  watch(page, bad)
  await page.goto(server.resolvedUrls!.local[0] + 'dev/player.html')
  await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 60000 })
  await page.mouse.click(160, 100)
  await page.waitForFunction(() => document.pointerLockElement, null, { timeout: 5000 })
  for (let i = 0; i < 40; i++) {
    if (i % 8 === 0) await page.evaluate(() => window.dev.ctx.weapons.refill())
    await page.waitForTimeout(260 + ((i * 37) % 50))
    await page.mouse.down()
    await page.waitForTimeout(40)
    await page.mouse.up()
  }
  const { record, frame } = await page.evaluate(async () => {
    const t: number[] = []
    await new Promise<void>(done => {
      const go = (at: number) => {
        t.push(at)
        if (t.length < 40) requestAnimationFrame(go)
        else done()
      }
      requestAnimationFrame(go)
    })
    return { record: window.dev.record, frame: (t.at(-1)! - t[0]) / (t.length - 1) }
  })
  if (bad.length) throw new Error(bad.join('\n'))
  if (!record.length) throw new Error('0 of 40 clicks fired')
  const ms = record.map(r => r[0]).sort((a, b) => a - b),
    late = record.map(r => r[1])
  console.log(
    `${record.length} of 40 clicks fired; a frame takes ${frame.toFixed(1)} ms; click to flash: middle ${ms[ms.length >> 1].toFixed(1)} ms, worst ${ms.at(-1)!.toFixed(1)} ms; frames without it: at most ${Math.max(...late)}`,
  )
  if (record.length < 38 || Math.max(...late) > 0) process.exitCode = 1
} finally {
  await browser.close()
  await server.close()
}
