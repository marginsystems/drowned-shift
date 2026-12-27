# makes <tree>/tools/rules/hy_*.ts : the rules' simulation with the real drowned
import sys,re
t=sys.argv[1]+'/tools/rules/'; s=open(t+'cannery.ts').read()
def r(a,b,n=1):
    global s; assert s.count(a)==n,(s.count(a),a[:80]); s=s.replace(a,b)
r("import { createRules } from '../../src/rules/index.ts'","import { createRules } from '../../src/rules/index.ts'\nimport { createSim } from '../../src/zombies/sim.ts'\nimport { files, captured } from '../../test/zombies/stage.ts'\nconst FILES = files(false, captured && process.env.FREE !== '1')")
r("outside: v(x - fx * 2, z - fz * 2)","outside: v(x - fx * (open ? 13 : 8.3), z - fz * (open ? 13 : 8.3))")
r("zoneAt: (p: Vector3) => roomAt(p)?.id ?? null, ray: () => null,","""zoneAt: (p: Vector3) => roomAt(p)?.id ?? null,
    ray(o: Vector3, d: Vector3, max: number) {
      let best = max, n = -1, s = 0
      if (d.y < -1e-6 && o.y >= 0 && -o.y / d.y < best) { best = -o.y / d.y; n = 1; s = 1 }
      for (const [axis, list] of WALLS) {
        const by = axis === 0 ? d.x : d.z, from = axis === 0 ? o.x : o.z
        if (Math.abs(by) < 1e-9) continue
        for (const at of list) {
          const t = (at - from) / by; if (t <= 1e-6 || t >= best) continue
          const y = o.y + d.y * t, x = o.x + d.x * t, z = o.z + d.z * t
          if (y < 0 || y > 3 || Math.abs(x) > 22.01 || Math.abs(z) > 17.01 || hole(axis, at, x, y, z)) continue
          best = t; n = axis; s = by > 0 ? -1 : 1
        }
      }
      if (n < 0) return null
      const normal = new Vector3(); normal.setComponent(n, s)
      return { point: d.clone().multiplyScalar(best).add(o), normal, distance: best, surface: 'concrete' as const }
    },""")
r("move(p: Vector3, d: Vector3, radius: number) { const r = roomAt(p); p.add(d); if (r) clampTo(r, p, radius); return","move(p: Vector3, d: Vector3, radius: number) { const r = roomAt(p); p.add(d); if (p.y < 0) p.y = 0; if (r) clampTo(r, p, radius); return")
r("out.push(d.position.clone()); from = joins(d, from)! }","const over = d.position.clone(), rm = ROOMS.find(q => q.id === joins(d, from!))!, along = Math.abs(Math.sin(d.yaw)) > 0.5; if (along) over.x += Math.sign((rm.x0 + rm.x1) / 2 - over.x) * 0.8; else over.z += Math.sign((rm.z0 + rm.z1) / 2 - over.z) * 0.8; out.push(d.position.clone(), over); from = joins(d, from)! }")
r("  const part = { init: async () => {}, reset() {}, step() {}, frame() {} }\n","""  const part = { init: async () => {}, reset() {}, step() {}, frame() {} }
  const WALLS: [0 | 2, number[]][] = [[0, [-22, 0, 22]], [2, [-17, 0, 17]]]
  function hole(axis: number, at: number, x: number, y: number, z: number) {
    for (const d of map.doors) if (doorsOpen.has(d.id) && y < 2.2 && (axis === 0 ? d.position.x === at && Math.abs(z - d.position.z) < 0.7 : d.position.z === at && Math.abs(x - d.position.x) < 0.7) && (Math.abs(Math.sin(d.yaw)) > 0.5) === (axis === 0)) return true
    for (const w of map.windows) if (y > w.sill && y < 2.2 && (axis === 0 ? w.position.x === at && Math.abs(z - w.position.z) < w.width / 2 : w.position.z === at && Math.abs(x - w.position.x) < w.width / 2) && (Math.abs(Math.sin(w.yaw)) > 0.5) === (axis === 0)) return true
    return false
  }
""")
i=s.index("      // Nobody walks through a body: what is left"); j=s.index("      world.move(player.position, step, player.radius)",i); s=s[:i]+s[j:]
# the drowned
i=s.index("  const list: Body[] = []"); j=s.index("  const between = (r: number[])",i)
s=s[:i]+"""  const list: any[] = [], UP = new Vector3(0, 1, 0), spots = new Map<number, WindowSpot>()
  let sim: ReturnType<typeof createSim>
  class Seen { constructor(public z: any, public at: WindowSpot) {} get id() { return this.z.id } get position() { return this.z.position } get gait() { return this.z.gait } get health() { return this.z.health } get speed() { return this.z.speed ?? 2 } get state() { const s = this.z.state; return s === 'stagger' ? 'chase' : s } }
  const zombies = {
    ...part, max: 24, get alive() { return sim.alive }, get list() { return sim.list }, bodies: list,
    spawn(at: WindowSpot, o: { health: number; gait: Gait; damage: number }) { if (!spawns) return null; const id = sim.spawn(at, o); if (id !== null) { spots.set(id, at); sync() } return id },
    ray: () => [], near: () => [],
    damage(hit: ZombieHit, amount: number, o: any) { sim.damage(hit, amount, o); sync() },
    blast(at: Vector3, radius: number, amount: number, weapon: WeaponId) { sim.blast(at, radius, amount, weapon); sync() },
    killAll(by: 'pickup') { sim.killAll(by); sync() }, hurry() { sim.hurry() },
    reset() { sim.reset(); list.length = 0; spots.clear() },
    step(dt: number) { sim.step(dt); sync() },
  }
  const seen = new Map<number, Seen>()
  function sync() { list.length = 0; for (const z of sim.list as any[]) { if (z.state === 'dying' || z.state === 'gone' || z.alive === false) { seen.delete(z.id); continue } let b = seen.get(z.id); if (!b || b.z !== z) seen.set(z.id, b = new Seen(z, spots.get(z.id)!)); list.push(b) } }
"""+s[j:]
i=s.index("  const plank = (b: Body)"); j=s.index("  const aim = (b: ZombieView",i); s=s[:i]+s[j:]
r("  const rules = (ctx.rules = createRules(ctx))\n","  const rules = (ctx.rules = createRules(ctx))\n  sim = createSim(ctx, FILES.rig, FILES.clips, FILES.cast, FILES.even)\n")
open(t+'hy_cannery.ts','w').write(s)
p=open(t+'player.ts').read().replace("./cannery.ts","./hy_cannery.ts"); 
for x,y in [("for (const b of zombies.bodies) if (chasing(b)) { const d = Math.hypot(b.position.x - p.x, b.position.z - p.z); if (d < away)","for (const b of zombies.bodies) if (chasing(b) || atWindow(b)) { const d = Math.hypot(b.position.x - p.x, b.position.z - p.z); if (d < away)"),
  ("      if (!chasing(b)) continue\n      const bx","      if (!chasing(b) && !atWindow(b)) continue\n      const bx"),
  ("  const open = (z: ZoneId) =>","  /** Whoever pulls at a window strikes through the gap: nobody stays within reach of that. */\n  const atWindow = (b: (typeof zombies.bodies)[number]) => b.state === 'window' && Math.hypot(b.position.x - player.position.x, b.position.z - player.position.z) < 2.4\n  const open = (z: ZoneId) =>")]:
    assert p.count(x)==1,x; p=p.replace(x,y)
open(t+'hy_player.ts','w').write(p)
q=open(t+'simulate.ts').read().replace("./cannery.ts","./hy_cannery.ts").replace("./player.ts","./hy_player.ts")
a="while (!over && c.rules.tide < last) { step(STEP); c.step(STEP) }"; assert a in q
q=q.replace(a,"c.bus.on('player:hurt', () => { blows++ }); c.bus.on('zombie:swing', () => { swings++ })\n  while (!over && c.rules.tide < last) { step(STEP); c.step(STEP / 2); c.step(STEP / 2) }\n  ;(run as any).blows = blows; (run as any).swings = swings")
q=q.replace("let earned = 500, over = false","let earned = 500, over = false, blows = 0, swings = 0")
a="  console.log(`${text}"; assert a in q
q=q.replace(a,"""  for (const n in results) { const R = results[n]! as any[], T = R.map(r => r.tide), m = T.reduce((a, b) => a + b, 0) / T.length, sd = Math.sqrt(T.reduce((a, b) => a + (b - m) ** 2, 0) / (T.length - 1)), upto = (k: number) => { let h = 0, c = 0; for (const r of R) for (let i = 1; i <= k; i++) if (r.at[i + 1] !== undefined || r.tide === i) { h += r.hurt[i] ?? 0; c++ } return (h / R.length).toFixed(0) }
    console.log(`MEAN ${process.env.TAG ?? ''} ${n}: tide ${m.toFixed(2)} +- ${(sd / Math.sqrt(T.length)).toFixed(2)} (${T.length} runs), blows a minute ${(R.reduce((a, r) => a + r.blows, 0) / R.reduce((a, r) => a + r.seconds, 0) * 60).toFixed(2)}, swings that hit ${(100 * R.reduce((a, r) => a + r.blows, 0) / R.reduce((a, r) => a + r.swings, 0)).toFixed(0)} %, damage to tide 6 ${upto(6)}, to tide 9 ${upto(9)}  [${T.join(' ')}]`) }
"""+a)
open(t+'hy_simulate.ts','w').write(q)
