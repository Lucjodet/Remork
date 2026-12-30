import { describe, expect, it } from 'vitest'
import { autopilot } from '../src/autopilot'
import { Banter } from '../src/banter'
import { cast } from '../src/drivers'
import { launch } from '../src/fruit'
import { put, Race } from '../src/race'
import { bump, idle, speedOf } from '../src/remork'
import { stock } from '../src/skills'
import { defaults } from '../src/tuning'

const dt = 1 / 120, [one, two] = [cast[0].skill, cast[4].skill]
const pair = () => new Race({ ...defaults }, false, 'fair', null, one, [two])
const steer = (race: Race) => race.players.map((p) => autopilot(p.state, p.tuning))

describe('two players', () => {
  it('start last, level with each other, with four rivals', () => {
    const race = pair(), [a, b] = race.players
    expect(race.racers).toHaveLength(6)
    expect(race.rivals).toHaveLength(4)
    expect(race.me).toBe(a)
    expect(a.distance).toBeCloseTo(b.distance, 0)
    for (const r of race.rivals) expect(r.distance).toBeGreaterThan(a.distance)
    for (const x of race.racers) for (const y of race.racers) if (x !== y) expect(bump({ ...x.state }, { ...y.state })).toBe(-1)
  })
  it('each have their own controls, driver and basket', () => {
    const race = pair(), [a, b] = race.players
    race.countdown = 0
    for (let i = 0; i < 2 / dt; i++) race.tick([idle, { ...idle, throttle: 1 }], dt)
    expect(speedOf(a.state)).toBeLessThan(1)
    expect(speedOf(b.state)).toBeGreaterThan(5)
    expect(b.tuning.topSpeed).toBeGreaterThan(a.tuning.topSpeed)
    expect([a.fruit, b.fruit]).toEqual([stock(one), stock(two)])
  })
  it('can hit each other, and only the thrower earns the tip', () => {
    const race = pair(), [a, b] = race.players
    race.countdown = 0
    race.time = 10
    race.rivals.forEach((r, i) => { r.state = put(400 + i * 12); r.before = { ...r.state } })
    a.state = put(200)
    b.state = put(212)
    race.fruits.push(launch(a, b, 1, 0))
    for (let i = 0; i < 1.5 / dt && !b.splats; i++) race.tick([idle, idle], dt)
    expect(b.splats).toBe(1)
    expect(b.shield).toBeGreaterThan(0)
    expect(a.tips).toBeGreaterThan(0.49)
    expect(b.tips).toBe(0)
  })
  it('race to the end, the same way every time', () => {
    const run = () => {
      const race = pair()
      let laps = 0
      for (let i = 0; i < 300 / dt && race.racers.some((r) => r.finish === null); i++) {
        race.tick(steer(race), dt)
        laps += race.players.filter((p) => p.lapped !== null && p.laps.times.length <= 3).length
        if (race.players.some((p) => p.finish === null)) expect(race.over).toBe(false)
      }
      expect(race.over).toBe(true)
      expect(laps).toBe(6)
      return race.order().map((r) => r.finish)
    }
    const first = run()
    expect(first.every((t) => t !== null)).toBe(true)
    expect(run()).toEqual(first)
  }, 20000)
  it('both have a voice', () => {
    const race = pair(), banter = new Banter(race, cast[0].voice, cast[4].voice)
    expect(race.players.map((p) => banter.voice(p))).toEqual([cast[0].voice, cast[4].voice])
  })
})
