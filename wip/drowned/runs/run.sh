# run.sh <tree> <tag> <seeds> [only]   FREE=1: the free clips. SED: a change of tuning.ts
S=/tmp/claude-0/s/404393145752/scratchpad; T=$1; D=$S/hy/out-$2; rm -rf $D; mkdir -p $D
python3 $S/hy/make.py $T || exit 1
cd $T; cat > $D/b.mjs <<X
import { build } from '$S/crowd/node_modules/esbuild/lib/main.js'
import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
await build({ entryPoints: ['$T/tools/rules/hy_simulate.ts'], bundle: true, platform: 'node', format: 'esm', outfile: '$D/simulate.mjs', logLevel: 'error',
  plugins: [{ name: 'u', setup(b) { b.onLoad({ filter: /(stage|tuning)\.ts$/ }, a => { let t = readFileSync(a.path, 'utf8').replaceAll('import.meta.url', JSON.stringify('file://' + a.path)); if (/zombies\/tuning/.test(a.path) && process.env.SED) t = execSync("sed -E \"\$SED\"", { input: t, encoding: 'utf8', env: process.env }); return { contents: t, loader: 'ts' } }) } }] })
X
node $D/b.mjs || exit 1
sed -i "s/process.argv\[1\]?.endsWith(\"simulate.ts\")/true/" $D/simulate.mjs
for o in ${4:-beginner decent}; do TAG=$2 node $D/simulate.mjs --seeds $3 --only $o 2>&1 | grep -E "MEAN|rror|runs in" ; done
rm -f $T/tools/rules/hy_*.ts
