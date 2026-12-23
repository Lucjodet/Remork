import { describe, expect, it } from 'vitest'
import { autopilot } from '../src/autopilot'
import { Laps } from '../src/laps'
import { abs, atan2, max, PI } from '../src/math'
import { hinge, idle, spawn, speedOf, step, type Input, type Remork } from '../src/remork'
import { at, length, point, spacing } from '../src/track'
import { defaults } from '../src/tuning'

const dt = 1 / 120
const deg = 180 / PI
const go: Input = { ...idle, throttle: 1 }
function place(s: number) {
  const p = point(s),
    q = at(s / spacing)
  return spawn(p.x, p.z, atan2(q.tx, q.tz))
}
function drive(r: Remork, seconds: number, input: Input | ((r: Remork, t: number) => Input), each?: (r: Remork) => void) {
  for (let i = 0; i < seconds / dt; i++) {
    step(r, typeof input === 'function' ? input(r, i * dt) : input, defaults, dt)
    each?.(r)
  }
  return r
}
// The north gallery is the longest straight, the place to test in isolation.
const straight = 205

describe('driving', () => {
  it('accelerates briskly and settles below top speed', () => {
    const r = drive(place(straight), 2.5, go)
    expect(speedOf(r)).toBeGreaterThan(15)
    expect(speedOf(r)).toBeLessThan(defaults.topSpeed)
  })
  it('brakes, then reverses with the carriage in line', () => {
    const r = drive(place(straight), 2, go)
    drive(r, 4, { ...idle, brake: 1 })
    expect(r.vx * Math.sin(r.heading) + r.vz * Math.cos(r.heading)).toBeLessThan(-2)
    expect(abs(hinge(r)) * deg).toBeLessThan(25)
  })
  it('turns left for positive steering', () => {
    const r = place(straight)
    const from = r.heading
    drive(r, 1, { ...go, steer: 1 })
    expect(Math.sin(r.heading - from)).toBeGreaterThan(0.1)
  })
  it('swings the carriage out in a drift without folding', () => {
    const r = drive(place(straight), 2.2, go)
    let swing = 0
    drive(r, 1.1, { ...go, steer: 1, drift: true }, (q) => {
      swing = max(swing, abs(hinge(q)) * deg)
      expect(q.jack).toBe(false)
    })
    expect(swing).toBeGreaterThan(25)
  })
  it('jackknifes when braking hard in a drift, then recovers', () => {
    const r = drive(place(straight), 2.2, go)
    let folded = false
    drive(r, 1.4, (_, t) => ({ ...go, steer: 1, drift: true, brake: t > 0.35 ? 1 : 0 }), (q) => {
      folded ||= q.jack
    })
    expect(folded).toBe(true)
    drive(r, 3, (q) => autopilot(q, defaults))
    expect(r.jack).toBe(false)
    expect(speedOf(r)).toBeGreaterThan(5)
  })
  it('glances off a wall instead of stopping', () => {
    const r = drive(place(straight), 2, go)
    let hit = 0
    drive(r, 2.4, { ...go, steer: 0.5 }, (q) => (hit = max(hit, q.impact)))
    drive(r, 1.5, go)
    expect(hit).toBeGreaterThan(0)
    expect(speedOf(r)).toBeGreaterThan(5)
  })
  it('repeats exactly from the same inputs', () => {
    const script = (_: Remork, t: number): Input => ({ ...go, steer: Math.sin(t * 2), drift: t % 3 > 2, boost: t > 6 })
    expect(drive(place(40), 12, script)).toEqual(drive(place(40), 12, script))
  })
})

describe('a full run', () => {
  it('completes ten laps without getting stuck or losing control', () => {
    const r = place(length - 12)
    const laps = new Laps(r.spot.s)
    let slowest = Infinity,
      hits = 0,
      jacks = 0,
      widest = 0
    for (let i = 0; i < 900 / dt && laps.times.length < 10; i++) {
      const was = r.jack
      step(r, autopilot(r, defaults), defaults, dt)
      laps.update(r.spot.s, dt)
      if (laps.lap > 1) slowest = Math.min(slowest, speedOf(r))
      if (r.impact > 1) hits++
      if (r.jack && !was) jacks++
      widest = max(widest, abs(hinge(r)) * deg)
    }
    console.log(
      `length ${length.toFixed(0)} m; laps ${laps.times.map((t) => t.toFixed(1)).join(' ')}; slowest ${slowest.toFixed(1)} m/s; hits ${hits}; jackknifes ${jacks}; widest hinge ${widest.toFixed(0)} deg`,
    )
    expect(laps.times).toHaveLength(10)
    expect(jacks).toBe(0)
    expect(hits).toBe(0)
  })
  it('does not count a lap for reversing over the line', () => {
    const laps = new Laps(length - 1)
    for (const s of [0.5, length - 2, 1, length - 3, 2]) laps.update(s, dt)
    expect(laps.lap).toBe(1)
    expect(laps.times).toHaveLength(0)
  })
})
