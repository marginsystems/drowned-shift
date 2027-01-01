import { mkdirSync, readdirSync } from 'node:fs'
import { preview } from 'vite'
import { launch } from './browser.ts'
import { asked } from './check/asked.ts'
import { first } from './check/first.ts'
import { framed } from './check/framed.ts'
import { createOk, type Game, type Step } from './check/game.ts'
import { hits } from './check/hits.ts'
import { late } from './check/late.ts'
import { opening } from './check/opening.ts'
import { refused } from './check/refused.ts'
import { sameRun } from './check/same-run.ts'
import { screens } from './check/screens.ts'
import { light, mobile } from './check/weight.ts'
import { wholeRun } from './check/whole-run.ts'

const drawing = { screens, late, first, light, mobile },
  blind = { refused, wholeRun, sameRun, opening, hits, framed },
  { shots, names, part, parts } = asked(process.argv.slice(2), Object.keys({ ...drawing, ...blind }))

const server = await preview({ preview: { port: 5211 }, logLevel: 'warn' }),
  url = server.resolvedUrls!.local[0]
const browser = await launch()
if (shots) mkdirSync('shots', { recursive: true })
const bad: string[] = [],
  drowned = readdirSync('src/zombies').length > 1,
  game: Game = { browser, url, bad, shots, drowned, part, parts, ok: createOk(shots) }

const failed: unknown[] = [],
  turns = async (...list: Step[]) => {
    for (const one of list) await one(game).catch(e => failed.push(e))
  }
const chosen = (all: Record<string, Step>) =>
  Object.entries(all)
    .filter(([name]) => !names.length || names.includes(name))
    .map(([, check]) => check)
await Promise.all([turns(...chosen(drawing)), turns(...chosen(blind))])
await browser.close()
await server.close()
for (const e of failed) console.error(e)
if (bad.length) console.error(bad.join('\n'))
else console.log('ok  no error in the console')
process.exitCode = failed.length || bad.length ? 1 : 0
