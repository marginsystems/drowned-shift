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
if [ ! -d dist ] || [ "$(hash)" != "$want" ]; then npm run build 2>&1 | grep -E 'built|rror'; fi
[ "$(hash)" = "$want" ] || { echo "NOT STARTED: this build is $(hash) and not $want"; exit 2; }
echo "$(git rev-parse --short=7 "$c"), build $want$([ -d public/local ] && echo ', with the private motion'), share $share, $(date -u +%H:%M) UTC"
bash tools/release/flashes.sh "$OUT" 3 "$share" > "$OUT.log" 2>&1; echo "RESULT of share $share on $(git rev-parse --short=7 "$c"), $(date -u +%H:%M) UTC"; node tools/release/sum.mjs "$OUT" 2>&1 | grep -viE "undici|trace-warn" | tail -60
