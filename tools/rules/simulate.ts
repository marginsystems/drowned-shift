// Plays src/rules/ with simulated players and says where the numbers lead.
//   node tools/rules/simulate.ts [--seeds 200] [--only decent] [--runs] [--write]
// --runs prints what was bought in the first six runs of each, --write puts the table into tools/rules/README.md. The same seeds
// give the same table.
import { readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import { startCannery } from './cannery.ts'
import { createPlayer, SKILLS, type Skill } from './player.ts'

/** Nobody plays longer than this. A run that gets here has found a way to win forever. */
export const LAST = 60
const STEP = 1 / 30

export interface Run {
  tide: number
  seconds: number
  kills: number
  scrip: number
  /** Scrip earned until the start of tide n, the 500 at the start with it. */ earned: number[]
  bought: string[]
  /** When tide n started. */ at: number[]
  /** Damage taken in tide n. */ hurt: number[]
}
/** Every way of playing that is tried: the three players, and what somebody might find to win forever. */
const good = SKILLS.good
export const PLAYERS: Record<string, Skill> = {
  ...SKILLS,
  'never misses': { ...good, name: 'never misses', hit: 1, far: 200, head: 0.9, react: 0.12 },
  'only circles': { ...good, name: 'only circles', only: 'circle', lead: 1 },
  'holds a corner': {
    ...good,
    name: 'holds a corner',
    only: 'corner',
    wish: [{ gun: 'lever' }, { gun: 'pump' }, { overhaul: 3 }],
  },
  'only melee': { ...good, name: 'only melee', only: 'melee' },
  'only Second Wind': { ...good, name: 'only Second Wind', wish: [{ tin: 'secondwind' }] },
}

export async function play(skill: Skill, seed: number, last = LAST): Promise<Run> {
  const c = await startCannery(seed),
    step = createPlayer(c, skill, seed),
    run: Run = { tide: 0, seconds: 0, kills: 0, scrip: 0, earned: [], bought: [], at: [], hurt: [] }
  c.keep = false
  let earned = 500,
    over = false
  c.bus.on('scrip', e => {
    if (e.reason !== 'spend') earned += e.amount
  })
  c.bus.on('tide:start', e => {
    run.earned[e.tide] = earned
    run.at[e.tide] = c.ctx.now
  })
  c.bus.on('player:hurt', e => {
    run.hurt[c.rules.tide] = (run.hurt[c.rules.tide] ?? 0) + e.damage
  })
  c.bus.on('buy', e => {
    if (e.kind !== 'ammo') run.bought.push(`${c.rules.tide}:${e.id}`)
  })
  c.bus.on('run:over', e => {
    over = true
    Object.assign(run, { tide: e.tide, seconds: e.seconds, kills: e.kills, scrip: e.scrip })
  })
  while (!over && c.rules.tide < last) {
    step(STEP)
    c.step(STEP)
  }
  if (!over) Object.assign(run, { tide: c.rules.tide, seconds: c.ctx.now, kills: c.rules.kills, scrip: earned - 500 })
  return run
}

export const pick = (list: number[], share: number) =>
  [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * share))] ?? 0
export function summary(runs: Run[]) {
  const tides = runs.map(r => r.tide),
    got = (n: number) => runs.filter(r => r.earned[n] !== undefined).map(r => r.earned[n]!)
  /** NaN when nobody got that far. */
  const by = (n: number) => (got(n).length ? pick(got(n), 0.5) : NaN)
  return {
    runs: runs.length,
    low: pick(tides, 0.1),
    q1: pick(tides, 0.25),
    median: pick(tides, 0.5),
    q3: pick(tides, 0.75),
    high: pick(tides, 0.9),
    most: Math.max(...tides),
    minutes:
      pick(
        runs.map(r => r.seconds),
        0.5,
      ) / 60,
    by3: by(3),
    by6: by(6),
    scrip: pick(
      runs.map(r => r.scrip),
      0.5,
    ),
    between: (a: number, b: number) => tides.filter(t => t >= a && t <= b).length / runs.length,
  }
}

/** Puts text between the two marks of that name. Without them there is nowhere to put it, and that is an error. */
export function between(page: string, name: string, text: string) {
  const marks = new RegExp(`<!-- ${name} -->[\\s\\S]*<!-- /${name} -->`)
  if (!marks.test(page)) throw new Error(`no <!-- ${name} --> and <!-- /${name} --> in the README`)
  return page.replace(marks, () => `<!-- ${name} -->\n${text}\n<!-- /${name} -->`)
}
async function main() {
  const arg = (name: string) => {
    const i = process.argv.indexOf('--' + name)
    return i < 0 ? undefined : (process.argv[i + 1] ?? '')
  }
  const seeds = Number(arg('seeds') ?? 200),
    only = arg('only')
  if (!Number.isInteger(seeds) || seeds < 1)
    throw new Error(`--seeds wants a whole number from 1, not "${arg('seeds')}"`)
  const jobs = Object.keys(PLAYERS)
    .filter(n => !only || n.includes(only))
    .flatMap(name =>
      Array.from({ length: name in SKILLS ? seeds : Math.ceil(seeds / 10) }, (_, i) => ({ name, seed: i + 1 })),
    )
  if (!jobs.length) throw new Error(`--only "${only}" is none of: ${Object.keys(PLAYERS).join(', ')}`)
  if (process.argv.includes('--write'))
    between(readFileSync(new URL('README.md', import.meta.url), 'utf8'), 'table', '') // before the long run, not after it
  if (only !== undefined && process.argv.includes('--write'))
    throw new Error('--write wants all players: the table in the README has a row for each')
  const results: Record<string, Run[]> = {},
    begun = Date.now()
  let next = 0
  await Promise.all(
    Array.from(
      { length: Math.min(availableParallelism(), jobs.length) },
      () =>
        new Promise<void>((done, fail) => {
          const worker = new Worker(new URL(import.meta.url), { workerData: 'rules' })
          const feed = () => {
            const job = jobs[next++]
            if (job) worker.postMessage(job)
            else {
              void worker.terminate()
              done()
            }
          }
          worker.on('message', ({ name, seed, run }: { name: string; seed: number; run: Run }) => {
            ;(results[name] ??= [])[seed - 1] = run
            feed()
          })
          worker.on('error', fail)
          feed()
        }),
    ),
  )
  const f = (n: number) => (Number.isNaN(n) ? '-' : Math.round(n).toLocaleString('en-US'))
  const rows = Object.keys(PLAYERS)
    .filter(n => results[n])
    .map(name => {
      const s = summary(results[name]!)
      return `| ${name} | ${s.runs} | ${s.low} | ${s.q1} | **${s.median}** | ${s.q3} | ${s.high} | ${s.most} | ${f(s.minutes)} | ${f(s.by3)} | ${f(s.by6)} | ${f(s.scrip)} |`
    })
  const table = [
    '| Player | Runs | 10% | 25% | Median tide | 75% | 90% | Best | Minutes | Scrip by tide 3 | Scrip by tide 6 | Scrip in the run |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...rows,
  ].join('\n')
  const goal = (name: string, a: number, b: number, text: string) =>
    results[name] ? [`${(summary(results[name]!).between(a, b) * 100).toFixed(0)}% of the runs of a ${text}`] : []
  const goals =
    [
      ...goal('beginner', 4, 7, 'beginner end on tides 4 to 7'),
      ...goal('decent', 10, 15, 'decent player end on tides 10 to 15'),
      ...goal('good', 21, LAST, 'very good one get past tide 20'),
    ].join(', ') + '.'
  const endless = Object.values(results)
    .flat()
    .filter(r => r.tide >= LAST).length
  const text = `${table}\n\n${goals} ${endless ? `${endless} runs got to tide ${LAST}: somebody has found a way to win forever.` : `No run got to tide ${LAST}.`}`
  console.log(`${text}\n${jobs.length} runs in ${((Date.now() - begun) / 1000).toFixed(0)} s`)
  if (process.argv.includes('--write')) {
    const file = new URL('README.md', import.meta.url)
    writeFileSync(file, between(readFileSync(file, 'utf8'), 'table', text))
  }
  if (process.argv.includes('--runs'))
    for (const n in results)
      for (const r of results[n]!.slice(0, 6)) console.log(n, r.tide, f(r.seconds), r.kills, r.bought.join(' '))
}
if (!isMainThread && workerData === 'rules')
  parentPort!.on('message', ({ name, seed }: { name: string; seed: number }) => {
    void (async () => {
      parentPort!.postMessage({ name, seed, run: await play(PLAYERS[name]!, seed) })
    })()
  })
else if (process.argv[1]?.endsWith('simulate.ts')) await main()
