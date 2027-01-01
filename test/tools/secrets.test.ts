import { describe, expect, it } from 'vitest'
import { privateFiles, secretsIn } from '../../tools/secrets.ts'

const long = (n: number) => 'a1B2'.repeat(n).slice(0, n)

describe('secrets', () => {
  it.each([
    ['a private key', `-----BEGIN RSA ${'PRIVATE'} KEY-----`],
    ['a GitHub token', `token = "ghp_${long(36)}"`],
    ['an AWS key', `AKIA${'A1B2C3D4E5F6G7H8'}`],
    ['an API key', `sk-${long(40)}`],
    ['a Google key', `AIza${long(35)}`],
    ['a Slack token', `xoxb-${long(12)}`],
    ['a payment key', `sk_live_${long(24)}`],
  ])('finds %s and says where', (what, line) => {
    expect(secretsIn('src/a.ts', `const a = 1\n${line}\n`)).toContainEqual({ file: 'src/a.ts', line: 2, what })
  })

  it('leaves ordinary code alone', () => {
    expect(secretsIn('src/a.ts', "const task = 'sk-short', key = 'KeyW'\n")).toEqual([])
  })

  it('refuses recordings and settings of one computer, and lets the rest of public/ through', () => {
    const files = [
      'public/local/zombies/clips.bin',
      'raw/Walk.FBX',
      '.env',
      '.env.local',
      'public/zombies/body.glb',
      'src/env.ts',
    ]
    expect(privateFiles(files).map(f => f.file)).toEqual(files.slice(0, 4))
  })
})
