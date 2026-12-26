// Makes flashes-rings.mjs from flashes-now.mjs: --rings n overhauls the gun n times, --reload fires, reloads and fires again: with rounds left after a burst, after one round (--reload one), or empty (--reload empty). --tap n pulls the trigger anew every n steps. --spots file.json gives the places, one where the player does not fit is left out.
import { readFileSync, writeFileSync } from 'node:fs'
const at = import.meta.dirname + '/'
let t = readFileSync(at + 'flashes-now.mjs', 'utf8')
const r = (a, b) => { if (t.split(a).length !== 2) throw new Error('the tool has changed: ' + a); t = t.split(a).join(b) }
r("shake = light ? 0 :", "rings = Number(arg('rings', 0)), reload = process.argv.includes('--reload') && (['one', 'empty'].includes(arg('reload')) ? arg('reload') : 'burst'), tap = Number(arg('tap', 0)), shake = light ? 0 :")
r("await page.evaluate(([at, counter, fewer, light]) => {", "await page.evaluate(([at, counter, fewer, light, rings, reload]) => {")
r("}, [at, counter.toString(), fewer, light])", "}, [at, counter.toString(), fewer, light, rings, reload])")
r("if (c.weapons.current !== gun) c.weapons.give(gun);", "if (c.weapons.current !== gun) c.weapons.give(gun); while ((c.weapons.slots.find(o => o?.id === gun)?.level ?? 0) < rings) c.weapons.overhaul(gun, 1); if (reload === 'empty') c.weapons.slots.find(o => o?.id === gun).mag = 1;")
r("return gun === 'flare' ? 160 : 72", "if (reload) return 40 + Math.ceil(c.weapons.stats[gun].reload * 60) + 60; return gun === 'flare' ? 160 : 72")
r("async ([scene, moment, place]) => {", "async ([scene, moment, place, reload, every, spots]) => {")
r("}, [scene, moment, place])\n    if (!r)", "}, [scene, moment, place, reload, tap, !!arg('spots')])\n    if (!r)")
r("import { writeFileSync } from 'node:fs'", "import { readFileSync, writeFileSync } from 'node:fs'")
r("const PLACES = Object.entries({", "const PLACES = arg('spots') ? JSON.parse(readFileSync(arg('spots'))).map(s => [s[0], s[1]]).filter(([n]) => !where || where.includes(n)) : Object.entries({")
r("throw new Error(`the player was put at", "{ if (spots) return null; throw new Error(`the player was put at")
r("at.toArray().map(v => v.toFixed(2))}`)", "at.toArray().map(v => v.toFixed(2))}`) }")
r("${p.padEnd(8)} did not", "${p.padEnd(22)} did not")
r("${s.padEnd(15)}${p.padEnd(8)}${String(", "${s.padEnd(15)}${p.padEnd(22)}${String(")
r("if (gun) { if (i === 4 || !stats.auto && i % tap === 4) { bot.held.add('fire'); bot.tap.add('fire') } else if (!stats.auto)", "const auto = stats?.auto && !every, beat = every || tap, idle = reload && i >= (reload === 'one' ? 6 : 30) && i < frames - 60; if (gun && idle) { bot.held.delete('fire'); if (i === 32) bot.tap.add('reload') } else if (gun) { if (i === 4 || reload && i === frames - 60 || !auto && i % beat === 4 % beat) { bot.held.add('fire'); bot.tap.add('fire') } else if (!auto)")
r("console.log(`${fewer ?", "console.log(`${rings ? rings + ' rings, ' : ''}${reload ? 'with a reload (' + reload + '), ' : ''}${tap ? 'a shot every ' + tap + ' steps, ' : ''}${fewer ?")
r('at.distanceTo(window.stood) > 0.5', '(spots ? Math.hypot(at.x - window.stood.x, at.z - window.stood.z) : at.distanceTo(window.stood)) > 0.5') // the slipway slopes
writeFileSync(at + 'flashes-rings.mjs', t)
