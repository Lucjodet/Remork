// What each driver is good and bad at. Every rating runs from 1 to 5 and 3 is
// the standard remork, so the bars on the driver screen are the real handling.
// All drivers share out the same number of points, and each has one special skill.
import { hitchLimit, type Tuning } from './tuning'

export const ratings = ['speed', 'pickup', 'corners', 'steady', 'fruit'] as const
export type Rating = (typeof ratings)[number]
export const labels: Record<Rating, string> = { speed: 'Speed', pickup: 'Pickup', corners: 'Corners', steady: 'Steady', fruit: 'Fruit' }

export interface Skill {
  /** Best laps are kept under this name, so it must not change. */
  id: string
  rated: Record<Rating, number>
  special: string
  /** What the special skill does, in a few words for the driver screen. */
  does: string
  daze?: number // share of the time lost to crashes and fruit
  tips?: number // how fast tips, and so boost, come in
  burn?: number // how fast boost is used up
  tank?: number // boost at the start, 0 to 1
  grass?: number // share of the drag of the grass
  single?: boolean // a stroller, with no carriage to swing, fold or catch on things
}

/** What one point above or below 3 changes, as a share of the standard. */
const point: Partial<Record<Rating, Partial<Record<keyof Tuning, number>>>> = {
  speed: { topSpeed: 0.02, boostSpeed: 0.02 },
  pickup: { engine: 0.06 },
  corners: { cornerGrip: 0.045, brake: 0.05, driftTight: 0.03 },
  steady: { trailerGrip: 0.1, straighten: 0.15, jackknife: 0.05 },
}
/** Fill in `out` with the handling of a driver, starting from `base`. */
export function handling(base: Tuning, skill: Skill, out: Tuning) {
  Object.assign(out, base)
  for (const r in point) {
    const by = point[r as Rating]!, d = skill.rated[r as Rating] - 3
    for (const k in by) out[k as keyof Tuning] *= 1 + d * by[k as keyof Tuning]!
  }
  out.jackknife = Math.min(hitchLimit, out.jackknife)
  out.grass *= skill.grass ?? 1
  return out
}
/** Fruit in the basket at the start. */
export const stock = (s: Skill | null) => s?.rated.fruit ?? 3
/** How far the passengers miss by, in metres. */
export const wild = (s: Skill | null) => Math.max(0, 0.2 + 0.3 * (3 - stock(s)))
