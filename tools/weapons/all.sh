#!/usr/bin/env bash
# Builds every weapon file, one lane per processor: tools/weapons/all.sh [path to a Python that has bpy]
set -o pipefail
cd "$(dirname "$0")" || exit 1
printf '%s\n' hands pump lever sidearm flare carbine lmg harpoon smg knife | THREADS=1 xargs -P "$(getconf _NPROCESSORS_ONLN)" -n 1 "${1:-python}" build.py 2>&1 | grep -E 'BUILT|Error|error'
