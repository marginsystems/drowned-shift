// The interface in a real browser with a pretend game behind it: what stands in the DOM, the keys, and that playing builds nothing.
import type { BrowserContextOptions, Page } from 'playwright-core'
import { createServer } from 'vite'
import type { Fake } from '../../dev/ui.ts'
import type { Events, ZombieView } from '../../src/contract.ts'
import { launch } from './browser.ts'

/** A gamepad that the checks can press. */
interface Pad extends Gamepad { axes: number[]; buttons: { pressed: boolean; touched: boolean; value: number }[] }
declare global { interface Window { early?: boolean; asked?: string[]; OWA?: { open(url: string): boolean } | undefined; pad: Pad; reads: number } }

const server = await createServer({ server: { port: 5232 }, logLevel: 'warn' }); await server.listen()
const browser = await launch().catch(async e => { await server.close(); throw e }), bad: string[] = [], base = server.resolvedUrls!.local[0] + 'dev/ui.html'
const same = (what: string, got: unknown, want: unknown) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`) }
/** Like same(), for what comes with a transition: a busy machine is given time. */
async function soon(what: string, look: () => Promise<unknown>, want: unknown) { let got: unknown; for (const end = Date.now() + 9000; Date.now() < end;) { got = await look(); if (JSON.stringify(got) === JSON.stringify(want)) return; await new Promise(r => setTimeout(r, 60)) } same(what, got, want) }
async function open(screen: string, options: BrowserContextOptions = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, ...options })
  page.on('pageerror', e => bad.push(e.message)); page.on('console', m => { if (m.type() === 'error') bad.push(m.text() + ' ' + m.location().url) })
  await page.goto(`${base}?screen=${screen}${options.hasTouch ? '&thumbs' : ''}`); await page.waitForFunction(() => window.fake); await page.evaluate(() => { window.fake.hold() })
  return page
}
const seen = (page: Page) => page.evaluate(() => {
  const t = (s: string) => document.querySelector(s)?.textContent, on = (s: string) => document.querySelector(s)!.classList.contains('on')
  return { scrip: t('.purse > b'), health: t('.tin b'), tide: t('.plate b'), left: t('.float b'), gun: t('.gun .name'), spare: t('.spare b'), mag: document.querySelector('.wheels')!.getAttribute('aria-label'), prompt: on('.prompt') ? t('.prompt .what') : null, tins: document.querySelectorAll('.tins .on').length, finds: document.querySelectorAll('.tag.on').length, news: on('.news'), card: on('.slot') }
})
const steps = [
  async function hud() {
    const page = await open('play')
    await page.evaluate(() => window.fake.busy())
    same('everything at once', await seen(page), { scrip: '1,240', health: '88', tide: '4', left: '13', gun: 'Gutter', spare: '24', mag: '2', prompt: 'Raise the shutter to the cold store', tins: 3, finds: 1, news: true, card: false })
    same('price in red', await page.evaluate(() => [document.querySelector('.prompt')!.classList.contains('broke'), document.querySelector('.prompt em')!.textContent, getComputedStyle(document.querySelector('.prompt .price b')!).color]), [true, '260 short', 'rgb(255, 106, 71)'])
    await page.evaluate(() => { const { ctx, run } = window.fake; ctx.rules.scrip = 5000; run(0.05) })
    same('refused for another reason', await page.evaluate(() => [document.querySelector('.prompt')!.className, document.querySelector('.prompt em')!.textContent]), ['prompt on no', 'not now'])
    await page.evaluate(() => { const { ctx, run } = window.fake; ctx.rules.prompt = { ...ctx.rules.prompt!, kind: 'ammo' }; run(0.05) }); same('nothing left to fill', await page.evaluate(() => document.querySelector('.prompt em')!.textContent), 'full')
    await page.evaluate(() => { const { ctx, run } = window.fake; ctx.rules.prompt = { ...ctx.rules.prompt!, kind: 'door' }; run(0.05) })
    await page.evaluate(() => { const { ctx, run } = window.fake; ctx.rules.scrip = 1240; run(0.05) })
    // The same hour of play again: nothing may be added or taken away. Only a line of help is made, once, when it is another one.
    same('nodes made while playing, and lines of help made twice', await page.evaluate(async () => {
      const { fake } = window, { ctx, v } = fake; let made = 0, twice = 0
      const help = document.querySelector('.help')!; const line = help.firstChild!; let first = line.firstChild, text = help.textContent
      const watch = new MutationObserver(all => { for (const m of all) for (const n of [...m.addedNodes, ...m.removedNodes]) if (n.nodeType === 1 && !(m.target as Element).closest('.help')) made++ /* lines of help are counted below, in twice */ }); watch.observe(document.querySelector('#ui')!, { subtree: true, childList: true })
      for (let i = 0; i < 300; i++) { ctx.bus.emit('scrip', { amount: 10, total: 0, reason: 'hit' }); ctx.rules.scrip += 10; fake.combo(i % 40); if (i % 40 === 39) fake.comboOver(39); ctx.player.yaw += 0.1; ctx.bus.emit('player:hurt', { damage: 9, health: 50, from: v(i % 7, 0, 3) }); ctx.bus.emit('zombie:hit', { part: i % 2 ? 'head' : 'arm' } as Events['zombie:hit']); ctx.rules.prompt = i % 3 ? ctx.rules.prompt : { id: 'b', kind: 'board', label: 'Nail up a board', cost: 0, can: true, hold: 0.6 }; fake.run(0.2); if (line.firstChild !== first && help.textContent === text) twice++; first = line.firstChild; text = help.textContent }
      await new Promise(r => setTimeout(r)); watch.disconnect(); return [made, twice]
    }), [0, 0])
    await page.evaluate(() => { window.fake.tide(5, 20); window.fake.run(0.1) }); same('no card while a tide comes in', (await seen(page)).card, false)
    await page.evaluate(() => { window.fake.run(9); window.fake.clear(); window.fake.run(5) }); same('the card comes once a tide was held', (await seen(page)).card, true)
    // What was said is gone, also for a screen reader, and the places for it are still there.
    const read = () => page.evaluate(() => ['.call .word', '.call .more', '.news b', '.help > span'].map(s => document.querySelector(s)!.checkVisibility({ visibilityProperty: true })).concat([...document.querySelectorAll('.call, .news, .help')].every(n => n.getAttribute('role') === 'status' && n.checkVisibility({ visibilityProperty: true }))))
    await page.evaluate(() => { window.fake.run(9); window.fake.tide(6, 20); window.fake.run(0.5) }); await soon('read out with the tide', async () => (await read()).filter((_, i) => i !== 3), [true, true, false, true])
    await page.evaluate(() => { window.fake.start(); window.fake.run(0.1) }); await soon('read out after a restart', read, [false, false, false, false, true])
    same('after a restart', await seen(page), { scrip: '500', health: '100', tide: '0', left: '', gun: 'Gutter', spare: '24', mag: '2', prompt: null, tins: 0, finds: 0, news: false, card: false })
    await page.close()
  },
  async function end() {
    const page = await open('over')
    same('the card', await page.evaluate(() => [...document.querySelectorAll('.page.over .row:not(.blank)')].map(r => [...r.children].map(c => c.textContent).join(' ')).slice(-2)), ['8 22:15 22:19 38', '9 22:19  9'])
    same('the words', await page.evaluate(() => ['.said', '.how', '.mark-to-beat', '.hint'].map(s => document.querySelector(s)!.textContent)), ['You held eight tides. Tide 9 took you with only three left.', 'A sprinter got you from behind, with five more around you.', 'Your best is tide 11. Three more tides beat it.', 'You nailed up no planks. They hold the windows a little longer, and they pay.'])
    // The same end after a worse run: every number that is better says what it was, and there is no longer content than this.
    const numbers = () => page.evaluate(() => [...document.querySelectorAll('.sums > div')].map(n => [...n.children].map(c => c.textContent).join(' '))), plain = await numbers()
    await page.evaluate(() => { const { ctx, show, over } = window.fake; show('play'); ctx.bus.emit('run:over', { tide: 1, kills: 12, headshots: 3, scrip: 2150, seconds: 65, streak: 11, combo: 0 }); over() })
    same('the numbers beside the last run', [plain.map(s => s.replace(/ [\d,:]+$/, '')), (await numbers()).map(s => s.split(' was ')[1] ?? '')], [['On shift', 'Scrip', 'Put down', 'In the head', 'Best combo', 'Longest streak'], ['1:05', '2,150', '12', '3', '', '11']])
    same('further than the last run', await page.evaluate(() => document.querySelector('.mark-to-beat')!.textContent), 'Eight tides further than last time. Your best is tide 11. Three more tides beat it.')
    // First the water and the one word, then what happened, then the numbers and the hint. The button has the focus from the start.
    const order = (ms: number) => page.evaluate(ms => { for (const a of document.getAnimations()) if (/^(come|punch|slam)$/.test((a as CSSAnimation).animationName)) { a.pause(); a.currentTime = ms } return ['.said', '.how', '.mark-to-beat', '.sums > :first-child', '.sums > :last-child', '.hint', '.over .acts', '.over .stamp'].filter(s => Number(getComputedStyle(document.querySelector(s)!).opacity) > 0.8) }, ms)
    same('the end after 0.6 s', [await order(600), await page.evaluate(() => document.activeElement!.textContent)], [[], 'Start another shift']); same('after 1.1 s', await order(1100), ['.said', '.over .acts'])
    same('after 1.95 s', await order(1950), ['.said', '.how', '.mark-to-beat', '.sums > :first-child', '.over .acts']); same('after 3 s', await order(3000), ['.said', '.how', '.mark-to-beat', '.sums > :first-child', '.sums > :last-child', '.hint', '.over .acts', '.over .stamp'])
    // Nothing on the page leaves the screen or lies on something else. Only upright does the card go on below.
    for (const [width, height] of [[1440, 900], [1280, 720], [768, 480], [844, 390], [667, 375], [740, 360], [640, 360], [568, 320], [390, 844], [360, 640]]) {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(60)
      same(`the end at ${width} by ${height}`, await page.evaluate(() => {
        const parts = ['.said', '.how', '.mark-to-beat', '.sums', '.hint', '.page.over .main', '.page.over .plain', '.desk .card', '.sound'].map(s => [s, document.querySelector(s)!] as const).filter(([, n]) => n.checkVisibility()).map(([s, n]) => [s, n.getBoundingClientRect()] as const), hits: string[] = []
        for (const [s, r] of parts) if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight && !(s === '.desk .card' && (innerHeight > innerWidth || innerHeight < 340))) hits.push(s + ' leaves the screen')
        for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) { const [a, p] = parts[i], [b, q] = parts[j]; if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) hits.push(a + ' lies on ' + b) }
        return hits
      }), [])
    }
    // The title goes from where it stands. It is not put in the place that it has in the menu.
    const top = () => page.evaluate(() => { const r = document.querySelector('.air .title')!.getBoundingClientRect(); return [r.top, r.height].map(Math.round) }), stood = await top(); await page.evaluate(() => window.fake.show('play')); same('the title on its way out', await top(), stood)
    // Whoever dies holds a key, and the browser repeats it. None of them does anything here before it is pressed again.
    for (const key of ['Space', 'Enter', 'KeyW', 'KeyS']) {
      await page.keyboard.down(key); await page.evaluate(() => window.fake.show('over')); await page.keyboard.down(key); await page.keyboard.down(key); await page.keyboard.up(key)
      same(`${key} held over the end`, await page.evaluate(() => [document.body.dataset.screen, document.activeElement!.textContent]), ['over', 'Start another shift']); await page.evaluate(() => window.fake.show('play'))
    }
    for (const key of ['Space', 'Enter']) { await page.evaluate(() => window.fake.show('over')); await page.keyboard.press(key); same(key + ' starts again', await page.evaluate(() => document.body.dataset.screen), 'play') }
    await page.close()
  },
  async function thumbs() {
    const page = await open('play', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }), cdp = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: number[][]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([id, x, y]) => ({ id, x, y })) })
    const fed = () => page.evaluate(() => window.fake.fed.splice(0)), fire = await page.evaluate(() => { const r = document.querySelector('.fire')!.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })
    // Walk, look and shoot at the same time: three fingers.
    await touch('touchStart', [1, 120, 300]); await touch('touchMove', [1, 120, 200]); await touch('touchStart', [1, 120, 200], [2, 500, 150]); await touch('touchMove', [1, 120, 200], [2, 450, 150]); await touch('touchStart', [1, 120, 200], [2, 450, 150], [3, ...fire])
    let all = await fed(); const last = (k: string) => all.filter(f => f[0] === k).at(-1)
    same('walks ahead', last('move')!.map(v => typeof v === 'number' ? Math.round(v * 100) / 100 + 0 : v), ['move', 0, 1]); same('runs at the edge', last('sprint'), ['sprint', true]); same('shoots', last('fire'), ['fire', true])
    if (!((last('look')![1] as number) > 0.2)) bad.push('a swipe to the left turns left: ' + String(last('look')))
    await touch('touchMove', [1, 120, 200], [2, 450, 150], [3, fire[0] + 20, fire[1]]); await page.waitForFunction(() => window.fake.fed.some(f => f[0] === 'look'), null, { timeout: 8000, polling: 30 }).catch(() => {}); all = await fed(); if (!((last('look')?.[1] as number) < 0)) bad.push('dragging on the trigger looks')
    // A second finger on the trigger, and the first one leaves: still shooting. Made-up fingers, because the browser's own lift together.
    await touch('touchEnd'); await fed(); const finger = (type: string, id: number) => page.evaluate(([type, id]) => { document.querySelector('.fire')!.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', bubbles: true })) }, [type, id] as const), shots = async () => (await fed()).filter(f => f[0] === 'fire').map(f => f[1])
    await finger('pointerdown', 71); await finger('pointerdown', 72); await shots(); await finger('pointerup', 71); same('one of two fingers leaves the trigger', await shots(), [])
    await finger('pointerup', 72); same('and then the other', await shots(), [false])
    await touch('touchStart', [1, 120, 300]); await touch('touchMove', [1, 120, 200]); await touch('touchStart', [1, 120, 200], [3, ...fire]); await fed()
    // The pause lets go of everything, though the fingers are still there.
    await page.evaluate(() => window.fake.show('pause')); all = await fed()
    same('let go in the pause', [last('fire'), last('sprint'), last('move')], [['fire', false], ['sprint', false], ['move', 0, 0]]); await touch('touchEnd')
    await page.evaluate(() => { window.fake.show('play'); window.fake.run(0.1) }); await fed()
    await page.tap('.aim'); same('a tap aims', (await fed()).filter(f => f[0] === 'aim'), [['aim', true]]); await page.tap('.aim'); same('another one stops', (await fed()).filter(f => f[0] === 'aim'), [['aim', false]])
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForFunction(() => document.body.dataset.screen === 'pause', null, { timeout: 5000 })
    same('asks to turn it back', await page.evaluate(() => getComputedStyle(document.querySelector('.turn')!).display), 'flex')
    await page.close()
  },
  async function room() {
    // Everything at once with the longest prompt, then a line of help in its place: nothing may lie on something else, on any phone.
    await Promise.all([[844, 390], [667, 375], [932, 430], [1024, 768], [1280, 720], [1440, 900], [768, 480], [420, 700], [320, 568], [360, 640], [390, 844], [412, 915], [768, 1024]].map(async ([width, height]) => {
      const phone = width !== 1280 && width !== 1440 && height !== 480 && width !== 420, page = await open('play', { viewport: { width, height }, hasTouch: phone, isMobile: phone })
      await page.evaluate(() => { const { fake } = window, { ctx } = fake; fake.busy(); fake.combo(15, 99); Object.assign(ctx.weapons.slots[1]!, { mag: 0, level: 3 }); ctx.rules.prompt = { id: 'x', kind: 'weapon', label: 'Overhaul the Longshoreman to hit harder', cost: 12000, can: false, hold: 1.8 }; fake.run(0.6) }); await page.waitForTimeout(700)
      for (const what of ['news and card', 'help', 'something learned', 'a tide comes in', 'a tide was held', 'the last one', 'the longest line']) {
        if (what === 'something learned') { await page.evaluate(() => { const { fake } = window; fake.run(8); fake.ctx.rules.special = null; fake.clear(12, 'sides'); fake.run(1.2) }); await page.waitForTimeout(500) }
        // The widest number, with a find and the panel of a special tide beside it.
        if (what === 'a tide comes in') { await page.evaluate(() => { const { fake } = window; fake.run(10); fake.ctx.rules.buffs.set('doublescrip', 20); fake.ctx.rules.special = 'rush'; fake.tide(28, 46); fake.run(0.6) }); await page.waitForTimeout(500) }
        if (what === 'a tide was held') { await page.evaluate(() => { const { fake } = window; fake.run(10); fake.ctx.rules.special = 'fog'; fake.clear(20); fake.run(0.9); fake.combo(124); fake.comboOver(124); fake.run(0.5) }); await page.waitForTimeout(500) }
        // The line about the last one, and then the longest there is, with everything else that stands there while a tide is on.
        if (what === 'the last one') { await page.evaluate(() => { const { fake } = window, { ctx } = fake; fake.run(12); fake.tide(29, 46); ctx.rules.prompt = null; fake.run(9); Object.assign(ctx.weapons.slots[1]!, { mag: 6 }); Object.assign(ctx.rules, { special: null, left: 1 }); ctx.rules.buffs.set('doublescrip', 20); ctx.zombies.alive = 1; ctx.zombies.list = [{ id: 7, position: { x: 9, y: 0, z: 9 }, state: 'chase', gait: 'walk' } as ZombieView]; fake.run(2); fake.combo(88, 9); fake.run(0.3) }); await page.waitForTimeout(500); same(`${width} by ${height}, its line`, await page.evaluate(() => document.querySelector('.help.on')?.textContent.slice(0, 8)), 'The last') }
        if (what === 'the longest line') { await page.evaluate(line => { document.querySelector('.help > span')!.textContent = line }, phone ? 'They are at the windows. Hold the big button to shoot, drag on it to aim' : 'Hits and kills pay scrip, for doors and the guns on the walls') }
        if (what === 'help') await page.evaluate(() => { window.fake.run(4); const early = document.querySelector('.help.on'); window.fake.ctx.rules.prompt = null; window.fake.run(4); window.early = !!early }).then(() => page.waitForTimeout(400))
        const over = await page.evaluate(([phone, what]) => {
          const parts = ['.plate', '.float', '.special', '.purse', '.tin', '.tins', '.gun', '.tag.on', '.news.on', '.call.on .big', '.call.on .more', '.help.on', '.prompt.on', '.slot.on', '.combo.on', '.fire', '.aim', '.reload', '.swap', '.knife', '.use', '.halt', '.stick i'].map(s => [s, document.querySelector(s)] as const).filter(([, n]) => n && n.checkVisibility({ opacityProperty: true })).map(([s, n]) => [s, n!.getBoundingClientRect()] as const), hits: string[] = []
          for (const [s, r] of parts) { if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) hits.push(s + ' leaves the screen'); if (r.left < 56 && r.top < 56) hits.push(s + ' is in the corner of the arcade') }
          for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) { const [a, p] = parts[i], [b, q] = parts[j]; if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) hits.push(a + ' lies on ' + b) }
          // One bar at a time, and what somebody buys hangs in the middle of the picture.
          if (window.early) hits.push('help beside a prompt'); const bar = document.querySelector('.prompt.on, .help.on'); if (!bar && /news|help/.test(what)) hits.push('neither prompt nor help'); else if (bar && !phone && bar.getBoundingClientRect().top < innerHeight * (innerWidth < 600 ? 0.65 : 0.85)) hits.push('a bar over the middle')
          const call = document.querySelector('.call.on'); if (/learned|tide/.test(what) !== !!call) hits.push(call ? 'a tide is announced' : 'no tide is announced'); if (call && call.getBoundingClientRect().bottom > innerHeight / 2 - 16) hits.push('the announcement lies on the crosshair')
          return [...hits, ...(document.querySelector('.help.on, .news.on, .call.on') ? [] : ['neither news nor help'])]
        }, [phone, what] as const)
        same(`${width} by ${height}, ${what}`, over, [])
      }
      await page.close()
    }))
  },
  async function keys() {
    const page = await open('menu'), at = () => page.evaluate(() => { const a = document.activeElement!; return a.closest('.line')?.querySelector('.name')!.textContent ?? a.textContent })
    const press = async (...all: string[]) => { for (const k of all) await page.keyboard.press(k) }
    same('focus in the menu', await at(), 'Start the shift')
    await press('ArrowDown'); same('practice next to start', await page.evaluate(() => document.activeElement!.querySelector('span')!.textContent), 'Try cleaver + double barrel')
    await press('ArrowDown', 'Enter'); same('settings by keys', await at(), 'Volume')
    await press('ArrowRight'); same('volume up at once', await page.evaluate(() => window.fake.ctx.settings.volume), 0.85)
    await press('ArrowDown', 'ArrowDown', 'Enter'); same('mute at once', await page.evaluate(() => window.fake.ctx.settings.muted), true)
    await press('ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown'); same('under the flashes', await at(), 'Cinematic moments')
    await press('Enter'); same('no cinematic moments, at once', await page.evaluate(() => [window.fake.ctx.settings.cinematic, document.activeElement!.closest('.line')!.querySelector('output')!.textContent]), [false, 'Off']); await press('ArrowDown'); same('last line', await at(), 'Picture quality')
    for (const width of [320, 340, 360, 390]) { await page.setViewportSize({ width, height: 700 }); await page.waitForTimeout(60); same(`the settings at ${width}`, await page.evaluate(() => [...document.querySelectorAll('.page.settings *, .page.on *')].filter(n => n.getClientRects().length && !n.matches('.choice input') && n.getBoundingClientRect().right > innerWidth).map(n => n.textContent)), []) }
    await page.setViewportSize({ width: 1280, height: 720 })
    await press('ArrowRight', 'ArrowRight'); same('quality at once', await page.evaluate(() => window.fake.ctx.settings.quality), 'low')
    same('a ring around the focus', await page.evaluate(() => getComputedStyle(document.activeElement!.nextElementSibling!).outlineStyle), 'solid')
    await press('Escape'); same('back where it came from', await at(), 'Settings')
    // Each page of its own stands under water, without the title over it, and gives the focus back.
    for (const [name, down, has] of [['Controls', 1, 'Gutting knife'], ['Credits', 1, 'CC BY 4.0']] as const) {
      for (let i = 0; i < down; i++) await press('ArrowDown'); await press('Enter'); await page.waitForTimeout(900)
      same(`the page ${name}`, await page.evaluate(has => { const p = document.querySelector<HTMLElement>('.page.on')!, w = document.querySelector('.water')!.getBoundingClientRect().top; return [p.querySelector('h2')!.textContent, p.innerText.includes(has), [...document.querySelectorAll('.title')].map(t => getComputedStyle(t).opacity).join(), w < innerHeight * 0.1] }, has), [name, true, '0,0', true])
      await press('Escape'); same(`back from ${name}`, await at(), name)
    }
    await press('ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'Enter'); same('started', await page.evaluate(() => [document.body.dataset.screen, document.querySelector<HTMLElement>('.menus')!.dataset.page]), ['play', 'none'])
    await page.close()
  },
  async function maker() {
    // Who built the game stands in the menu: inside the window and on nothing else. Where the buttons leave no room for it, it is not there at all.
    const sizes = [[1440, 900], [1280, 720], [960, 600], [800, 600], [640, 480], [700, 700], [844, 390], [667, 375], [480, 270], [366, 229], [390, 844], [360, 640], [375, 553], [320, 568], [320, 454], [320, 200]]
    const one = async ([width, height]: number[]) => {
      const phone = width < 640 || height < 480, page = await open('menu', { viewport: { width, height }, hasTouch: phone, isMobile: phone }); await page.waitForTimeout(1500)
      same(`the maker at ${width} by ${height}`, await page.evaluate(() => {
        const line = document.querySelector('.maker')!, seen = (n: Element) => n.checkVisibility({ visibilityProperty: true, opacityProperty: true }), wrong: string[] = [], range = document.createRange(), texts = document.createTreeWalker(document.querySelector('.menus')!, NodeFilter.SHOW_TEXT)
        if (!seen(line)) return 'hidden'
        const r = line.getBoundingClientRect(), on = (q: DOMRect, what: string) => { if (Math.min(r.right, q.right) - Math.max(r.left, q.left) > 0 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 0) wrong.push('lies on ' + what) }
        if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) wrong.push('leaves the window')
        for (let t: Text | null; (t = texts.nextNode() as Text | null);) if (t.data.trim() && !line.contains(t) && seen(t.parentElement!)) { range.selectNodeContents(t); on(range.getBoundingClientRect(), t.data) }
        for (const b of document.querySelectorAll('.menus button')) if (seen(b)) on(b.getBoundingClientRect(), 'the button ' + (b.textContent || b.className))
        return wrong
      }), height < 220 || (width < 344 && height <= 480) ? 'hidden' : []); await page.close()
    }
    await Promise.all([0, 1, 2].map(async () => { for (let next: number[] | undefined; (next = sizes.shift());) await one(next) }))
    // A link that starts nothing. In the arcade its script opens it, anywhere else the browser does.
    const page = await open('menu'), link = 'https://mergestorm.ai/?utm_source=drowned-shift&utm_medium=game&utm_campaign=built-by', now = () => page.evaluate(() => [window.asked?.splice(0), document.body.dataset.screen, document.querySelector<HTMLElement>('.menus')!.dataset.page]), tabs: Page[] = []
    await page.context().route('https://mergestorm.ai/**', r => r.fulfill({ contentType: 'text/html', body: '' })); page.context().on('page', p => { tabs.push(p) })
    await page.evaluate(() => { window.asked = []; window.OWA = { open: url => window.asked!.push(url) > 0 } })
    await page.click('.maker'); same('a click on the maker', await now(), [[link], 'menu', 'menu']); await page.focus('.maker'); await page.keyboard.press('Enter'); same('Enter on the maker', await now(), [[link], 'menu', 'menu']); same('tabs in the arcade', tabs.length, 0)
    await page.evaluate(() => { window.OWA = undefined }); const [tab] = await Promise.all([page.waitForEvent('popup', { timeout: 8000 }), page.click('.maker')]); await tab.waitForURL(link, { timeout: 8000 }); same('and without the arcade', [tabs.length, (await now())[1]], [1, 'menu']); await tab.close()
    // Back in the game the main button has the focus, and the keys walk through the buttons only.
    await page.bringToFront(); await page.evaluate(() => { window.dispatchEvent(new Event('focus')) }); const at = () => page.evaluate(() => document.activeElement!.textContent)
    same('back from the maker', await at(), 'Start the shift'); await page.keyboard.press('ArrowUp'); same('the last stop of the keys', await at(), 'Fewer flashes: off')
    await page.keyboard.press('Enter'); same('the switch under the warning', [await at(), await page.evaluate(() => window.fake.ctx.settings.fewerFlashes)], ['Fewer flashes: on', true]); await page.click('text=Settings'); await page.focus('label:has-text("Fewer flashes") input'); same('the same switch in the settings', await page.evaluate(() => (document.activeElement as HTMLInputElement).checked), true); await page.keyboard.press('Escape'); await page.click('.flashes button', { timeout: 5000 }); same('and back with the mouse', await page.evaluate(() => [document.querySelector('.flashes button')!.textContent, window.fake.ctx.settings.fewerFlashes]), ['Fewer flashes: off', false])
    const next = async () => { await page.keyboard.press('Tab'); return page.evaluate(() => document.activeElement!.textContent || document.activeElement!.className) }
    await page.focus('.page.menu .main'); same('Tab through the menu', [await next(), await next(), await next(), await next(), await next(), await next()], ['Try cleaver + double barrelPractice · No score', 'Settings', 'Controls', 'Credits', 'Built by Mergestorm', 'Fewer flashes: off'])
    for (const screen of ['loading', 'play', 'pause', 'over', 'settings'] as const) same('the maker in ' + screen, await page.evaluate(screen => {
      const { fake } = window, line = document.querySelector('.maker')!; if (screen === 'settings') { fake.show('menu'); [...document.querySelectorAll<HTMLElement>('.page.menu button')].find(b => b.textContent === 'Settings')!.click() } else fake.show(screen)
      // It fades with its page: a busy machine draws the frames of that late.
      return new Promise(r => { const from = performance.now(); (function look() { const there = line.checkVisibility({ visibilityProperty: true }); if (there && performance.now() - from < 5000) setTimeout(look, 50); else r([there, !!line.closest('[inert]')]) })() })
    }, screen), [false, true])
    await page.close()
  },
  async function still() {
    // Somebody who asked their computer for less motion gets water that stands still.
    for (const screen of ['menu', 'play', 'over']) {
      const page = await open(screen, { reducedMotion: 'reduce' }); if (screen === 'play') await page.evaluate(() => window.fake.busy())
      await page.waitForTimeout(700); same('what still moves in ' + screen, await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').map(a => `${(a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty} ${(a.effect as KeyframeEffect).target!.className}`)), [])
      // The answer to a press for nothing is a shake, and here only a colour.
      if (screen === 'play') same('a refused press without motion', await page.evaluate(() => { const { ctx, run } = window.fake; ctx.rules.scrip = 10; ctx.rules.prompt = { id: 'c', kind: 'crate', label: 'Work the salvage crane', cost: 900, can: false, hold: 0 }; run(0.05); ctx.bus.emit('buy:refused', { reason: 'scrip', at: window.fake.v(0, 0, 0) }); run(0.05); const n = document.querySelector<HTMLElement>('.prompt')!; return [n.style.getPropertyValue('--no') !== '0.0px', getComputedStyle(n).getPropertyValue('--no').trim(), document.querySelector('.purse')!.classList.contains('no')] }), [true, '0px', true])
      await page.close()
    }
  },
  async function pad() {
    // The game itself with nothing but a gamepad: into the settings, one of them changed, back, a walk, the pause and on.
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } }), on = (screen: string) => page.waitForFunction(s => document.body.dataset.screen === s, screen, { timeout: 90000, polling: 30 }), until = (what: string, f: () => boolean) => page.waitForFunction(f, null, { timeout: 8000, polling: 30 }).catch(() => bad.push('gamepad: ' + what))
    page.on('pageerror', e => bad.push(e.message)); await page.addInitScript(() => { window.pad = { connected: true, mapping: 'standard', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) } as Pad; window.reads = 0; navigator.getGamepads = () => { window.reads++; return [window.pad] } })
    const hold = (i: number, down: boolean) => page.evaluate(([i, down]) => { Object.assign(window.pad.buttons[i], { pressed: down, value: Number(down) }); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))) }, [i, down] as const), tap = async (...all: number[]) => { for (const i of all) { await hold(i, true); await hold(i, false) } }
    const A = 0, B = 1, START = 9, UP = 12, DOWN = 13, RIGHT = 15
    // What is held when the menu first looks at the gamepad is no press, so the first press waits for that look.
    await page.goto(server.resolvedUrls!.local[0]); await on('menu'); await page.waitForFunction(() => window.reads > 2, null, { timeout: 45000, polling: 30 }); await tap(DOWN, DOWN, A); await until('the settings open', () => document.querySelector<HTMLElement>('.menus')!.dataset.page === 'settings')
    const range = () => page.evaluate(() => { const at = document.activeElement as HTMLInputElement; return at.type === 'range' ? Number(at.value) : null }); for (let i = 0; i < 12 && await range() === null; i++) await tap(DOWN)
    const was = await range(); await page.evaluate(() => { const at = document.activeElement as HTMLInputElement; if (Number(at.value) >= Number(at.max)) { at.value = at.min; at.dispatchEvent(new Event('input', { bubbles: true })) } }); const low = await range(), kept = await page.evaluate(() => JSON.stringify(__shift.ctx.settings)); await tap(RIGHT)
    if (was === null || !((await range())! > low!)) bad.push('gamepad: a slider does not move'); if (kept === await page.evaluate(() => JSON.stringify(__shift.ctx.settings))) bad.push('gamepad: the slider changes no setting')
    await tap(B); await until('back to the menu', () => document.querySelector<HTMLElement>('.menus')!.dataset.page === 'menu'); await tap(UP, UP, A); await on('play')
    await page.evaluate(() => { window.pad.axes[1] = -1 }); await until('the stick walks', () => __shift.ctx.input.move.y > 0.9 && __shift.ctx.input.device === 'pad'); await page.evaluate(() => { window.pad.axes[1] = 0 })
    await tap(START); await on('pause'); await tap(B); await on('play'); await tap(START); await on('pause')
    // Nothing has the focus, as in a frame that nobody has clicked into: A still goes on.
    await page.evaluate(() => { document.hasFocus = () => false; (document.activeElement as HTMLElement).blur() }); await tap(A); await on('play'); await page.close()
  },
  async function warm() {
    // Everything has come and the shaders are built: nobody knows how far that is, so there is no number, only what is going on.
    for (const [name, options] of [['1280', {}], ['phone', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }], ['still', { reducedMotion: 'reduce' }]] as [string, BrowserContextOptions][]) {
      const page = await open('loading', options), seen = (part: number, label: string, failed?: boolean) => page.evaluate(([part, label, failed]) => {
        if (failed) document.body.dataset.failed = ''; window.fake.ui.setProgress(part, label)
        const [b, span] = document.querySelector('.tidemark')!.children, r = span.getBoundingClientRect()
        return [b.getClientRects().length ? b.textContent : '', span.textContent, span.getAnimations().some(a => a.playState === 'running'), r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight]
      }, [part, label, failed] as const)
      same(name + ': nearly there', await seen(0.97, 'Oiling the crane'), ['97%', 'Oiling the crane', false, true])
      same(name + ': the last bytes', await seen(0.996, 'Oiling the crane'), ['99%', 'Oiling the crane', false, true])
      same(name + ': all is here', await seen(1, 'Unlocking the gate'), ['', 'Warming up the lamps', name !== 'still', true])
      same(name + ': something did not load', await seen(1, 'Something did not load.', true), ['100%', 'Something did not load.', false, true]); await page.close()
    }
  },
  async function flashes() {
    // The warning about flashing lights stands while the game loads and in the menu, in one place, whole, and over nothing else.
    // Only in a window up to 300 high the menu has no room for all of it, and shows its first line.
    const phone = { hasTouch: true, isMobile: true }, sizes: [number, number, BrowserContextOptions?][] = [[1440, 900], [960, 600], [800, 600], [640, 480], [700, 700], [844, 390, phone], [667, 375, phone], [390, 844, phone], [360, 640, phone], [320, 568, phone],
      [568, 320, phone], [480, 320], [480, 270], [366, 229], [320, 200], [340, 460], [500, 400], [440, 470], [600, 500], [500, 490], [720, 600], [799, 700], [800, 500], [375, 553], [320, 520, phone], [480, 200], [600, 720, phone], [568, 232, phone], [412, 785, phone]]
    const look = () => {
      const box = document.querySelector('.flashes')!, less = box.querySelector('button')!, r = box.getBoundingClientRect(), seen = (n: Element) => n.checkVisibility({ opacityProperty: true, visibilityProperty: true })
      const hits = [...document.querySelectorAll('.menus button, .menus .maker, .menus .record, .menus .turn, .menus .tidemark b, .menus .tidemark span, .air .title span')].filter(seen).filter(n => {
        const line = document.createRange(); line.selectNodeContents(n); const o = n.matches('button, .maker, .title span') ? n.getBoundingClientRect() : line.getBoundingClientRect()
        return n !== less && n.textContent + n.className && o.width && [box, less].filter(seen).map(n => n.getBoundingClientRect()).some(r => o.left < r.right && o.right > r.left && o.top < r.bottom && o.bottom > r.top)
      }).map(n => 'over ' + (n.textContent || n.className))
      // The arcade has a button of its own in the top left corner of the game's page.
      for (const n of document.querySelectorAll('.flashes b, .flashes span, .turn svg, .turn span')) if (seen(n) && n.getClientRects().length) { const o = n.getBoundingClientRect(); if (o.left < 56 && o.top < 56) hits.push(`${n.textContent || 'the picture of the phone'} in the corner of the arcade`) }
      if (seen(less)) {
        const q = less.getBoundingClientRect(), line = document.createRange(); if (q.left < 0 || q.top < 0 || q.right > innerWidth || q.bottom > innerHeight) hits.push('the switch not wholly in the window'); if (matchMedia('(pointer:coarse)').matches && Math.min(q.width, q.height) < 43.9) hits.push('the switch too small for a finger')
        for (const n of box.querySelectorAll(':scope > b, :scope > span')) { line.selectNodeContents(n); for (const o of line.getClientRects()) if (o.left < q.right - 1 && o.right > q.left + 1 && o.top < q.bottom - 3 && o.bottom > q.top + 3) { hits.push('the switch on the words'); break } }
      }
      const words = document.querySelector('.turn span')!, sound = document.querySelector('.menus .sound')!
      if (seen(words) && seen(sound)) { const o = words.getBoundingClientRect(), q = sound.getBoundingClientRect(); if (o.right > q.left && o.left < q.right && o.bottom > q.top && o.top < q.bottom) hits.push('the turned phone on the sound') }
      // How far it is: never on the title. And behind it nothing of what the canvas shows while the shaders are built.
      const lies = (p: DOMRect, q: DOMRect) => p.width && q.width && p.left < q.right && p.right > q.left && p.top < q.bottom && p.bottom > q.top
      for (const n of document.querySelectorAll('.tidemark b, .tidemark span')) if (seen(n)) for (const t of document.querySelectorAll('.air .title span')) if (t.textContent && lies(n.getBoundingClientRect(), t.getBoundingClientRect())) hits.push(`${n.textContent} on ${t.textContent}`)
      const cover = getComputedStyle(document.querySelector('.shade')!, ':before'), dark = [cover.content !== 'none', cover.opacity, cover.backgroundColor].join(' '); if (document.querySelector<HTMLElement>('.menus')!.dataset.page === 'loading' && dark !== 'true 1 rgb(5, 8, 10)') hits.push('the canvas shows through')
      if (!seen(box)) hits.push('not to be seen'); if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) hits.push('not wholly in the window')
      return { hits, at: [r.left, r.top, r.right, r.bottom].map(Math.round) }
    }
    const one = async ([width, height, more]: [number, number, BrowserContextOptions?]) => {
      const name = `the warning at ${width} by ${height}`, page = await open('loading', { viewport: { width, height }, reducedMotion: 'reduce', ...more }); let first: number[] | undefined
      for (const part of [0, 0.25, 0.5, 0.75, 0.97, 1]) {
        await page.evaluate(part => window.fake.ui.setProgress(part, 'Oiling the crane'), part); await page.waitForTimeout(60)
        const { hits, at } = await page.evaluate(look); first ??= at; same(`${name}, ${part * 100}% loaded`, [hits, at], [[], first])
      }
      // What a screen reader gets too: innerText leaves out what is not shown.
      const words = () => page.evaluate(() => { const box = document.querySelector<HTMLElement>('.flashes')!, said = box.closest('[role=progressbar], [aria-hidden], [inert]') ? '' : box.innerText; return [/flashing lights/.test(said), /photosensitive epilepsy/.test(said)] })
      same(`${name}, its words while it loads`, await words(), [true, true])
      await page.evaluate(() => { window.fake.ctx.rules.best = { tide: 14, scrip: 148210 }; window.fake.ui.show('menu') }); await page.waitForTimeout(250)
      same(`${name}, its switch`, await page.locator('.flashes button').isVisible(), height >= 340 && width >= 340)
      const { hits, at } = await page.evaluate(look); same(`${name}, in the menu`, [hits, at], [[], height > 300 ? first : at])
      same(`${name}, its words in the menu`, await words(), [true, height > 300])
      for (const screen of ['play', 'pause', 'over'] as const) { await page.evaluate(s => window.fake.ui.show(s), screen); await page.waitForTimeout(60); same(`${name}, during ${screen}`, (await page.evaluate(look)).hits.includes('not to be seen'), true) }
      await page.close()
    }
    await Promise.all([0, 1].map(async () => { for (let next: (typeof sizes)[number] | undefined; (next = sizes.shift());) await one(next) }))
  },
  async function film() {
    // A shot has the picture for itself, and afterwards everything is back at once.
    await Promise.all([[1440, 900], [768, 480], [844, 390], [390, 844]].map(async ([width, height]) => {
      const phone = width === 844 || width === 390, name = `a shot at ${width} by ${height}`, page = await open('play', { viewport: { width, height }, hasTouch: phone, isMobile: phone })
      const look = () => page.evaluate(() => { const clear = (s: string) => { let o = 1; for (let n = document.querySelector(s); n; n = n.parentElement) { const c = getComputedStyle(n); o *= c.visibility === 'hidden' && n.matches('.film') ? 0 : +c.opacity } return +o.toFixed(2) }, bars = [...document.querySelectorAll('.film i')].map(n => n.getBoundingClientRect()), line = document.querySelector('.film i span')!.getBoundingClientRect()
        return { hud: clear('.hud'), glass: clear('.touch'), bars: clear('.film') && bars[0].bottom > 1 ? [Math.round(bars[0].top), Math.round(bars[0].bottom / innerHeight * 100), Math.round((innerHeight - bars[1].top) / innerHeight * 100), Math.round(innerHeight - bars[1].bottom)] : 0, says: clear('.film') ? document.querySelector('.film i span')!.textContent : '', fits: line.right <= innerWidth && line.top >= bars[1].top && line.bottom <= bars[1].bottom } })
      const bars = [0, 9, 9, 0], says = phone ? 'Tap to skip' : 'Click to skip', plain = { hud: 1, glass: 1, bars: 0, says: '', fits: true }
      await soon(`before ${name}`, look, plain)
      await page.evaluate(() => { window.fake.shot(); window.fake.run(0.1) }); await soon(name, look, { hud: 0, glass: 0, bars, says, fits: true })
      if (phone) { await page.evaluate(() => { window.fake.fed.length = 0 }); const { x, y, width: w, height: h } = (await page.locator('.fire').boundingBox())!; await page.touchscreen.tap(x + w / 2, y + h / 2); same(`${name}, a tap still arrives`, await page.evaluate(() => window.fake.fed), [['fire', true], ['fire', false]]) }
      for (const other of ['pause', 'menu', 'over'] as const) { await page.evaluate(s => window.fake.ui.show(s), other); await soon(`${name}, during ${other}`, async () => { const { bars, says } = await look(); return [bars, says] }, [0, '']) }
      await page.evaluate(() => { window.fake.ui.show('play'); window.fake.run(0.1) }); await soon(`${name}, after them`, async () => (await look()).hud, 0)
      // How long it takes to come back is read from the style: the clock of a busy machine says nothing about it.
      await page.evaluate(() => { window.fake.shot(false); window.fake.run(0.02) }); await soon(`after ${name}`, look, plain)
      const slowest = await page.evaluate(() => Math.max(...['.hud', '.touch', '.film', '.film i'].flatMap(s => { const c = getComputedStyle(document.querySelector(s)!), all = (v: string) => v.split(',').map(parseFloat), late = all(c.transitionDelay); return all(c.transitionDuration).map((t, i) => t + late[i % late.length]) })))
      if (!(slowest <= 0.2)) bad.push(`${name}: the display takes ${slowest} s to come back`)
      // The opening says where one is and when, and no other shot does. It lies in the picture: inside the edges, between the bars.
      const title = () => page.evaluate(() => { const film = document.querySelector('.film')!, top = film.querySelector('i')!.getBoundingClientRect().bottom, low = film.querySelector('i + i')!.getBoundingClientRect().top; if (getComputedStyle(film).visibility === 'hidden') return []
        return [...film.querySelectorAll('.where > *')].filter(n => +getComputedStyle(n).opacity > 0).map(n => { const r = n.getBoundingClientRect(); return n.textContent + (+getComputedStyle(n).opacity < 1 ? ', not all there' : '') + (r.left >= 12 && r.right <= innerWidth - 12 && r.top >= top && r.bottom <= low ? '' : ', not in the picture') }) })
      // Every fade is brought to its end before the look: at its start a line that should not come is not there either.
      const titled = async (what: string, shot: Parameters<Fake['shot']>, lines: string[]) => { await page.evaluate(shot => { window.fake.shot(...shot); window.fake.run(0.02); for (const a of document.querySelector('.film')!.getAnimations({ subtree: true })) a.finish() }, shot); same(`the title at ${width}, ${what}`, await title(), lines) }
      const place = 'Kelpholm Cannery', hour = 'Night shift, 22:00'
      for (const [kind, k, lines] of [['opening', 0.03, []], ['opening', 0.2, [place]], ['opening', 0.5, [place, hour]], ['opening', 0.63, [place, hour]], ['opening', 0.65, []], ['opening', 0.8, []], ['last', 0.5, []], ['opening', 0.5, [place, hour]]] as [string, number, string[]][]) await titled(`${kind} at ${k}`, [true, kind, k], lines)
      if ((await look()).says !== (phone ? 'Tap to skip' : 'Any key skips')) bad.push(`the opening at ${width} says ${(await look()).says}`)
      same(`the title at ${width}, in the picture after a press`, await page.evaluate(() => { window.fake.shot(false); window.fake.run(0.02); return getComputedStyle(document.querySelector('.where b')!).visibility }), 'hidden')
      await titled('after a press', [false], []); await titled('as the next opening starts', [true, 'opening', 0], [])
      await page.evaluate(() => { window.fake.shot(false); window.fake.run(0.02) }); await soon(`after the openings at ${width}`, look, plain)
      // Bullet time: only what does not matter now steps back, and the card of the end never does.
      await page.evaluate(() => { window.fake.ctx.fx.timeScale = 0.3; window.fake.run(0.05) })
      const strength = () => page.evaluate(() => Object.fromEntries(['.staff', '.purse', '.finds', '.gun', '.wheels', '.tin', '.cross', '.prompt', '.desk .card'].map(s => [s, +getComputedStyle(document.querySelector(s)!).opacity] as const)))
      await soon(`bullet time at ${width}`, async () => Object.entries(await strength()).filter(([, v]) => v < 0.5).map(([s, v]) => s + ' ' + v), ['.staff 0.25', '.purse 0.25', '.finds 0.25'])
      await page.evaluate(() => { window.fake.over(); window.fake.run(0.1) }); await soon(`the card of the end at ${width}`, () => page.evaluate(() => { let o = 1; for (let n = document.querySelector('.desk .card'); n; n = n.parentElement) o *= +getComputedStyle(n).opacity; return o }), 1)
      await page.close()
    }))
  },
  async function pale() {
    // In front of a wall as bright as the door of the freezer: what matters stands out from what is right beside it, measured in the picture.
    for (const [name, options] of [['1280', {}], ['phone', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }]] as [string, BrowserContextOptions][]) {
      const page = await open('play', { ...options, deviceScaleFactor: 2 })
      await page.evaluate(() => { const { fake } = window; fake.busy(); const s = document.createElement('style'); s.textContent = '#world{background:#d9d4c4!important}'; document.head.append(s) })
      // First a tide that comes in, then one that was held, and the headline that has waited for it.
      for (const [when, act, parts] of [
        ['a tide comes in', () => { window.fake.tide(5, 20); window.fake.run(0.6) }, { '.call .word > span': 3, '.call .lo .word > span': 3, '.call .more b': 3, '.call .more > span': 3 }],
        ['a tide was held', () => { window.fake.run(9); window.fake.clear(18); window.fake.run(1.2) }, { '.call .word > span + span': 3, '.call .more > span': 3 }],
        ['slack water', () => { const { ctx, run, v } = window.fake; ctx.bus.emit('pickup:take', { id: 1, pickup: 'doublescrip', at: v() }); window.fake.combo(88, 8); run(4) }, { '.float b': 4, '.float span': 4, '.purse > b': 3, '.news b': 3, '.news span': 3, '.gun .name': 3, '.disc > b': 3, '.combo > span': 3, '.spare b': 3, '.spare span': 3, '.prompt .what': 6, '.cross i': 3 }],
        ['the opening', () => { window.fake.shot(true, 'opening', 0.5); window.fake.run(0.02) }, { '.where b': 3, '.where span': 3 }],
      ] as [string, () => void, Record<string, number>][]) {
      // On a busy machine 2 s may not be enough for the water in the headline, so that and the title are brought to their end.
      await page.evaluate(act); await page.evaluate(() => { for (const part of document.querySelectorAll('.call, .film')) for (const a of part.getAnimations({ subtree: true })) a.finish() }); await page.waitForTimeout(2000)
      const weak = await page.evaluate(async ([png, parts]) => {
        const picture = new Image(); picture.src = 'data:image/png;base64,' + png; await picture.decode()
        const pen = new OffscreenCanvas(picture.width, picture.height).getContext('2d')!; pen.drawImage(picture, 0, 0)
        const linear = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, light = (r: number, g: number, b: number) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b), weak: string[] = []
        for (const [what, least] of Object.entries(parts)) {
          const node = document.querySelector(what)!, box = node.getBoundingClientRect(), style = getComputedStyle(node), ink = (what === '.cross i' ? style.backgroundColor : style.color).match(/[\d.]+/g)!.map(Number) as [number, number, number]
          const w = Math.ceil(box.width * 2) + 12, h = Math.ceil(box.height * 2) + 12, { data } = pen.getImageData(Math.floor(box.x * 2) - 6, Math.floor(box.y * 2) - 6, w, h), is = (i: number) => Math.abs(data[i * 4] - ink[0]) + Math.abs(data[i * 4 + 1] - ink[1]) + Math.abs(data[i * 4 + 2] - ink[2]) < 24
          // Where the water stands in the letters one ink meets the other: that line says nothing about the wall.
          const line = (document.querySelector(/disc|flood/.test(what) ? '.flood' : '.call.on .top')?.getBoundingClientRect().top ?? -99) * 2 - Math.floor(box.y * 2) + 6; let sum = 0, n = 0
          for (let y = 3; y < h - 3; y++) if (y < line - 8 || y > line + 12) for (let x = 3; x < w - 3; x++) { const i = y * w + x; if (!is(i) && (is(i - 3) || is(i + 3) || is(i - 3 * w) || is(i + 3 * w))) { sum += light(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]); n++ } }
          if (!n) { weak.push(`${what} is not to be seen in the picture`); continue }
          const both = [light(...ink) + 0.05, sum / n + 0.05], contrast = Math.max(...both) / Math.min(...both); if (contrast < least) weak.push(`${what} ${contrast.toFixed(1)}, not ${least}`)
        }
        return weak
      }, [(await page.screenshot()).toString('base64'), parts] as const)
      same(`${name}, ${when}: too weak in front of a bright wall`, weak, []) }
      await page.close()
    }
  },
  async function real() {
    // The game itself, not the pretend one: a phone starts it, walks, pauses, goes on and is turned.
    const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }), on = (screen: string) => page.waitForFunction(s => document.body.dataset.screen === s, screen, { timeout: 90000, polling: 50 })
    page.on('pageerror', e => bad.push(e.message)); await page.goto(server.resolvedUrls!.local[0]); await on('menu')
    await page.tap('.page.menu .main'); await on('play'); await page.waitForFunction(() => document.querySelector('.touch')!.classList.contains('on'))
    const cdp = await page.context().newCDPSession(page), touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: number[][]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y]) => ({ x, y })) })
    await page.waitForTimeout(500); if (await page.evaluate(() => document.querySelector('.slot')!.getBoundingClientRect().left < innerWidth)) bad.push('the card shows before a tide has come')
    await touch('touchStart', [120, 300]); await touch('touchMove', [120, 200]); await page.waitForFunction(() => __shift.ctx.input.move.y > 0.9 && __shift.ctx.input.held('sprint'), null, { timeout: 5000 }); await touch('touchEnd')
    await page.waitForFunction(() => __shift.ctx.input.move.y === 0, null, { timeout: 5000 })
    await page.tap('.halt'); await on('pause'); await page.waitForTimeout(100); same('the tap on the pause mutes nothing', await page.evaluate(() => __shift.ctx.settings.muted), false)
    await page.tap('.sound'); same('a tap on the sound does', await page.evaluate(() => __shift.ctx.settings.muted), true)
    await page.tap('.page.pause .main'); await on('play')
    await page.setViewportSize({ width: 390, height: 844 }); await on('pause')
    await page.close()
  },
]
// node tools/ui/check.ts [step ...] : all of them, or only those named
const only = process.argv.slice(2); for (const name of only) if (!steps.some(s => s.name === name)) bad.push(`there is no step ${name}, only ${steps.map(s => s.name).join(', ')}`)
// These two play the real game, which draws with the processor here and leaves all other pages two frames a second, so that a short fade is not
// over after seconds. They come last, one after the other.
const alone = ['pad', 'real'], run = (s: () => Promise<void>) => s().catch((e: Error) => bad.push(s.name + ': ' + e.message)), all = steps.filter(s => !only.length || only.includes(s.name))
try { await Promise.all(all.filter(s => !alone.includes(s.name)).map(run)); for (const s of all) if (alone.includes(s.name)) await run(s) } finally { await browser.close(); await server.close() }
if (bad.length) { console.error(bad.join('\n')); process.exit(1) }
console.log('ok  the interface shows what is true, starts again clean, works by keys and builds nothing while playing')
