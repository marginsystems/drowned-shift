// The gun doesn't cast a shadow on the room. Its own light does need to stop under the fingers,
// even as they peel off a magazine. Approximate the solid angle of each pad seen from the surface.
import * as THREE from 'three'
import type { Arms } from './arms.ts'

// Joint, distance along its local y axis and radius, in millimetres. One row per hand.
// The thicker middle phalanges and the bare tips cover both sides of a closed fist.
const PADS = [
  ['hand', 43, 21],
  ['cup', 30, 19],
  ['thumb2', 11, 12],
  ['thumb3', 11, 10],
  ['index2', 10, 9],
  ['index3', 9, 8],
  ['middle2', 11, 10],
  ['middle3', 10, 8.5],
  ['ring2', 10, 9],
  ['ring3', 9, 8],
  ['little2', 8, 8],
  ['little3', 8, 7],
] as const

export function handShadows() {
  const pads = new Float32Array(8 * PADS.length),
    point = new THREE.Vector3()
  const uniform = { value: pads }
  let bones: THREE.Object3D[] | undefined
  return {
    bind(arms: Arms) {
      bones = [arms.left, arms.right].flatMap(arm => PADS.map(([name]) => arm.bones.get(name)!))
    },
    // Read the final pose after the springs and slide have moved. vViewPosition is in eye space,
    // before the field of view and the depth slice are applied.
    frame(view: THREE.Matrix4, visible: boolean) {
      if (!bones || !visible) {
        pads.fill(0)
        return
      }
      for (let i = 0; i < bones.length; i++) {
        const [, along, radius] = PADS[i % PADS.length]
        point
          .set(0, along * 0.001, 0)
          .applyMatrix4(bones[i].matrixWorld)
          .applyMatrix4(view)
          .toArray(pads, 4 * i)
        pads[4 * i + 3] = radius * 0.001
      }
    },
    uniform,
  }
}

export const PAD_UNIFORM = `uniform vec4 gripPads[${PADS.length * 2}];\n`
export const SHADOW = /* glsl */ `
{
  float shade = 0.0;
  for (int hand = 0; hand < 2; hand++) {
    int base = hand * ${PADS.length};
    vec3 palm = gripPads[base].xyz + vViewPosition;
    if (dot(palm, palm) < 0.19 * 0.19) {
      for (int j = 0; j < ${PADS.length}; j++) {
        vec4 pad = gripPads[base + j];
        vec3 toPad = pad.xyz + vViewPosition;
        float r2 = pad.w * pad.w;
        float d2 = max(dot(toPad, toPad), 1e-8);
        // A back-facing pad is on the other side of the surface. This also keeps
        // the fingers from darkening their own skin. Fade to zero within four radii.
        float coverage = clamp((r2 / d2 - 0.0625) * 1.067, 0.0, 1.0);
        shade += coverage * max(0.0, dot(normal, toPad) * inversesqrt(d2));
      }
    }
  }
  outgoingLight *= 1.0 - 0.62 * shade / (0.75 + shade);
}
`
