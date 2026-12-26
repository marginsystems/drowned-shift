// What came out of flashes.sh: node sum.mjs <out> [...]. Everything over the limit, everything near it, and every run that is missing something. Exit code 1 when there is something over or missing.
// The file "jobs" in a folder says what had to run there. The opening is only in the hall, and there are places where nobody falls and no lamp stutters.
import { existsSync, readdirSync, readFileSync } from 'node:fs'; import { join } from 'node:path'
const rows = [], bad = []; let runs = 0, wanted = 0
const lines = at => readFileSync(at, 'utf8').trim().split('\n').filter(Boolean)
for (const dir of process.argv.slice(2)) {
  const got = new Map(), count = name => got.set(name, (got.get(name) ?? 0) + 1)
  for (const f of readdirSync(dir)) {
    const at = join(dir, f), name = f.replace(/\.\w+$/, '')
    if (f.endsWith('.part')) bad.push(`${name}: not finished`)
    if (f.endsWith('.txt')) {
      runs++; const t = readFileSync(at, 'utf8'), e = t.match(/ exit (\d+)\s*$/)
      if (t.includes('errors:\n')) bad.push(`${name}: ${t.slice(t.indexOf('errors:') + 8).slice(0, 300)}`)
      if (/^NOT/m.test(t)) bad.push(`${name}: ${t.match(/^NOT.*/m)[0].slice(0, 200)}`)
      if (!e || Number(e[1]) > 1) bad.push(`${name}: ended with ${e?.[1] ?? 'nothing'}`)
    }
    if (f.endsWith('.json')) for (const r of JSON.parse(readFileSync(at, 'utf8'))) {
      count(name)
      if (!r.missing) rows.push([name, r.place, r.scene, r.over * 100, r.reds[4] * 100, Math.max(r.flashes, r.red)])
      else if (!/^(opening|last|stutter)$/.test(r.scene)) bad.push(`${name}: ${r.scene} at ${r.place} did not happen`)
    }
    if (f.endsWith('.lines')) for (const l of lines(at)) {
      const [place, scene, over, , red, n] = JSON.parse(l); count(name)
      if (over === null) bad.push(`${name}: ${scene} at ${place} did not happen`); else rows.push([name, place, scene, over, red, n])
    }
  }
  if (existsSync(join(dir, 'jobs'))) for (const l of lines(join(dir, 'jobs'))) {
    const [name, , , args] = l.split('\t'), many = what => args.match(new RegExp(`--${what} (\\S+)`))[1].split(',').length, all = many('only') * many('at'), n = got.get(name) ?? 0; wanted++
    if (n < all) bad.push(`${name}: ${n} of ${all} scenes`)
  }
}
const over = r => r[5] > 3 || Math.max(r[3], r[4]) >= 25, near = rows.sort((a, b) => Math.max(b[3], b[4]) - Math.max(a[3], a[4])).filter(r => over(r) || Math.max(r[3], r[4]) >= 20)
for (const r of near) console.log(`${over(r) ? 'OVER' : 'near'} ${r[0].padEnd(22)} ${r[1].padEnd(22)} ${r[2].padEnd(16)} light ${r[3].toFixed(1)} %   red ${r[4].toFixed(1)} %   ${r[5]} flashes`)
for (const b of bad) console.log('MISSING ' + b)
console.log(`${runs} of ${wanted || runs} runs, ${rows.length} scenes, ${rows.filter(over).length} over, ${bad.length} with something missing`); process.exit(bad.length || rows.some(over) ? 1 : 0)
