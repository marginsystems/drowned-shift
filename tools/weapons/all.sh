#!/usr/bin/env bash
# Builds every weapon file, one lane per processor: tools/weapons/all.sh [path to a Python that has bpy]
cd "$(dirname "$0")" || exit 1
printf '%s\n' lmg pump smg harpoon lever carbine flare sidearm hands knife | THREADS=1 xargs -P "$(nproc)" -n 1 "${1:-python}" build.py 2>&1 | grep -E 'BUILT|Error|error'
