// What a cannery worker takes off the board in the morning. Each tool hangs from a nail at its origin and is about a foot long.
import { box, jitter, Kit, lathe, noise, pipe, plate, rod, type V3 } from './build.ts'

const HANDLE = 0x8a6a48,
  STEEL = 0.75
export const TOOLS: Record<string, () => Kit> = {
  /** Slits a herring in one stroke. */
  knife: () =>
    new Kit()
      .add('wood', box(0.024, 0.105, 0.017, 0.006, 3), { at: [0, -0.05, 0.012], color: HANDLE })
      .add(
        'bright',
        plate(
          [
            [-0.011, -0.1],
            [-0.0105, -0.225],
            [-0.004, -0.262],
            [0.006, -0.236],
            [0.013, -0.19],
            [0.0115, -0.1],
          ],
          0.0022,
          0.0004,
        ),
        { at: [0, 0, 0.012], shade: STEEL },
      )
      .bolt(0, -0.03, 0.0205, 0.003)
      .bolt(0, -0.075, 0.0205, 0.003),
  /** Pulls boxes and big fish. */
  gaff: () =>
    new Kit()
      .add('wood', rod(0.0125, 0.17, 10), { at: [0, -0.075, 0.014], color: HANDLE })
      .add('steel', rod(0.0145, 0.026, 10), { at: [0, -0.155, 0.014], shade: 0.9 })
      .add(
        'steel',
        pipe(
          [
            [0, -0.15, 0.014],
            [0, -0.215, 0.014],
            [0.004, -0.262, 0.014],
            [0.03, -0.29, 0.014],
            [0.057, -0.272, 0.014],
            [0.062, -0.236, 0.014],
          ],
          0.0048,
          7,
          26,
        ),
        { shade: 1.1 },
      )
      .add(
        'steel',
        lathe(
          [
            [0, 0.022],
            [0.0048, 0],
            [0, 0],
          ],
          7,
        ),
        { at: [0.0625, -0.237, 0.014], rot: [0, 0, 0.05] },
      ),
  spanner: () => {
    const jaw: [number, number][] = [
      [-0.0115, -0.004],
      [-0.0105, -0.026],
      [0.0105, -0.026],
      [0.0115, -0.004],
    ]
    for (let i = 0; i <= 14; i++) {
      const a = 1.08 - (i / 14) * (Math.PI * 2 - 1)
      jaw.push([Math.cos(a) * 0.027, -0.026 + Math.sin(a) * 0.027])
    }
    return new Kit()
      .add('bright', plate(jaw.reverse(), 0.009, 0.0008), {
        at: [0, -0.205, 0.008],
        rot: [0, 0, Math.PI + 0.26],
        shade: STEEL,
      })
      .add('bright', box(0.016, 0.165, 0.006, 0.002), { at: [0, -0.1, 0.008], shade: STEEL * 0.9 })
      .add(
        'bright',
        lathe(
          [
            [0.0095, -0.005],
            [0.018, -0.005],
            [0.018, 0.005],
            [0.0095, 0.005],
            [0.0095, -0.005],
          ],
          18,
        ),
        { at: [0, -0.008, 0.008], rot: [Math.PI / 2, 0, 0], shade: STEEL },
      )
  },
  /** Opens the strands of a rope. */
  spike: () =>
    new Kit()
      .add(
        'bright',
        lathe(
          [
            [0, -0.25],
            [0.0035, -0.235],
            [0.0095, -0.12],
            [0.0125, -0.045],
            [0.0125, -0.02],
            [0.009, -0.012],
            [0, -0.011],
          ],
          14,
        ),
        { at: [0, 0, 0.014], shade: STEEL },
      )
      .add(
        'steel',
        pipe(
          [
            [0, -0.018, 0.014],
            [0.012, -0.005, 0.014],
            [0, 0.009, 0.014],
            [-0.012, -0.005, 0.014],
          ],
          0.0022,
          6,
          18,
          true,
        ),
      ),
  mallet: () =>
    new Kit()
      .add('wood', rod(0.0115, 0.24, 10), { at: [0, -0.115, 0.032], color: HANDLE })
      .add(
        'wood',
        lathe(
          [
            [0, -0.055],
            [0.027, -0.055],
            [0.031, -0.049],
            [0.033, 0],
            [0.031, 0.049],
            [0.027, 0.055],
            [0, 0.055],
          ],
          18,
        ),
        { at: [0, -0.225, 0.034], rot: [0, 0, Math.PI / 2], color: 0xa88a62 },
      )
      .add(
        'steel',
        lathe(
          [
            [0.0325, -0.004],
            [0.034, -0.004],
            [0.034, 0.004],
            [0.0325, 0.004],
          ],
          18,
        ),
        { at: [0.03, -0.225, 0.034], rot: [0, 0, Math.PI / 2] },
      )
      .add(
        'steel',
        lathe(
          [
            [0.0325, -0.004],
            [0.034, -0.004],
            [0.034, 0.004],
            [0.0325, 0.004],
          ],
          18,
        ),
        { at: [-0.03, -0.225, 0.034], rot: [0, 0, Math.PI / 2] },
      ),
  /** For the big fish. */
  saw: () =>
    new Kit()
      .add(
        'steel',
        pipe(
          [
            [-0.026, -0.082, 0.012],
            [-0.028, -0.055, 0.012],
            [0.02, -0.05, 0.012],
            [0.036, -0.075, 0.012],
            [0.036, -0.27, 0.012],
            [0.022, -0.292, 0.012],
            [-0.022, -0.288, 0.012],
          ],
          0.0042,
          6,
          50,
        ),
        { shade: 0.9 },
      )
      .add('bright', box(0.011, 0.212, 0.0012, 0.0003), { at: [-0.025, -0.184, 0.012], shade: STEEL })
      .add('wood', box(0.026, 0.085, 0.02, 0.008, 5), { at: [0.004, -0.012, 0.012], color: HANDLE, rot: [0, 0, 0.12] }),
  rope: () => {
    const k = new Kit()
    for (let i = 0; i < 6; i++) {
      const at: V3[] = [],
        n = 14,
        wide = 0.052 + jitter(i * 3) * 0.006,
        high = 0.098 + jitter(i * 5) * 0.01
      for (let j = 0; j < n; j++) {
        const a = (j / n) * Math.PI * 2
        at.push([
          Math.sin(a) * wide * (1 - 0.25 * Math.cos(a)) + jitter(i * 17 + j) * 0.0035,
          -high - 0.004 + Math.cos(a) * high,
          0.01 + (i % 3) * 0.0095 + jitter(i * 11 + j) * 0.003,
        ])
      }
      k.add('plain', pipe(at, 0.0056, 3, 13, true), { color: 0xa98f5e, shade: 0.75 + (i % 2) * 0.25, rough: 0.95 })
    }
    for (let i = 0; i < 4; i++)
      k.add(
        'plain',
        lathe(
          [
            [0.02, -0.0055],
            [0.0255, 0],
            [0.02, 0.0055],
          ],
          12,
        ),
        {
          at: [0, -0.05 - i * 0.0105, 0.02],
          color: 0xa98f5e,
          shade: 0.8 + (i % 2) * 0.2,
          rough: 0.95,
          scale: [1.35, 1, 0.8],
        },
      )
    return k
  },
}
/** The names of all tools in the order of one board. Every board has a k of its own. */
export const order = (k: number) =>
  Object.keys(TOOLS)
    .map((name, i) => ({ name, at: noise(k * 3.7 + i * 17.3) }))
    .sort((a, b) => a.at - b.at)
    .map(t => t.name)
