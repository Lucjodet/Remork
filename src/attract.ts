// What plays behind the title: a race that nobody drives, filmed the way an
// arcade machine shows itself off. Only places and angles here, no drawing.
import { abs, clamp, cos, hypot, lerp, min, sin, wrap } from './math'
import { facing, type Race, type Racer } from './race'
import { axle } from './remork'
import { at, count, length, obstacles, samples, spacing } from './track'

export const kindsOfShot = ['front', 'roadside', 'chase', 'crane'] as const
type Kind = (typeof kindsOfShot)[number]
type V = [x: number, y: number, z: number]
export interface View { eye: V; gaze: V; fov: number }
/** Seconds that a shot may last. */
const lasts: Record<Kind, number> = { front: 6, roadside: 6.5, chase: 6, crane: 7 }

/** A place along the road, smooth between the samples. */
function along(s: number, off = 0) {
  const k = s / spacing, i = Math.floor(k), a = at(i), b = at(i + 1), t = k - i
  return { x: lerp(a.x + a.tz * off, b.x + b.tz * off, t), z: lerp(a.z - a.tx * off, b.z - b.tx * off, t) }
}
/** The narrowest half width of the road within some metres. */
const room = (s: number, reach = 12) => {
  let least = Infinity
  for (let d = -reach; d <= reach; d += 2) least = min(least, at((s + d) / spacing).half)
  return least
}
/** A clear spot beside the road, a little way ahead, that sees furthest down it. */
export function post(s: number): V {
  let best: V | undefined, least = Infinity
  for (let d = 26; d <= 62; d += 3) for (const side of [1, -1]) {
    const p = samples[Math.floor((s + d) / spacing) % count], off = side * (p.half + 0.5), { x, z } = along(s + d, off)
    if (room(s + d, 8) < 3.4 || obstacles.some((o) => hypot(o.x - x, o.z - z) < o.r + 3)) continue
    const turn = abs(wrap(facing((s + d) % length) - facing(s))) + abs(d - 38) / 200
    if (turn < least) [least, best] = [turn, [x, 1.25, z]]
  }
  return best ?? [along(s + 30).x, 5, along(s + 30).z]
}

export class Attract {
  private turn = -1
  private left = 0
  private from: V = [0, 0, 0]
  star!: Racer
  constructor(readonly race: Race) {}
  get kind() { return kindsOfShot[this.turn % kindsOfShot.length] }
  private cut() {
    this.turn++
    this.left = lasts[this.kind]
    // Film whoever has the most company.
    const near = (r: Racer) => this.race.racers.filter((o) => hypot(o.state.x - r.state.x, o.state.z - r.state.z) < 22).length
    this.star = this.race.racers.reduce((a, b) => (near(b) > near(a) ? b : a))
    if (this.kind === 'roadside') this.from = post(this.star.state.spot.s)
  }
  /** The camera now. `placed` says where a racer is between two physics steps. */
  film(elapsed: number, placed: (r: Racer) => { x: number; z: number }): View {
    this.left -= elapsed
    if (this.left <= 0) this.cut()
    // The road runs on behind a camera that has been passed by.
    if (this.kind === 'roadside') {
      const { x, z } = placed(this.star), p = samples[this.star.state.spot.i]
      if ((this.from[0] - x) * p.tx + (this.from[2] - z) * p.tz < -13) this.cut()
    }
    const { x, z } = placed(this.star), { state } = this.star, p = samples[state.spot.i]
    const s = state.spot.s + (x - state.x) * p.tx + (z - state.z) * p.tz, off = clamp(state.spot.off, -2, 2), t = lasts[this.kind] - this.left
    /** Rise over anyone else who comes close, instead of going through them. */
    const over = (e: { x: number; z: number }, y: number) => {
      let near = Infinity
      for (const o of this.race.racers) if (o !== this.star) {
        const at = placed(o), a = axle(o.state)
        near = min(near, hypot(at.x - e.x, at.z - e.z), hypot(a.x - e.x, a.z - e.z))
      }
      const k = clamp((8 - near) / 4.5, 0, 1)
      return lerp(y, 3.7, k * k * (3 - 2 * k))
    }
    if (this.kind === 'roadside') return { eye: this.from, gaze: [x, 1.3, z], fov: clamp(1000 / hypot(x - this.from[0], z - this.from[2]), 24, 52) }
    if (this.kind === 'front') {
      const e = along(s + 9.5 - t * 0.35, off * 0.4), way = facing(s)
      return { eye: [e.x, over(e, 1.5 + t * 0.1), e.z], gaze: [x - sin(way) * 2, 1.3, z - cos(way) * 2], fov: 50 }
    }
    if (this.kind === 'chase') {
      const e = along(s - 9 + t * 0.3, off * 0.5), g = along(s + 7, off * 0.5)
      return { eye: [e.x, over(e, 1.7), e.z], gaze: [g.x, 1.4, g.z], fov: 58 }
    }
    // Under a gateway the crane comes down.
    const e = along(s - 15, 0), g = along(s + 7, 0), high = clamp((room(s - 15) - 3) / 2, 0, 1)
    return { eye: [e.x, lerp(2.1, 5.6, high), e.z], gaze: [g.x, 0.9, g.z], fov: 52 }
  }
}
