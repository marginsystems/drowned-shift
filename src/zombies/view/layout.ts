import { B, BONES } from '../bones.ts'
import { SHAPES } from '../face.ts'
import { PIECES } from '../outfits.ts'
import { RIMS } from '../skin.ts'
import { SWINGS } from '../swing.ts'
import { WOUNDS } from '../tuning.ts'
import { EACH, GRID } from '../wounds.ts'

export const JOINTS = BONES + SWINGS

export const HURT = JOINTS * 2,
  WORN = HURT + WOUNDS * EACH + GRID,
  EYES = WORN + PIECES,
  CUT = EYES + 1,
  FACE = CUT + WOUNDS * 2,
  RIM = FACE + SHAPES.length / 4,
  WIDE = RIM + RIMS * 2

export const ACROSS = 512

export const MOUTH = B.jaw * 3 + 1
