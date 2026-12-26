cd /home/user/ds-contract
for d in main tone; do node /home/user/ds-contract/tools/flashes.mjs --dist /tmp/claude-0/s/722491611239/scratchpad/dist-$d --light --at start,table,hall,cold,pale,boiler,slip,sea --only storm,power,blast,smg,sidearm,lmg,pump,blood > /tmp/claude-0/s/722491611239/scratchpad/fl-$d.txt 2>&1; done
