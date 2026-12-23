// A plain driver that follows the centre line. It proves that the track can be
// driven, gives a reference time, and is the seed for the AI rivals.
import { abs, clamp, max, min, sqrt, wrap, atan2 } from './math'
import { speedOf, type Input, type Remork } from './remork'
import { at, point, spacing, surfaces } from './track'
import type { Tuning } from './tuning'

export function autopilot(r: Remork, t: Tuning, nerve = 0.8): Input {
  const v = speedOf(r)
  const aim = point(r.spot.s + 5 + v * 0.42)
  const error = wrap(atan2(aim.x - r.x, aim.z - r.z) - r.heading)
  let limit = t.topSpeed
  for (let d = 0; d < 45; d += 2) {
    const p = at(r.spot.i + d / spacing)
    const corner = sqrt((nerve * t.cornerGrip * surfaces[p.surface].grip) / max(abs(p.bend), 0.004))
    limit = min(limit, sqrt(corner ** 2 + 2 * t.brake * 0.55 * d))
  }
  return {
    steer: clamp(error * 3.2, -1, 1),
    throttle: v < limit ? 1 : 0,
    brake: v > limit + 1 ? 0.8 : 0,
    drift: false,
    boost: false,
  }
}
