import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createDice } from '../../src/core/random.ts'
import { CLEAR, createSpatter } from '../../src/fx/spatter.ts'

const spatter = (seed: number, drawn: string[] = []) => {
  const dice = createDice(seed)
  return createSpatter(
    () => dice.random(),
    (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, fragmentShader }),
    (_m, to) => {
      drawn.push('dry ' + to!.texture.id)
    },
    (o, to) => {
      drawn.push(`${((o as THREE.Mesh).geometry as THREE.InstancedBufferGeometry).instanceCount} on ${to.texture.id}`)
    },
  )
}

describe('blood on the eye', () => {
  it('never gets to the middle, where one aims, from whatever side the blow comes', () => {
    for (const aspect of [16 / 9, 4 / 3])
      for (let i = 0; i < 24; i++) {
        const s = spatter(i + 1),
          way = (i * Math.PI) / 12
        s.frame(0, aspect)
        s.blow(Math.cos(way), Math.sin(way), 1)
        s.specks(7)
        expect(s.drops.filter(d => d.r > 0).length).toBeGreaterThan(20)
        for (let n = 0; n < 60 * 12; n++) {
          for (const d of s.drops)
            if (d.r > 0)
              expect(
                Math.abs(d.x) > CLEAR - 0.01 || Math.abs(d.y) > CLEAR - 0.01,
                `${way.toFixed(2)}: ${d.x.toFixed(3)} ${d.y.toFixed(3)}`,
              ).toBe(true)
          s.frame(1 / 60, aspect)
        }
      }
  })

  it('lands on the side the blow comes from, runs down, and is gone after a while', () => {
    const s = spatter(3)
    s.frame(0, 16 / 9)
    s.blow(-1, 0, 1)
    const there = s.drops.filter(d => d.r > 0),
      large = there.filter(d => d.r > 0.014).map(d => [d, d.y] as const)
    expect(there.filter(d => d.x < 0).length / there.length).toBeGreaterThan(0.95)
    expect(large.length).toBeGreaterThan(2)
    for (let n = 0; n < 60 * 4; n++) s.frame(1 / 60, 16 / 9)
    expect(large.filter(([d, y]) => d.r === 0 || d.y < y - 0.02).length).toBe(large.length)
    for (let n = 0; n < 60 * 40; n++) s.frame(1 / 60, 16 / 9)
    s.render()
    expect(s.drops.every(d => d.r === 0)).toBe(true)
    expect(s.uniforms.filmed.value).toBe(0)
  })

  it('is drawn once before anybody is hit, and that leaves alone what is on the glass', () => {
    const drawn: string[] = [],
      s = spatter(3, drawn)
    s.frame(0, 16 / 9)
    s.prepare()
    const [a, b] = [drawn[0].slice(4), drawn[2].slice(4)]
    expect(a).not.toBe(b)
    expect(drawn.splice(0)).toEqual(['dry ' + a, '1 on ' + a, 'dry ' + b, '1 on ' + b])
    s.render()
    expect(drawn).toEqual([])
    expect(s.uniforms.filmed.value).toBe(0)
    s.blow(-1, 0, 1)
    s.frame(1 / 60, 16 / 9)
    s.render()
    const film = s.uniforms.film.value
    expect(drawn.shift()).toBe('dry ' + film.id)
    expect(parseInt(drawn.shift()!)).toBeGreaterThan(20)
    s.prepare()
    expect(s.uniforms.film.value).toBe(film)
    expect(drawn.length).toBe(2)
    expect(drawn.splice(0)[0]).not.toBe('dry ' + film.id)
    s.frame(1 / 60, 16 / 9)
    s.render()
    expect(parseInt(drawn[1])).toBeGreaterThan(20)
  })

  it('restores drop instanceCount when prepare throws partway through', () => {
    let fail = true,
      seen = -1
    const dice = createDice(3),
      s = createSpatter(
        () => dice.random(),
        (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, fragmentShader }),
        () => {
          if (fail) {
            fail = false
            throw new Error('boom')
          }
        },
        o => {
          seen = ((o as THREE.Mesh).geometry as THREE.InstancedBufferGeometry).instanceCount
        },
      )
    s.frame(0, 16 / 9)
    s.blow(-1, 0, 1)
    s.frame(1 / 60, 16 / 9)
    expect(() => s.prepare()).toThrow('boom')
    s.render()
    expect(seen).toBeGreaterThan(20)
  })

  it('rebuilds both film targets after lost() even when blood was on the glass', () => {
    const drawn: string[] = [],
      s = spatter(3, drawn)
    s.frame(0, 16 / 9)
    s.blow(-1, 0, 1)
    s.frame(1 / 60, 16 / 9)
    s.render()
    drawn.length = 0
    s.lost()
    s.prepare()
    expect(drawn.length).toBe(4)
    expect(drawn[0]).not.toBe(drawn[2])
  })
})
