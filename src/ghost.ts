// The best lap, recorded and played back. Positions are kept in centimetres
// and angles in thousandths of a radian, 20 times a second: about 30 kB a lap.
import { between, type Attitude } from './jump'
import { lerp, lerpAngle } from './math'
import { length } from './track'

const every = 1 / 20, wide = 9
export interface Frame extends Attitude { x: number; z: number; heading: number; tow: number; steer: number }
export interface Lap { time: number; marks: number[]; data: number[] }

export class Tape {
  private data: number[] = []
  clear() { this.data = [] }
  /** Call every physics step with the lap time; it keeps one frame in six. */
  record(time: number, r: Frame) {
    if (time < (this.data.length / wide) * every - 1e-4) return
    const whole = (v: number, k: number) => Math.round(v * k) + 0 // never -0
    this.data.push(whole(r.x, 100), whole(r.z, 100), whole(r.heading, 1000), whole(r.tow, 1000), whole(r.steer, 100),
      whole(r.height, 100), whole(r.pitch, 1000), whole(r.bank, 1000), whole(r.twist, 1000))
  }
  finish(time: number, marks: number[]): Lap {
    const lap = { time, marks: [...marks], data: this.data }
    this.data = []
    return lap
  }
}
/** Where the recorded remork was at this lap time, or null once it is done. */
export function replay(lap: Lap, time: number): (Frame & { speed: number }) | null {
  const n = lap.data.length / wide, i = Math.floor(time / every)
  if (time < 0 || i > n - 2) return null
  const d = lap.data, a = i * wide, b = a + wide, t = time / every - i
  const x = lerp(d[a], d[b], t) / 100, z = lerp(d[a + 1], d[b + 1], t) / 100
  const pose = (k: number) => ({ height: d[k + 5] / 100, pitch: d[k + 6] / 1000, bank: d[k + 7] / 1000, twist: d[k + 8] / 1000 })
  return {
    ...between(pose(a), pose(b), t), x, z,
    heading: lerpAngle(d[a + 2] / 1000, d[b + 2] / 1000, t),
    tow: lerpAngle(d[a + 3] / 1000, d[b + 3] / 1000, t),
    steer: lerp(d[a + 4], d[b + 4], t) / 100,
    speed: Math.hypot(d[b] - d[a], d[b + 1] - d[a + 1]) / 100 / every,
  }
}
/** Saved with the track length, so a changed track drops old ghosts. */
export const pack = (lap: Lap) => ({ v: 2, track: Math.round(length), ...lap })
export function unpack(saved: unknown): Lap | null {
  const s = saved as ReturnType<typeof pack> | null
  const numbers = (a: unknown): a is number[] => Array.isArray(a) && a.every(Number.isFinite)
  if (!s || (s.v !== 1 && s.v !== 2) || s.track !== Math.round(length) || !(s.time > 0) || !numbers(s.marks) || !numbers(s.data)) return null
  const frames = s.data.length / (s.v === 1 ? 5 : wide)
  if (!Number.isInteger(frames) || Math.abs(frames * every - s.time) > 0.2) return null
  // Older laps have no jump samples. Keep them raceable on the ground.
  const data = s.v === 1 ? s.data.flatMap((v, i) => i % 5 === 4 ? [v, 0, 0, 0, 0] : v) : s.data
  return { time: s.time, marks: s.marks, data }
}
