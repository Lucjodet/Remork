import { describe, expect, it } from 'vitest'
import { autopilot } from '../src/autopilot'
import { basket, mercy, sellers, target } from '../src/fruit'
import { abs } from '../src/math'
import { Laps } from '../src/laps'
import { put, Race, type Racer } from '../src/race'
import { speedOf } from '../src/remork'
import type { Level } from '../src/rivals'
import { length, samples } from '../src/track'
import { defaults } from '../src/tuning'

const dt = 1 / 120
const place = (r: Racer, s: number, off: number, speed: number) => {
  r.state = put(s, off)
  r.state.vx = Math.sin(r.state.heading) * speed
  r.state.vz = Math.cos(r.state.heading) * speed
  r.before = { ...r.state }
  r.laps = new Laps(s)
}
/** The player with one rival `gap` metres ahead and everyone else far away. */
function duel(gap: number, speed = 16, s = length - 60) {
  const race = new Race({ ...defaults }, false)
  race.countdown = 0
  race.time = 5
  race.racers.forEach((r, i) => place(r, i < 2 ? s + i * gap : 120 + i * 12, i < 2 ? 0 : 1, i < 2 ? speed : 0))
  race.rivals.forEach((r) => (r.patience = 1e9))
  return race
}
const drive = (race: Race, seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds; t += dt) {
    race.tick(autopilot(race.me.state, race.me.tuning), dt)
    each?.()
  }
}

describe('throwing', () => {
  it.each([6, 12, 20, 27])('hits a rival %i m ahead on the straight and pushes them off the road', (gap) => {
    const race = duel(gap), [them] = race.rivals
    expect(race.mark).toBe(them)
    expect(race.toss(race.me)).toBe(true)
    let wide = 0
    drive(race, 3, () => (wide = Math.max(wide, abs(them.state.spot.off) - samples[them.state.spot.i].half)))
    expect(them.splats).toBe(1)
    expect(wide).toBeGreaterThan(0)
    expect(race.tips).toBeGreaterThan(0.49)
  })
  it('reaches a rival close behind, but prefers one ahead', () => {
    const race = duel(-9), [them, other] = race.rivals
    expect(race.mark).toBe(them)
    race.toss(race.me)
    drive(race, 2)
    expect(them.splats).toBe(1)
    place(other, race.me.state.spot.s + 18, 0, 16)
    expect(target(race.me, race.racers)).toBe(other)
  })
  it('uses up the basket, one arm at a time', () => {
    const race = duel(14)
    expect(race.toss(race.me)).toBe(true)
    expect(race.toss(race.me)).toBe(false)
    expect(race.me.fruit).toBe(2)
    race.me.since = Infinity
    race.me.fruit = 0
    expect(race.toss(race.me)).toBe(false)
  })
  it('spares anyone who was just hit', () => {
    const race = duel(12), [them] = race.rivals
    race.toss(race.me)
    drive(race, 1.2)
    expect(them.splats).toBe(1)
    expect(them.shield).toBeGreaterThan(mercy - 1.2)
    expect(race.mark).not.toBe(them)
  })
  it('needs a target, a race and a start', () => {
    expect(new Race({ ...defaults }, true).toss(new Race({ ...defaults }, true).me)).toBe(false)
    const early = new Race({ ...defaults }, false)
    early.countdown = 0
    expect(early.toss(early.me)).toBe(false)
    const alone = duel(60)
    expect(alone.toss(alone.me)).toBe(false)
    expect(alone.me.fruit).toBe(3)
  })
})
it('hands up a fruit at every stall until the basket is full', () => {
  expect(sellers.length).toBeGreaterThan(1)
  const race = duel(60, 12, sellers[0] - 5)
  race.me.fruit = basket - 1
  drive(race, 6)
  expect(race.me.fruit).toBe(basket)
})
it.each(['gentle', 'fair', 'fierce'] as Level[])('lets the rivals throw back on %s, and they carry on', (level) => {
  const race = new Race({ ...defaults }, false, level)
  let thrown = 0, hits = 0, still = 0, longest = 0
  for (let i = 0; i < 300 / dt && race.racers.some((r) => r.finish === null); i++) {
    race.tick(autopilot(race.me.state, race.me.tuning), dt)
    thrown += race.news.filter((n) => n.what === 'throw').length
    hits += race.news.filter((n) => n.what === 'hit').length
    still = race.time > 5 && race.me.finish === null && speedOf(race.me.state) < 3 ? still + dt : 0
    longest = Math.max(longest, still)
  }
  if (import.meta.env.VITE_SHOW) console.log(level, { thrown, hits, longest, splats: race.racers.map((r) => r.name + r.splats).join(' '), spread: race.order()[5].finish! - race.order()[0].finish!, place: race.place(), time: race.me.finish })
  expect(thrown).toBeGreaterThan(2)
  expect(hits).toBeGreaterThan(0)
  expect(race.racers.every((r) => r.finish !== null)).toBe(true)
  expect(longest).toBeLessThan(2)
})
