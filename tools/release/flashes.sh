#!/bin/bash
# All flash runs of the release test: flashes.sh <out> [browsers side by side] [share, as 2/8, or own]. DIST is the build, dist by default. A run that is done is left out, so it can go on after a stop. LIST=near-walls.txt takes only the runs named in that file. EXTRA goes to every run: EXTRA=--fewer is the setting for fewer flashes, EXTRA=--light only the light of the shots.
# The jobs are in jobs.tsv: name, seconds with three browsers side by side, which tool, what it is to look at. They are dealt out by length, so all shares take about equally long. own: the scenes that are not guns, which the release session runs on the build with the private motion.
T=$(cd "$(dirname "$0")" && pwd); cd "$T/../.."; DIST=$(cd "${DIST:-dist}" && pwd) || exit 2; mkdir -p "${1:?where to}"; R=$(cd "$1" && pwd); N=${2:-3}; share=${3:-1/1}
sed -e "s#'./browser.mjs'#'../browser.mjs'#" -e "s#sea: 'slip'#sea: [10, 1, 0], ramp: [10, -5, 0]#" tools/flashes.mjs > "$T/flashes-now.mjs"; node "$T/rings.mjs" || { echo "tools/flashes.mjs has changed, rings.mjs has to follow"; exit 2; }
find "$DIST" -type f -printf '%P\n' | LC_ALL=C sort | (cd "$DIST"; xargs -d '\n' sha256sum) | sha256sum > "$R/dist.sha"; echo "build $(cut -c1-16 "$R/dist.sha")"; rm -f "$R"/*.part; cd "$T"
one() { local n=$1 tool=$2; shift 2
  if [ "$tool" = many ]; then node flashes-many.mjs --dist "$DIST" "$@" --pages 1 --lines "$R/$n.lines"; else node flashes-rings.mjs --dist "$DIST" "$@" --json "$R/$n.json"; fi 2>&1 | grep -viE 'undici|trace-warn' > "$R/$n.part"
  echo "$n exit ${PIPESTATUS[0]}" >> "$R/$n.part"; mv "$R/$n.part" "$R/$n.txt"; echo "$(date -u +%H:%M) $n $(grep -c '^OVER' "$R/$n.txt") over"; }
awk -F'\t' -v s="${share%/*}" -v k="${share#*/}" -v only="$ONLY" -v list="$LIST" 'BEGIN { k += 0; if (list) while ((getline l < list) > 0) in_list[l] = 1 } list && !($1 in in_list) { next } { own = sub(/^own-/, "", $3); OFS = "\t"; $1 = $1 } (s == "own") != own { next } { m = 1; for (i = 2; i <= k; i++) if (t[i] + 0 < t[m] + 0) m = i; t[m] += $2; if ((own || m == s) && (only == "" || $1 ~ only)) print }' jobs.tsv > "$R/jobs"
while IFS=$'\t' read -r n _ tool args; do
  [ -e "$R/$n.txt" ] && continue; while [ "$(jobs -rp | wc -l)" -ge "$N" ]; do sleep 1; done; one "$n" "$tool" $args $EXTRA < /dev/null &
done < "$R/jobs"
wait; node "$T/sum.mjs" "$R"
