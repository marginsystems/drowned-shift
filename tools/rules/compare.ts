// Puts core's pilot in the real game beside the simulated decent player.
//   npm run build && node tools/pilot.ts --honest --tides 30 --seeds 1,2,3,4 --json real-1.json
//   node tools/rules/compare.ts real-1.json real-2.json … [--write]
// --honest matters: without it the pilot cannot die. --write puts the table into tools/rules/README.md.
import { readFileSync, writeFileSync } from 'node:fs'
import { between, PLAYERS, pick, play } from './simulate.ts'

/** What this needs of a run, whoever played it. Lists are by tide: [1] is the first. */
export interface Played {
  tide: number
  earned: number[]
  seconds: number[]
  hurt: number[]
}
interface Report {
  runs: {
    screen: string
    tide: number
    bad: string[]
    tides: { tide: number; seconds: number; earned: number; hurt: number }[]
  }[]
}

/** The runs of the pilot that ended by dying. One that ran out of time says nothing about where it would have ended. */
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

export function table(real: Played[], simulated: Played[], cut = 0) {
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
      .map(f => JSON.parse(readFileSync(f, 'utf8')) as Report),
    real = reports.flatMap(pilotRuns),
    simulated: Played[] = []
  if (!real.length) throw new Error('No run of the pilot that ended. Was it started with --honest?')
  for (let seed = 1; seed <= 40; seed++) {
    const r = await play(PLAYERS.decent!, seed)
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
