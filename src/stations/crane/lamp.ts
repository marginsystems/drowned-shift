import * as THREE from 'three'
import { Kit, lathe, mix } from '../build.ts'
import type { Look } from '../materials.ts'
import type { Pull } from './pull.ts'

const WHITE = new THREE.Color(1, 1, 1),
  tone = new THREE.Color()

let soft: THREE.Texture | null = null

function halo(): THREE.Texture {
  if (soft) return soft
  if (typeof document === 'undefined') return (soft = new THREE.Texture())
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!,
    r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [at, al] of [
    [0, 1],
    [0.08, 0.6],
    [0.25, 0.2],
    [0.55, 0.05],
    [1, 0],
  ] as const)
    r.addColorStop(at, `rgba(255,255,255,${al})`)
  g.fillStyle = r
  g.fillRect(0, 0, 128, 128)
  soft = new THREE.CanvasTexture(c)
  return soft
}

export const beat = ({ view }: Pull, pays: THREE.Color): number =>
  mix(mix(0.13, 0.55 + 0.45 * Math.sin(view.time * 3.4), pays.g), 1, view.steady)

export class Lamp {
  private readonly halo: THREE.Sprite
  private readonly filament: (c: THREE.Color) => void

  constructor(look: Look, machine: THREE.Object3D) {
    const lamp = new Kit()
      .add(
        'glow',
        lathe(
          [
            [0, -0.09],
            [0.03, -0.085],
            [0.042, -0.05],
            [0.042, 0],
          ],
          14,
        ),
        { color: new THREE.Color(7, 2.6, 0.5) },
      )
      .mesh(look, 'crane-lamp')
    lamp.position.set(-0.44, -0.41, 0)
    machine.add(lamp)
    this.halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: halo(),
        color: 0xffa040,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: 0.5,
      }),
    )
    this.halo.scale.setScalar(1.1)
    this.halo.position.copy(lamp.position)
    this.halo.position.y -= 0.05
    machine.add(this.halo)
    this.filament = look.dimmer(lamp)
  }

  frame(p: Pull, pays: THREE.Color): void {
    const pulse = beat(p, pays)
    this.filament(tone.copy(pays).lerp(WHITE, p.view.steady))
    this.halo.material.opacity = (0.28 + pulse * 0.32) * mix(0.4, 1, p.view.lamp)
    this.halo.scale.setScalar(0.8 + pulse * 0.5)
  }
}
