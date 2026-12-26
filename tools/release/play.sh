#!/bin/bash
# Everything that is played, on dist: play.sh <out>. About 50 minutes on four cores. Each part writes its own log and ends with its exit code.
T=$(cd "$(dirname "$0")" && pwd); cd "$T/../.."; mkdir -p "${1:?where to}"; R=$(cd "$1" && pwd)
run() { local n=$1; shift; "$@" 2>&1 | grep -viE 'undici|trace-warn' > "$R/$n.log"; echo "$n exit ${PIPESTATUS[0]}" | tee -a "$R/$n.log"; }
run check npm run check
run pilot node tools/pilot.mjs --tides 10 --seeds 1,2,3 --wall 2400 --json "$R/pilot.json" &
(run last-1 node "$T/last.mjs" "$PWD/dist" "$R/last" 1 10 real 5688; run last-2 node "$T/last.mjs" "$PWD/dist" "$R/last" 2 10 real 5688) & wait
PICS=0 run last-every node "$T/last.mjs" "$PWD/dist" "$R/last" 3 10 every 5689 &
run same node "$T/same.mjs" "$PWD/dist" 10 1 & wait
run monkey node tools/monkey.mjs --seeds 1,2,3 --seconds 600 &
run monkey-late node tools/monkey.mjs --seeds 4,5 --seconds 600 --late & wait
grep -h ' exit ' "$R"/*.log
