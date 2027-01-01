import assert from 'node:assert/strict'
import { openBlind } from '../browser.ts'
import type { Game } from './game.ts'
import { addRecord } from './record.ts'

interface Run {
  sum: unknown[][]
  steps: number
  frames: number
  slow: number
  shots: number
  lost: number
  shut: number
  last: number
}
interface Both {
  on: Run
  off: Run
}
declare global {
  interface Window {
    both(seed: number): Both
  }
}

export async function sameRun({ browser, url, bad }: Game): Promise<void> {
  const page = await openBlind(browser, url, bad)
  const runs: Both[] = [],
    all = (which: keyof Both, what: Exclude<keyof Run, 'sum'>) => runs.reduce((n, r) => n + r[which][what], 0),
    enough = () => all('on', 'slow') > 60 && all('on', 'shots') > 100 && all('on', 'shut') > 100
  await page.evaluate(addRecord)
  await page.evaluate(() => {
    const s = __shift,
      c = s.ctx,
      kept = window.record(place => [
        c.now,
        c.player.health,
        c.player.yaw,
        c.player.pitch,
        ...place,
        ...c.zombies.list.flatMap(z => [z.id, z.state, z.position.x, z.position.z]),
      ])
    let kills = 0
    c.bus.on('zombie:die', e =>
      c.bus.emit('moment', { kind: kills++ % 2 ? 'multi' : 'last', at: e.point, id: e.id, dir: e.dir, safe: true }),
    )
    const eye = c.camera.position.clone(),
      walk = c.player.step.bind(c.player),
      shut = new Set<number>()
    c.player.step = dt => {
      if (c.settings.cinematic) {
        if (c.fx.shot) shut.add(kept.steps)
      } else c.fx.shot = shut.has(kept.steps) ? { kind: 'last', seconds: 1, k: 0 } : null
      walk(dt)
    }
    const play = (seed: number, cinematic: boolean): Run => {
      c.settings.cinematic = cinematic
      kept.sum = []
      kept.steps = kills = 0
      s.start(seed)
      s.pilot(true, { help: true, seed: 7 })
      s.run(30)
      let frames = 0,
        slow = 0,
        shots = 0,
        lost = 0
      while (kept.steps < 5400 && frames < 9000 && s.screen() === 'play') {
        s.frame(1 / 60, false)
        frames++
        if (c.fx.timeScale < 0.5) slow++
        if (c.fx.shot) shots++
        if (c.camera.position.distanceTo(c.player.eye(eye)) > 0.5) lost++
      }
      s.pilot(false)
      return { ...kept, frames, slow, shots, lost, shut: shut.size, last: c.random() }
    }
    window.both = seed => {
      shut.clear()
      return { on: play(seed, true), off: play(seed, false) }
    }
  })
  for (let seed = 41; seed < 46 && !enough(); seed++) {
    const run = await page.evaluate(seed => window.both(seed), seed),
      { on, off } = run,
      name = `seed ${seed}`
    runs.push(run)
    assert.ok(on.frames > off.frames, name)
    assert.equal(on.lost, 0, `${name}: after each picture the camera is back in the eyes`)
    assert.equal(on.steps, 5400, name)
    assert.deepEqual(on.sum, off.sum, name)
    assert.equal(on.last, off.last, name)
  }
  assert.ok(
    enough(),
    `in ${runs.length} runs with moments: slow motion in ${all('on', 'slow')} pictures, the camera away in ${all('on', 'shots')} and for ${all('on', 'shut')} steps`,
  )
  assert.deepEqual(
    [all('off', 'slow'), all('off', 'shots')],
    [0, 0],
    'without moments there is no slow motion and no shot',
  )
  await page.close()
  console.log(
    `ok  plays the same run with moments and without (${runs.length} seed${runs.length > 1 ? 's' : ''}, ${all('on', 'frames') - all('off', 'frames')} pictures more, ${all('on', 'shots')} from outside)`,
  )
}
