export const { PI, acos, sin, cos, abs, sign, hypot, atan2, min, max, sqrt } = Math
export const TAU = 2 * PI
export const clamp = (v: number, a: number, b: number) => max(a, min(b, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** Wrap an angle to (-PI, PI]. */
export const wrap = (a: number) => a - TAU * Math.ceil((a - PI) / TAU)
export const lerpAngle = (a: number, b: number, t: number) => a + wrap(b - a) * t
/** Frame-rate independent smoothing factor. */
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)
export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
