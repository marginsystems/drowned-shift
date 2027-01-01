import { openStage } from './browser.ts'
import { createBench, type Bench } from './check/bench.ts'
import { end } from './check/end.ts'
import { film } from './check/film.ts'
import { pad, real } from './check/game.ts'
import { hud } from './check/hud.ts'
import { flashes, warm } from './check/loading.ts'
import { keys, maker } from './check/menu.ts'
import { pale } from './check/pale.ts'
import { room } from './check/room.ts'
import { still } from './check/still.ts'
import { thumbs } from './check/thumbs.ts'

type Step = (bench: Bench) => Promise<void>

const steps: readonly Step[] = [hud, end, thumbs, room, keys, maker, still, pad, warm, flashes, film, pale, real],
  alone: readonly Step[] = [pad, real]

const stage = await openStage(5232),
  bench = createBench(stage),
  { bad } = bench

const only = process.argv.slice(2)
for (const name of only)
  if (!steps.some(s => s.name === name)) bad.push(`there is no step ${name}, only ${steps.map(s => s.name).join(', ')}`)
const run = (s: Step) => s(bench).catch((e: Error) => bad.push(s.name + ': ' + e.message)),
  all = steps.filter(s => !only.length || only.includes(s.name))
try {
  await Promise.all(all.filter(s => !alone.includes(s)).map(run))
  for (const s of all) if (alone.includes(s)) await run(s)
} finally {
  await stage.close()
}
if (bad.length) {
  console.error(bad.join('\n'))
  process.exit(1)
}
console.log('ok  the interface shows what is true, starts again clean, works by keys and builds nothing while playing')
