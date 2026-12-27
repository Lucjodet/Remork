// The lip sits across the middle of the road. The same measurements shape
// the planks in ramp.ts and the path of the wheels here.
import { abs, atan2, clamp, cos, damp, lerpAngle, max, PI, sin, TAU, wrap } from './math'
import type { Input, Remork } from './remork'
import { course, samples, type Spot } from './track'

export const ramp = { run: 9, rise: 1.6, half: 2.7 }
export const onRamp = (p: Spot) => p.s >= course.jump - ramp.run && p.s < course.jump && abs(p.off) <= ramp.half
export const deck = (s: number) => ramp.rise * clamp(1 + (s - course.jump) / ramp.run, 0, 1)
export type Trick = 'Whip' | 'Backflip' | 'Barrel roll'
const choose = (steer: number): Trick => steer > 0.25 ? 'Whip' : steer < -0.25 ? 'Barrel roll' : 'Backflip'
export interface Flight {
  time: number
  duration: number
  lift: number
  slope: number
  trick: Trick | null
  start: number
  spoiled: boolean
}
export interface Attitude { height: number; pitch: number; bank: number; twist: number }
export const level: Attitude = { height: 0, pitch: 0, bank: 0, twist: 0 }
export function between(a: Attitude, b: Attitude, t: number): Attitude {
  return {
    height: a.height + (b.height - a.height) * t,
    pitch: lerpAngle(a.pitch, b.pitch, t),
    bank: lerpAngle(a.bank, b.bank, t),
    twist: lerpAngle(a.twist, b.twist, t),
  }
}

// Air steering can trim the line but the wheels cannot drive or brake.
// While Drift is down the direction chooses a trick instead.
export function glide(r: Remork, input: Input, dt: number) {
  const v = Math.hypot(r.vx, r.vz)
  r.steer = input.drift ? 0 : input.steer
  r.yaw += (r.steer * 7 / max(10, v) - r.yaw) * damp(9, dt)
  const course = atan2(r.vx, r.vz) + r.yaw * dt
  r.vx = sin(course) * v
  r.vz = cos(course) * v
  r.heading = lerpAngle(r.heading, course, damp(6, dt))
  r.tow = lerpAngle(r.tow, r.heading, damp(4, dt))
  r.towYaw = r.yaw
  r.lean *= 1 - damp(6, dt)
  r.x += r.vx * dt
  r.z += r.vz * dt
}

const gravity = 13
export function canTrick(f: Flight) {
  return !f.trick && !f.spoiled && f.time <= f.duration * 0.42 && f.duration - f.time >= 0.78
}

/** Update after moving, using the previous spot to cross the lip just once. */
export function jump(r: Remork, from: Spot, input: Input, dt: number, wheelbase: number) {
  let f = r.flight
  if (!f) {
    const up = onRamp(r.spot), crossing = onRamp(from) && r.spot.s >= course.jump && abs(r.spot.off) <= ramp.half
    if (!up && !crossing) {
      r.queued = null
      if (r.height) Object.assign(r, level)
      return
    }
    if (input.drift) r.queued = choose(input.steer)
    // Pitch about the midpoint between the bike and the carriage axle.
    const front = deck(r.spot.s), back = deck(r.towSpot.s)
    r.height = (front + back) / 2
    r.pitch = -atan2(front - back, wheelbase)
    if (!crossing) return

    const p = samples[r.spot.i], speed = r.vx * p.tx + r.vz * p.tz
    // A crawl over the edge produces a short drop, too short for a trick.
    const vy = clamp((speed - 5) * 0.56, 0, 9.6)
    const duration = (vy + Math.sqrt(vy * vy + 2 * gravity * r.height)) / gravity
    f = { time: 0, duration, lift: r.height, slope: r.pitch, trick: null, start: 0, spoiled: r.jack || r.dazed > 0 }
    r.drift = r.slide = 0
    r.boosting = false
  } else f = { ...f, time: f.time + dt }
  if (f.time >= f.duration) {
    r.flight = null
    Object.assign(r, level)
    return
  }
  if (r.impact > 2.5 || r.swerve || r.dazed > 0) f.spoiled = true
  if ((input.drift || r.queued) && canTrick(f)) {
    f.trick = r.queued ?? choose(input.steer)
    f.start = f.time
  }
  r.queued = null
  r.flight = f
  const t = f.time / f.duration
  r.height = (1 - t) * (f.lift + 0.5 * gravity * f.duration * f.time)
  r.pitch = f.slope * (1 - t) + 0.13 * sin(PI * t) * (2 * t - 1)
  if (!f.trick) return
  // Ease in and out, with the wheels level again just before touchdown.
  const u = clamp((f.time - f.start) / (f.duration * 0.94 - f.start), 0, 1)
  const turn = u * u * (3 - 2 * u)
  if (f.trick === 'Backflip') r.pitch = wrap(r.pitch - TAU * turn)
  else if (f.trick === 'Barrel roll') r.bank = wrap(TAU * turn)
  else {
    r.twist = 1.25 * sin(PI * turn)
    r.bank = -0.85 * sin(PI * turn)
  }
}
