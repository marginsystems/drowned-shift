// Lets the pilot play the built game in several seeds at once, without drawing, and says what went wrong. Run `npm run build` first.
//   node tools/pilot.ts [--tides 10] [--seeds 1,2,3] [--wall 600] [--honest] [--shots] [--loud] [--json file]
// --wall is the most seconds it may take here, --loud says how far every seed is.
// A blow that would end the run is called off and counted, so that every run gets to the last tide. --honest lets the pilot die, and says in which tide.
import { mkdirSync, writeFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { preview } from 'vite'
import type { Spot } from '../src/contract.ts'
import { guard, launch, watch } from './browser.ts'

const arg = <T extends string | number | undefined = undefined>(name: string, or?: T) => {
  const i = process.argv.indexOf('--' + name)
  return (i < 0 ? or : process.argv[i + 1]) as string | T
}
const has = (name: string) => process.argv.includes('--' + name)
const tides = Number(arg('tides', 10)),
  seeds = arg('seeds', '1,2,3').split(',').map(Number),
  limit = 45 * 60,
  wall = Number(arg('wall', 600)) * 1000
const began = performance.now(),
  server = await preview({ preview: { port: 5212 }, logLevel: 'warn' }),
  url = server.resolvedUrls!.local[0],
  browser = await launch()
if (has('shots')) mkdirSync('shots', { recursive: true })
const open = async (bad: string[]) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } })
  watch(page, bad)
  await guard(page, bad)
  await page.goto(url + (has('shots') ? '?check' : '?check=blind'))
  await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 120000, polling: 50 })
  // On high, whatever this browser would choose: the effects are the ones a graphics card gets.
  await page.evaluate(() => {
    __shift.hold()
    __shift.ctx.settings.quality = 'high'
    __shift.ctx.settings.save()
  })
  return page
}

/** Walks to every place of the map, with nobody there. */
async function tour() {
  const bad: string[] = [],
    page = await open(bad)
  const lost = await survey(page)
  const r = await page.evaluate(() => {
    __shift.start(1)
    __shift.pilot(true, { tour: true })
    for (let i = 0; i < 600 && !__shift.report()!.done; i++) __shift.run(1)
    return { ...__shift.report()!, now: __shift.ctx.now }
  })
  await page.close()
  return { ...r, lost, bad }
}
/** Every place of the map with all doors open: is there a way from the start, and from every way in to the start? */
const survey = (page: Page) =>
  page.evaluate(() => {
    __shift.start(1)
    const { world } = __shift.ctx,
      lost: string[] = []
    for (const d of world.doors) world.setDoor(d.id, true)
    const front = (s: Spot) =>
      s.position.clone().add(s.position.clone().set(-Math.sin(s.yaw), 0, -Math.cos(s.yaw)).multiplyScalar(1.1))
    for (const s of [
      ...world.windows.filter(w => !w.open),
      ...world.doors,
      ...world.wallWeapons,
      ...world.perks,
      ...world.crates,
    ])
      if (!world.path(world.start.position, front(s)).length) lost.push(`${s.id}: no way to it`)
    for (const w of world.windows)
      if (!world.path(w.open ? w.outside : w.inside, world.start.position).length)
        lost.push(`${w.id}: no way in from it`)
    return lost
  })

async function play(seed: number) {
  const bad: string[] = [],
    page = await open(bad)
  if (has('loud')) console.log(`  seed ${seed}: loaded after ${((performance.now() - began) / 1000).toFixed(0)} s`)
  await page.evaluate(
    ([seed, help]) => {
      __shift.start(seed)
      __shift.pilot(true, { help, seed })
    },
    [seed, !has('honest')] as const,
  )
  let r,
    shown = 0
  do {
    r = await page.evaluate(tides => {
      const t = performance.now(),
        c = __shift.ctx
      while (performance.now() - t < 1500 && __shift.screen() === 'play' && c.rules.tide <= tides) __shift.run(1)
      const { slots } = c.weapons
      return {
        ...__shift.report()!,
        now: c.now,
        tide: c.rules.tide,
        phase: c.rules.phase,
        scrip: c.rules.scrip,
        screen: __shift.screen(),
        guns: slots.map(s => s && `${s.id} ${s.mag}+${s.reserve}`),
        perks: [...c.rules.perks],
        doors: [...c.rules.openDoors],
        up: c.zombies.list
          .filter(z => z.state !== 'gone' && z.state !== 'dying')
          .map(z => `${z.state} ${z.position.toArray().map(n => n.toFixed(1))}`),
      }
    }, tides)
    if (has('loud'))
      console.log(
        `  seed ${seed}: ${((performance.now() - began) / 1000).toFixed(0)} s here, ${r.now.toFixed(0)} s there, tide ${r.tide}, ${r.up.length} up, ${r.scrip} scrip, ${JSON.stringify(r.doing)}`,
      )
    if (has('shots') && r.tide > shown) {
      shown = r.tide
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.evaluate(() => __shift.draw())
      await page.screenshot({ path: `shots/pilot-${seed}-tide-${r.tide}.png` })
      await page.setViewportSize({ width: 320, height: 180 })
    }
  } while (r.screen === 'play' && r.tide <= tides && r.now < limit && performance.now() - began < wall)
  await page.close()
  return { seed, ...r, wall: (performance.now() - began) / 1000, bad, done: r.tide > tides, died: r.screen === 'over' }
}

let failed = false
const wrong = (what: string, list: readonly unknown[]) => {
  if (list.length) {
    failed = true
    console.log(`  ${what}:`)
    for (const l of list.slice(0, 12))
      console.log('    ' + (typeof l === 'string' ? l.split('\n').slice(0, 4).join('\n    ') : JSON.stringify(l)))
    if (list.length > 12) console.log(`    and ${list.length - 12} more`)
  }
}
try {
  // One that breaks off is told about like the others, and does not take them with it.
  const [toured, ...played] = await Promise.allSettled([tour(), ...seeds.map(play)])
  const walk =
    toured.status === 'fulfilled'
      ? toured.value
      : { toured: 0, now: 0, done: false, lost: [], unreachable: [], blocked: [], bad: [String(toured.reason)] }
  const runs = played.filter(p => p.status === 'fulfilled').map(p => p.value)
  console.log(
    `the map: walked to ${walk.toured} places in ${Math.round(walk.now)} s${walk.done ? '' : ', NOT FINISHED'}`,
  )
  if (!walk.done) failed = true
  wrong('no way on the map', walk.lost)
  wrong('no way to', walk.unreachable)
  wrong('the pilot hung', walk.blocked)
  wrong('errors', walk.bad)
  for (const r of runs) {
    console.log(
      `\nseed ${r.seed}: ${r.done ? `played ${tides} tides` : r.died ? `DIED in tide ${r.tide}` : `NOT FINISHED, in tide ${r.tide}`} after ${Math.round(r.now)} s of the game (${Math.round(r.wall)} s here), ${r.shots} shots, ${r.hits} hits${r.saves.length ? `, would have died in tide ${r.saves[0]} and ${r.saves.length - 1} times after that` : ''}`,
    )
    console.log('  tide  seconds  kills  earned  spent  hurt  planks  broken')
    for (const t of r.tides.filter(t => t.tide <= tides))
      console.log(
        '  ' +
          [
            String(t.tide).padStart(4),
            String(Math.round(t.seconds)).padStart(8),
            ...[t.kills, t.earned, t.spent, t.hurt, t.planks, t.broken].map((n, i) =>
              String(Math.round(n)).padStart([6, 7, 6, 5, 7, 7][i]),
            ),
          ].join(' '),
      )
    console.log(`  bought: ${r.bought.map(b => `${b.kind} ${b.id} (tide ${b.tide})`).join(', ') || 'nothing'}`)
    console.log(
      `  at the end: ${r.scrip} scrip, ${r.guns.filter(Boolean).join(', ')}, perks ${r.perks.join(' ') || 'none'}, doors ${r.doors.join(' ') || 'none'}`,
    )
    // An honest run may end early, that is what it is for. Anything else has to get to the last tide.
    if (!r.done && !(r.died && has('honest'))) {
      failed = true
      console.log(`  still up: ${r.up.join(' | ') || 'nobody'}; the pilot: ${JSON.stringify(r.doing)}`)
    }
    wrong('errors', r.bad)
    wrong('stuck', r.stuck)
    wrong('no way to', r.unreachable)
    wrong('nothing offered at', r.silent)
    wrong('the pilot hung', r.blocked)
  }
  played.forEach((p, i) => {
    if (p.status === 'rejected') {
      failed = true
      console.log(`\nseed ${seeds[i]}: BROKE OFF\n  ${(p.reason as Error | undefined)?.stack ?? p.reason}`)
    }
  })
  if (arg('json')) writeFileSync(arg('json')!, JSON.stringify({ walk, runs }, null, 1))
} finally {
  await browser.close()
  await server.close()
}
process.exitCode = failed ? 1 : 0
