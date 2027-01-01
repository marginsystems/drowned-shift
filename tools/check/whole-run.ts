import assert from 'node:assert/strict'
import type { Ctx } from '../../src/contract.ts'
import { openBlind } from '../browser.ts'
import type { Game } from './game.ts'

type Seen = Record<string, unknown>
declare global {
  interface Window {
    seen: Seen
    yes: (c: Ctx, r: ReturnType<typeof __shift.report>, seen: Seen) => unknown
  }
}

export async function wholeRun({ browser, url, bad, drowned }: Game): Promise<void> {
  const began = performance.now(),
    page = await openBlind(browser, url, bad)
  const starts = await page.evaluate(() => {
    const { ctx, screen } = __shift,
      { on } = ctx.ui
    const read = () => [screen(), ctx.practice, ctx.now]
    on.play('practice')
    const first = read()
    on.restart()
    const again = read()
    on.quit()
    return [first, again, read()]
  })
  assert.deepEqual(
    starts,
    [
      ['play', true, 0],
      ['play', true, 0],
      ['menu', false, 0],
    ],
    'practice restarts immediately and ends on quit',
  )
  const until = async (done: string, most: number) => {
    await page.evaluate(`void (window.yes = (c, r, seen) => ${done})`)
    return page.evaluate(most => {
      const s = __shift,
        c = s.ctx,
        { yes } = window,
        end = c.now + most
      while (!yes(c, s.report(), window.seen) && c.now < end && s.screen() === 'play') s.run(0.5)
      return { yes: !!yes(c, s.report(), window.seen), now: Math.round(c.now), report: s.report() }
    }, most)
  }
  const must = async (name: string, done: string, most: number) => {
    const r = await until(done, most)
    assert.ok(r.yes, `the pilot did not get to "${name}" in ${most} s: ${JSON.stringify(r.report)}`)
    console.log(`ok  ${name} (${r.now} s into the run)`)
  }
  await page.evaluate(() => {
    const s = __shift,
      { bus } = s.ctx
    s.hold()
    s.ctx.settings.quality = 'high'
    s.ctx.settings.save()
    window.seen = {}
    for (const e of ['tide:clear', 'crate', 'door:open'] as const)
      bus.on(e, x => {
        window.seen['stage' in x ? 'crate:' + x.stage : e] = x
      })
    s.start(7)
    s.pilot(true, { help: true, seed: 7 })
    s.run(45)
  })
  const bought = (kind: string) => `r.bought.some(b => b.kind === '${kind}')`
  if (drowned) await must('shoots, and clears tide 1', "seen['tide:clear'] && r.hits > 5", 150)
  else console.log('--  not checked: tide 1, because src/zombies is still empty')
  await page.evaluate(() => __shift.ctx.rules.earn(30000, 'pickup'))
  await must('buys a gun from the wall', bought('weapon'), 120)
  await must('opens a door', `${bought('door')} && seen['door:open']`, 120)
  await must('takes a tin', `${bought('perk')} && c.rules.perks.size > 0`, 300)
  await must(
    'gets something out of the crane',
    `${bought('crate')} && (seen['crate:taken'] || seen['crate:sunk'])`,
    300,
  )
  const wrong = await page.evaluate(() => {
    const r = __shift.report()!
    return { stuck: r.stuck, unreachable: r.unreachable, blocked: r.blocked }
  })
  assert.deepEqual(wrong, { stuck: [], unreachable: [], blocked: [] })
  if (drowned) {
    const end = await page.evaluate(() => {
      const s = __shift
      s.pilot(false)
      for (let i = 0; i < 400 && s.screen() === 'play'; i++) s.run(1)
      return s.screen()
    })
    assert.equal(end, 'over', 'a player who does nothing dies')
    console.log('ok  dies')
  }
  const fresh = await page.evaluate(() => {
    const s = __shift,
      c = s.ctx,
      w = c.weapons
    c.ui.on.restart()
    s.run(0.1)
    return {
      screen: s.screen(),
      tide: c.rules.tide,
      scrip: c.rules.scrip,
      doors: c.rules.openDoors.size,
      perks: c.rules.perks.size,
      health: c.player.health,
      up: c.zombies.alive,
      guns: w.slots.filter(g => g !== null).map(g => g.id),
    }
  })
  assert.deepEqual(fresh, {
    screen: 'play',
    tide: 0,
    scrip: 500,
    doors: 0,
    perks: 0,
    health: 100,
    up: 0,
    guns: ['sidearm'],
  })
  console.log(
    `ok  starts again from nothing (the whole run took ${Math.round((performance.now() - began) / 1000)} s here)`,
  )
  await page.close()
}
