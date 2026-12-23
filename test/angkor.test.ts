import { describe, expect, it, vi } from 'vitest'
vi.hoisted(() => Object.assign(globalThis, { remorkTrack: 'angkor' }))
import { autopilot } from '../src/autopilot'
import { stage } from '../src/band'
import { city } from '../src/courses'
import { hi, lo } from '../src/line'
import { abs, hypot, max } from '../src/math'
import { wet } from '../src/moat'
import { lapsToRun, Race } from '../src/race'
import type { Level } from '../src/rivals'
import { count, course, length, locate, obstacles, samples } from '../src/track'
import { defaults } from '../src/tuning'

const dt = 1 / 120
const zone = (name: string) => samples.filter((p) => p.name === name)

describe('Angkor Thom', () => {
  it('is the chosen track, a little over a kilometre round', () => {
    expect(course.name).toBe('Angkor Thom')
    expect(length).toBeGreaterThan(1000)
    expect(length).toBeLessThan(1100)
  })
  it('never bends tighter than its own inside wall, nor runs into itself', () => {
    for (const p of samples) expect(1 / max(abs(p.bend), 1e-6)).toBeGreaterThan(p.half + p.verge + 1.5)
    for (let i = 0; i < count; i += 4)
      for (let j = i + 80; j < count - 80 + i && j < count; j += 4) {
        const a = samples[i], b = samples[j]
        expect(hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(a.half + b.half + a.verge + b.verge)
      }
  })
  it('crosses the wall only inside the two gates, clear of the stone on both sides', () => {
    let south = 0, east = 0
    for (const p of samples) {
      const room = p.half + p.verge
      if (abs(p.z) < 7.2 && p.x < city.east) {
        south++
        expect(abs(p.x) + room).toBeLessThan(2.74)
      }
      if (abs(p.x - city.east) < 7.2 && p.z < 0) {
        east++
        expect(abs(p.z - city.gate) + room).toBeLessThan(2.74)
      }
    }
    expect(south).toBeGreaterThan(20)
    expect(east).toBeGreaterThan(20)
  })
  it('keeps every wheel out of the moat', () => {
    for (const p of samples) for (const s of [-1, 0, 1]) {
      const off = s * (p.half + p.verge)
      expect(wet(p.x + p.tz * off, p.z - p.tx * off), `at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`).toBe(false)
    }
  })
  it('holds two remorks side by side on the causeway and in the gates', () => {
    // A trailer is about 1.5 m wide.
    for (const name of ['Causeway', 'South Gate', 'East Gate', 'East causeway']) for (const p of zone(name)) expect(2 * (p.half + p.verge)).toBeGreaterThan(5.2)
  })
  it('leaves a gap beside every obstacle, and none near a gate', () => {
    for (const c of obstacles) {
      const spot = locate(c.x, c.z), p = samples[spot.i]
      expect(p.half + p.verge + abs(spot.off) - c.r).toBeGreaterThan(5)
      expect(hi[spot.i] - lo[spot.i]).toBeGreaterThan(2)
      expect(hypot(c.x, c.z)).toBeGreaterThan(20)
      expect(hypot(c.x - city.east, c.z - city.gate)).toBeGreaterThan(18)
    }
  })
  it('has the band on dry ground behind the rail', () => {
    const spot = locate(stage.x, stage.z)
    expect(abs(spot.off) - 1.3).toBeGreaterThan(samples[spot.i].half + samples[spot.i].verge + 0.5)
    expect(wet(stage.x, stage.z, 3)).toBe(false)
    for (const o of obstacles) expect(hypot(o.x - stage.x, o.z - stage.z)).toBeGreaterThan(stage.radius + o.r)
  })
})

describe('a whole race through the gates', () => {
  it.each([['gentle', 1, 1], ['fair', 1, 3], ['fierce', 2, 6]] as [Level, number, number][])('finishes for all six on %s, without jams', (level, best, worst) => {
    const race = new Race({ ...defaults }, false, level)
    let far = 0, held = 0, longest = 0
    for (let i = 0; i < 300 / dt && race.racers.some((r) => r.finish === null); i++) {
      race.tick(autopilot(race.me.state, race.me.tuning), dt)
      for (const r of race.racers) {
        const p = samples[r.state.spot.i]
        far = max(far, abs(r.state.spot.off) - p.half - p.verge)
      }
      const touching = race.racers.some((a, i) => race.racers.slice(i + 1).some((b) => hypot(a.state.x - b.state.x, a.state.z - b.state.z) < 0.6))
      held = touching ? held + dt : 0
      longest = max(longest, held)
    }
    const order = race.order()
    expect(order.every((r) => r.finish !== null && r.laps.times.length >= lapsToRun)).toBe(true)
    expect(order[5].finish! - order[0].finish!).toBeLessThan(30) // fruit scatters the field
    expect(race.place()).toBeGreaterThanOrEqual(best)
    expect(race.place()).toBeLessThanOrEqual(worst)
    expect(far).toBeLessThan(0.1)
    expect(longest).toBeLessThan(1.5)
  }, 20000)
})
