// Six bodies, up to four of each at once. What makes a copy another person: the colours of its clothes, hair and skin, what the sea has taken
// from it, what ran out of its mouth, and how it is built. The cut, the folds and the dirt are the same, and nobody looks at those.
import { B, BONES } from './motion.ts'

/** The pieces that tools/zombies/bodies_parts.py finds, in its order. */
export const PIECE = { rest: 0, main: 1, other: 2, head: 3, loose: 4, hair: 5, weed: 6, shoes: 7 } as const
export const PIECES = 8
/** For each body: which piece is metal and has no folds. The breastplate of the diver. */
export const STIFF = [-1, -1, -1, -1, PIECE.loose, -1]
type Piece = keyof typeof PIECE
type Colour = [r: number, g: number, b: number]
/** Colours are linear, as light: what the cloth has in the middle. */
interface Outfit {
  wear?: Partial<Record<Piece, Colour>>
  off?: Piece[]
  skin?: Colour
  /** how much has run out of its mouth and down its front, 0 to 1 */ spill?: number
  /** limbs and trunk, head */ build?: [thick: number, head: number]
}

const BLACK: Colour = [0.02, 0.021, 0.023],
  BOTTLE: Colour = [0.03, 0.05, 0.037],
  BRICK: Colour = [0.088, 0.034, 0.024],
  SLATE: Colour = [0.055, 0.072, 0.09],
  CANVAS: Colour = [0.24, 0.225, 0.18],
  TAR: Colour = [0.045, 0.031, 0.02],
  NAVY: Colour = [0.022, 0.029, 0.046],
  KHAKI: Colour = [0.12, 0.1, 0.055],
  WINE: Colour = [0.062, 0.022, 0.027],
  MOSS: Colour = [0.058, 0.066, 0.038]
const GREY: Colour = [0.17, 0.165, 0.155],
  DARK: Colour = [0.018, 0.014, 0.011],
  RED: Colour = [0.085, 0.036, 0.018],
  STRAW: Colour = [0.17, 0.138, 0.085]
/** How the water left the skin, as a factor: green, blue, yellow, livid, and one that lay in the peat. */
const GREEN: Colour = [0.83, 0.92, 0.78],
  BLUE: Colour = [0.8, 0.87, 0.87],
  YELLOW: Colour = [0.98, 0.93, 0.77],
  LIVID: Colour = [0.84, 0.77, 0.81],
  PEAT: Colour = [0.55, 0.46, 0.37]

/** The first of each body is as it was made. */
const WARDROBE: Outfit[][] = [
  [
    // gutter: oilskin coat and hat, trousers, beard
    {},
    { wear: { main: BLACK, head: BLACK, hair: GREY }, skin: GREEN, build: [0.93, 1] },
    { wear: { main: BOTTLE, hair: DARK }, off: ['head'], skin: BLUE, build: [1.08, 0.98] },
    { wear: { main: BRICK, other: KHAKI, head: TAR }, off: ['weed'], skin: YELLOW, build: [1.03, 1.03] },
    { wear: { main: CANVAS, head: CANVAS, hair: GREY }, spill: 1, build: [0.96, 0.97] },
    { wear: { main: SLATE, other: TAR, hair: RED }, off: ['head', 'weed'], skin: LIVID, build: [1.1, 1.02] },
  ],
  [
    // packer: blouse, skirt, apron, long gloves
    {},
    { wear: { other: SLATE, hair: GREY }, off: ['loose'], skin: BLUE, build: [0.92, 1.02] },
    { wear: { main: WINE, loose: BLACK, shoes: BLACK }, skin: YELLOW, spill: 0.6, build: [1.08, 0.98] },
    { wear: { main: CANVAS, other: TAR, hair: RED, shoes: TAR }, off: ['loose', 'weed'], spill: 1, build: [1, 1] },
    { wear: { main: NAVY, loose: [0.2, 0.12, 0.03], hair: STRAW }, skin: GREEN, build: [1.05, 1.03] },
    { wear: { main: MOSS, other: MOSS, hair: [0.05, 0.03, 0.018] }, off: ['loose'], skin: LIVID, build: [0.95, 0.97] },
  ],
  [
    // stoker: overalls, cap, scarf
    {},
    { wear: { main: TAR, loose: SLATE }, off: ['head'], skin: YELLOW, build: [1.06, 1.02] },
    { wear: { main: KHAKI, head: BLACK }, off: ['loose', 'weed'], skin: GREEN, build: [0.93, 0.98] },
    { wear: { main: CANVAS, loose: BLACK }, off: ['head'], spill: 1, build: [1, 1] },
    { wear: { main: BRICK, head: KHAKI }, off: ['loose'], skin: BLUE, build: [1.1, 0.98] },
    { wear: { main: BOTTLE, head: SLATE, loose: KHAKI }, off: ['weed'], skin: LIVID, build: [0.96, 1.03] },
  ],
  [
    // deckhand: torn trousers and nothing else
    {},
    { wear: { main: [0.05, 0.068, 0.1], hair: GREY }, skin: LIVID, build: [1.09, 0.98] },
    { wear: { main: CANVAS, hair: DARK }, off: ['weed'], skin: GREEN, spill: 1, build: [0.95, 1.02] },
    { wear: { main: BRICK, hair: STRAW }, skin: YELLOW, build: [1.04, 1] },
    { wear: { main: BLACK, hair: DARK }, skin: PEAT, build: [0.93, 1.03] },
    { wear: { main: KHAKI, hair: RED }, off: ['weed'], skin: BLUE, spill: 0.7, build: [1.12, 0.97] },
  ],
  [
    // diver: twill suit, breastplate with weights and hose
    {},
    { wear: { main: NAVY, hair: DARK }, off: ['loose'], skin: GREEN, build: [0.95, 1.02] },
    { wear: { main: [0.075, 0.085, 0.07], loose: [0.12, 0.05, 0.02], hair: RED }, skin: YELLOW, build: [1.06, 0.98] },
    { wear: { main: CANVAS, hair: [0.05, 0.03, 0.018] }, off: ['loose', 'weed'], spill: 1, build: [1.02, 1] },
    { wear: { main: BRICK, loose: BLACK }, off: ['weed'], skin: BLUE, build: [1.1, 1] },
    { wear: { main: BLACK, hair: GREY }, off: ['loose'], skin: LIVID, build: [0.93, 0.97] },
  ],
  [
    // clerk: jacket, skirt, glasses
    {},
    {
      wear: { main: [0.085, 0.052, 0.03], other: [0.085, 0.052, 0.03], hair: DARK },
      off: ['head'],
      skin: GREEN,
      build: [1.07, 0.98],
    },
    { wear: { main: BOTTLE, other: BLACK, hair: GREY }, off: ['weed'], skin: YELLOW, build: [0.95, 1.02] },
    { wear: { main: WINE, other: WINE, hair: STRAW }, off: ['head'], skin: BLUE, build: [1.1, 1.01] },
    { wear: { main: CANVAS, other: NAVY, hair: [0.05, 0.03, 0.018] }, spill: 1, build: [1, 0.98] },
    {
      wear: { main: NAVY, other: [0.13, 0.12, 0.1], hair: DARK },
      off: ['weed', 'head'],
      skin: LIVID,
      build: [1.04, 1.03],
    },
  ],
]
/** How bright each piece is as it was baked, in the middle: a new colour is a share of that, so that dirt and folds stay. In the order of PIECE. */
const BAKED = [
  [1, 0.109, 0.021, 0.108, 1, 0.081, 1, 0.031],
  [1, 0.101, 0.033, 1, 0.188, 0.02, 1, 0.04],
  [1, 0.066, 1, 0.053, 0.036, 0.067, 1, 0.032],
  [1, 0.026, 1, 1, 1, 0.028, 1, 1],
  [1, 0.16, 1, 1, 0.104, 0.146, 1, 0.033],
  [1, 0.09, 0.097, 0.027, 1, 0.033, 1, 1],
]
const MUCH = 0.88 // of the new colour: a little of the old one stays in the stains
/** Eight texels: for `rest` a factor for the skin, for every other piece its new colour and how much of it. An alpha below 0: this piece is not there. */
export interface Worn {
  texels: Float32Array
  spill: number
  build: Float32Array
  off: readonly Piece[]
}
export const OUTFITS: readonly (readonly Worn[])[] = WARDROBE.map((list, b) =>
  list.map(o => {
    const texels = new Float32Array(PIECES * 4),
      build = new Float32Array(BONES).fill(o.build?.[0] ?? 1)
    texels.set(o.skin ?? [1, 1, 1])
    for (const p of Object.keys(PIECE) as Piece[]) {
      const at = PIECE[p] * 4,
        c = o.wear?.[p]
      if (c && p !== 'rest')
        texels.set([c[0] / BAKED[b][PIECE[p]], c[1] / BAKED[b][PIECE[p]], c[2] / BAKED[b][PIECE[p]], MUCH], at)
      if (o.off?.includes(p)) texels[at + 3] = -1
    }
    // Hands and feet, and all that holds the head, keep nearly their size, or the wrists and the neck would step.
    const mild = 1 + ((o.build?.[0] ?? 1) - 1) * 0.4
    for (const k of [B.neck, B.handL, B.handR, B.footL, B.footR, B.ballL, B.ballR]) build[k] = mild
    for (let k = B.ballR + 1; k < BONES; k++) build[k] = mild
    build[B.head] = build[B.jaw] = o.build?.[1] ?? 1
    return { texels, spill: o.spill ?? 0, build, off: o.off ?? [] }
  }),
)
export const LOOKS = WARDROBE[0].length
const PLAIN: Worn = {
  texels: new Float32Array(PIECES * 4).fill(1, 0, 3),
  spill: 0,
  build: new Float32Array(BONES).fill(1),
  off: [],
}
export const worn = (body: number, outfit: number): Worn => OUTFITS[body]?.[outfit] ?? PLAIN
