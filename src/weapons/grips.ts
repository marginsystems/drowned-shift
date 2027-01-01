import type { Fitting } from './arms.ts'
import type { Joints, P, Taken } from './fingers.ts'

type Hand = Omit<Joints, 'at'>
const whole = (h: Hand): Joints => ({ at: [0, 0, 0], ...h })

const ARM: P = [-0.5, -0.46, 0.73]

function around(top: P, w: number, d: number, lean = 0, way: P = ARM): Joints {
  const n = Math.hypot(1, lean),
    at = (t: number, x: number, f: number): P => [x, top[1] - (t - f * lean) / n, top[2] - (f + t * lean) / n]
  const fingers = [0, 0.0205, 0.0405, 0.0585].map((t, i) => {
    const k = [1, 1.05, 1, 0.86][i]
    return [
      at(t + 0.002, -w - 0.0165, -0.006),
      at(t, -w - 0.007, d + 0.0085),
      at(t, w * 0.5 * k, d + 0.0112),
      at(t + 0.001, w + 0.0095 * k, d - 0.006),
    ]
  })
  return whole({
    wrist: at(0.034, -w - 0.034, -0.074),
    way,
    chains: [
      ...fingers,
      [
        at(0.014, -w - 0.0215, -0.04),
        at(-0.006, -w - 0.0165, -0.022),
        at(-0.018, -w - 0.0125, 0.004),
        at(-0.02, -w - 0.0105, 0.026),
      ],
    ],
  })
}

function below(x: number, y: number, z: number, w: number, k = 1, way: P = ARM): Joints {
  const fingers = (
    [
      [-0.034, 1],
      [-0.0115, 1.06],
      [0.0105, 1],
      [0.031, 0.84],
    ] as const
  ).map(([a, h]): P[] => [
    [x + w * 0.3, y - 0.0145, z + a + 0.004],
    [x + w + 0.0098, y + 0.002, z + a],
    [x + w + 0.0092, y + 0.026 * h * k, z + a - 0.001],
    [x + w + 0.007, y + 0.046 * h * k, z + a - 0.001],
  ])
  return whole({
    wrist: [x - w - 0.022, y - 0.034, z + 0.064],
    way,
    chains: [
      ...fingers,
      [
        [x - w - 0.001, y - 0.015, z + 0.034],
        [x - w - 0.01, y + 0.003, z + 0.01],
        [x - w - 0.0105, y + 0.024 * k, z - 0.01],
        [x - w - 0.0095, y + 0.04 * k, z - 0.024],
      ],
    ],
  })
}

function fist(x: number, y: number, z: number, r: number, way: P = [-0.5, -0.34, 0.8]): Joints {
  const q = r + 0.0085,
    fingers = (
      [
        [-0.032, 1],
        [-0.0105, 1.03],
        [0.0105, 1],
        [0.03, 0.92],
      ] as const
    ).map(([a, k]): P[] => [
      [x - q - 0.012, y + q * 0.9, z + a + 0.004],
      [x + 0.001, y + q * 1.35 * k, z + a],
      [x + q * 1.25, y + 0.002, z + a],
      [x + q * 0.55, y - q * 1.05, z + a + 0.001],
    ])
  return whole({
    wrist: [x - q - 0.038, y - 0.004, z + 0.07],
    way,
    chains: [
      ...fingers,
      [
        [x - q - 0.012, y - 0.009, z + 0.024],
        [x - q - 0.004, y - q * 0.95, z - 0.002],
        [x - 0.004, y - q * 1.2, z - 0.026],
        [x + 0.006, y - q * 1.15, z - 0.046],
      ],
    ],
  })
}

function hook(x: number, y: number, z: number, r: number): Joints {
  const fingers = (
    [
      [0, 1, 0],
      [0.0195, 1.04, 0],
      [0.0385, 1, 0.006],
      [0.056, 0.85, 0.013],
    ] as const
  ).map(([a, k, in_]): P[] => [
    [x + a, y + r + 0.023, z + 0.03],
    [x + a, y + r + 0.017, z - r - 0.006 + in_],
    [x + a - 0.001, y - 0.004 * k, z - r - 0.0115 + in_ * 1.4],
    [x + a - 0.002, y - r - 0.013 * k, z + 0.001 + in_],
  ])
  return whole({
    wrist: [x + 0.046, y + r + 0.019, z + 0.112],
    way: [0.42, -0.44, 0.79],
    chains: [
      ...fingers,
      [
        [x + 0.006, y + 0.011, z + 0.076],
        [x - 0.004, y + 0.005, z + 0.053],
        [x - 0.002, y + 0.001, z + r + 0.029],
        [x + 0.003, y - 0.001, z + r + 0.0095],
      ],
    ],
  })
}

function jar(x: number, y: number, z: number, r: number, push = false): Joints {
  const a = around([x, z, -y], r, r),
    turn = (p: P): P => [p[0], -p[2], p[1]]
  const chains = push
    ? [
        ...a.chains.slice(0, 4),
        [
          [x - r - 0.02, z - 0.004, -y + 0.034],
          [x - r - 0.01, z + 0.022, -y + 0.024],
          [x - 0.015, z + 0.04, -y + 0.01],
          [x + 0.005, z + 0.0405, -y],
        ] as P[],
      ]
    : a.chains
  return { ...a, wrist: turn(a.wrist), way: turn(a.way), chains: chains.map(c => c.map(turn)) }
}

function lift(x: number, y: number, z: number): Joints {
  const fingers = [0, 0.0205, 0.0405, 0.0585].map((a, i): P[] => {
    const k = [1, 1.05, 1, 0.86][i]
    return [
      [x - 0.058, y - 0.014, z - 0.02 + a * 0.9],
      [x - 0.024, y - 0.013, z - 0.012 + a],
      [x - 0.002 * k, y - 0.0105, z - 0.006 + a],
      [x + 0.016 * k, y - 0.0095, z - 0.001 + a],
    ]
  })
  return whole({
    wrist: [x - 0.122, y - 0.03, z + 0.03],
    way: [-0.62, -0.5, 0.6],
    chains: [
      ...fingers,
      [
        [x - 0.08, y + 0.01, z - 0.014],
        [x - 0.052, y + 0.02, z - 0.016],
        [x - 0.026, y + 0.0185, z - 0.009],
        [x - 0.006, y + 0.0125, z - 0.002],
      ],
    ],
  })
}

function flat(x: number, y: number, z: number): Joints {
  const fingers = [0, 0.0215, 0.0425, 0.061].map((a, i): P[] => {
    const k = [1, 1.06, 1, 0.82][i]
    return [
      [x - 0.018 - a * 0.1, y + 0.0165, z + 0.03 - a],
      [x + 0.018 * k, y + 0.015, z + 0.026 - a * 0.98],
      [x + 0.043 * k, y + 0.011, z + 0.024 - a * 0.97],
      [x + 0.062 * k, y + 0.0095, z + 0.022 - a * 0.96],
    ]
  })
  return whole({
    wrist: [x - 0.088, y + 0.024, z + 0.004],
    way: [-0.74, -0.5, 0.45],
    chains: [
      ...fingers,
      [
        [x - 0.05, y + 0.014, z + 0.036],
        [x - 0.026, y + 0.013, z + 0.056],
        [x - 0.004, y + 0.011, z + 0.07],
        [x + 0.014, y + 0.0095, z + 0.078],
      ],
    ],
  })
}

function cap(y: number, z: number, w: number): Joints {
  const fingers = [0, 0.0205, 0.0405, 0.0585].map((a, i): P[] => {
    const k = [1, 1.05, 1, 0.86][i]
    return [
      [-0.03, y + 0.0085, z + 0.004 - a],
      [0.003 * k, y + 0.0115, z - a],
      [w + 0.006, y - 0.002, z - a],
      [w + 0.004, y - 0.022 * k, z - a],
    ]
  })
  return whole({
    wrist: [-0.1, y + 0.02, z - 0.024],
    way: [-0.74, -0.5, 0.45],
    chains: [
      ...fingers,
      [
        [-0.052, y + 0.009, z - 0.03],
        [-0.037, y + 0.001, z - 0.005],
        [-w - 0.011, y - 0.01, z + 0.018],
        [-w - 0.0065, y - 0.02, z + 0.033],
      ],
    ],
  })
}

function side(x: number, y: number, z: number): Joints {
  const h = flat(0, 0, 0),
    f = [0, 0.36, -0.933],
    t = [0, 0.933, 0.36],
    turn = (p: P): P => [x - p[1], y + p[0] * f[1] + p[2] * t[1], z + p[0] * f[2] + p[2] * t[2]]
  return { ...h, wrist: turn(h.wrist), way: [-0.55, -0.5, 0.67], chains: h.chains.map(c => c.map(turn)) }
}

function hang(y: number, z: number): Joints {
  const loose = (
    [
      [-0.0205, 0.004, 0],
      [-0.041, 0.014, 0.002],
      [-0.059, 0.028, 0.006],
    ] as const
  ).map(([a, b, c]): P[] => [
    [0.056, y + 0.002 + a, z + 0.034 + b],
    [0.049 + c, y - 0.004 + a, z - 0.006 + b],
    [0.033 + c, y - 0.007 + a, z - 0.022 + b],
    [0.027 + c, y - 0.007 + a, z - 0.002 + b],
  ])
  return whole({
    wrist: [0.06, y - 0.016, z + 0.128],
    way: [0.36, -0.5, 0.79],
    chains: [
      [
        [0.054, y + 0.004, z + 0.03],
        [0.036, y + 0.001, z - 0.008],
        [0.015, y, z - 0.004],
        [-0.006, y - 0.001, z + 0.002],
      ],
      ...loose,
      [
        [0.045, y + 0.02, z + 0.07],
        [0.036, y + 0.034, z + 0.044],
        [0.033, y + 0.04, z + 0.018],
        [0.032, y + 0.042, z - 0.002],
      ],
    ],
  })
}

function tray(x: number, y: number, z: number): Joints {
  const fingers = [0, 0.0215, 0.0425, 0.061].map((a, i): P[] => {
    const k = [1, 1.06, 1, 0.82][i]
    return [
      [x - 0.024, y - 0.01, z - 0.032 + a],
      [x + 0.01 * k, y - 0.011, z - 0.034 + a],
      [x + 0.034 * k, y - 0.01, z - 0.035 + a],
      [x + 0.053 * k, y - 0.0085, z - 0.036 + a],
    ]
  })
  return whole({
    wrist: [x - 0.092, y - 0.024, z + 0.01],
    way: [-0.6, -0.42, 0.68],
    chains: [
      ...fingers,
      [
        [x - 0.04, y + 0.008, z - 0.03],
        [x - 0.016, y + 0.024, z - 0.044],
        [x - 0.0115, y + 0.047, z - 0.052],
        [x - 0.01, y + 0.066, z - 0.057],
      ],
    ],
  })
}

export const PIVOT = { y: -0.018, z: -0.05 }

const ASIDE: P = [-0.85, -0.42, -0.5]

export const GRIPS: Record<string, { left?: Record<string, Taken>; right?: Record<string, Taken> }> = {
  sidearm: {
    left: {
      mag: { to: 'next', joints: around([0, -0.066, 0.017], 0.006, 0.012, -0.16) },
      foot: { to: 'next', joints: below(0, -0.1135, 0.04, 0.0125, 0.6) },
      slide: { to: 'bolt', joints: cap(0.0455, 0.002, 0.0131) },
    },
    right: { twirl: { to: '', joints: hang(PIVOT.y, PIVOT.z) } },
  },
  carbine: {
    left: {
      mag: { to: 'next', joints: around([0, -0.046, -0.113], 0.011, 0.0235, -0.15) },
      slap: { to: 'body', joints: side(-0.022, 0.006, -0.035) },
    },
    right: { bolt: { to: 'bolt', joints: hook(0.029, 0.033, -0.066, 0.0058) } },
  },
  smg: {
    left: {
      mag: { to: 'next', joints: around([0, -0.066, -0.1358], 0.0105, 0.0175) },
      foot: { to: 'next', joints: below(0, -0.192, -0.125, 0.02, 0.55) },
    },
    right: { bolt: { to: 'bolt', joints: hook(0.03, 0.031, -0.08, 0.0055) } },
  },
  lmg: {
    left: {
      lid: { to: 'lid', joints: lift(-0.01, 0.052, -0.208) },
      box: { to: 'mag', joints: tray(-0.095, -0.098, -0.115) },
      shut: { to: 'lid', joints: flat(-0.06, 0.065, -0.165), elbow: ASIDE },
    },
    right: { bolt: { to: 'bolt', joints: hook(0.048, 0.03, -0.08, 0.0068) } },
  },
  harpoon: {
    left: {
      spear: { to: 'round', joints: fist(0, 0.028, -0.45, 0.0064) },
      slap: { to: 'body', joints: side(-0.0626, 0.008, -0.08) },
    },
  },
  flare: {
    left: {
      shell: { to: 'next', joints: jar(0, 0.028, -0.066, 0.0145) },
      push: { to: 'next', joints: jar(0, 0.028, -0.085, 0.026, true) },
    },
  },
}

export const CARRY: Record<string, { left?: Joints; right?: Joints }> = {
  smg: {
    left: {
      at: [0, 0.0035, -0.27],
      wrist: [-0.0392, -0.0305, -0.206],
      way: [-0.52, -0.46, 0.72],
      chains: [
        [
          [0.0052, -0.011, -0.3],
          [0.027, 0.0045, -0.306],
          [0.0285, 0.019, -0.324],
          [0.024, 0.032, -0.341],
        ],
        [
          [0.0052, -0.011, -0.2775],
          [0.027, 0.005, -0.283],
          [0.0285, 0.021, -0.299],
          [0.0235, 0.0355, -0.314],
        ],
        [
          [0.0052, -0.011, -0.2555],
          [0.027, 0.005, -0.261],
          [0.0285, 0.021, -0.275],
          [0.023, 0.0365, -0.287],
        ],
        [
          [0.0052, -0.011, -0.235],
          [0.027, 0.005, -0.24],
          [0.0282, 0.019, -0.251],
          [0.023, 0.032, -0.261],
        ],
        [
          [-0.0182, -0.0115, -0.236],
          [-0.0272, 0.006, -0.26],
          [-0.0282, 0.0215, -0.286],
          [-0.025, 0.031, -0.307],
        ],
      ],
    },
  },
}

interface Take {
  pose: string
  at: P
  turn?: P
  hand?: readonly [fingers: P, palm: P]

  on?: string
  eye?: boolean

  solid?: readonly string[]
  fit?: false
  seat?: boolean

  trigger?: P

  around?: readonly number[]
  tuck?: Fitting['tuck']
}
const balance: Record<string, Take> = {
  gun: {
    pose: 'knife',
    at: [-0.205, -0.265, -0.4],
    hand: [
      [0.45, 0.35, -0.82],
      [0.75, -0.55, 0.2],
    ],
    eye: true,
    fit: false,
  },
  fore: {
    pose: 'knife',
    at: [-0.13, -0.16, -0.46],
    hand: [
      [0.5, 0.62, -0.6],
      [0.62, -0.2, -0.6],
    ],
    eye: true,
    fit: false,
  },
  aft: {
    pose: 'knife',
    at: [-0.31, -0.33, -0.24],
    hand: [
      [0.25, 0.2, -0.95],
      [0.9, -0.35, 0.15],
    ],
    eye: true,
    fit: false,
  },
}

export const HELDS: Record<string, { right: Record<string, Take>; left: Record<string, Take> }> = {
  cleaver: {
    right: { gun: { pose: 'knife', at: [0.001, 0.004, -0.028], turn: [185, -5, -6] } },
    left: balance,
  },
  machete: {
    right: { gun: { pose: 'knife', at: [0.0017, 0.0002, 0.0006], turn: [9.7, 4.4, 180] } },
    left: balance,
  },
  saw: {
    right: { gun: { pose: 'knife', at: [0.0044, 0.0047, -0.0068], turn: [207.6, 1.2, 1.3] } },
    left: { gun: { pose: 'lever', at: [-0.0931, 0.011, -0.2028], turn: [-26.4, -6.7, -17.1] } },
  },
  sidearm: {
    right: {
      gun: { pose: 'pistol', at: [0.0005, -0.0307, 0.0072], turn: [-8.1, 11, -7.8], trigger: [0, -0.019, -0.0422] },
    },
    left: {
      gun: { pose: 'support', at: [0.0066, -0.0283, -0.0037], turn: [-0.5, -14.5, -1.5], solid: ['body', 'hand'] },

      mag: {
        pose: 'foreend',
        at: [-0.0218, -0.0833, 0.026],
        turn: [-5.4, 22, 3],
        tuck: [0.49, -0.23, -0.23, -0.52],
        on: 'mag',
        solid: ['mag'],
        seat: false,
      },
      rack: {
        pose: 'bolt',
        at: [-0.014, 0.024, 0.009],
        turn: [-109, -73, -114],
        on: 'bolt',
        solid: ['bolt'],
        seat: false,
      },
      slide: {
        pose: 'lever',
        at: [0.0091, 0.0357, 0.0299],
        hand: [
          [1.279, 0.409, -0.382],
          [-0.561, -0.693, 0.452],
        ],
        on: 'bolt',
        solid: ['bolt'],
      },
    },
  },
  pump: {
    right: {
      gun: { pose: 'stock', at: [0.01, -0.0248, 0.0268], turn: [-9.7, 2.9, 0.5], trigger: [0, -0.024, -0.0373] },
    },
    left: {
      gun: { pose: 'foreend', at: [-0.012, -0.003, -0.375], on: 'pump' },

      shell: {
        pose: 'cartridge',
        at: [-0.00987, -0.12363, -0.0691],
        turn: [-44.43, -35.42, -176.29],
        on: 'cast',
        solid: ['shell'],
        seat: false,
      },
      pair: {
        pose: 'cartridge',
        at: [-0.01887, -0.11763, -0.0601],
        turn: [-44.43, -35.42, -176.29],
        on: 'cast',
        solid: ['shell', 'port'],
        seat: false,
      },
    },
  },
  smg: {
    right: {
      gun: { pose: 'pistol', at: [0.0037, -0.0218, 0.0095], turn: [11.8, 21.2, -14.7], trigger: [0, -0.025, -0.0457] },
      bolt: {
        pose: 'lever',
        at: [0.0512, 0.0408, -0.0955],
        hand: [
          [0.358, 0.918, -1.087],
          [-1.533, 1.205, -0.879],
        ],
        on: 'bolt',
        solid: ['bolt'],
      },
    },
    left: {
      gun: { pose: 'mag_hold', at: [0, -0.065, -0.136], turn: [0, -10, 0], on: 'mag', solid: ['mag', 'body'] },
      foot: { pose: 'mag_push', at: [0, -0.186, -0.135], on: 'mag', fit: false },
    },
  },
  lever: {
    right: {
      gun: {
        pose: 'stock',
        at: [0.0049, -0.0261, 0.0124],
        turn: [-21.9, 2.4, 7.5],
        on: 'lever',
        trigger: [0, -0.024, -0.0485],
        around: [1, 2],
      },
    },
    left: {
      gun: { pose: 'foreend', at: [-0.012, 0.0025, -0.3], turn: [0, 20, 0] },
      shell: {
        pose: 'shell_push',
        at: [-0.0467, -0.1257, -0.0923],
        turn: [7.9, 24.3, 13.1],
        on: 'shell',
        solid: ['shell'],
        seat: false,
      },
    },
  },

  harpoon: {
    right: {
      gun: { pose: 'rifle', at: [0.0035, -0.0363, 0.0132], turn: [2.2, -2.9, -6], trigger: [0, -0.019, -0.0484] },
    },
    left: {
      gun: { pose: 'foreend', at: [-0.012, 0.002, -0.25], turn: [12, 0, 0] },
      spear: {
        pose: 'foreend',
        at: [-0.012, 0.012, -0.47],
        turn: [0, 10, 0],
        on: 'round',
        solid: ['round'],
        around: [0, 1, 2, 3],
      },
    },
  },
  flare: {
    right: {
      gun: { pose: 'pistol', at: [0.0026, -0.0415, 0.0059], turn: [-10.2, -5.4, -7.3], trigger: [0, -0.019, -0.0425] },
    },
    left: {
      gun: { pose: 'support', at: [0.0053, -0.0364, 0.0043], turn: [-11.4, -16.7, 0.8], solid: ['body', 'hand'] },

      shell: {
        pose: 'cartridge',
        at: [-0.0075, 0.0295, -0.0761],
        turn: [31.6, 46.9, 23],
        on: 'shell',
        solid: ['shell'],
      },
      barrel: { pose: 'foreend', at: [-0.01, 0.02, -0.13], turn: [0, 0, -40], on: 'barrel', solid: ['barrel'] },
    },
  },
  carbine: {
    right: {
      gun: { pose: 'stock', at: [0.0058, -0.0238, 0.012], turn: [-18.6, 12.7, -7.4], trigger: [0, -0.022, -0.0476] },
      bolt: {
        pose: 'lever',
        at: [0.0494, 0.0461, -0.0778],
        hand: [
          [0.452, 0.987, -1.373],
          [-1.505, 1.338, 0.289],
        ],
        on: 'bolt',
        solid: ['bolt'],
      },
    },
    left: {
      gun: { pose: 'foreend', at: [-0.012, 0.002, -0.28], turn: [0, 10, 0] },
      mag: { pose: 'mag_hold', at: [-0.0009, -0.0779, -0.1143], turn: [1.3, -18.6, 0.5], on: 'mag', solid: ['mag'] },
      foot: { pose: 'mag_push', at: [0, -0.106, -0.115], on: 'mag', fit: false },
    },
  },
  lmg: {
    right: {
      gun: { pose: 'rifle', at: [0.0158, -0.0487, 0.0098], turn: [-0.4, 28.4, -23], trigger: [0, -0.019, -0.0484] },
      bolt: { pose: 'lever', at: [0.0533, 0.0535, -0.0781], turn: [38.1, -15, -49.1], on: 'bolt', solid: ['bolt'] },
    },
    left: {
      gun: { pose: 'foreend', at: [-0.012, -0.02, -0.335], turn: [0, -20, 15] },

      cover: {
        pose: 'break_open',
        at: [0, 0.066, -0.195],
        hand: [
          [0.7, -0.1, 0.7],
          [0, -1, 0.3],
        ],
        on: 'cover',
        solid: ['cover', 'body', 'mag'],
      },
      box: {
        pose: 'mag_push',
        at: [-0.1078, -0.1058, -0.1519],
        turn: [23.3, -12.8, 12.3],
        on: 'mag',
        solid: ['mag', 'body'],
      },
    },
  },
}
