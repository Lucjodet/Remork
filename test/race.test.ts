import { describe, expect, it } from 'vitest'
import { autopilot } from '../src/autopilot'
import { hi, line, lo } from '../src/line'
import { hypot } from '../src/math'
import { facing, lapsToRun, ordinal, Race } from '../src/race'
import { bump, idle, spawn, speedOf, tongue } from '../src/remork'
import type { Level } from '../src/rivals'
import { length, point } from '../src/track'
import { defaults } from '../src/tuning'

const dt = 1 / 120
/** Run a race to the end with the plain autopilot in the player's seat. */
function run(level: Level, each?: (r: Race) => void) {
  const race = new Race({ ...defaults }, false, level)
  for (let i = 0; i < 300 / dt && race.racers.some((r) => r.finish === null); i++) {
    race.tick(autopilot(race.me.state, race.me.tuning), dt)
    each?.(race)
  }
  return race
}

describe('the start', () => {
  it('lines everyone up behind the line with room between them, the player last', () => {
    const race = new Race({ ...defaults }, false)
    expect(race.racers).toHaveLength(6)
    for (const r of race.racers) expect(r.distance).toBeLessThan(0)
    expect(race.place()).toBe(6)
    for (const a of race.racers) for (const b of race.racers) if (a !== b) expect(bump({ ...a.state }, { ...b.state })).toBe(-1)
  })
  it('holds everyone until the countdown ends', () => {
    const race = new Race({ ...defaults }, false)
    for (let i = 0; i < 3.5 / dt; i++) race.tick({ ...idle, throttle: 1 }, dt)
    expect(race.time).toBe(0)
    expect(race.racers.every((r) => speedOf(r.state) === 0)).toBe(true)
    for (let i = 0; i < 1.5 / dt; i++) race.tick({ ...idle, throttle: 1 }, dt)
    expect(race.racers.every((r) => speedOf(r.state) > 3)).toBe(true)
  })
  it('has no countdown and no rivals in a time trial, which never ends', () => {
    const race = new Race({ ...defaults }, true)
    expect(race.running).toBe(true)
    expect(race.racers).toHaveLength(1)
    let laps = 0
    for (let i = 0; i < 180 / dt; i++) if (race.tick(autopilot(race.me.state, race.me.tuning), dt) !== null) laps++
    expect(laps).toBe(4)
    expect(race.me.finish).toBeNull()
  })
})

describe('a whole race', () => {
  it.each(['gentle', 'fair', 'fierce'] as Level[])('finishes for all six on %s, without tangles', (level) => {
    let far = 0, held = 0, longest = 0
    const race = run(level, (r) => {
      for (const o of r.racers) far = Math.max(far, Math.abs(o.state.spot.off))
      const touching = r.racers.some((a, i) => r.racers.slice(i + 1).some((b) => hypot(a.state.x - b.state.x, a.state.z - b.state.z) < 0.6))
      held = touching ? held + dt : 0
      longest = Math.max(longest, held)
    })
    const order = race.order()
    expect(order.every((r) => r.finish !== null && r.laps.times.length >= lapsToRun)).toBe(true)
    expect(order.map((r) => r.finish)).toEqual(order.map((r) => r.finish).sort((a, b) => a! - b!))
    // Close enough to be a race, fruit and all, and nobody leaves the verge.
    expect(order[5].finish! - order[0].finish!).toBeLessThan(18)
    expect(far).toBeLessThan(9.2)
    expect(longest).toBeLessThan(1.5)
  })
  it('gets harder with each level', () => {
    // Seconds behind the quickest rival; places can tie.
    const [a, b, c] = (['gentle', 'fair', 'fierce'] as Level[]).map((l) => {
      const race = run(l)
      return race.me.finish! - Math.min(...race.rivals.map((r) => r.finish!))
    })
    expect(a).toBeLessThan(b)
    expect(b).toBeLessThan(c)
  }, 20000)
  it('repeats exactly from the same inputs', () => {
    const end = () => run('fair').order().map((r) => [r.name, r.finish])
    expect(end()).toEqual(end())
  })
  it('does not wait for a parked player, and gets past them', () => {
    const race = new Race({ ...defaults }, false)
    for (let i = 0; i < 175 / dt; i++) race.tick(idle, dt)
    expect(race.rivals.every((r) => r.finish !== null)).toBe(true)
    expect(race.place()).toBe(6)
    expect(race.me.finish).toBeNull()
  })
})

describe('contact', () => {
  const pair = (gap: number, va: number, vb: number) => {
    const h = facing(210), p = point(210), a = spawn(p.x, p.z, h), b = spawn(p.x + Math.sin(h) * gap, p.z + Math.cos(h) * gap, h)
    a.vx = Math.sin(h) * va; a.vz = Math.cos(h) * va
    b.vx = Math.sin(h) * vb; b.vz = Math.cos(h) * vb
    return [a, b]
  }
  it('slows the one behind and nudges the one in front, adding no speed', () => {
    const [a, b] = pair(4.7, 20, 10)
    expect(bump(a, b)).toBeGreaterThan(2.5)
    expect(speedOf(a)).toBeLessThan(20)
    expect(speedOf(b)).toBeGreaterThan(10)
    expect(speedOf(a) + speedOf(b)).toBeLessThanOrEqual(30.01)
  })
  it('costs both of them tips', () => {
    const [a, b] = pair(4.7, 20, 10)
    bump(a, b)
    expect(a.meter).toBeLessThan(0.35)
    expect(b.meter).toBeLessThan(0.35)
  })
  it('moves both carriages before checking the next pair of contact points', () => {
    // Side by side with 10 cm of overlap. The first push swings both backs clear.
    const a = spawn(0, 0, 0), b = spawn(1.6, 0, 0)
    expect(bump(a, b)).toBe(0)
    expect(a.tow).toBeCloseTo(0.05 / tongue, 10)
    expect(b.tow).toBeCloseTo(-a.tow, 10)
    expect(b.x - a.x).toBeCloseTo(1.615, 10)
  })
  it('detects overlap without moving a pair allowed to pass through', () => {
    const [a, b] = pair(3, 20, 10), before = [{ ...a }, { ...b }]
    expect(bump(a, b, false)).toBe(0)
    expect([a, b]).toEqual(before)
  })
  it('leaves separate remorks alone', () => {
    const [a, b] = pair(8, 20, 10), was = [{ ...a }, { ...b }]
    expect(bump(a, b)).toBe(-1)
    expect([a, b]).toEqual(was)
  })
})

it('keeps the racing line on the road and clear of obstacles', () => {
  line.forEach((v, i) => {
    expect(v).toBeGreaterThanOrEqual(lo[i])
    expect(v).toBeLessThanOrEqual(hi[i])
  })
  expect(length).toBeGreaterThan(700)
})
it('names places', () => expect([1, 2, 3, 4, 6].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '6th']))
