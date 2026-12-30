import { describe, expect, it } from 'vitest'
import { Attract, kindsOfShot, post } from '../src/attract'
import { autopilot } from '../src/autopilot'
import { hypot } from '../src/math'
import { Race } from '../src/race'
import { axle } from '../src/remork'
import { length, locate, obstacles, samples } from '../src/track'
import { defaults } from '../src/tuning'

const dt = 1 / 120
describe('the race behind the title', () => {
  it('is filmed from every kind of place, always near someone and over the ground', () => {
    const race = new Race({ ...defaults }, false), show = new Attract(race), seen = new Set<string>()
    for (let i = 0; i < 70 / dt; i++) {
      race.tick(autopilot(race.me.state, race.me.tuning), dt)
      if (i % 2) continue
      const { eye, gaze, fov } = show.film(2 * dt, (r) => r.state)
      seen.add(show.kind)
      for (const v of [...eye, ...gaze, fov]) expect(Number.isFinite(v)).toBe(true)
      expect(eye[1]).toBeGreaterThan(1)
      expect(hypot(eye[0] - show.star.state.x, eye[2] - show.star.state.z)).toBeLessThan(80)
      // Never through a carriage: whoever is this close is underneath.
      if (show.kind === 'front' || show.kind === 'chase')
        for (const r of race.racers) if (r !== show.star && hypot(eye[0] - axle(r.state).x, eye[2] - axle(r.state).z) < 3) expect(eye[1]).toBeGreaterThan(3)
      expect(hypot(eye[0] - gaze[0], eye[2] - gaze[2])).toBeGreaterThan(0.5)
    }
    expect([...seen].sort()).toEqual([...kindsOfShot].sort())
  })
  it('never puts the roadside camera in a stall or a tree, or out in the road', () => {
    for (let s = 0; s < length; s += 5) {
      const [x, y, z] = post(s)
      if (y > 3) continue // nowhere clear: it looks down from above
      for (const o of obstacles) expect(hypot(o.x - x, o.z - z)).toBeGreaterThan(o.r + 1)
      const spot = locate(x, z)
      expect(Math.abs(spot.off)).toBeGreaterThan(samples[spot.i].half - 0.1)
    }
  })
})
