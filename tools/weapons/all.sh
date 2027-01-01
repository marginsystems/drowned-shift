#!/usr/bin/env bash
set -o pipefail
cd "$(dirname "$0")" || exit 1
printf '%s\n' hands knife | THREADS=1 xargs -P "$(getconf _NPROCESSORS_ONLN)" -n 1 "${1:-python}" build.py 2>&1 | grep -E 'BUILT|Error|error'
cd ../.. && node tools/weapons/knife-hand.ts
