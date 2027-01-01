import { readFileSync, writeFileSync } from 'node:fs'
import { between, PLAYERS, pick, play } from './simulate.ts'

export interface Played {
  tide: number
  earned: number[]
  seconds: number[]
  hurt: number[]
}

interface PilotTide {
  tide: number
  seconds: number
  earned: number
  hurt: number
}

interface PilotRun {
  screen: string
  tide: number
  bad: string[]
  tides: PilotTide[]
}

interface Report {
  runs: PilotRun[]
}

const numbers = (value: object, names: readonly string[]) =>
  names.every(name => typeof (value as Record<string, unknown>)[name] === 'number')
const isTide = (value: unknown): value is PilotTide =>
  typeof value === 'object' && !!value && numbers(value, ['tide', 'seconds', 'earned', 'hurt'])
const isRun = (value: unknown): value is PilotRun =>
  typeof value === 'object' &&
  !!value &&
  numbers(value, ['tide']) &&
  'screen' in value &&
  'tides' in value &&
  Array.isArray(value.tides) &&
  value.tides.every(isTide)
const isReport = (value: unknown): value is Report =>
  typeof value === 'object' && !!value && 'runs' in value && Array.isArray(value.runs) && value.runs.every(isRun)

function readReport(file: string): Report {
  const report: unknown = JSON.parse(readFileSync(file, 'utf8'))
  if (!isReport(report)) throw new Error(`${file} is no report of the pilot`)
  return report
}

export function pilotRuns(report: Report): Played[] {
  return report.runs
    .filter(r => r.screen === 'over')
    .map(r => {
      const p: Played = { tide: r.tide, earned: [], seconds: [], hurt: [] }
      let sum = 500
      for (const t of r.tides) {
        p.earned[t.tide] = sum
        sum += t.earned
        p.hurt[t.tide] = t.hurt
        if (t.tide < r.tide) p.seconds[t.tide] = t.seconds
      }
      return p
    })
}

export function table(real: Played[], simulated: Played[], cut = 0): string {
  const f = (n: number) => Math.round(n).toLocaleString('en-US')
  const mid = (runs: Played[], of: 'earned' | 'seconds' | 'hurt', n: number) => {
    const l = runs
      .filter(r => r.tide >= n)
      .map(r => r[of][n])
      .filter(v => v !== undefined)
    return l.length ? f(pick(l, 0.5)) : '-'
  }
  const last = pick(
      real.map(r => r.tide),
      0.5,
    ),
    ends = (runs: Played[]) => {
      const t = runs.map(r => r.tide)
      return `${pick(t, 0.5)}** in the median, the middle half of them on ${pick(t, 0.25)} to ${pick(t, 0.75)}`
    }
  const rows = Array.from({ length: last }, (_, i) => i + 1).map(
    n =>
      `| ${n} | ${(['earned', 'seconds', 'hurt'] as const).map(of => `${mid(real, of, n)} | ${mid(simulated, of, n)}`).join(' | ')} |`,
  )
  return [
    `The pilot ended on tide **${ends(real)} (${real.length} runs), the simulated decent player on tide **${ends(simulated)} (${simulated.length} runs).${cut ? ` ${cut} more of the pilot ran out of time while still alive and are left out, so its median is a little low.` : ''}`,
    '',
    '| Tide | Scrip until then: pilot | simulated | Seconds: pilot | simulated | Damage taken: pilot | simulated |',
    '| ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...rows,
  ].join('\n')
}

async function main() {
  const reports = process.argv
      .slice(2)
      .filter(a => !a.startsWith('--'))
      .map(readReport),
    real = reports.flatMap(pilotRuns),
    simulated: Played[] = []
  if (!real.length) throw new Error('No run of the pilot that ended. Was it started with --honest?')
  for (let seed = 1; seed <= 40; seed++) {
    const r = await play(PLAYERS.decent, seed)
    simulated.push({
      tide: r.tide,
      earned: r.earned,
      seconds: r.at.map((t, n) => (r.at[n + 1] ?? NaN) - t).map((t, n) => (n < r.tide ? t : undefined!)),
      hurt: Array.from({ length: r.tide + 1 }, (_, n) => r.hurt[n] ?? 0),
    })
  }
  const text = table(real, simulated, reports.reduce((n, r) => n + r.runs.length, 0) - real.length)
  console.log(text)
  if (process.argv.includes('--write')) {
    const file = new URL('README.md', import.meta.url)
    writeFileSync(file, between(readFileSync(file, 'utf8'), 'real', text))
  }
}

if (process.argv[1]?.endsWith('compare.ts')) await main()
