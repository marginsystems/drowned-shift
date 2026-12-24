// The interface in a real browser with a pretend game behind it: what stands in the DOM, the keys, and that playing builds nothing.
import { createServer } from 'vite'
import { launch } from './browser.mjs'
const server = await createServer({ server: { port: 5232 }, logLevel: 'warn' }); await server.listen()
const browser = await launch().catch(async e => { await server.close(); throw e }), bad = [], base = server.resolvedUrls.local[0] + 'dev/ui.html'
const same = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`) }
async function open(screen, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, ...options })
  page.on('pageerror', e => bad.push(e.message)); page.on('console', m => { if (m.type() === 'error') bad.push(m.text() + ' ' + m.location().url) })
  await page.goto(`${base}?screen=${screen}`); await page.waitForFunction(() => window.fake); await page.evaluate(() => { window.fake.hold() })
  return page
}
const seen = page => page.evaluate(() => {
  const t = s => document.querySelector(s)?.textContent, on = s => document.querySelector(s).classList.contains('on')
  return { scrip: t('.purse > b'), health: t('.tin b'), tide: t('.plate b'), left: t('.float b'), gun: t('.gun .name'), spare: t('.spare b'), mag: document.querySelector('.wheels').getAttribute('aria-label'), prompt: on('.prompt') ? t('.prompt .what') : null, tins: document.querySelectorAll('.tins .on').length, finds: document.querySelectorAll('.tag.on').length, news: on('.news'), card: on('.slot') }
})
const steps = [
  async function hud() {
    const page = await open('play')
    await page.evaluate(() => window.fake.busy())
    same('everything at once', await seen(page), { scrip: '1,240', health: '88', tide: '4', left: '13', gun: 'Gutter', spare: '24', mag: '2', prompt: 'Raise the shutter to the cold store', tins: 3, finds: 1, news: true, card: false })
    same('price in red', await page.evaluate(() => [document.querySelector('.prompt').classList.contains('broke'), document.querySelector('.prompt em').textContent, getComputedStyle(document.querySelector('.prompt .price b')).color]), [true, '260 short', 'rgb(255, 106, 71)'])
    await page.evaluate(() => { const { ctx, run } = window.fake; ctx.rules.scrip = 5000; run(0.05) })
    same('refused for another reason', await page.evaluate(() => [document.querySelector('.prompt').className, document.querySelector('.prompt em').textContent]), ['prompt on no', 'not now'])
    await page.evaluate(() => { const { ctx, run } = window.fake; ctx.rules.scrip = 1240; run(0.05) })
    // The same hour of play again: nothing may be added or taken away.
    same('nodes made while playing', await page.evaluate(async () => {
      const { fake } = window, { ctx, v } = fake; let made = 0
      const watch = new MutationObserver(all => { for (const m of all) for (const n of [...m.addedNodes, ...m.removedNodes]) if (n.nodeType === 1) made++ }); watch.observe(document.querySelector('#ui'), { subtree: true, childList: true })
      for (let i = 0; i < 300; i++) { ctx.bus.emit('scrip', { amount: 10, total: 0, reason: 'hit' }); ctx.rules.scrip += 10; ctx.player.yaw += 0.1; ctx.bus.emit('player:hurt', { damage: 9, health: 50, from: v(i % 7, 0, 3) }); ctx.bus.emit('zombie:hit', { part: i % 2 ? 'head' : 'arm' }); ctx.rules.prompt = i % 3 ? ctx.rules.prompt : { id: 'b', kind: 'board', label: 'Nail up a board', cost: 0, can: true, hold: 0.6 }; fake.run(0.2) }
      await new Promise(r => setTimeout(r)); watch.disconnect(); return made
    }), 0)
    await page.evaluate(() => { window.fake.tide(5, 20); window.fake.run(0.1) }); same('the card comes with the tide', (await seen(page)).card, true)
    await page.evaluate(() => { window.fake.start(); window.fake.run(0.1) })
    same('after a restart', await seen(page), { scrip: '500', health: '100', tide: '0', left: '', gun: 'Gutter', spare: '24', mag: '2', prompt: null, tins: 0, finds: 0, news: false, card: false })
    await page.close()
  },
  async function end() {
    const page = await open('over')
    same('the card', await page.evaluate(() => [...document.querySelectorAll('.page.over .row:not(.blank)')].map(r => [...r.children].map(c => c.textContent).join(' ')).slice(-2)), ['8 22:15 22:19 38', '9 22:19  9'])
    same('the words', await page.evaluate(() => document.querySelector('.said').textContent), 'You held 8 tides. Tide 9 took you. Your longest shift yet.')
    await page.keyboard.press('Enter'); same('Enter starts again', await page.evaluate(() => document.body.dataset.screen), 'play')
    await page.close()
  },
  async function keys() {
    const page = await open('menu'), at = () => page.evaluate(() => { const a = document.activeElement; return a.closest('.line')?.querySelector('.name').textContent ?? a.textContent })
    const press = async (...all) => { for (const k of all) await page.keyboard.press(k) }
    same('focus in the menu', await at(), 'Start the shift')
    await press('ArrowDown', 'Enter'); same('settings by keys', await at(), 'Volume')
    await press('ArrowRight'); same('volume up at once', await page.evaluate(() => window.fake.ctx.settings.volume), 0.85)
    await press('ArrowDown', 'ArrowDown', 'Enter'); same('mute at once', await page.evaluate(() => window.fake.ctx.settings.muted), true)
    await press('ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown'); same('last line', await at(), 'Picture quality')
    await press('ArrowRight', 'ArrowRight'); same('quality at once', await page.evaluate(() => window.fake.ctx.settings.quality), 'low')
    same('a ring around the focus', await page.evaluate(() => getComputedStyle(document.activeElement.nextElementSibling).outlineStyle), 'solid')
    await press('Escape'); same('back where it came from', await at(), 'Settings')
    await press('ArrowUp', 'Enter'); same('started', await page.evaluate(() => [document.body.dataset.screen, document.querySelector('.menus').dataset.page]), ['play', 'none'])
    await page.close()
  },
]
try { await Promise.all(steps.map(s => s().catch(e => bad.push(s.name + ': ' + e.message)))) } finally { await browser.close(); await server.close() }
if (bad.length) { console.error(bad.join('\n')); process.exit(1) }
console.log('ok  the interface shows what is true, starts again clean, works by keys and builds nothing while playing')
