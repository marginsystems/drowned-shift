/** Thirds of an octave from 25 Hz to 16 kHz, tenth of a second by tenth: e[band][t] is the mean square. Overlapping windows, so that nothing between two of them is lost. */
export class Bands {
  readonly hz: number[]
  readonly n: number
  readonly e: Float64Array[]
  constructor(x: ArrayLike<number>, rate: number, tenth = rate / 10, size = 8192) {
    this.hz = Array.from({ length: 29 }, (_, k) => 25 * 2 ** (k / 3))
    this.n = Math.floor(x.length / tenth)
    this.e = this.hz.map(() => new Float64Array(this.n))
    const win = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)),
      power = win.reduce((s, v) => s + v * v, 0),
      re = new Float64Array(size),
      im = new Float64Array(size),
      of = new Int8Array(size / 2).fill(-1)
    for (let i = 1; i < size / 2; i++) {
      const k = Math.round(3 * Math.log2((i * rate) / size / 25))
      if (k >= 0 && k < this.hz.length) of[i] = k
    }
    for (let t = 0; t < this.n; t++)
      for (const half of [0, 1]) {
        const from = Math.round((t + half * 0.5) * tenth + tenth / 4 - size / 2)
        for (let i = 0; i < size; i++) {
          re[i] = (x[from + i] ?? 0) * win[i]
          im[i] = 0
        }
        fft(re, im)
        for (let i = 1; i < size / 2; i++)
          if (of[i] >= 0) this.e[of[i]][t] += (re[i] * re[i] + im[i] * im[i]) / (power * size)
      }
  }
  sum(a: number, b: number) {
    let s = 0
    for (let k = a; k < b; k++) for (const v of this.e[k]) s += v
    return s
  }
  at(t: number) {
    let s = 0
    for (const b of this.e) s += b[t]
    return s
  }
  range(lo: number, hi: number) {
    let s = 0
    this.hz.forEach((hz, k) => {
      if (hz >= lo && hz < hi) s += this.sum(k, k + 1)
    })
    return s
  }
}
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len,
      wr = Math.cos(a),
      wi = Math.sin(a),
      h = len >> 1
    for (let i = 0; i < n; i += len) {
      let c = 1,
        s = 0
      for (let k = i; k < i + h; k++) {
        const xr = re[k + h] * c - im[k + h] * s,
          xi = re[k + h] * s + im[k + h] * c
        re[k + h] = re[k] - xr
        im[k + h] = im[k] - xi
        re[k] += xr
        im[k] += xi
        const t = c * wr - s * wi
        s = c * wi + s * wr
        c = t
      }
    }
  }
}
