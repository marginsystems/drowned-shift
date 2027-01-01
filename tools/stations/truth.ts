// Does what the stations show agree with what rules holds? Core's pilot plays whole runs of the built game, four times a second
// everything is compared, and in the middle a new run is begun. Without a picture. Run `npm run build` first.
//   node tools/stations/truth.ts [tides] [seed,seed…]
import { preview } from 'vite'
import { guard, launch, watch } from '../browser.ts'
import type { AllStations } from '../../src/stations/index.ts'
/** What play() leaves on the window of its page. */
interface Truth {
  looks: number
  wrong: string[]
  seed?: number
  seen: Record<'planks' | 'doors' | 'tins' | 'drops' | 'offers' | 'meals', number>
  begin(seed: number): void
  look?(): void
  go?(seed: number, tides: number, wall: number): { tide: number; now: number; on: boolean }
}
declare const __truth: Truth, window: Window & typeof globalThis & { __truth: Truth }

const tides = Number(process.argv[2] ?? 10),
  seeds = (process.argv[3] ?? '1,2,3,4').split(',').map(Number)
const server = await preview({ preview: { port: 5233 }, logLevel: 'warn' }),
  browser = await launch()
const all: Record<string, number> = {}
let failed = false

async function play(seed: number) {
  const bad: string[] = [],
    page = await browser.newPage({ viewport: { width: 320, height: 180 } })
  watch(page, bad)
  await guard(page, bad)
  await page.goto(server.resolvedUrls!.local[0] + '?check=blind')
  await page.waitForFunction(() => document.body.dataset.screen === 'menu', null, { timeout: 120000, polling: 50 })
  await page.evaluate(() => {
    const g = window.__shift,
      c = g.ctx,
      s = c.stations as AllStations,
      r = c.rules,
      drops = new Set<number>(),
      since = new Map<string, number>()
    g.hold()
    let offered: string | null | undefined = null
    c.bus.on('pickup:drop', e => drops.add(e.id))
    for (const k of ['pickup:take', 'pickup:gone'] as const) c.bus.on(k, e => drops.delete(e.id))
    c.bus.on('crate', e => {
      offered = e.stage === 'offer' ? e.weapon : null
    })
    const t: Truth = (window.__truth = {
      looks: 0,
      wrong: [],
      seen: { planks: 0, doors: 0, tins: 0, drops: 0, offers: 0, meals: 0 },
      begin(seed) {
        drops.clear()
        since.clear()
        offered = null
        g.start(seed)
        g.pilot(true, { help: true, seed })
        t.look!()
      },
    })
    /** `most`: seconds that a thing may take to get there. */
    const same = (
      what: string,
      shown: string | number | boolean | null | undefined,
      held: string | number | boolean | null | undefined,
      most: number,
    ) => {
      if (shown === held) {
        since.delete(what)
        return
      }
      if (!since.has(what)) since.set(what, c.now)
      if (c.now - since.get(what)! > most && since.get(what)! >= 0) {
        t.wrong.push(`seed ${t.seed}, tide ${r.tide}, ${c.now.toFixed(1)} s: ${what} shows ${shown}, rules has ${held}`)
        since.set(what, Infinity)
      }
    }
    t.look = () => {
      t.looks++
      for (const w of c.world.windows)
        if (!w.open) {
          const n = r.boards.get(w.id)!
          same(w.id, s.boards.nailed(w.id), n, 0.1)
          t.seen.planks += 6 - n
        }
      for (const d of c.world.doors) {
        const open = r.openDoors.has(d.id)
        same(d.id, s.doors.openness(d.id) === 1, open, 4)
        if (open) t.seen.doors++
        else if (s.doors.openness(d.id) !== 0 || s.doors.told(d.id)) t.wrong.push(`${d.id} opens, and nobody bought it`)
      }
      for (const p of c.world.perks) {
        const own = r.perks.has(p.perk ?? p.id)
        same(`locker ${p.id}`, s.lockers.open(p.perk ?? p.id), own, 3)
        if (own) t.seen.tins++
      }
      same('pickups', s.pickups.shown().sort().join(' '), [...drops].sort().join(' '), 0.1)
      t.seen.drops += drops.size
      same('crane', s.crane!.shown, offered, 0.3)
      if (offered) t.seen.offers++
      if (s.lockers.eating) t.seen.meals++
    }
    t.go = (seed, tides, wall) => {
      t.seed = seed
      const began = performance.now()
      while (performance.now() - began < wall && g.screen() === 'play' && r.tide <= tides) {
        g.run(0.25)
        t.look!()
      }
      return { tide: r.tide, now: c.now, on: g.screen() === 'play' && r.tide <= tides }
    }
    t.begin(1)
  })
  // First a run that is broken off half way, then one from the start.
  for (const [n, most] of [
    [seed + 100, Math.ceil(tides / 2)],
    [seed, tides],
  ]) {
    await page.evaluate(n => __truth.begin(n), n)
    for (let r = { on: true }; r.on;) r = await page.evaluate(([n, most]) => __truth.go!(n, most, 1500), [n, most])
  }
  const { looks, wrong, seen } = await page.evaluate(() => ({
    looks: __truth.looks,
    wrong: __truth.wrong,
    seen: __truth.seen,
  }))
  await page.close()
  console.log(
    `seed ${seed}: compared ${looks} times. Missing planks ${seen.planks}, open doors ${seen.doors}, tins ${seen.tins}, pickups ${seen.drops}, offers of the crane ${seen.offers}, meals ${seen.meals}`,
  )
  for (const l of [...wrong, ...bad].slice(0, 15)) {
    failed = true
    console.log('  ' + l)
  }
  for (const [k, n] of Object.entries(seen)) all[k] = (all[k] ?? 0) + n
}
try {
  await Promise.all(seeds.map(play))
} finally {
  await browser.close()
  await server.close()
}
// A comparison of nothing proves nothing.
const never = Object.keys(all).filter(k => !all[k])
console.log(
  failed
    ? 'NOT the same'
    : never.length
      ? `the same as far as it went, but too short: no ${never.join(', no ')}`
      : 'what is shown and what rules holds are the same',
)
process.exit(failed || never.length ? 1 : 0)
