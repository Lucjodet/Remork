import { describe, expect, it, vi } from 'vitest'
import { fly, hand } from '../src/fruit'
import { pack, replay, Tape, unpack } from '../src/ghost'
import { level, ramp } from '../src/jump'
import { put, Race } from '../src/race'
import { bump, idle, speedOf } from '../src/remork'
import { course, surfaceAt } from '../src/track'
import { defaults } from '../src/tuning'

const dt = 1 / 120
const go = { ...idle, throttle: 1 }
function approach(speed = 21, off = 0) {
  const race = new Race({ ...defaults }, true)
  const r = race.me.state = put(course.jump - 4, off)
  r.hx = r.vx = Math.sin(r.heading) * speed
  r.hz = r.vz = Math.cos(r.heading) * speed
  return race
}
function takeoff(race: Race) {
  for (let i = 0; i < 240 && !race.me.state.flight; i++) race.tick(go, dt)
  expect(race.me.state.flight).toBeTruthy()
}
function land(race: Race) {
  for (let i = 0; i < 240 && race.me.state.flight; i++) race.tick(go, dt)
  expect(race.me.state).toMatchObject({ flight: null, ...level })
}

describe('the jump', () => {
  it('can be bypassed and does not launch in reverse', () => {
    const wide = approach(21, ramp.half + 1), backwards = approach(-4)
    for (let i = 0; i < 120; i++) {
      wide.tick(go, dt)
      backwards.tick({ ...idle, brake: 1 }, dt)
      expect(wide.me.state.height).toBe(0)
      expect(backwards.me.state.flight).toBeNull()
    }
    expect(wide.me.state.spot.s).toBeGreaterThan(course.jump)
  })

  it('carries speed through the air and gives a faster run more airtime', () => {
    const fast = approach(), slow = approach(9)
    takeoff(fast)
    takeoff(slow)
    const r = fast.me.state, speed = speedOf(r)
    expect(r.flight!.duration).toBeGreaterThan(slow.me.state.flight!.duration)
    for (let i = 0; i < 75; i++) fast.tick({ ...idle, brake: 1, boost: true }, dt)
    expect(speedOf(r)).toBeCloseTo(speed)
    expect(r.height).toBeGreaterThan(3)
    land(fast)
    expect(fast.landing).toBeNull()
  })

  it.each([[1, 'Whip', 'twist'], [0, 'Backflip', 'pitch'], [-1, 'Barrel roll', 'bank']] as const)(
    'takes a tap on the ramp with steering %i, performs a %s and pays once', (steer, trick, axis) => {
      const race = approach(), r = race.me.state
      race.tick({ ...go, steer, drift: true }, dt)
      takeoff(race)
      const { meter } = r, { tips } = race
      expect(r.flight?.trick).toBe(trick)
      for (let i = 0; i < 85; i++) race.tick({ ...go, drift: true }, dt)
      expect(Math.abs(r[axis])).toBeGreaterThan(1)
      expect(r.meter).toBe(meter)
      land(race)
      expect(race.landing).toEqual({ trick, tip: 0.75 })
      expect(r.meter).toBeCloseTo(meter + 0.25)
      expect(race.tips).toBeCloseTo(tips + 0.75)
      race.tick(go, dt)
      expect(race.landing).toBeNull()
      expect(race.tips - tips).toBeLessThan(0.76)
    })

  it('allows an early airborne trick but ignores a late request', () => {
    for (const early of [true, false]) {
      const race = approach()
      takeoff(race)
      for (let i = 0; i < (early ? 34 : 130); i++) race.tick(go, dt)
      race.tick({ ...go, drift: true }, dt)
      expect(race.me.state.flight?.trick).toBe(early ? 'Backflip' : null)
      land(race)
    }
  })

  it('requires a landing on the road and pays tips even with a full tank', () => {
    const wide = approach(21, 2), full = approach()
    for (const race of [wide, full]) {
      takeoff(race)
      race.me.state.meter = 1
      race.tick({ ...go, drift: true }, dt)
    }
    const tips = full.tips
    land(full)
    expect(full.me.state.meter).toBe(1)
    expect(full.tips - tips).toBeCloseTo(0.75)
    for (let i = 0; i < 240 && wide.me.state.flight; i++) wide.tick({ ...go, steer: 1 }, dt)
    expect(surfaceAt(wide.me.state.spot)).toBe('grass')
    expect(wide.landing?.tip).toBe(0)
  })

  it('withholds the reward after a fruit hit and clears the trick on recovery', () => {
    const race = approach()
    takeoff(race)
    race.tick({ ...go, drift: true }, dt)
    const meter = race.me.state.meter
    race.me.state.swerve = 0.1
    land(race)
    expect(race.landing?.tip).toBe(0)
    expect(race.me.state.meter).toBe(meter)
    const reset = approach()
    takeoff(reset)
    reset.tick({ ...go, drift: true }, dt)
    reset.recover(reset.me)
    expect(reset.me.state).toMatchObject({ flight: null, queued: null, ...level })
  })

  it('clears another remork and low flying fruit', () => {
    const race = approach(), r = race.me.state
    takeoff(race)
    for (let i = 0; i < 85; i++) race.tick(go, dt)
    expect(bump(r, { ...r, height: 0 })).toBe(-1)
    const fruit = { by: { ...race.me }, at: race.me, kind: 0, age: 0, x: r.x, y: 1, z: r.z, vx: 0, vy: 0, vz: 0 }
    expect(fly(fruit, [race.me], dt)).toBeNull()
    fruit.y = hand(r, 1).y
    expect(fly(fruit, [race.me], dt)).toBe(race.me)
  })

  it('replays a flip across the angle wrap and accepts pre-jump ghosts', () => {
    const tape = new Tape(), r = approach().me.state
    tape.record(0, { ...r, height: 4, pitch: -3.1 })
    tape.record(0.05, { ...r, height: 4.2, pitch: 3.1 })
    const saved = pack(tape.finish(0.1, []))
    const mid = replay(unpack(saved)!, 0.025)!
    expect(mid.height).toBeCloseTo(4.1)
    expect(Math.abs(mid.pitch)).toBeCloseTo(Math.PI)
    const old = { ...saved, v: 1, data: saved.data.filter((_, i) => i % 9 < 5) }
    expect(replay(unpack(old)!, 0.025)).toMatchObject(level)
  })
})

it.each(['bayon', 'angkor', 'taprohm'])('has a clear run up and landing on %s', async (id) => {
  vi.resetModules()
  vi.stubGlobal('remorkTrack', id)
  try {
    const { course } = await import('../src/track')
    const { Race, put } = await import('../src/race')
    const race = new Race({ ...defaults }, true), r = race.me.state = put(course.jump - 9)
    r.hx = r.vx = Math.sin(r.heading) * 21
    r.hz = r.vz = Math.cos(r.heading) * 21
    for (let i = 0; i < 360 && !race.landing; i++) race.tick({ ...go, drift: true }, dt)
    expect(course.id).toBe(id)
    expect(race.landing?.tip).toBeGreaterThan(0)
  } finally {
    vi.unstubAllGlobals()
  }
})
