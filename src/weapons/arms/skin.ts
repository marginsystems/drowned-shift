import * as THREE from 'three'
import { FINGERS } from './joints.ts'

export const THICK = 0.01
const TIP = 0.0065

const v = new THREE.Vector3(),
  w = new THREE.Vector3()

export interface Skin {
  balls: readonly (readonly number[])[]
  length: readonly number[]
  palm: readonly number[]
  pad: { at: THREE.Vector3; r: number }
  thumbPad: THREE.Vector3
}

const middle = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1]

export function readSkin(mesh: THREE.SkinnedMesh, at: readonly THREE.Vector3[], end: string): Skin {
  const balls: number[][] = [],
    length: number[] = []
  for (let f = 0; f < 5; f++)
    for (let i = 1; i <= 3; i++) {
      const skin = skinOf(mesh, f, i, end),
        long = i < 3 ? at[1 + f * 3 + i].y : skin.reduce((m, s) => Math.max(m, s.y), 0)
      balls.push(ballsIn(skin, f, i, long))
      length.push(long)
    }
  const b = balls[2],
    k = Math.floor((b.length / 4) * 0.6) * 4
  return {
    balls,
    length,
    palm: palmOf(mesh, end),
    pad: { at: new THREE.Vector3(b[k], b[k + 1], b[k + 2]), r: b[k + 3] },
    thumbPad: new THREE.Vector3().fromArray(balls[14], balls[14].length - 4),
  }
}

function skinOf(mesh: THREE.SkinnedMesh, f: number, i: number, end: string): THREE.Vector3[] {
  const place = mesh.geometry.getAttribute('position'),
    index = mesh.geometry.getAttribute('skinIndex'),
    weight = mesh.geometry.getAttribute('skinWeight'),
    names = mesh.skeleton.bones.map(b => b.name),
    name = FINGERS[f] + i,
    own = [name, name + '_half', ...(i < 3 ? [FINGERS[f] + (i + 1) + '_half'] : [])].map(n => names.indexOf(n + end)),
    back = mesh.skeleton.boneInverses[names.indexOf(name + end)],
    skin: THREE.Vector3[] = []
  for (let k = 0; k < place.count; k++) {
    let s = 0
    for (let c = 0; c < 4; c++) if (own.includes(index.getComponent(k, c))) s += weight.getComponent(k, c)
    if (s > 0.6)
      skin.push(new THREE.Vector3().fromBufferAttribute(place, k).applyMatrix4(mesh.bindMatrix).applyMatrix4(back))
  }
  if (!skin.length) throw new Error(`no skin on ${name + end}`)
  return skin
}

function ballsIn(skin: readonly THREE.Vector3[], f: number, i: number, long: number): number[] {
  const from = i === 1 ? long * 0.55 : 0,
    to = i < 3 ? long : long - TIP,
    n = Math.max(2, Math.round((to - from) / 0.0045)),
    row: number[] = []
  for (let k = 0; k <= n; k++) {
    const y = from + ((to - from) * k) / n,
      cut = skin.filter(s => Math.abs(s.y - y) < 0.003)
    if (cut.length < 6) continue
    const xs = cut.map(s => s.x),
      zs = cut.map(s => s.z),
      x = (Math.min(...xs) + Math.max(...xs)) / 2,
      z = (Math.min(...zs) + Math.max(...zs)) / 2

    row.push(
      x,
      y,
      z,
      middle(
        i === 3 && k === n
          ? skin.filter(s => s.y > y && s.z < z).map(s => Math.hypot(s.x - x, s.y - y, s.z - z))
          : cut.filter(s => s.z < z).map(s => Math.hypot(s.x - x, s.z - z)),
      ) - (f === 4 && i === 3 ? 0.0005 : 0),
    )
  }
  return row
}

function palmOf(mesh: THREE.SkinnedMesh, end: string): number[] {
  const place = mesh.geometry.getAttribute('position'),
    normal = mesh.geometry.getAttribute('normal'),
    index = mesh.geometry.getAttribute('skinIndex'),
    weight = mesh.geometry.getAttribute('skinWeight'),
    names = mesh.skeleton.bones.map(b => b.name),
    HAND = ['hand', 'cup'].map(n => names.indexOf(n + end)),
    palm: number[] = []
  for (let k = 0, n = 0; k < place.count; k++) {
    let on = 0,
      cup = 0
    for (let c = 0; c < 4; c++) {
      const b = index.getComponent(k, c),
        s = weight.getComponent(k, c)
      if (HAND.includes(b)) on += s
      if (b === HAND[1]) cup += s
    }
    if (on < 0.8 || normal.getZ(k) > -0.6 || n++ % 6) continue
    v.fromBufferAttribute(normal, k).normalize()
    w.fromBufferAttribute(place, k).addScaledVector(v, -THICK)
    if (w.y > 0.025 && w.y < 0.09) palm.push(w.x, w.y, w.z, cup)
  }
  return palm
}
