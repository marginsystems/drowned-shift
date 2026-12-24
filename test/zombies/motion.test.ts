import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { arc, rotate } from '../../src/zombies/motion.ts'
import { joint, leg, readRig } from '../../tools/zombies/motion.mjs'

let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1

describe('turns', () => {
  it('bring one direction onto another, straight back as well', () => {
    const q = new Float32Array(4), o = new Float32Array(3), axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]].map(v => new THREE.Vector3(...v as [number, number, number]))
    const bring = (a: THREE.Vector3, b: THREE.Vector3) => { arc(a.x, a.y, a.z, b.x, b.y, b.z, q, 0); rotate(q, 0, a.x, a.y, a.z, o, 0); return Math.hypot(o[0] - b.x, o[1] - b.y, o[2] - b.z) }
    for (const a of axes) for (const b of axes) expect(bring(a, b)).toBeLessThan(1e-5)
    for (let i = 0; i < 500; i++) { const a = new THREE.Vector3(r(), r(), r()).normalize(); expect(bring(a, a.clone().negate())).toBeLessThan(1e-5); expect(bring(a, new THREE.Vector3(r(), r(), r()).normalize())).toBeLessThan(1e-3) }
  })
  it('of thigh and calf put the ankle where it should be', () => {
    const rig = readRig('public/zombies/rig.json'), T = rig.index.thigh_l, C = rig.index.calf_l, F = rig.index.foot_l, X = new THREE.Vector3(1, 0, 0); let worst = 0
    for (let i = 0; i < 2000; i++) {
      const w = rig.bones.map(() => new THREE.Quaternion()); w[T].setFromEuler(new THREE.Euler(r() * 1.2, r() * 0.5, r() * 0.5)); w[C].copy(w[T]).multiply(new THREE.Quaternion().setFromAxisAngle(X, 0.05 + (r() + 1) * 0.9)); w[F].copy(w[C])
      const f = { p: new THREE.Vector3(r(), 1 + r() * 0.1, r()), w }, h = joint(rig, f, T), l1 = joint(rig, f, C).distanceTo(h), l2 = joint(rig, f, F).distanceTo(joint(rig, f, C)), near = Math.abs(l1 - l2) + 0.05
      const goal = h.clone().add(new THREE.Vector3(r() * 0.4, -1, r() * 0.8).normalize().multiplyScalar(near + (r() + 1) / 2 * ((l1 + l2) * 0.999 - near))); leg(rig, f, 'l', goal); worst = Math.max(worst, joint(rig, f, F).distanceTo(goal))
    }
    expect(worst).toBeLessThan(1e-9)
  })
})
