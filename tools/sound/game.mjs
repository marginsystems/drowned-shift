// Measures the mix in the whole game. Run `npm run build` first, then: node tools/sound/game.mjs [folder] [seconds, 90] [tide, 3] [seed, 1]
// The pilot plays the built game without a picture. When the tide has come, the game gets an offline card in place of the
// real one, and everything it plays goes through it, step by step. Writes game.wav, and says how loud it was in each
// zone and on each bus, how high it peaked, what was heard and how often, and what the sound costs a frame.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { preview } from 'vite'
import { average, loudest, truePeak } from '../../src/sound/measure.ts'
import { launch, watch } from '../browser.mjs'
import { floats, wav } from './wav.mjs'
const [folder = 'shots', seconds = 90, tide = 3, seed = 1] = process.argv.slice(2).map((a, i) => i ? Number(a) : a), RATE = 48000, BUSES = ['gun', 'mark', 'dead', 'world', 'place', 'music', 'self']
const server = await preview({ preview: { port: 0 }, logLevel: 'warn' }), browser = await launch(), bad = []
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } }); watch(page, bad)
  await page.addInitScript(() => { window.AudioContext = undefined })
  await page.goto(server.resolvedUrls.local[0] + '?check=blind'); await page.waitForFunction(() => document.body.dataset.screen === 'menu' && window.__shift, null, { timeout: 120000 })
  // Without a card up to here: as if the browser had none.
  const at = await page.evaluate(([tide, seed]) => {
    const s = __shift, c = s.ctx; s.hold(); s.start(seed); s.pilot(true, { help: true, seed }); c.rules.earn(20000, 'pickup')
    while (c.rules.tide < tide && c.now < 1500 && s.screen() === 'play') s.run(1); return { now: c.now, tide: c.rules.tide, screen: s.screen() }
  }, [tide, seed]); console.log(`tide ${at.tide} after ${at.now.toFixed(0)} s`)
  const r = await page.evaluate(async ([seconds, RATE, BUSES]) => {
    const s = __shift, c = s.ctx, card = new OfflineAudioContext(2 + BUSES.length, seconds * RATE, RATE); window.AudioContext = function () { return card }
    c.sound.setVolume(1, .6, false); c.sound.wake(); while (!c.sound.bank.done) await new Promise(r => setTimeout(r, 100))
    // Beside the two channels that a player hears, one for each bus after its ducking.
    const all = card.createChannelMerger(2 + BUSES.length); card.destination.channelInterpretation = 'discrete'; BUSES.forEach((id, i) => c.sound.mixer.dip[id].connect(all, 0, 2 + i)); all.connect(card.destination)
    const { mixer } = c.sound, heard = {}, play = mixer.play.bind(mixer); mixer.play = (name, ...a) => { const h = heard[name] ??= [0, 0], x = play(name, ...a); h[x ? 0 : 1]++; return x }
    const says = c.sound.crowd.say.bind(c.sound.crowd); c.sound.crowd.say = (id, mood, ...a) => { (heard['say ' + mood] ??= [0, 0])[0]++; return says(id, mood, ...a) }
    const steps = c.sound.crowd.step.bind(c.sound.crowd); c.sound.crowd.step = (id, gait, ...a) => { (heard['steps ' + gait] ??= [0, 0])[0]++; return steps(id, gait, ...a) }
    let spent = 0, worst = 0, voices = 0, n = 0; const zones = [], ups = []
    for (const kind of ['step', 'frame']) { const was = c.sound[kind].bind(c.sound); c.sound[kind] = (...a) => { const t = performance.now(); was(...a); const d = performance.now() - t; spent += d; if (n > 60) worst = Math.max(worst, d) } }
    const out = await new Promise((done, fail) => {
      const next = () => {
        try { s.run(1 / 60, 60) } catch (e) { fail(e) } n++; voices = Math.max(voices, mixer.voices)
        if (n % 60 === 0) { zones.push(c.world.zoneAt(c.player.position) ?? 'outside'); ups.push(c.zombies.list.length) }
        if (n / 60 < seconds - .01) card.suspend(n / 60).then(next); if (n > 1) card.resume()
      }
      next(); card.startRendering().then(done, fail)
    })
    const pack = x => { const b = new Uint8Array(x.buffer, x.byteOffset, x.byteLength); let t = ''; for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(t) }
    return { sound: BUSES.concat(0, 0).map((_, i) => pack(out.getChannelData(i))), heard, zones, ups, voices, perFrame: spent / n, worst, tide: c.rules.tide, guns: c.weapons.slots.map(x => x?.id), screen: s.screen(), dropped: mixer.dropped, played: mixer.played }
  }, [seconds, RATE, BUSES])
  const [left, right, ...buses] = r.sound.map(floats), x = [left, right]; mkdirSync(folder, { recursive: true }); writeFileSync(join(folder, 'game.wav'), wav(x, RATE))
  const cut = (from, to) => x.map(c => c.subarray(from * RATE, to * RATE)); let wrong = 0; for (const c of x) for (const v of c) if (!Number.isFinite(v)) wrong++
  console.log(`${seconds} s, now tide ${r.tide}, ${r.screen}, guns ${r.guns.join(' and ')}, up to ${Math.max(...r.ups)} of them`)
  console.log(`peak ${Math.max(...x.map(truePeak)).toFixed(2)} dBTP, average ${average(x, RATE).toFixed(1)} LUFS, loudest ${loudest(x, RATE, .4).toFixed(1)} LUFS, ${wrong} bad numbers`)
  console.log(`${r.voices} voices at most, ${r.played} played, ${r.dropped} left out, ${r.perFrame.toFixed(3)} ms a frame, ${r.worst.toFixed(1)} ms at most`)
  const by = {}; r.zones.forEach((z, i) => (by[z] ??= []).push(average(cut(i, i + 1), RATE)))
  for (const z in by) { const l = by[z].sort((a, b) => a - b), q = p => l[Math.floor(p * (l.length - 1))].toFixed(1); console.log(`  ${z.padEnd(9)} ${String(l.length).padStart(4)} s   quietest ${q(0)}   half ${q(.5)}   loudest ${q(1)} LUFS a second`) }
  // A second counts as busy when a gun was fired in it. What the dead have over the place is how well they are heard.
  const level = (b, i) => average([b.subarray(i * RATE, (i + 1) * RATE)], RATE), busy = r.zones.map((_, i) => level(buses[0], i) > -30)
  for (const [k, is] of [['with shots', true], ['without', false]]) console.log(`  ${k.padEnd(10)} ` + BUSES.map((id, n) => { const l = busy.flatMap((b, i) => b === is ? [level(buses[n], i)] : []).sort((a, b) => a - b); return l.length ? `${id} ${l[l.length >> 1].toFixed(0)}..${l[Math.floor(l.length * .9)].toFixed(0)}` : '' }).join('  ') + '  (half, loudest tenth)')
  console.log(Object.entries(r.heard).sort((a, b) => b[1][0] - a[1][0]).map(([n, [a, b]]) => `${n} ${a}${b ? ` (-${b})` : ''}`).join(', '))
  if (bad.length) throw new Error(bad.join('\n')); if (wrong) throw new Error('not a number in the sound')
} finally { await browser.close(); await server.close() }
