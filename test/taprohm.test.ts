import { describe, expect, it, vi } from 'vitest'
vi.hoisted(() => Object.assign(globalThis, { remorkTrack: 'taprohm' }))
import { autopilot } from '../src/autopilot'
import { stage } from '../src/band'
import { ruin } from '../src/courses'
import { hi, lo } from '../src/line'
import { abs, cos, hypot, max, sin } from '../src/math'
import { lapsToRun, Race } from '../src/race'
import type { Level } from '../src/rivals'
import { stony } from '../src/ruins'
import { count, course, length, locate, obstacles, samples } from '../src/track'
import { defaults } from '../src/tuning'

const dt = 1 / 120

describe('Ta Prohm', () => {
  it('is the chosen track, the shortest and the slipperiest', () => {
    expect(course.name).toBe('Ta Prohm')
    expect(length).toBeGreaterThan(700)
    expect(length).toBeLessThan(747)
    // Most of it is dirt or mud.
    expect(samples.filter((p) => p.surface !== 'stone').length / count).toBeGreaterThan(0.7)
    expect(samples.filter((p) => p.surface === 'mud').length / count).toBeGreaterThan(0.15)
  })
  it('never bends tighter than its own inside wall, nor runs into itself', () => {
    for (const p of samples) expect(1 / max(abs(p.bend), 1e-6)).toBeGreaterThan(p.half + p.verge + 1.5)
    for (let i = 0; i < count; i += 4)
      for (let j = i + 80; j < count - 80 + i && j < count; j += 4) {
        const a = samples[i], b = samples[j]
        expect(hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(a.half + b.half + a.verge + b.verge)
      }
  })
  it('goes round every building and through the walls only where they are open', () => {
    for (const p of samples) for (const s of [-1, 0, 1]) {
      const off = s * (p.half + p.verge), x = p.x + p.tz * off, z = p.z - p.tx * off
      if (abs(p.x - ruin.west) < 7.2 && abs(p.z) < 20) expect(abs(p.z) + p.half + p.verge).toBeLessThan(2.74) // inside the gate
      else expect(stony(x, z, 0), `at ${x.toFixed(0)}, ${z.toFixed(0)}`).toBe(false)
    }
  })
  it('passes between the legs of the fig and through the broken wall', () => {
    const [x, z] = ruin.arch, near = samples.reduce((a, b) => (hypot(b.x - x, b.z - z) < hypot(a.x - x, a.z - z) ? b : a))
    expect(hypot(near.x - x, near.z - z) + near.half + near.verge).toBeLessThan(3.95)
    const turn = ruin.giants.find(([model]) => model === 'arch')![3]
    expect(abs(near.tx * sin(turn) + near.tz * cos(turn))).toBeGreaterThan(0.98)
    for (const p of samples) if (abs(p.z - ruin.south) < 2.5 && p.x > ruin.west) expect(abs(p.x - ruin.breach) + p.half + p.verge).toBeLessThan(5.6)
  })
  it('keeps the great trunks off the road', () => {
    for (const [model, x, z, , size] of ruin.giants) {
      if (model === 'arch') continue
      const spot = locate(x, z), p = samples[spot.i]
      expect(abs(spot.off) - p.half - p.verge, `${model} at ${x}, ${z}`).toBeGreaterThan(model === 'buttress' ? 2.4 * size : 5.9 * size)
    }
  })
  it('leaves a gap beside every obstacle, and none near a gate', () => {
    for (const c of obstacles) {
      const spot = locate(c.x, c.z), p = samples[spot.i]
      expect(p.half + p.verge + abs(spot.off) - c.r).toBeGreaterThan(5)
      expect(hi[spot.i] - lo[spot.i]).toBeGreaterThan(2)
      for (const [x, z] of course.gates) expect(hypot(c.x - x, c.z - z)).toBeGreaterThan(18)
    }
  })
  it('has the band behind the rail, clear of the walls', () => {
    const spot = locate(stage.x, stage.z)
    expect(abs(spot.off) - 1.3).toBeGreaterThan(samples[spot.i].half + samples[spot.i].verge + 0.5)
    expect(stony(stage.x, stage.z, stage.radius)).toBe(false)
    for (const o of obstacles) expect(hypot(o.x - stage.x, o.z - stage.z)).toBeGreaterThan(stage.radius + o.r)
  })
})

describe('a whole race among the ruins', () => {
  it.each([['gentle', 1, 1], ['fair', 1, 4], ['fierce', 3, 6]] as [Level, number, number][])('finishes for all six on %s, without jams', (level, best, worst) => {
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
