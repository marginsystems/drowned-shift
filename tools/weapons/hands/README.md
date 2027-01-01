# The player's arms

`public/weapons/arms.glb` holds two arms with a full skeleton and the grips the guns need. Everything in this folder builds that one file.

## What is in the file

|                               |                                                                                                                                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `arm_R`, `arm_L`              | the two skinned meshes, 16,307 triangles each. One texture set for both (colour, normal, roughness); only the back of the glove is painted twice, and the colours of the corners differ a little |
| `hand_R`, `hand_L`            | the root bone of each arm, in the middle of the wrist. Move this one to move the arm                                                                                                             |
| `arms.userData.grips.R`, `.L` | the grips, by name. Each: `hold: { at: [x, y, z], turn: [x, y, z, w] }` and `bones: { index1: [x, y, z, w], ... }`                                                                               |

Metres, y up. Right and left are mirror images of each other in x, and both have their own numbers, so nothing has to be mirrored when loading.

## Bones

Names end in `_R` or `_L`. In the table of a grip they stand without that ending.

```
hand
├─ cup                         the outer half of the palm, folds a little towards the thumb
│  ├─ ring1 ─ ring2 ─ ring3       and little1 ─ little2 ─ little3
├─ index1 ─ index2 ─ index3        and middle1 ─ middle2 ─ middle3
├─ thumb1 ─ thumb2 ─ thumb3        thumb1 is the ball of the thumb, down at the wrist
├─ forearm                     at the wrist too, and points down to the elbow
│  └─ twist                    in the middle of the forearm
└─ hold                        where the held thing lies (a plain place, no skin follows it)
```

**Axes of every bone:** y along the bone, z out of the back of the hand (out of the nail), x = y cross z. A finger closes when it turns by a _negative_ angle around its own x. That holds for both hands. On the right hand +x points away from the thumb, on the left hand towards it.

**`forearm`** has its y along the way from the wrist to the elbow, 0.27 m. The sleeve goes on in a straight line to 0.40 m. Rest: straight behind the hand. To point it at an elbow, turn it so that its y looks there, with the shortest turn. What is left of the roll between hand and elbow goes into `twist`, around its own y.

**Helpers.** Next to each joint sits `<bone>_half` (`index2_half`, `wrist_half` for the forearm, `twist_half`). Its turn is always _half_ of the turn of its bone, both counted from rest: `half = slerp(rest, bone, 0.5)`. It carries the skin around the joint, and that is why a knuckle keeps its volume. The grips have the helpers in them already; blending two grips blends them well enough. Whoever sets a bone in any other way sets its helper too. A helper is a sibling of its bone, not a parent or a child.

## The parts

Skin of the fingers and of a strip at the wrist; a glove without fingertips, of worn leather, cut as a glover cuts it (back, palm, thumb) and sewn; a knitted cuff; an oilskin sleeve whose folds come out of a cloth simulation. The model it began with gave the form of the hand and the fine lines of the skin, see [ASSETS.md](../../../ASSETS.md).

| file                                           | what it does                                                                                               |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `source.py`, `frame.py`                        | the raw model at life size, and where the joints lie in it                                                 |
| `body.py`, `leather.py`, `sleeve.py`, `arm.py` | hand and glove, how the glove is cut, the cloth, and all of it put together with its places in the texture |
| `rig.py`                                       | skeleton, weights, and the hand in any pose                                                                |
| `grips.py`                                     | the things to hold, and the search for each grip                                                           |
| `paint.py`                                     | the three textures                                                                                         |
| `export.py`, `glb.py`                          | the file                                                                                                   |
| `build.py`                                     | runs all of it. How to run it is in [the notes](../../../docs/notes/weapons-models.md)                     |

## Grips

`hold` has the axes of a gun: **-z to the muzzle, y up, x to the right**. To put a hand on a gun, give the gun a point with the same axes at the middle of the thing that is held, and set `hand = point × inverse(hold)`. Then the pads of the fingers touch.

| grip                       | what it holds, and where its point is                                                                                                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pistol`, `pistol_trigger` | a pistol grip 30 mm wide and 48 mm deep, its foot swung back by 14°. The point: 30 mm above the middle of the grip and 9 mm before it, 9 mm below the trigger's middle and 41 mm behind it. First finger along the frame, or on the trigger |
| `support`                  | the same pistol grip while the other hand holds it with `pistol`: fingers over its fingers, thumb forward below the slide. The same point, so both hands get the same one                                                                   |
| `rifle`, `rifle_trigger`   | the same on a grip 36 × 46 mm swung back by 22°, the thumb laid around it                                                                                                                                                                   |
| `stock`, `stock_trigger`   | the same grip with the thumb stretched out along the near side, beside the first finger. For guns with a stock at the cheek: a thumb across the wrist of the stock stands in the picture when one aims                                      |
| `foreend`                  | a round fore-end, 44 mm thick, from below. The point: on its axis                                                                                                                                                                           |
| `mag_hold`                 | a magazine 26 × 62 mm, from the side. The point: in its middle, between first and second finger                                                                                                                                             |
| `mag_push`                 | the ball of the hand under its foot. The point: the middle of the foot                                                                                                                                                                      |
| `bolt`                     | a handle that sticks out to the right (left hand: to the left) with a knob of 17 mm. The point: the middle of the knob                                                                                                                      |
| `cartridge`                | a cartridge of 12 mm between thumb and two fingers. The point: 30 mm before its base, on its axis                                                                                                                                           |
| `shell_push`               | a shell of 20 mm, the thumb behind its base. The point: its middle                                                                                                                                                                          |
| `lever`                    | a fist around an upright bar of 16 mm. The point: on its axis                                                                                                                                                                               |
| `break_open`               | a fore-end of two barrels, 48 × 42 mm, from below. The point: its middle                                                                                                                                                                    |
| `knife`                    | a handle 22 × 30 mm along z. The point: its middle                                                                                                                                                                                          |
| `open`                     | nothing: a hand on its way                                                                                                                                                                                                                  |

Measured against those shapes, over every corner of skin and leather: nothing lies deeper than 2.0 mm in them, and every fingertip that should touch does, within 0.8 mm. Further back a pad can stand off a little more: up to 1.6 mm at the first joints of the pistol grips, 1.9 mm at the ball of the thumb on `foreend`. In `support` the first joint of the middle finger is 7.5 mm off, where the other hand leaves a hollow. On a real gun the fingers have to be closed against its own metal.

A grip for the left hand is the mirror image: `foreend` in `grips.L` is a left hand from the lower left.
