// A long night in a short time: node tools/sound/soak.mjs [minutes, 10]. The worst scene, with the drowned coming and
// going, through an offline card at a low rate. Counts the audio nodes the browser really holds, minute by minute. It cleans
// up a little later than it is told to, so the least of five counts in a row is taken. Fails when the last minute holds over
// 5 % more than the first one did. Says nothing about the level: that needs the real rate, see test/sound/browser.test.ts.
import { openDesk } from './browser.mjs'
const minutes = Number(process.argv[2] ?? 10), { page, errors, close } = await openDesk()
try {
  const cdp = await page.context().newCDPSession(page); await cdp.send('Performance.enable'); await cdp.send('HeapProfiler.enable')
  const count = async () => { await cdp.send('HeapProfiler.collectGarbage'); const { metrics } = await cdp.send('Performance.getMetrics'), of = n => metrics.find(m => m.name === n)?.value ?? 0; return { nodes: of('AudioHandlers'), heap: of('JSHeapUsedSize') / 1e6 } }
  const started = Date.now(), seen = []
  let least = Infinity // The page waits while it is counted.
  await page.exposeFunction('minute', async (at, last, voices, played) => { const c = await count(); least = Math.min(least, c.nodes); if (!last) return; seen.push(least); console.log(`minute ${at}: ${least} nodes, ${voices} voices, ${played} played, ${c.heap.toFixed(0)} MB of script`); least = Infinity })
  const end = await page.evaluate(async minutes => {
    let s, emit, id = 100, tick = 0, n = 0; const guns = lab.WEAPONS
    const { left, right, ...m } = await lab.render('worst', { seconds: minutes * 60, rate: 12000, only: (stage, e) => { s = stage; emit = e }, look(desk) {
      if (++tick % 90 === 0) { const [v] = s.zombies.splice(tick / 90 % s.zombies.length, 1); s.zombies.push({ ...v, id: id++, position: v.position.clone() }); const at = v.position, w = guns[id % guns.length]
        emit('zombie:spawn', { id, gait: v.gait, at }); emit('weapon:fire', { weapon: w, origin: at, dir: at, muzzle: at }); for (const stage of ['start', 'out', 'in', 'rack', 'done']) emit('weapon:reload', { weapon: w, seconds: 2, stage }); emit('pickup:drop', { id, pickup: 'boards', at }); emit(id % 2 ? 'pickup:gone' : 'pickup:take', { id: id - 1, pickup: 'boards', at }); if (id % 8 === 0) { emit('crate', { stage: 'lift', at, seconds: 3 }); emit('blast', { at, radius: 5, weapon: 'flare' }) } s.zone = ['packing', 'cold', 'boiler', 'slipway'][id % 4] }
      const over = tick % 3600; if (tick > 3500 && (over === 0 || over > 3575) && over % 6 === 0) { if (over === 0) n++; return window.minute(n, over === 0, desk.mixer.voices, desk.mixer.played) }
    } }); return m
  }, minutes)
  console.log(`${minutes} minutes in ${((Date.now() - started) / 1000).toFixed(0)} s: ${end.bad} bad numbers, at most ${end.voices} voices, ${end.played} played`)
  const first = seen[0], last = seen.at(-1); if (!first) throw new Error('this browser does not count its audio nodes'); if (last > first * 1.05) throw new Error(`nodes pile up: ${first} in minute 1, ${last} at the end`)
  if (end.bad) throw new Error('not a number in the sound'); if (errors.length) throw new Error(errors.join('\n')); console.log('ok  nothing piles up')
} finally { await close() }
