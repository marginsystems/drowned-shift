import assert from 'node:assert/strict'
import { openBlind } from '../browser.ts'
import type { Game } from './game.ts'
import { addRecord } from './record.ts'

export async function opening({ browser, url, bad }: Game): Promise<void> {
  const page = await openBlind(browser, url, bad)
  await page.evaluate(addRecord)
  const [plain, whole, cut, skipped, paused] = await page.evaluate(() => {
    const s = __shift,
      c = s.ctx,
      kept = window.record(place => [
        c.now,
        c.player.health,
        c.player.yaw,
        ...place,
        ...c.zombies.list.flatMap(z => [z.id, z.state, z.position.x, z.position.z, z.health]),
      ])
    c.settings.cinematic = true
    const key = (type: string, code: string) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }))
    const { input } = s,
      takeAny = input.takeAny.bind(input),
      clear = input.clear.bind(input)
    let trace: string[] = []
    input.takeAny = () => {
      const any = takeAny()
      trace.push(`frame took ${any}`)
      return any
    }
    input.clear = () => {
      trace.push('cleared')
      clear()
    }
    const how = () =>
      `${s.screen()}, input ${input.active ? 'on' : 'off'}, ${input.waiting ? 'something' : 'nothing'} waits, ${document.hidden ? 'hidden' : 'in sight'}, ${document.hasFocus() ? 'with' : 'without'} focus, shot ${c.fx.shot?.kind ?? 'over'}`
    const play = (open: boolean, press?: number) => {
      kept.sum = []
      kept.steps = 0
      s.pilot(false)
      s.start(41, open)
      const mag = c.weapons.slots[c.weapons.active]!.mag,
        began = c.now
      let pictures = 0,
        away = 0,
        told = 'never pressed'
      while (c.fx.shot) {
        const now = pictures === press
        if (now) {
          trace = [`before: ${how()}`]
          document.querySelector('#world')!.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }))
          trace.push(`click: ${how()}`)
          key('keydown', 'Space')
          trace.push(`key: ${how()}`)
        }
        s.frame(1 / 60, false)
        if (now) told = [...trace, `after: ${how()}`].join('\n  ')
        pictures++
        if (kept.steps && c.fx.shot) away++
      }
      if (!open) s.step()
      const at = c.now,
        first = kept.steps,
        full = c.weapons.slots[c.weapons.active]!.mag === mag && !c.weapons.reloading
      key('keyup', 'Space')
      s.input.clear()
      s.pilot(true, { help: true, seed: 7 })
      s.run(90 - at)
      s.pilot(false)
      return { ...kept, pictures, began, at, first, away, full, told, last: c.random() }
    }
    const skipped = (code: string) => {
      s.pilot(false)
      s.start(41, true)
      let n = 0
      while (c.fx.shot && n < 400) {
        if (n === 9) key('keydown', code)
        s.frame(1 / 60, false)
        n++
      }
      key('keyup', code)
      return n
    }
    const paused = () => {
      s.pilot(false)
      s.start(41, true)
      kept.steps = 0
      for (let i = 0; i < 30; i++) s.frame(1 / 60, false)
      const early = c.now
      key('keydown', 'KeyP')
      key('keyup', 'KeyP')
      const r: unknown[] = [early < 0, s.screen(), c.fx.shot]
      for (let i = 0; i < 30; i++) s.frame(1 / 60, false)
      r.push(c.now, kept.steps)
      s.resume()
      s.frame(1 / 60, false)
      s.frame(1 / 60, false)
      return [...r, s.screen(), kept.steps > 0]
    }
    return [play(false), play(true), play(true, 90), ['KeyW', 'Enter', 'KeyZ'].map(skipped), paused()] as const
  })
  assert.equal(plain.pictures, 0)
  assert.equal(whole.began, -5)
  assert.ok(Math.abs(whole.pictures - 300) <= 1, `${whole.pictures} pictures`)
  assert.equal(
    cut.pictures,
    91,
    `the press at picture 90 ended it after ${cut.pictures}, in Chrome ${browser.version()}:\n  ${cut.told}`,
  )
  assert.deepEqual(skipped, [10, 10, 10], 'any key ends it, also one that does nothing in the game')
  assert.deepEqual(
    paused,
    [true, 'pause', null, 0, 0, 'play', true],
    'the pause ends it, and the run begins after the pause',
  )
  for (const o of [whole, cut]) {
    assert.equal(o.first, 1, 'the first step comes with the end of it')
    assert.ok(o.at > 0 && o.at < 0.02)
    assert.equal(o.away, 0)
    assert.ok(o.full, 'the press that ends it does nothing else')
  }
  assert.ok(plain.sum.length > 40)
  assert.deepEqual(whole.sum, plain.sum)
  assert.equal(whole.last, plain.last)
  assert.deepEqual(cut.sum, plain.sum)
  await page.close()
  console.log(`ok  plays the opening before the run, and the same run after it (${String(plain.sum.at(-1)![6])} scrip)`)
}
