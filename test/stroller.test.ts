import { describe, expect, it } from 'vitest'
import { autopilot } from '../src/autopilot'
import { cast } from '../src/drivers'
import { fly, hand, launch } from '../src/fruit'
import { put, Race } from '../src/race'
import { axle, bump, hinge, idle, speedOf, step, wheelbase, type Remork } from '../src/remork'
import { course, length } from '../src/track'
import { defaults } from '../src/tuning'

const dt = 1 / 120, { skill } = cast.find((d) => d.stroller)!
const race = (solo = true) => new Race({ ...defaults }, solo, 'fair', null, skill)
const drive = (r: Remork, seconds: number, input: Partial<typeof idle>, each?: () => void) => {
  for (let i = 0; i < seconds / dt; i++) { step(r, { ...idle, ...input }, defaults, dt); each?.() }
}

describe('a stroller', () => {
  it('is what its driver gets, on the grid and after going back on the road', () => {
    const run = race(false)
    expect(run.racers.map((r) => r.state.single)).toEqual([true, false, false, false, false, false])
    run.recover(run.me)
    expect(run.me.state.single).toBe(true)
  })
  it('has nothing behind it that could fold', () => {
    const r = put(205, 0, true)
    drive(r, 2.2, { throttle: 1 })
    drive(r, 1.4, { throttle: 1, steer: 1, drift: true, brake: 1 }, () => {
      expect(r.jack).toBe(false)
      expect(hinge(r)).toBe(0)
      const a = axle(r)
      expect(Math.hypot(a.x - r.x, a.z - r.z)).toBeCloseTo(wheelbase, 6)
    })
  })
  it('passes where a remork with its carriage would not', () => {
    const gap = (single: boolean) => bump(put(205, 1.3, single), put(205, 0, false), false)
    const clear = (single: boolean) => bump(put(205, 1.45, single), put(205, 0, false), false)
    expect(gap(false)).toBeGreaterThanOrEqual(0)
    expect(clear(false)).toBeGreaterThanOrEqual(0)
    expect(clear(true)).toBe(-1)
  })
  it('drives ten laps without a knock', () => {
    const run = race(), { me } = run
    let hits = 0
    for (let i = 0; i < 900 / dt && me.laps.times.length < 10; i++) {
      run.tick(autopilot(me.state, me.tuning), dt)
      if (me.state.impact > 1) hits++
    }
    expect(me.laps.times).toHaveLength(10)
    expect(hits).toBe(0)
  })
  it('jumps, and lands on its wheels', () => {
    const r = put(course.jump - 30, 0, true)
    let high = 0
    drive(r, 4.6, { throttle: 1 }, () => (high = Math.max(high, r.height)))
    expect(high).toBeGreaterThan(1.6)
    expect([r.flight, r.height]).toEqual([null, 0])
  })
  it('throws and is hit, but lower than a remork', () => {
    const run = race(false), { me } = run, [other] = run.rivals
    me.state = put(200, 0, true)
    other.state = put(212)
    expect(hand(me.state, 1).y).toBeLessThan(hand(other.state, 1).y)
    const hits = (f: ReturnType<typeof launch>) => { for (;;) { const hit = fly(f, [me, other], dt); if (hit) return hit } }
    expect(hits(launch(me, other, 1, 0))).toBe(other)
    expect(hits(launch(other, me, 1, 0))).toBe(me)
    // Over the hood, where a roof would have been hit
    const over = { kind: 0, x: me.state.x, y: 1.8, z: me.state.z, vx: 0, vy: 9, vz: 0, age: 0, by: other, at: me }
    expect(fly(over, [me, other], dt)).toBeNull()
  })
  it('finishes a race', () => {
    const run = race(false)
    for (let i = 0; i < 300 / dt && !run.over; i++) run.tick(autopilot(run.me.state, run.me.tuning), dt)
    expect(run.over).toBe(true)
    expect(run.me.distance).toBeGreaterThan(3 * length - 20)
    expect(speedOf(run.me.state)).toBeGreaterThan(0)
  })
})
