import { breakwater, BREAKWATER } from './drills/breakwater.ts'
import { distress } from './drills/distress.ts'
import { foghorn } from './drills/foghorn.ts'
import { gaffer } from './drills/gaffer.ts'
import { longshoreman } from './drills/longshoreman.ts'
import { NETMENDER, netmender } from './drills/netmender.ts'
import { tallyman } from './drills/tallyman.ts'
import { CUES, FLUNG, MOVES, type Cue, type Frame, type Now } from './moves.ts'

export const DRILLS: Record<string, (n: Now, f: Frame) => void> = {
  sidearm: tallyman,
  pump: MOVES.pump,
  smg: netmender,
  carbine: breakwater,
  harpoon: gaffer,
  flare: distress,
  lmg: foghorn,
  lever: longshoreman,
}

export const DRILLED: Record<string, readonly Cue[]> = {
  sidearm: [],
  pump: CUES.pump,
  smg: NETMENDER,
  lever: FLUNG,
  harpoon: CUES.harpoon,
  flare: CUES.flare,
  carbine: BREAKWATER,
  lmg: CUES.lmg,
}
