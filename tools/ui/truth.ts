// The pilot plays the real game, and every number that the HUD writes is compared with what the game says, twice a second.
// Then the run ends, the time card has to add up, and a second run has to start clean.
// node tools/ui/truth.ts [tides] [seeds] [seconds it may take]
import { createServer } from 'vite'
import { launch } from './browser.ts'

declare global {
  interface Window {
    looks: number
    wrong: Record<string, string>
    clean(): void
    look(): void
  }
}

const [tides = '5', seeds = '1,2', wall = '80'] = process.argv.slice(2),
  bad: string[] = []
const server = await createServer({ server: { port: 5255 }, logLevel: 'error' })
await server.listen()
const browser = await launch().catch(async e => {
  await server.close()
  throw e
})

async function play(seed: string) {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } }),
    on = (s: string) =>
      page.waitForFunction(s => document.body.dataset.screen === s, s, { timeout: 60000, polling: 50 })
  page.on('pageerror', e => bad.push(`${seed}: ${e.message}`))
  await page.goto(`${server.resolvedUrls!.local[0]}?check=blind`)
  await on('menu')
  await page.evaluate(() => {
    const { ctx } = window.__shift,
      q = (s: string) => document.querySelector(s)!,
      on = (n: Element) => n.classList.contains('on'),
      num = (s: string) => Number(q(s).textContent.replace(/\D/g, ''))
    window.clean = () => {
      window.looks = 0
      window.wrong = {}
    }
    const same = (what: string, shown: string | number | boolean, is: string | number | boolean) => {
      if (shown !== is)
        window.wrong[what] ??= `shows ${shown}, is ${is}, in tide ${ctx.rules.tide} at ${Math.round(ctx.now)} s`
    }
    window.look = () => {
      ctx.ui.frame(1 / 60, 1)
      window.looks++
      const { rules: r, weapons: w, player } = ctx,
        slot = w.slots[w.active],
        up = player.health > 0,
        p = up ? r.prompt : null
      same('scrip', num('.purse b'), r.scrip)
      same('health', num('.tin b'), Math.ceil(Math.max(0, player.health)))
      if (r.tide) same('tide', num('.plate b'), r.tide)
      if (r.phase === 'rising') same('left', num('.float b'), Math.max(0, r.left))
      if (slot) {
        same('gun', q('.gun .name').textContent, w.stats[slot.id].name)
        same('spare', num('.spare b'), slot.reserve)
      }
      same('prompt', on(q('.prompt')), !!p)
      if (p) same('what the prompt says', q('.prompt').textContent.includes(p.label), true)
      if (p?.cost) same('price in red', q('.prompt').classList.contains('broke'), p.cost > r.scrip)
      same('tins', document.querySelectorAll('.tins .on').length, r.perks.size)
      same('pickups', document.querySelectorAll('.finds .on').length, [...r.buffs.values()].filter(v => v > 0).length)
      same('special tide', on(q('.special')), !!r.special)
    }
  })
  for (const run of [1, 2]) {
    const until = run === 1 ? Number(tides) : 2,
      began = Date.now()
    let tide = 0
    await page.evaluate(
      seed => {
        const s = window.__shift
        window.clean()
        s.hold()
        s.start(seed)
        s.pilot(true)
        s.run(0.1)
        window.look()
      },
      Number(seed) + run * 100,
    )
    await on('play')
    while (tide <= until && Date.now() - began < Number(wall) * 1000)
      tide = await page.evaluate(() => {
        const s = window.__shift
        for (let i = 0; i < 40 && s.screen() === 'play'; i++) {
          s.run(0.5)
          window.look()
        }
        return s.ctx.rules.tide
      })
    const is = await page.evaluate(() => {
      const s = window.__shift,
        { ctx } = s
      s.pilot(false)
      for (let i = 0; i < 60 && ctx.player.alive; i++) {
        ctx.player.hurt(9999, ctx.player.position.clone().add({ x: 1, y: 0, z: 1 }))
        s.run(1)
      }
      const { tide, kills, headshots } = ctx.rules
      s.run(4)
      s.hold(false)
      return { tide, kills, headshots }
    })
    await on('over')
    await page.waitForTimeout(300)
    const card = await page.evaluate(() => ({
      rows: [...document.querySelectorAll('.page.over .card .row em')].map(n => Number(n.textContent) || 0),
      text: document.querySelector<HTMLElement>('.page.over')!.innerText.replace(/\s+/g, ' '),
    }))
    if (is.tide <= card.rows.length && card.rows.reduce((a, b) => a + b, 0) !== is.kills)
      bad.push(`${seed}, run ${run}: the card says ${card.rows}, the game ${is.kills}`)
    for (const [what, n] of [
      ['Put down', is.kills],
      ['In the head', is.headshots],
    ])
      if (!card.text.includes(`${what} ${n}`)) bad.push(`${seed}, run ${run}: the end does not say "${what} ${n}"`)
    const { looks, wrong } = await page.evaluate(() => ({ looks: window.looks, wrong: window.wrong }))
    for (const what in wrong) bad.push(`${seed}, run ${run}: ${what} ${wrong[what]}`)
    console.log(`seed ${seed}, run ${run}: tide ${is.tide}, ${is.kills} down, ${looks} looks`)
  }
  await page.close()
}
try {
  await Promise.all(seeds.split(',').map(s => play(s).catch((e: Error) => bad.push(`${s}: ${e.message}`))))
} finally {
  await browser.close()
  await server.close()
}
if (bad.length) {
  console.error(bad.join('\n'))
  process.exit(1)
}
console.log('ok  the HUD never said anything else than the game')
