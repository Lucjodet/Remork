import { length } from './track'
import { wrap, TAU } from './math'

export const splits = 4
/** Lap timing from distance along the track. Reversing over the line cannot cheat. */
export class Laps {
  distance: number // unwrapped, 0 on the first crossing of the line
  time = 0
  lap = 0 // 0 until the line is first crossed
  times: number[] = []
  best: number | null
  marks: number[] = [] // time at each split this lap
  lastMarks: number[] = [] // and in the lap just finished
  bestMarks: number[] | null = null
  delta: number | null = null
  private s: number
  constructor(s: number, best: number | null = null) {
    this.s = s
    this.distance = s > length / 2 ? s - length : s
    this.best = best
    if (this.distance >= 0) this.lap = 1
  }
  /** Returns the finished lap time when the line is crossed. */
  update(s: number, dt: number): number | null {
    this.distance += (wrap(((s - this.s) / length) * TAU) / TAU) * length
    this.s = s
    if (this.lap === 0) {
      if (this.distance >= 0) this.lap = 1
      return null
    }
    this.time += dt
    const done = this.distance / length - (this.lap - 1)
    if (this.marks.length < splits - 1 && done >= (this.marks.length + 1) / splits) {
      const n = this.marks.push(this.time) - 1
      if (this.bestMarks) this.delta = this.time - this.bestMarks[n]
    }
    if (done < 1) return null
    const time = this.time
    this.times.push(time)
    this.delta = this.best === null ? null : time - this.best
    if (this.best === null || time < this.best) {
      this.best = time
      this.bestMarks = this.marks
    }
    this.lastMarks = this.marks
    this.marks = []
    this.time = 0
    this.lap++
    return time
  }
}
