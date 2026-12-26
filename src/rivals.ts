// Five drivers with their own habits. They steer the same remork as the
// player, through the same controls.
import { bends, hi, line, lo } from './line'
import { abs, atan2, clamp, hypot, max, min, sign, sin, sqrt, wrap } from './math'
import { speedOf, type Input, type Remork } from './remork'
import { at, count, point, samples, spacing, surfaces } from './track'
import type { Voice } from './drivers'
import type { Tuning } from './tuning'

export interface Driver {
  name: string
  color: number
  /** Shown on the results and used for the map. */
  corner: number // share of the grip used in corners
  pace: number // engine and top speed against the player's
  react: number // seconds to move off after the start
  boost: number // meter level at which the boost comes out
  guard: number // 0..1, how much the driver covers someone behind
  wander: number // metres of drift from the ideal line
  slides: boolean // drifts through tight corners
  voice?: Voice
}
export const drivers: Driver[] = [
  { name: 'Piseth', color: 0x1c8a5a, corner: 0.98, pace: 1.0, react: 0.12, boost: 0.55, guard: 0, wander: 0.2, slides: false, voice: { who: 1, pitch: 1.04 } },
  { name: 'Sokha', color: 0x2468c4, corner: 0.95, pace: 1.0, react: 0.3, boost: 0.3, guard: 0.1, wander: 0.5, slides: true, voice: { who: 2, pitch: 1.07 } },
  { name: 'Bopha', color: 0xc23a86, corner: 0.94, pace: 0.995, react: 0.2, boost: 0.8, guard: 0.1, wander: 0.3, slides: false, voice: { who: 4, pitch: 1 } },
  { name: 'Vuthy', color: 0xe0a51c, corner: 0.86, pace: 1.02, react: 0.05, boost: 0.4, guard: 1, wander: 0.6, slides: false, voice: { who: 0, pitch: 1.02 } },
  { name: 'Chantha', color: 0x22a3a8, corner: 0.8, pace: 0.985, react: 0.5, boost: 0.95, guard: 0, wander: 1, slides: false, voice: { who: 3, pitch: 1 } },
]
/** `throws` is how often rivals throw fruit and `wild` how far they miss by, in metres. */
export const levels = {
  gentle: { label: 'Gentle', pace: 0.76, chase: 0.05, throws: 0.4, wild: 1.9 },
  fair: { label: 'Fair', pace: 0.85, chase: 0.04, throws: 0.65, wild: 1.3 },
  fierce: { label: 'Fierce', pace: 0.94, chase: 0.02, throws: 0.95, wild: 0.8 },
}
export type Level = keyof typeof levels

/** What a driver can see: everyone's place along the road. */
export interface Seen { state: Remork; distance: number }
export interface Mind { lane: number; hold: number }
export const mind = (): Mind => ({ lane: 0, hold: 0 })

export function drive(who: Driver, me: Seen, all: Seen[], m: Mind, t: Tuning, pace: number, clock: number, dt: number): Input {
  const r = me.state, v = speedOf(r), i = r.spot.i, ahead = Math.round((5 + v * 0.42) / spacing)
  const j = (i + ahead) % count
  const here = r.spot.off
  let limit = t.topSpeed
  // Look for someone slower in the way, and for anyone alongside.
  let want = who.wander * sin(clock * 0.5 + who.color), left = Infinity, right = -Infinity
  let block: Seen | null = null, gap = Infinity
  for (const o of all) {
    if (o === me) continue
    const d = o.distance - me.distance, off = o.state.spot.off
    if (abs(d) < 4.6) {
      if (off > here) left = min(left, off - 1.9)
      else right = max(right, off + 1.9)
    } else if (d > 0 && d < 9 + v * 0.7 && d < gap && abs(off - here) < 2.3 && v > speedOf(o.state) - 1) {
      block = o
      gap = d
    } else if (d < 0 && d > -10 && who.guard > 0 && bends[j] < 0.03) want += who.guard * clamp(off - line[j], -1.6, 1.6)
  }
  if (block) {
    const off = block.state.spot.off, a = off + 2.5, b = off - 2.5
    const leftFits = a < hi[j], rightFits = b > lo[j]
    if (leftFits || rightFits) want = (leftFits && (!rightFits || abs(a - here) < abs(b - here)) ? a : b) - line[j]
    else want = 0
    // Tuck in behind until there is a way past.
    if (abs(off - here) < 1.7) limit = min(limit, speedOf(block.state) + max(0, gap - 6) * 0.9)
  }
  m.lane += clamp(want - m.lane, -3.2 * dt, 3.2 * dt)
  let off = clamp(line[j] + m.lane, lo[j], hi[j])
  if (left < Infinity) off = min(off, max(left, lo[j]))
  if (right > -Infinity) off = max(off, min(right, hi[j]))

  const p = samples[j]
  const error = wrap(atan2(p.x + p.tz * off - r.x, p.z - p.tx * off - r.z) - r.heading)
  let straight = true
  for (let d = 0; d < 46; d += 2) {
    const k = (i + Math.round(d / spacing)) % count
    // Off the ideal line a corner is at least as tight as the road.
    const bend = max(bends[k], abs(m.lane) > 1.2 ? abs(samples[k].bend) * 0.9 : 0, 0.004)
    const corner = sqrt((who.corner * pace * pace * 0.9 * t.cornerGrip * surfaces[samples[k].surface].grip) / bend)
    limit = min(limit, sqrt(corner ** 2 + 2 * t.brake * 0.5 * d))
    if (bend > 0.018 && d < 30) straight = false
  }
  const input: Input = {
    steer: clamp(error * 3.2, -1, 1),
    throttle: v < limit ? 1 : 0,
    brake: v > limit + 1 ? 0.8 : 0,
    drift: false,
    boost: straight && !block && v > 9 && (r.boosting ? r.meter > 0.08 : r.meter > who.boost),
  }
  if (who.slides && !block) {
    let bend = 0
    for (let d = 2; d < 14; d += 2) bend += at(i + d / spacing).bend / 6
    if (r.drift) {
      const aim = point(r.spot.s + 4 + v * 0.5)
      const course = wrap(atan2(aim.x - r.x, aim.z - r.z) - atan2(r.vx, r.vz))
      input.drift = abs(bend) > 0.028 && bend * r.drift > 0
      input.steer = clamp(course * 5 - r.drift * 0.35, -1, 1)
      input.brake = 0
      input.throttle = 1
    } else if (abs(bend) > 0.05 && v > 11 && hypot(here - line[i]) < 2.5) {
      input.drift = true
      input.steer = sign(bend)
    }
  }
  return input
}
