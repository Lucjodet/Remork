import { describe, expect, it } from 'vitest'
import { cast } from '../src/drivers'
import { drivers } from '../src/rivals'

describe('drivers to choose from', () => {
  it('has five, with names nobody else on the track has', () => {
    const names = [...cast, ...drivers].map((d) => d.name)
    expect(cast).toHaveLength(5)
    expect(new Set(names).size).toBe(names.length)
  })
  it('gives each a colour that no rival has, for the map and the positions', () => {
    const rgb = (c: number) => [c >> 16, (c >> 8) & 255, c & 255]
    for (const d of cast) for (const o of [...cast, ...drivers]) {
      if (o === d) continue
      const a = rgb(d.color), b = rgb(o.color)
      expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), `${d.name} and ${o.name}`).toBeGreaterThan(45)
    }
  })
})
