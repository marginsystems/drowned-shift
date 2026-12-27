#!/bin/bash
# One share of the flash runs on a machine that has never seen them: share.sh <commit> <share, as 3/8> <hash> [<hash> <private commit>]
# Builds the commit in this checkout, compares the build with the hashes it was given, runs the share with three browsers and prints what came out. After a stop, the same line goes on where it was.
# The first hash is of the build without the private motion, which is enough for guns. With the private files at hand (PRIVATE, or the usual checkout) it takes them, and the second hash counts.
cd "$(dirname "$0")/../.." || exit 2; c=${1:?commit}; share=${2:?share}; open=${3:?hash}; real=$4; pc=$5; OUT=${OUT:-/tmp/release/flashes-${share/\//of}}
hash() { find dist -type f -printf '%P\n' | LC_ALL=C sort | (cd dist; xargs -d '\n' sha256sum) | sha256sum | cut -c1-16; }
git merge-base --is-ancestor "$c" HEAD || { echo "NOT STARTED: this branch does not have $c, fetch it again"; exit 2; }
git diff --quiet "$c" HEAD -- . ':(exclude)tools/release' || { echo "NOT STARTED: this branch has more in it than $c"; exit 2; }
P=${PRIVATE:-/home/user/drowned-shift/public/local}
if [ -n "$pc" ] && [ ! -d public/local ] && git -C "$P" rev-parse -q --verify "$pc^{commit}" > /dev/null 2>&1; then git clone -q "$P" public/local && git -C public/local checkout -q --detach "$pc" || rm -rf public/local; fi
[ -d node_modules ] || npm ci --no-audit --no-fund > /dev/null 2>&1 || { echo "NOT STARTED: npm ci failed"; exit 2; }
want=$open; [ -d public/local ] && want=$real
[ -n "$JOBS" ] && export JOBS; if [ ! -d dist ] || [ "$(hash)" != "$want" ]; then npm run build 2>&1 | grep -E 'built|rror'; fi
[ "$(hash)" = "$want" ] || { echo "NOT STARTED: this build is $(hash) and not $want"; exit 2; }
echo "$(git rev-parse --short=7 "$c"), build $want$([ -d public/local ] && echo ', with the private motion'), share $share, $(date -u +%H:%M) UTC"
# Shares 1 to 4 also play a part of the game afterwards, on the build with the private motion: nonsense on every key, the shot of the camera after the last kill, and the same run twice.
play() { local n=$1; shift; grep -q "^$n exit" "$OUT.$n" 2>/dev/null || { "$@" 2>&1 | grep -viE 'undici|trace-warn' > "$OUT.$n.part"; echo "$n exit ${PIPESTATUS[0]}" >> "$OUT.$n.part"; mv "$OUT.$n.part" "$OUT.$n"; }; }
D=$PWD/dist; R=tools/release
bash $R/flashes.sh "$OUT" 3 "$share" > "$OUT.log" 2>&1
if [ -d public/local ] && [ -z "$NOPLAY" ]; then case "$share" in
  1/8) play monkey node tools/monkey.mjs --seeds 1,2,3 --seconds 600;;
  2/8) play monkey-late node tools/monkey.mjs --seeds 4,5 --seconds 600 --late;;
  3/8) PICS=0 play last-every node $R/last.mjs "$D" "$OUT.last" 3 10 every 5689 & play same node $R/same.mjs "$D" 10 1 & wait;;
  4/8) play last-1 node $R/last.mjs "$D" "$OUT.last" 1 10 real 5688 & play last-2 node $R/last.mjs "$D" "$OUT.last" 2 10 real 5687 & wait;;
esac; fi
echo "RESULT of share $share on $(git rev-parse --short=7 "$c"), build $want, $(date -u +%H:%M) UTC"; for f in "$OUT".*; do case "$f" in *.log|*.part|*.last) ;; *) grep -vE '^ok ' "$f" | tail -8 | cut -c1-300;; esac; done
[ -d public/local ] || echo "without the private motion: nothing was played here"; node tools/release/sum.mjs "$OUT" 2>&1 | grep -viE "undici|trace-warn" | tail -60
