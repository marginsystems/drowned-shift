S=/tmp/claude-0/s/404393145752/scratchpad; cd $S/$1; python3 - <<'P'
import subprocess
s=subprocess.run(['git','show','origin/main:test/zombies/waist.test.ts'],capture_output=True,text=True).stdout
s=s.replace("seed <= 8; seed++) {","seed <= 48; seed++) { if (seed % 8 === 1) { if (seed > 1) console.log('E seeds to', seed - 1, own, (100 * over / down).toFixed(2), '% over on the way down', 'worst at rest', most.toFixed(0), 'dead', dead); }"); s=s.replace("}, 60000)","}, 300000)")
open('test/zombies/zz_w.test.ts','w').write(s)
P
npx vitest run test/zombies/zz_w.test.ts -t "of the dead and of those" --disable-console-intercept 2>&1 | grep -E "^E |down: exp|rest: exp" | sed "s/^/$1 /"; rm test/zombies/zz_w.test.ts
