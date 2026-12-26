// Every number of the drowned in one place. Metres, seconds, radians.
import type { Gait } from '../contract.ts'

export const MAX = 24, SLOTS = 40 // up at once, and with the dead that still lie there
export const RADIUS = 0.27, HEIGHT = 1.6

/** Speeds that a gait aims at, how fast it turns, how long a board takes and a climb, and the wind-up of a blow. */
export const GAITS: Record<Gait, { speed: [number, number]; turn: number; board: number; climb: number; windup: number }> = {
  walk: { speed: [0.72, 1.02], turn: 2.6, board: 2.1, climb: 1.9, windup: 0.62 },
  run: { speed: [2.3, 3.1], turn: 4.6, board: 1.45, climb: 1.35, windup: 0.5 },
  sprint: { speed: [4.3, 5.0], turn: 6, board: 1.05, climb: 1.05, windup: 0.42 },
  crawl: { speed: [0.75, 1.0], turn: 2.2, board: 2.4, climb: 2.2, windup: 0.6 },
}
/** Each tide they are a little quicker, up to this much. */
export const QUICKER = { perTide: 0.015, most: 1.22 }
export const RATE: [number, number] = [0.7, 1.95] // how far a clip may be slowed or hurried

export const ATTACK = {
  // how fast the clip goes on once the blow has landed
  after: 0.95,
  start: 1.32, early: 0.6, reach: 1.62, stand: 1.05, high: 1.3, angle: 1.0, pause: [0.5, 1.3] as [number, number],
  // early: from how much further off a fast one begins at most: it needs that to brake, and one sees it coming.
  // No more than this many swing at once, and two blows never begin closer together than `apart`.
  atOnce: 3, apart: 0.3,
  lunge: { walk: 0.55, run: 1.5, sprint: 2.2, crawl: 0.5 } as Record<Gait, number>,
}
/** The blow of one that crawls: how far beside, above and ahead of its shoulder the hand waits, how hard the chest rears up, and where on the leg it lands. */
export const CLAW = { out: 0.2, up: 0.46, ahead: 0.12, rear: 75, leg: 0.35 }
/** The hand of one that stands, on its way to your face: from when in the wind-up, how near, how far to each side, from how high above the eyes, how far down. */
export const SWIPE = { from: 0.45, near: 0.36, wide: 0.3, high: 0.12, down: 0.5, much: 0.92 }
/** How often one springs onto the sill instead of pouring over it. */
export const SPRING: Record<Gait, number> = { walk: 0, run: 0.7, sprint: 0.9, crawl: 0 }
/** Pouring in: share of the time, how far the hips are inside, how high above the sill, and how far it is turned from lying on its belly. */
export const POUR: [number, number, number, number][] = [[0, 0, 0, -1.5], [0.26, -0.4, -0.02, -1.0], [0.48, -0.2, 0.17, -0.3], [0.74, 0.12, 0.17, 0.2], [1, 0.55, -0.12, 0.95]]
export const POURED: [number, number] = [0.05, 0.5] // how long it lies there
// hoist: how far it hauls itself up on the ledge at most, lean: how hard it pushes its face into the opening, further, nearer: how much harder and closer when an arm feels its way in
export const WINDOW = { front: 0.66, gap: 0.58, queue: 0.75, through: 1.55, hoist: 0.8, lean: 0.35, further: 1.2, nearer: 0.16 }
// Hands on a plank. off: seconds until one has let go. next: how long the body waits for the next plank. tilt: how far a hand leans about the edge, from below (-) and from above, how much it follows the arm, and how it lies by itself. slant: and aslant.
// stretch: how straight an arm gets before the body comes nearer, and by how much that does at most: ahead, up (down and up on its toes), how far the back bends for a plank that is low, and how far a shoulder goes up for one that is high. fast: the longest way of a hand in one step.
export const GRIP = { off: 0.2, next: 0.4, tilt: [-1.35, 0.35, 0.8, -0.2] as [number, number, number, number], slant: 0.5, over: 0.05, below: 0.1, back: 0.2, open: 0.12, elbow: [0.1, -0.16] as [number, number], stretch: 0.95, quick: 12, ahead: 0.34, up: [-0.2, 0.16] as [number, number], bow: 0.5, shrug: 0.5, fast: 0.11 }
/** At which sixth of the window the last, the second last .. the sixth plank hangs: the middle ones come off first. */
export const PLANKS = [0, 5, 1, 4, 2, 3]
export const RISE = { under: 1.95, seconds: [2.4, 3.6] as [number, number], stare: [0.3, 1.6] as [number, number] }
export const STUCK = { seconds: 6, moved: 0.6, seen: 9 }
/** How they keep out of each other. player: how far one that falls keeps from the player. trunk, you: how thick a trunk is, and the player for them, feet: how near to each other they stand, sees: from what gap on two notice each other. soft: seconds in which one that closes in is braked, and two that are in each other
 *  come apart, most: how fast at most. near: the same with the player. fast: how much harder one is to push that is fast, aside: how much of a push goes to the side, rounds: how often it goes through all of them, lean: how fast a chest goes over its feet at most, for that. haste: how fast a push grows, in metres a second per second. sole: how far a foot keeps from a wall. arm: how thick an arm is for the trunk of another, wall: how far a hand keeps from a wall, dodge, back: how fast it gets out of the way, and back.
 *  strong: against the weight of so many the player still gets on half as fast, fastest: the fastest that one is pushed. follow: seconds one stays behind whoever is ahead, shove: how much closer a fast one comes. */
export const APART = { haste: 25, sole: 0.06, arm: 0.05, wall: 0.03, dodge: 3, back: 0.8, player: 0.62, trunk: 0.18, feet: 0.42, you: 0.24, sees: 0.5, soft: 0.08, most: 1.8, near: 0.05, fast: 0.15, aside: 0.35, rounds: 12, lean: 1.5, strong: 1.6, fastest: 3, follow: 0.35, shove: 0.3 }
/** A foot that is this far from where it belongs steps there: while it stands, on the move, and how far it may trail behind until then. down: so low (metres) an ankle has to be, and so slow (m/s), before the foot can stand, ankle: how low one gets at most. lead, soon: how far ahead of a body that
 *  lunges it steps at most, and for how many seconds of its way. */
export const STRIDE = { still: 0.1, far: 0.24, most: 0.34, high: 0.07, down: 0.16, slow: 2.5, ankle: 0.055, lead: 0.3, soon: 0.12, seconds: { walk: 0.24, run: 0.15, sprint: 0.11, crawl: 0.2 } as Record<Gait, number> }
/** How they turn. can: how fast a turn gathers speed (radians a second, every second), and blow: how much faster in a blow, lag: how long the shoulders are behind the hips (seconds), back: how fast they come after them (per second), most: how far
 *  behind at most, bank, ahead: how far it leans into a turn, for each m/s and radian a second, and ahead as its speed changes, for each m/s, lean: how far at most. foot: how far a foot that stands may be turned against the body,
 *  step: from where on one that stands still steps round. start: how fast the pace of a clip goes up out of a stand (per second). */
export const TURN = { can: { walk: 9, run: 26, sprint: 40, crawl: 8 } as Record<Gait, number>, blow: 2.5, lag: 0.12, back: 9, most: 0.5, bank: 0.03, ahead: 0.13, lean: 0.22, foot: 0.8, step: 0.45, start: { walk: 3.2, run: 4.4, sprint: 6.5, crawl: 4 } as Record<Gait, number> }
/** How much of what is broken in it shows in each gait, how unevenly it goes, and how deep it sinks on the bad leg. One that crawls has no posture left to break, but its arms pull it along in heaves: uneven too. */
export const BROKEN: Record<Gait, { shows: number; lurch: number; limp: number }> = { walk: { shows: 1, lurch: 0.38, limp: 0.065 }, run: { shows: 0.8, lurch: 0.16, limp: 0.045 }, sprint: { shows: 0.55, lurch: 0.08, limp: 0.02 }, crawl: { shows: 0, lurch: 0.3, limp: 0 } }
/** They come abreast, not in a row: how far to the side one goes at most, and how much of the way ahead. */
export const FAN = { wide: 2.4, share: 0.5, sway: 0.35, ahead: 3.5, off: 0.6, turn: 0.9 }
/** Close by it looks you in the face, however low it is bent: from how far, from where in full, how far up, down and to the side its neck gives (radians), how fast, and below what height of the head (metres) its back holds against its own blow, and how hard. */
export const FACE = { from: 5, full: 2.6, up: 1.5, down: 0.4, side: 0.9, quick: 9, low: 1.3, most: 1.45, sight: 0.45, back: 170 }
/** Further off they watch you too. from: how far away, much and hard: how much of the turn the neck takes on, always and when it jerks round to you, lag and jerk: how fast
 *  it follows you (per second), every and forgets: how often it loses you, and for what share of that. From close on it never does. eye: where the eyes are, above and ahead of
 *  the joint of the head, side and updown: how far they turn in it, dart: how fast. */
export const WATCH = { from: 17, much: 0.3, hard: 0.8, lag: 2.4, jerk: 15, every: 4.6, forgets: 0.24, lost: 5, close: 3.2, eye: [0.09, 0.09], side: 0.5, updown: 0.35, behind: 1.9, dart: 24 }
/** One stops and listens that has not seen you yet: you are behind a wall, or it faces away from you by more than side (radians). share: how many of them ever do, pause: seconds until the next one may, up: with fewer than
 *  this many about nobody waits, near, far, heard: from where to where, and how near behind a wall, still: how long, snap: how long its face is on you before it comes, firm: how much of a shove by another moves it meanwhile, keen, after: how
 *  much faster it then is, and for how long. */
export const LISTEN = { share: 0.6, first: 8, pause: [14, 30] as [number, number], up: 3, near: 4, far: 14, heard: 8, side: 0.6, still: [1.1, 1.8] as [number, number], snap: 0.45, firm: 0.25, keen: 1.15, after: 3.5 }
/** A hand on the sill before the body. share: how many of those who find it open, seen: only with you this near, sink: seconds to go down behind the wall, under, arm: how far the joints
 *  of its head and of that shoulder are below the sill then, off: how near its shoulders come to the inner face of the wall, slap: when the hand is down, hold: how long it lies there alone, rise: how long the head takes to
 *  come up behind it, quick: how much shorter the climb after it is. */
export const SILL = { share: 0.2, seen: 13, sink: 0.45, under: 0.18, arm: 0.32, off: 0.37, slap: 0.85, hold: [0.9, 1.3] as [number, number], rise: 0.6, quick: 0.65 }
/** One that was thought dead. share: how many of those thrown down, first, pause: seconds until one may, up: with fewer than this many about none does, dead, lie: how long at
 *  least and at most, reach: from how
 *  near to its shoulder it tries to take hold, arm: how near you still have to be for it to get you, wind: seconds from the growl and the twitch to the blow, whatever the tide, hold, back: how long the hand stays there and takes to let go, step: how far
 *  you have to have gone to be out of it, prop: how high chest, neck and crown come off the floor for it, face, mouth: how far the head turns to you and the jaw opens. */
export const CORPSE = { share: 0.22, first: 15, pause: [25, 50] as [number, number], up: 4, dead: 2, lie: [4.5, 6.5] as [number, number], reach: 1.05, arm: 0.98, wind: 0.8, hold: 0.4, back: 0.35, step: 0.55, prop: [0.3, 0.42, 0.56], face: 1.15, mouth: 0.4 }
export const DEAD = { lie: 7, fade: 1.6 }
/** How the dead go down. chance: for each place of the hit how often it drops, stumbles, goes to its knees, spins and folds. fast: from this speed on (m/s) it stumbles on. step, high: how long a stumbling step takes
 *  and how high the foot comes, splay: how far the toes point outwards then, stands: for how long a sole still holds on once the legs gave way, most: how long the legs carry it at most, kneel: seconds down to the knees, spin: turns about itself (radians a second), tip: how much to the side it tips over from its knees, lean, pace: how far over it is bent as it stumbles, at first and at last (radians), and how fast it gets at least (m/s), sink: how much lower its hips are at the end of that,
 *  limp: seconds until the muscles have let go, for each of the ways. grip: how much of its way on the floor flesh loses in a step (metres), lies: the same for a trunk on its side, which does not roll over, side: how many go down over a shoulder, roll: how hard, off: how fast a heavy blow lifts one off its feet at most, slump: how hard hips tip over that stay up (m/s2), slip: how far the knees under them slide in a step, rise: how much hips and back, and all the rest, may go up in a step, rest: from when to when it comes to rest once its trunk has touched something (seconds). */
export const DEATH = {
  chance: { head: [5, 2, 2.5, 0.5, 0], arm: [1, 2, 1.5, 5, 0.5], chest: [1.5, 3, 3, 1, 1.5], belly: [1, 1.5, 2.5, 0, 5], leg: [1.5, 4.5, 3.5, 0.5, 0] } as Record<'head' | 'arm' | 'chest' | 'belly' | 'leg', [number, number, number, number, number]>,
  fast: 1.6, step: 0.2, high: 0.06, splay: 0.15, stands: 0.6, most: 0.85, kneel: 0.34, spin: [5, 8.5] as [number, number], tip: 0.5, lean: [0.3, 0.85] as [number, number], pace: 1.5, sink: 0.3, limp: [0.1, 0.12, 0.55, 0.6, 0.15, 0.3, 0], grip: 0.006, lies: 0.004, side: 0.9, roll: 0.018, off: 1.5, slump: 5, slip: 0.008, rise: [0.0008, 0.006] as [number, number], rest: [0.5, 1.5] as [number, number], sits: 0.3,
}
/** One that lies on another. near: how far it looks for them (metres), soft: how far flesh gives way, push and firm: how far out it comes at most each time, and which share of the way, drag: how much of its speed
 *  along the other one it loses in a step, up: how much more upwards than sideways it goes, gone: from which share of its fading on one bears nobody any more, stir: how far one
 *  moves until it wakes those on top (metres), again: how far on they are with coming to rest as they wake (seconds, see DEATH.rest). */
export const HEAP = { near: 0.25, soft: 0.025, push: 0.03, firm: 0.5, drag: 0.12, up: 0.02, gone: 0.3, stir: 0.02, again: 0.8 }
/** Loose arms: how far a change of speed throws them, how much more the forearm, from how far out on (radians) it takes more and more, and the largest change that counts, in metres per second a step. */
export const ARMS = { lag: 8, whip: 0.6, far: 0.3, most: 0.35 }
export const STAGGER = { share: 0.34, push: 3.2, again: 1.1 }
/** What throws one down that lives on, how long it lies, how much a pair of legs takes (as a share of its health), and how fast it gets up. */
export const DOWN = { push: 5.5, share: 0.3, lie: [0.5, 1.1] as [number, number], legs: 0.55, blast: 0.4, rate: 1.7 }
/** How many wounds each keeps. */
export const WOUNDS = 6
/** Their radius in metres: of a shot (and how much more for one that takes all it has), where it comes out, of a blade, and of a blast. run: seconds in which most of the blood has run down, soak: until the cloth
 *  has drunk it. through: from which share of its health on a shot comes out again. torn: in how many places a blast tears it. bone: how near it is under the skin, by where it is. */
export const WOUND = { shot: 0.014, more: 0.014, out: 1.45, blade: 0.012, torn: 0.030, run: 1.2, soak: 7, through: 0.34, places: 3, bone: { head: 0.95, ribs: 0.75, limb: 0.6, shin: 0.85, soft: 0.12 } }
/** The face. Angles of the jaw in radians. hang, drop: how far it is open in one that lives and in one that is dead, from and to: where in between belongs to each of them.
 *  pant: how much more with a breath, breath: breaths a second, standing and at a sprint, open, snap, fall: radians a second as it moves, as it bites and as it falls open,
 *  most: further it never opens. shut, bite: where the jaw is when the teeth meet, and for how many seconds. quick, slow, lids: how much of a shape comes or goes in a second, in the living, in the dead, and
 *  of a lid. last: seconds of the last breath, wince: of the pain after a shot. slack, heavy: how far a lid is down in the dead and in the living. follow: how much further when the eye looks down, per radian.
 *  blink: seconds between two. lips: the most of rage, scream and pain together. voice: for each voice its seconds, then jaw, rage, scream, pain and wide eyes, and how
 *  many seconds of breath come before it. */
export const FEEL = {
  hang: [0.04, 0.16] as [number, number], drop: [0.2, 0.42] as [number, number], pant: 0.1, breath: [0.27, 1.15] as [number, number], open: 5, snap: 16, fall: 2.2, most: 0.8, shut: -0.02, bite: 0.17,
  quick: 9, slow: 3.2, lids: 14, last: 0.5, wince: 0.4, slack: [0.15, 0.75] as [number, number], heavy: [0.02, 0.3] as [number, number], follow: 0.9, blink: [5, 13] as [number, number], lips: 1.25,
  voice: { idle: [1.9, 0.14, 0.2, 0, 0, 0, 0], chase: [1.1, 0.26, 0.55, 0.15, 0, 0, 0], attack: [0.65, 0.42, 1, 0.3, 0, 0, 0], hurt: [0.45, 0.28, 0.1, 0.1, 1, 0, 0], scream: [1.85, 0.64, 0.35, 1, 0, 0.6, 0.34] } as Record<'idle' | 'chase' | 'attack' | 'hurt' | 'scream', [number, number, number, number, number, number, number]>,
}
