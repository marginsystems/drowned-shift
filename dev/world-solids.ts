// The level drawn from layout.ts itself, in plain colours with a one-metre grid. What you see here is exactly what stops you.
import * as THREE from 'three'
import { outsideTriangles, triangles } from '../src/world/collide.ts'
import { SOLIDS } from '../src/world/layout.ts'

const COLOURS: Record<string, number> = {
  'wall-packing': 0x6f7f80,
  'wall-cold': 0x9fb8c4,
  'wall-boiler': 0x7a5444,
  'wall-slipway': 0x56655f,
  roof: 0x2b3233,
  'roof-cold': 0xaebfc6,
  'floor-packing': 0x566062,
  'floor-cold': 0x8aa0aa,
  'floor-boiler': 0x4b4340,
  'floor-slipway': 0x4d5654,
  'floor-dock': 0x6a5843,
  'floor-slip': 0x3f4a47,
  stone: 0x3a4140,
  grating: 0x51585a,
  stairs: 0x5e6668,
  rail: 0xa98b2f,
  table: 0x9aa7ab,
  conveyor: 0x4e6a70,
  scales: 0x7d8a86,
  'fish-crates': 0x8a6b43,
  barrels: 0x3f6274,
  pallets: 0x7d6444,
  fish: 0x8d9ba3,
  rack: 0x59656b,
  'ice-blocks': 0xb9dcea,
  boiler: 0x5b2f22,
  'boiler-base': 0x6d4032,
  tank: 0x5d5148,
  'coal-bunker': 0x3a332f,
  workbench: 0x6f5538,
  'coal-sacks': 0x4a4238,
  boat: 0x7d3f34,
  winch: 0x4f5a5c,
  nets: 0x49573f,
  glass: 0x8fa6b8,
}
export function greybox(): THREE.Group {
  const position: number[] = [],
    color: number[] = [],
    c = new THREE.Color()
  const add = (points: number[], hex: number) => {
    c.set(hex)
    for (const p of points) position.push(p)
    for (let i = 0; i < points.length / 3; i++) color.push(c.r, c.g, c.b)
  }
  for (const s of SOLIDS) if (s.look !== 'none') add(triangles(s), COLOURS[s.look] ?? 0xff00ff)
  add(outsideTriangles(), 0x2b3230)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
  g.computeVertexNormals()
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vFace = normal;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt; varying vec3 vFace;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 n = abs(vFace); vec2 at = n.y > 0.5 ? vAt.xz : n.x > 0.5 ? vAt.zy : vAt.xy;
        vec2 e = abs(fract(at - 0.5) - 0.5) / max(fwidth(at), 1e-4); diffuseColor.rgb *= mix(0.72, 1.0, clamp(min(e.x, e.y), 0.0, 1.0));`,
      )
  }
  const mesh = new THREE.Mesh(g, m)
  mesh.name = 'greybox'
  mesh.castShadow = mesh.receiveShadow = true
  const group = new THREE.Group()
  group.add(mesh)
  return group
}
