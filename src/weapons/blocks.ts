// A stand-in made of simple solids, until a modelled gun with the same parts lands in public/weapons/.
import * as THREE from 'three'
import { pose, type Model } from './rig.ts'

const steel = new THREE.MeshStandardMaterial({ color: 0x3c4246, metalness: 0.85, roughness: 0.42 })
const wood = new THREE.MeshStandardMaterial({ color: 0x4a2c1b, metalness: 0, roughness: 0.62 })
const brass = new THREE.MeshStandardMaterial({ color: 0x9a7434, metalness: 0.9, roughness: 0.35 })
const skin = new THREE.MeshStandardMaterial({ color: 0x7c5a48, metalness: 0, roughness: 0.75 })
const cloth = new THREE.MeshStandardMaterial({ color: 0x3a4431, metalness: 0, roughness: 0.95 })

function box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; return o
}
function tube(r: number, long: number, m: THREE.Material, x: number, y: number, z: number, r2 = r) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r2, long, 18), m); o.rotation.x = Math.PI / 2; o.position.set(x, y, z); return o
}
function point(x: number, y: number, z: number) { const o = new THREE.Object3D(); o.position.set(x, y, z); return o }

export function sidearm(): Model {
  const root = new THREE.Group(), slide = new THREE.Group(), mag = new THREE.Group(), hand = new THREE.Group()
  root.add(box(0.026, 0.024, 0.165, steel, 0, 0.004, -0.055), box(0.029, 0.098, 0.044, wood, 0, -0.05, 0.012, 0.24), box(0.008, 0.026, 0.004, steel, 0, -0.022, -0.036), box(0.01, 0.004, 0.044, steel, 0, -0.036, -0.043))
  slide.add(box(0.025, 0.028, 0.185, steel, 0, 0.031, -0.055), tube(0.0065, 0.03, steel, 0, 0.031, -0.15), box(0.004, 0.009, 0.007, brass, 0, 0.049, -0.14), box(0.0055, 0.008, 0.007, steel, -0.0065, 0.049, 0.03), box(0.0055, 0.008, 0.007, steel, 0.0065, 0.049, 0.03))
  mag.add(box(0.019, 0.1, 0.032, steel, 0, -0.055, 0.014, 0.24), box(0.026, 0.008, 0.046, brass, 0, -0.104, 0.027, 0.24))
  hand.add(box(0.046, 0.07, 0.05, skin, 0.004, -0.052, 0.034, 0.24), box(0.05, 0.016, 0.06, skin, 0, -0.03, -0.004, 0.1), box(0.05, 0.016, 0.056, skin, 0, -0.05, 0.002, 0.1), box(0.05, 0.016, 0.052, skin, 0, -0.069, 0.007, 0.1), box(0.07, 0.07, 0.22, cloth, 0.02, -0.1, 0.17, -0.34))
  const muzzle = point(0, 0.031, -0.168), left = new THREE.Group()
  left.add(box(0.04, 0.05, 0.07, skin, -0.026, -0.066, 0.004, 0.2), box(0.068, 0.068, 0.24, cloth, -0.075, -0.13, 0.13, -0.42)); left.children[1].rotation.y = -0.5
  hand.name = 'hand'; left.name = 'left'
  root.add(slide, mag, hand, left, muzzle)
  return {
    root, muzzle, sight: new THREE.Vector3(0, 0.0515, 0.03), parts: { slide, mag, hand, left },
    hold: { hip: pose(0.105, -0.115, -0.33, 0.01, 0.035, -0.03), run: pose(0.07, -0.17, -0.27, -0.55, 0.42, 0.12), eye: 0.31, kick: { back: 0.024, up: 0.085, roll: 0.03, hz: 6.5, damp: 0.52 }, length: 0.36 },
  }
}
