S=/tmp/claude-0/s/404393145752/scratchpad; cd $S/$1; python3 - <<'P'
import subprocess
g=lambda f: subprocess.run(['git','show','origin/main:test/zombies/'+f],capture_output=True,text=True).stdout
s=g('swing.test.ts'); s=s.replace("it('on the dead nothing stands up', () => {\n    let seen = 0; for (let seed = 0; seed < 6; seed++) {","it('on the dead nothing stands up', async () => {\n    const up: string[] = []; let seen = 0; for (let seed = 0; seed < 60; seed++) { await new Promise(r => { setTimeout(r) });")
s=s.replace("expect(points(z.swings, rig.bodies[z.body], k)[1], `${seed}: ${rig.bodies[z.body].name} ${h.name}`).toBeLessThan(0.8) })","{ const v = points(z.swings, rig.bodies[z.body], k)[1]; if (v >= 0.8) up.push(`${seed}:${rig.bodies[z.body].name} ${h.name} ${v.toFixed(2)}`) } })")
s=s.replace("    expect(seen).toBeGreaterThan(150)\n  })\n  it('on those that lie","    console.log('E beard: of', seen, 'up', up.length, up.slice(0, 12).join(' | '))\n  }, 300000)\n  it('on those that lie")
open('test/zombies/zz_s.test.ts','w').write(s)
s=g('heft.test.ts'); s=s.replace("for (let seed = 1; seed <= 6; seed++) {\n      await","const top: number[] = []; for (let seed = 1; seed <= 48; seed++) { let one = 0; void one;\n      await"); s=s.replace("most = Math.max(most, j); if (j > 3.5) hard++","if (j > 8) top.push(j); most = Math.max(most, j); if (j > 3.5) hard++"); s=s.replace("    expect(steps).toBeGreaterThan(50000);","    console.log('E sill', own, 'over 8:', top.length, 'over 9:', top.filter(v => v > 9).length, 'most', most.toFixed(2), 'hard', (hard / steps).toFixed(5)); expect(steps).toBeGreaterThan(50000);"); s=s.replace("}, 60000)","}, 300000)")
open('test/zombies/zz_h.test.ts','w').write(s)
P
npx vitest run test/zombies/zz_s.test.ts test/zombies/zz_h.test.ts -t "(on the dead nothing stands up|goes nowhere at a jerk)" --testTimeout 300000 --disable-console-intercept --maxWorkers=2 2>&1 | grep -E "^E " | sed "s/^/$1 /"; rm test/zombies/zz_s.test.ts test/zombies/zz_h.test.ts
