// Plays the built game as nobody would: every key at random, pauses, new starts, other settings in the middle of a shot. Run `npm run build` first.
//   node tools/monkey.ts [--seeds 1,2,3] [--seconds 600] [--late]
// After each half second it looks at everything that must hold whatever happens, and says what did not.
// --late: no new starts. The pilot plays 40 seconds of each minute, so that the nonsense gets to the later tides.
import type { Vector3 } from 'three'
import { preview } from 'vite'
import type { Action } from '../src/contract.ts'
import type { Bot } from '../src/core/input.ts'
import { guard, launch, watch } from './browser.ts'

const arg = <T extends string | number | undefined = undefined>(name: string, or?: T) => {
  const i = process.argv.indexOf('--' + name)
  return (i < 0 ? or : process.argv[i + 1]) as string | T
}
const seeds = arg('seeds', '1,2,3').split(',').map(Number),
  seconds = Number(arg('seconds', 600)),
  late = process.argv.includes('--late')
const server = await preview({ preview: { port: 5214 }, logLevel: 'warn' }),
  browser = await launch(),
  bad: string[] = []
const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
watch(page, bad)
await guard(page, bad)
await page.goto(server.resolvedUrls!.local[0] + '?check=blind')
await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 120000, polling: 50 })

for (const seed of seeds) {
  const r = await page.evaluate(play, { seed, seconds, late }),
    did = Object.entries(r.did)
      .map(([k, n]) => `${n} ${k}`)
      .join(', ')
  console.log(`seed ${seed}: ${r.played} s, up to tide ${r.tide}, ${did}: ${r.wrong.length ? 'WRONG' : 'all right'}`)
  for (const w of r.wrong) {
    console.log('  ' + w)
    bad.push(`seed ${seed}: ${w}`)
  }
}
await browser.close()
await server.close()
if (bad.length) {
  console.error(`\n${bad.length} wrong\n` + bad.slice(0, 20).join('\n'))
  process.exitCode = 1
}

/** In the page. Its own dice, so that a seed always presses the same keys. */
function play({ seed, seconds, late }: { seed: number; seconds: number; late: boolean }) {
  let state = seed * 7919 + 1
  const dice = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return state / 4294967296
    },
    pick = <T>(list: readonly T[]) => list[Math.floor(dice() * list.length)],
    fine = Number.isFinite
  const whole = (n: number, most = Number.MAX_SAFE_INTEGER) => Number.isInteger(n) && n >= 0 && n <= most
  const s = window.__shift,
    c = s.ctx,
    wrong = new Map<string, string>(),
    did: Record<string, number> = {},
    screen = () => document.body.dataset.screen,
    count = (what: string) => {
      did[what] = (did[what] ?? 0) + 1
    }
  const say = (what: string, value: string | number) => {
    if (!wrong.has(what))
      wrong.set(what, `${what}: ${value}, ${c.now.toFixed(1)} s into tide ${c.rules.tide}, screen ${screen()}`)
  }
  const press = (code: string) => {
    for (const type of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }))
  }

  // The walls of the map, and a little: nobody may ever be on the other side of them. The sea bed, where some of them come from, is 3.2 m down.
  const box: Record<'x' | 'z', [number, number]> = { x: [Infinity, -Infinity], z: [Infinity, -Infinity] }
  for (const w of c.world.windows)
    for (const k of ['x', 'z'] as const) {
      box[k][0] = Math.min(box[k][0], w.outside[k], w.inside[k])
      box[k][1] = Math.max(box[k][1], w.outside[k], w.inside[k])
    }
  const inside = (p: Vector3) =>
      p.x > box.x[0] - 1 && p.x < box.x[1] + 1 && p.z > box.z[0] - 1 && p.z < box.z[1] + 1 && p.y > -4 && p.y < 6,
    where = (p: Vector3) => `${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}`
  const look = () => {
    const { player: p, rules, weapons, zombies, camera } = c
    if (!inside(p.position)) say('the player is out of the map', where(p.position))
    if (!fine(p.yaw) || !(Math.abs(p.pitch) < 1.6)) say('the view', `${p.yaw} ${p.pitch}`)
    if (!(p.health >= 0 && p.health <= p.maxHealth + 1e-6)) say('health', `${p.health} of ${p.maxHealth}`)
    if (!whole(rules.scrip)) say('scrip', rules.scrip)
    if (!whole(rules.left)) say('left in the tide', rules.left)
    if (!whole(zombies.alive, 24)) say('up at once', zombies.alive)
    if (!camera.matrixWorld.elements.every(fine) || !fine(camera.fov)) say('the camera', 'not a number')
    if (!weapons.slots[weapons.active]) say('an empty hand', weapons.active)
    for (const w of weapons.slots)
      if (w) {
        const t = weapons.stats[w.id]
        if (t.fuel ? !(w.mag >= 0 && w.mag <= t.mag) : !whole(w.mag, t.mag + 1) || !whole(w.reserve, t.reserve * 1.5))
          say(`rounds of ${w.id}`, `${w.mag} and ${w.reserve}`)
      }
    // Only those who are still on their way through the water, or lie dead in it, may be further out.
    for (const z of zombies.list)
      if (
        !fine(z.position.x + z.position.y + z.position.z) ||
        (!['outside', 'dying', 'gone'].includes(z.state) && !inside(z.position))
      )
        say('one of the drowned is out of the map', `${z.state}, ${where(z.position)}`)
    for (const [id, n] of rules.boards) if (!whole(n, 6)) say(`planks of ${id}`, n)
  }

  const bot: Bot = {
      move: { x: 0, y: 0 },
      held: new Set(),
      tap: new Set(),
      yaw: 0,
      pitch: 0,
      think() {
        bot.yaw = turn
        bot.pitch = tilt
      },
    },
    guns = Object.keys(c.weapons.stats)
  const actions: Action[] = [
      'jump',
      'crouch',
      'reload',
      'swap',
      'use',
      'melee',
      'aim',
      'fire',
      'sprint',
      'slot1',
      'slot2',
    ],
    spots = [...c.world.doors.map(d => d.position), ...c.world.windows.map(w => w.inside)]
  let turn = 0,
    tilt = 0,
    tide = 0,
    played = 0
  const nonsense = (t: number) => {
    if (dice() < 0.5) {
      bot.move.x = dice() * 2 - 1
      bot.move.y = dice() < 0.7 ? 1 : -1
    }
    if (dice() < 0.6) {
      turn = (dice() - 0.5) * 0.3
      tilt = (dice() - 0.5) * 0.1
    }
    for (const a of actions) {
      if (dice() < 0.12) bot.held.add(a)
      if (dice() < 0.3) bot.held.delete(a)
      if (dice() < 0.15) bot.tap.add(a)
    }
    if (dice() < 0.05) c.rules.scrip += 1500 // so that it can buy
    if (dice() < 0.03) {
      const a = pick(spots),
        p = c.player.position
      p.set(a.x + (a.x > 0 ? -0.8 : 0.8), p.y, a.z + (a.z > 0 ? -0.8 : 0.8))
      count('put at a door or window')
    }
    if (dice() < 0.006) {
      c.weapons.give(pick(guns))
      count('other guns')
    }
    const e = dice()
    if (e < 0.02) {
      press('KeyP')
      count('pauses')
      if (dice() < 0.5) {
        c.settings.quality = pick(['low', 'auto', 'high'] as const)
        c.settings.save()
        count('other qualities')
      }
      if (dice() < 0.3) {
        c.settings.fov = 60 + Math.floor(dice() * 50)
        c.settings.save()
        count('other views')
      }
      if (dice() < 0.2) s.draw(0.1)
      const way = late ? 1 : dice()
      if (way < 0.1) {
        c.ui.on.quit()
        s.draw(0.05)
        s.start(seed + t)
        count('ways through the menu')
      } else if (way < 0.2) {
        c.ui.on.restart()
        count('new starts')
      } else c.ui.on.resume()
    } else if (e < 0.024 && !late) {
      s.start((seed * 100 + t) | 0)
      count('new starts')
    }
    if (screen() !== 'play') {
      if (screen() === 'pause') c.ui.on.resume()
      else {
        s.draw(0.1)
        s.start((seed * 1000 + t) | 0)
        count('deaths')
      }
    }
    s.input.bot = bot
    s.run(0.5)
    if (dice() < 0.2) s.draw(0.016)
  }

  s.hold()
  s.start(seed)
  for (let t = 0; t < seconds && wrong.size < 12; t += 0.5) {
    try {
      if (late && t % 60 < 40) {
        if (t % 60 === 0) s.pilot(true, { help: true, seed })
        s.run(0.5)
      } else {
        if (late) {
          if (t % 60 === 40) s.pilot(false)
          c.player.health = c.player.maxHealth
        }
        nonsense(t)
      }
      look()
    } catch (x) {
      say('threw', `${(x as Error).message} ${(x as Error).stack!.split('\n')[1]?.trim()}`)
    }
    tide = Math.max(tide, c.rules.tide)
    played = t + 0.5
  }
  s.pilot(false)
  s.input.bot = null
  return { wrong: [...wrong.values()], did, tide, played }
}
