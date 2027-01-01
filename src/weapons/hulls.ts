import * as THREE from 'three'

// The lathed rings in tools/weapons/models/gullscare.py share their atlas
// between the fresh and fired versions. Unfold the crimp into a recessed
// wall, keeping the outer edge inside the chamber and the brass in place.
export const SPENT_TIP = 0.027
function unfolded(live: THREE.BufferGeometry) {
  const shape = live.clone(),
    p = shape.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      r = Math.hypot(x, y)
    if (z > 0.0365 && r < 0.001) p.setZ(i, 0.0356)
    if (z > -0.02) continue
    if (r < 0.001) p.setZ(i, 0.021)
    else if (r < 0.008) p.setXYZ(i, (x * 0.0082) / r, (y * 0.0082) / r, 0.015)
    else {
      const crease = Math.cos(8 * Math.atan2(y, x))
      p.setZ(i, -SPENT_TIP + 0.00045 * (1 + crease) + (r > 0.009 ? 0.00035 : 0))
    }
  }
  // Packed normals round the tiny triangle areas to zero during accumulation.
  // Rebuild in floating point and keep the original packed live round intact.
  shape.deleteAttribute('normal')
  shape.computeVertexNormals()
  if (shape.hasAttribute('tangent') && shape.index) {
    shape.deleteAttribute('tangent')
    shape.computeTangents()
  }
  shape.computeBoundingBox()
  shape.computeBoundingSphere()
  return shape
}

/** Only the two chamber copies change. The hand always takes the live mesh. */
export function hulls(left?: THREE.Object3D, right?: THREE.Object3D) {
  if (!(left instanceof THREE.Mesh) || !(right instanceof THREE.Mesh)) return undefined
  const live = left.geometry as THREE.BufferGeometry,
    empty = unfolded(live)
  return (spent: number) => {
    left.geometry = spent & 1 ? empty : live
    right.geometry = spent & 2 ? empty : live
  }
}
