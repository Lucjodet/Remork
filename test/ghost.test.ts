import { describe, expect, it } from 'vitest'
import { autopilot } from '../src/autopilot'
import { pack, replay, Tape, unpack } from '../src/ghost'
import { Laps } from '../src/laps'
import { abs, atan2, hypot, wrap } from '../src/math'
import { spawn, step } from '../src/remork'
import { revs } from '../src/sound'
import { at, length, point, spacing } from '../src/track'
import { defaults } from '../src/tuning'

function drive() {
  const s = length - 14, p = point(s), q = at(s / spacing)
  const r = spawn(p.x, p.z, atan2(q.tx, q.tz)), laps = new Laps(s), tape = new Tape()
  const truth: { t: number; x: number; z: number; heading: number; tow: number }[] = []
  for (let i = 0; i < 120 * 120; i++) {
    step(r, autopilot(r, defaults), defaults, 1 / 120)
    const time = laps.update(r.spot.s, 1 / 120)
    if (time !== null) return { lap: tape.finish(time, laps.lastMarks), truth }
    if (laps.lap) {
      tape.record(laps.time, r)
      truth.push({ t: laps.time, x: r.x, z: r.z, heading: r.heading, tow: r.tow })
    }
  }
  throw Error('no lap')
}
const { lap, truth } = drive()

describe('ghost', () => {
  it('follows the recorded lap closely', () => {
    let off = 0, turn = 0, seen = 0
    for (const t of truth) {
      const g = replay(lap, t.t)
      if (!g) continue
      seen++
      off = Math.max(off, hypot(g.x - t.x, g.z - t.z))
      turn = Math.max(turn, abs(wrap(g.heading - t.heading)), abs(wrap(g.tow - t.tow)))
    }
    expect(seen / truth.length).toBeGreaterThan(0.99)
    expect(off).toBeLessThan(0.06)
    expect(turn).toBeLessThan(0.06)
  })
  it('keeps the split times', () => expect(lap.marks).toHaveLength(3))
  it('survives saving and stays small', () => {
    const text = JSON.stringify(pack(lap))
    expect(unpack(JSON.parse(text))).toEqual(lap)
    expect(text.length).toBeLessThan(40_000)
  })
  it('ends quietly after the lap', () => {
    expect(replay(lap, lap.time + 1)).toBeNull()
    expect(replay(lap, -1)).toBeNull()
  })
  it('refuses damaged or outdated saves', () => {
    const good = pack(lap)
    for (const bad of [null, 5, {}, { ...good, track: 10 }, { ...good, data: good.data.slice(0, 50) }, { ...good, data: [NaN] }, { ...good, time: -1 }] as unknown[]) expect(unpack(bad)).toBeNull()
  })
})
describe('gearbox', () => {
  it('climbs through four gears without wild revs', () => {
    let gear = 0
    for (let v = 0; v < 33; v += 0.1) {
      const r = revs(v)
      expect(r.gear).toBeGreaterThanOrEqual(gear)
      expect(r.rpm).toBeGreaterThan(1600)
      expect(r.rpm).toBeLessThan(8800)
      gear = r.gear
    }
    expect(gear).toBe(4)
  })
})
