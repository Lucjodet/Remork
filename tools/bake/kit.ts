// Small sums shared by the sculptures that wear a photograph.
import type { P } from './sculpt'

const { abs, atan2, cos, exp, hypot, max, min, sin, sqrt, PI } = Math
export const clamp = (v: number, a = 0, b = 1) => max(a, min(b, v))
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
export const sub = (a: P, b: P): P => add(a, b, -1)
export const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const unit = (a: P): P => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
export const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const mid = (a: P, b: P, t: number) => add(a, sub(b, a), t)
const hash = (x: number, y: number, z: number) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s) }
export function noise(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), e = (t: number) => t * t * (3 - 2 * t), u = e(x - i), v = e(y - j), w = e(z - k), l = lerp
  return l(l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w)
}
export const pleat = (x: number, y: number, z: number) => (1 - abs(2 * noise(x, y, z) - 1)) ** 2
/** The same numbers every time. */
let seed = 7
export const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

export const linear = (hex: number): P => [16, 8, 0].map((s) => { const c = ((hex >> s) & 255) / 255; return c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }) as P

/** The photograph with its light taken out, as linear colour. */
export function evened(photo: Uint8Array, size: number, o: { bare: (x: number, y: number) => boolean; lit: number; strength: number; radius: number; least: number; shine: number }) {
  const n = size * size, rgb = new Float32Array(n * 3), mask = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { const c = photo[i * 3 + k] / 255; rgb[i * 3 + k] = c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
    const x = i % size, y = (i / size) | 0
    mask[i] = +o.bare(x, y) // skin, and not hair, eyes, brows, nostrils, mouth, clothes or paper
  }
  const blur = (from: Float32Array, r: number) => {
    let a = from
    for (let pass = 0; pass < 3; pass++) for (const [step, line] of [[1, size], [size, 1]]) {
      const b = new Float32Array(n)
      for (let j = 0; j < size; j++) {
        let sum = 0
        const at = (i: number) => a[j * line + clamp(i, 0, size - 1) * step]
        for (let i = -r; i <= r; i++) sum += at(i)
        for (let i = 0; i < size; i++) { b[j * line + i * step] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r) }
      }
      a = b
    }
    return a
  }
  // Each colour on its own, because light bouncing in the shadows is redder.
  const soft = blur(mask, 5), weight = blur(mask, o.radius), tone: P = [0, 1, 2].map((k) => { const v: number[] = []; for (let i = 0; i < n; i += 7) if (mask[i] && i % size < o.lit) v.push(rgb[i * 3 + k]); return v.sort((a, b) => a - b)[v.length >> 1] }) as P
  for (let k = 0; k < 3; k++) {
    const part = new Float32Array(n)
    for (let i = 0; i < n; i++) part[i] = Math.log(max(rgb[i * 3 + k], 0.003)) * mask[i]
    const light = blur(part, o.radius)
    for (let i = 0; i < n; i++) if (weight[i] > 0.001) {
      const here = light[i] / weight[i], gain = clamp(exp((Math.log(tone[k]) - here) * o.strength * smooth(0.001, 0.06, weight[i])), 0.55, 4)
      let c = rgb[i * 3 + k] * gain
      const top = tone[k] * o.shine
      if (c > top) c = top + (c - top) * 0.25 // shine
      // Shadows in the folds stay, but soft: the game's own light adds to them.
      const least = tone[k] * o.least
      if (c < least) c = lerp(c, least + (c - least) * 0.3, soft[i])
      rgb[i * 3 + k] = c
    }
  }
  return { rgb, tone }
}

/** Loose hairs as lines: six points each, in tenths of a millimetre. */
export const lines = (points: P[]) => Buffer.from(Int16Array.from(points.flatMap((p) => p.map((v) => Math.round(v * 1e4)))).buffer).toString('base64')
