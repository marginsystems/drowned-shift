#!/bin/bash
# Builds one commit of main as players get it: build.sh <commit>. The private motion has to be cloned into public/local (AGENTS.md), and nothing of this build may ever leave the machine.
# This branch is main plus tools/release, so the build is the same as from main. Prints the hash of dist, which has to be the same on every machine.
set -e; cd "$(dirname "$0")/../.."; c=${1:?which commit}; git merge-base --is-ancestor "$c" HEAD || { echo "this branch does not have $c, pull first"; exit 2; }
git diff --quiet "$c" HEAD -- . ':(exclude)tools/release' || { echo "this branch has more in it than $c: git diff --stat $c HEAD"; exit 2; }
[ -z "$(git status --short)" ] || { echo "the tree is not clean"; git status --short; exit 2; }
[ -d public/local/.git ] || { echo "the private motion is missing in public/local"; exit 2; }
npm ci --no-audit --no-fund > /dev/null 2>&1; npm run build 2>&1 | grep -E 'built|rror'
bad=$(find dist \( -name '.*' -o -iname '*.fbx' -o -path 'dist/local/raw*' -o -path 'dist/local/build*' -o -path 'dist/local/README*' -o -type l \) -not -path dist); [ -z "$bad" ] || { echo "must not be in it: $bad"; exit 1; }
echo "$(git rev-parse --short=7 "$c"), private $(git -C public/local rev-parse --short=7 HEAD): $(find dist -type f | wc -l) files, $(find dist -type f -printf '%P\n' | LC_ALL=C sort | (cd dist; xargs -d '\n' sha256sum) | sha256sum | cut -c1-16)"
