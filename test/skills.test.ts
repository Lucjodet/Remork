import { describe, expect, it } from 'vitest'
import { cast } from '../src/drivers'
import { abs, atan2 } from '../src/math'
import { put, Race } from '../src/race'
import { idle, speedOf, step, type Input } from '../src/remork'
import { handling, ratings, stock, wild, type Skill } from '../src/skills'
import { defaults, hitchLimit, ranges, type Tuning } from '../src/tuning'

const dt = 1 / 120
const skill = (name: string) => cast.find((d) => d.name === name)!.skill
const tuned = (s: Skill) => handling(defaults, s, { ...defaults })
const plain: Skill = { id: '', rated: { speed: 3, pickup: 3, corners: 3, steady: 3, fruit: 3 }, special: '', does: '' }
/** A race under way with this driver, everyone else far off. */
function alone(s: Skill | null, solo = true) {
  const race = new Race({ ...defaults }, solo, 'fair', null, s)
  race.countdown = 0
  race.me.state = { ...put(205), meter: race.me.state.meter }
  return race
}
function run(race: Race, seconds: number, input: Partial<Input>) {
  for (let i = 0; i < seconds / dt; i++) race.tick({ ...idle, ...input }, dt)
  return race.me.state
}

describe('ratings', () => {
  it('share out the same points, with a clear strength and a clear weakness each', () => {
    for (const { skill: s } of cast) {
      const all = ratings.map((r) => s.rated[r])
      expect(all.reduce((a, b) => a + b)).toBe(15)
      expect(all.filter((v) => v === 5)).toHaveLength(1)
      expect(Math.min(...all)).toBeLessThan(3)
      expect(all.every((v) => v >= 1 && v <= 5)).toBe(true)
    }
  })
  it('leave no strength out, and give everyone a different special skill', () => {
    expect(new Set(cast.map((d) => ratings.find((r) => d.skill.rated[r] === 5))).size).toBe(5)
    expect(new Set(cast.map((d) => d.skill.id)).size).toBe(cast.length)
  })
  it('of 3 all round are the standard remork, and the original is left alone', () => {
    const base = { ...defaults }
    expect(handling(base, plain, { ...defaults })).toEqual(defaults)
    handling(base, skill('Visoth'), { ...defaults })
    expect(base).toEqual(defaults)
  })
  it('do not add up from one step to the next', () => {
    const race = alone(skill('Visoth'))
    run(race, 1, { throttle: 1 })
    expect(race.me.tuning).toEqual(tuned(skill('Visoth')))
  })
  it('keep the jackknife angle reachable at the highest setting', () => {
    const base = { ...defaults, jackknife: ranges.jackknife[1] }
    expect(base.jackknife).toBe(hitchLimit)
    expect(handling(base, skill('Kosal'), { ...base }).jackknife).toBe(hitchLimit)
    expect(handling(base, skill('Sotheara'), { ...base }).jackknife).toBeLessThan(hitchLimit)
  })
  it('can be felt: top speed, pickup, corners and the carriage', () => {
    const fast = (s: Skill, seconds: number) => speedOf(run(alone(s), seconds, { throttle: 1 }))
    expect(fast(skill('Oddom'), 1)).toBeGreaterThan(fast(skill('Kosal'), 1) * 1.15)
    expect(tuned(skill('Visoth')).topSpeed).toBeGreaterThan(tuned(skill('Sophak')).topSpeed)
    const turned = (t: Tuning) => {
      const r = put(205)
      r.vx = Math.sin(r.heading) * 18; r.vz = Math.cos(r.heading) * 18
      const from = atan2(r.vx, r.vz)
      for (let i = 0; i < 0.6 / dt; i++) step(r, { ...idle, throttle: 1, steer: 1 }, t, dt)
      return abs(atan2(r.vx, r.vz) - from)
    }
    expect(turned(tuned(skill('Sophak')))).toBeGreaterThan(turned(tuned(skill('Visoth'))) * 1.08)
    const swing = (t: Tuning) => {
      const r = put(205)
      r.vx = Math.sin(r.heading) * 18; r.vz = Math.cos(r.heading) * 18
      let most = 0
      for (let i = 0; i < 0.9 / dt; i++) { step(r, { ...idle, throttle: 1, steer: 1, drift: true }, t, dt); most = Math.max(most, abs(r.slide)) }
      return most
    }
    expect(swing(tuned(skill('Oddom')))).toBeGreaterThan(swing(tuned(skill('Kosal'))) * 2)
  })
  it('set the basket and the aim', () => {
    expect(new Race({ ...defaults }, false, 'fair', null, skill('Sotheara')).me.fruit).toBe(5)
    expect(new Race({ ...defaults }, false, 'fair', null, skill('Sophak')).me.fruit).toBe(2)
    expect(stock(null)).toBe(3)
    expect(wild(skill('Sotheara'))).toBeLessThan(wild(null))
    expect(wild(skill('Sophak'))).toBeGreaterThan(wild(null))
  })
  it('leave the rivals as they were', () => {
    const race = new Race({ ...defaults }, false, 'fair', null, skill('Sotheara'))
    for (const r of race.rivals) expect([r.skill, r.fruit, r.state.meter]).toEqual([null, 2, 0.35])
  })
})

describe('special skills', () => {
  it('Kosal comes round from fruit and crashes in half the time', () => {
    const lost = (s: Skill | null) => {
      const race = alone(s); race.me.state.dazed = 0.35
      let n = 0
      while (race.me.state.dazed > 0) { race.tick(idle, dt); n++ }
      return n * dt
    }
    expect(lost(skill('Kosal')) / lost(null)).toBeCloseTo(0.5, 1)
  })
  it('Sotheara fills the boost half as fast again', () => {
    const filled = (s: Skill | null) => { const race = alone(s), had = race.me.state.meter; return run(race, 2.5, { throttle: 1 }).meter - had }
    expect(filled(skill('Sotheara')) / filled({ ...skill('Sotheara'), tips: 1 })).toBeCloseTo(1.5, 2)
  })
  it('Sophak keeps more speed on grass, and only there', () => {
    const after = (off: number, grass: number) => {
      const r = put(205, off)
      r.vx = Math.sin(r.heading) * 16; r.vz = Math.cos(r.heading) * 16
      for (let i = 0; i < 0.5 / dt; i++) step(r, idle, { ...defaults, grass }, dt)
      return speedOf(r)
    }
    expect(tuned(skill('Sophak')).grass).toBeLessThan(0.5)
    const edge = 7.4 // past the paving
    expect(after(edge, 0.3)).toBeGreaterThan(after(edge, 1) + 0.8)
    expect(after(0, 0.3)).toBe(after(0, 1))
  })
  it('Oddom starts with a full tank', () => {
    expect(new Race({ ...defaults }, false, 'fair', null, skill('Oddom')).me.state.meter).toBe(1)
    expect(new Race({ ...defaults }, false).me.state.meter).toBe(0.35)
  })
  it('Visoth gets a third more out of the boost', () => {
    const lasts = (s: Skill) => {
      const race = alone(s)
      race.me.state.meter = 0.4
      run(race, 1, { throttle: 1 })
      race.me.state.meter = 0.4
      let n = 0
      while (n < 400 && race.me.state.meter > 0.01) { race.tick({ ...idle, throttle: 1, boost: true }, dt); n++ }
      return n * dt
    }
    expect(lasts(skill('Visoth')) / lasts({ ...skill('Visoth'), burn: 1 })).toBeCloseTo(4 / 3, 1)
  })
})
