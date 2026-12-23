import { describe, expect, it } from 'vitest'
import { abs, hypot, max } from '../src/math'
import { count, length, locate, obstacles, point, samples } from '../src/track'

describe('Bayon Ring', () => {
  it('is close to the planned length', () => {
    expect(length).toBeGreaterThan(700)
    expect(length).toBeLessThan(900)
  })
  it('never bends tighter than its own inside wall', () => {
    for (const p of samples) expect(1 / max(abs(p.bend), 1e-6)).toBeGreaterThan(p.half + p.verge + 1.5)
  })
  it('does not run into itself', () => {
    for (let i = 0; i < count; i += 4)
      for (let j = i + 80; j < count - 80 + i && j < count; j += 4)
        expect(hypot(samples[i].x - samples[j].x, samples[i].z - samples[j].z)).toBeGreaterThan(
          samples[i].half + samples[j].half + samples[i].verge + samples[j].verge,
        )
  })
  it('stays clear of the galleries, causeway and basins', () => {
    const solid = [
      [-66, -65, 75, 65],
      [73, -14, 152, 14],
      [89, -47, 132, -27],
      [88, 26, 131, 48],
    ]
    for (const p of samples)
      for (const [a, b, c, d] of solid) {
        const gap = hypot(max(a - p.x, 0, p.x - c), max(b - p.z, 0, p.z - d))
        expect(gap, `at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`).toBeGreaterThan(p.half + p.verge)
      }
  })
  it('locates points on both sides', () => {
    for (const off of [-4, 0, 4]) {
      const p = point(200, off)
      const spot = locate(p.x, p.z)
      expect(spot.s).toBeCloseTo(200, 0)
      expect(spot.off).toBeCloseTo(off, 1)
    }
  })
  it('leaves a gap for the carriage beside every obstacle', () => {
    for (const c of obstacles) {
      const spot = locate(c.x, c.z)
      expect(samples[spot.i].half + samples[spot.i].verge + abs(spot.off) - c.r).toBeGreaterThan(5)
    }
  })
})
