import { afterEach, expect, it } from 'vitest'
import { play, reload, pause } from '../handled.ts'

afterEach(pause)

it('loads the Longshoreman with its lever shut: the hand shuts it on the way up, and at the end one whole stroke brings the first round in', async () => {
  let stood = 0,
    fed = 0,
    most = 0,
    stroke = 0,
    end = 1
  await reload('lever', true, 0, p => {
    const open = Math.abs(p.model.parts.get('lever')!.node.rotation.x)
    end = open
    if (!fed) stood = Math.max(stood, open)
    if (p.model.parts.get('shell')!.node.visible) {
      fed++
      most = Math.max(most, open)
      stroke = 0
    } else stroke = Math.max(stroke, open)
  })

  expect(stood).toBeGreaterThan(0.7)
  expect(fed).toBeGreaterThan(60)
  expect(most).toBeLessThan(0.02)
  expect(stroke).toBeGreaterThan(0.9)
  expect(end).toBeLessThan(0.02)
}, 60000)

it.each([
  ['shot', false],
  ['shot', true],
  ['reload', false],
  ['reload', true],
] as const)("the Longshoreman's bolt goes back with its lever: %s, fewer flashes %s", async (what, calm) => {
  const p = await play('lever', 2),
    bolt = p.model.parts.get('bolt')!.node,
    lever = p.model.parts.get('lever')!.node,
    home = bolt.position.z
  let back = 0,
    open = 0
  p.ctx.settings.fewerFlashes = calm
  if (what === 'shot') p.keys.tap('fire')
  else {
    p.slot.mag = 0
    p.slot.reserve = 60
    p.step()
    p.keys.tap('reload')
  }
  for (let i = 0; i < (what === 'shot' ? 90 : 600); i++) {
    p.step()
    back = Math.max(back, bolt.position.z - home)
    open = Math.max(open, Math.abs(lever.rotation.x))
    if (what === 'reload' && p.stage === 'done') break
  }
  if (calm) expect(back).toBeLessThan(1e-6)
  else {
    expect(open, 'the lever opens').toBeGreaterThan(0.8)
    expect(back, 'and the bolt with it').toBeGreaterThan(0.015)
  }
})
