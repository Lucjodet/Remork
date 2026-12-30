// One run on the track: a race of six, or a time trial alone. Rivals take the
// places on the grid that players leave free.
// No drawing and no sound here, so whole races can be tested in a moment.
import { basket, fly, kinds, knock, launch, mercy, opening, respite, sellers, swing, target, windup, type Fruit } from './fruit'
import type { Trick } from './jump'
import { Laps } from './laps'
import { line } from './line'
import { atan2, clamp, hypot, max, min, random } from './math'
import { bump, idle, spawn, speedOf, step, type Input, type Remork } from './remork'
import { drive, drivers, levels, mind, type Driver, type Level, type Mind } from './rivals'
import { course, at, length, point, spacing, surfaceAt } from './track'
import { handling, stock, wild, type Skill } from './skills'
import type { Tuning } from './tuning'

export const lapsToRun = 3
export const facing = (s: number) => {
  const p = at(s / spacing)
  return atan2(p.tx, p.tz)
}
export const put = (s: number, off = 0, single = false) => {
  const p = point(s, off)
  return spawn(p.x, p.z, facing(s), single)
}
export interface Racer {
  name: string
  color: number
  state: Remork
  before: Remork
  laps: Laps
  finish: number | null // race time
  driver: Driver | null // null for a player
  mind: Mind
  skill: Skill | null // a player's; rivals have habits instead
  tuning: Tuning
  stuck: number
  hits: number
  fruit: number // left in the basket
  since: number // seconds since the passengers last began a throw
  side: number // which of them: 1 left, -1 right
  kind: number // of fruit, now in the hand
  aim: Racer | null // who that throw is meant for
  shield: number // seconds during which nobody throws at them
  patience: number // a rival's wait until the next throw
  splats: number // times hit by fruit
  tips: number // dollars from the passengers
  /** A player's trick on the touchdown step, including misses. */
  landing: { trick: Trick; tip: number } | null
  lapped: number | null // the lap time, on the step that ends a lap
  readonly distance: number
}
export const grid = 6 // places at the start
const you: Driver = { name: 'You', color: 0xc2402f, corner: 0.9, pace: 1, react: 0, boost: 2, guard: 0, wander: 0, slides: false }

/** What happened to the fruit in the last step, for pictures and sound. */
export type News = { what: 'throw' | 'hit' | 'ground' | 'restock'; by: Racer; at: Racer; x: number; y: number; z: number; vx: number; vz: number; kind: number }

export class Race {
  readonly racers: Racer[]
  /** The people at the controls. */
  readonly players: Racer[]
  /** The first of them. */
  readonly me: Racer
  readonly rivals: Racer[]
  /** Seconds until the start; counts down to 0. */
  countdown: number
  time = 0 // since the start
  /** Fruit in the air. */
  readonly fruits: Fruit<Racer>[] = []
  news: News[] = []
  /** Who knocked into whom in the last step. */
  bumps: [Racer, Racer][] = []
  private readonly chance = random(41)
  private readonly held: number[] = [] // seconds in contact, for each pair
  private knock = -1
  private readonly level: (typeof levels)[Level]

  constructor(private readonly tuning: Tuning, readonly solo: boolean, level: Level = 'fair', best: number | null = null, skill: Skill | null = null, more: (Skill | null)[] = []) {
    this.level = levels[level]
    this.countdown = solo ? 0 : 3.6
    const make = (driver: Driver | null, slot: number, own: Skill | null, back = slot): Racer => {
      const s = length - (solo ? 14 : 8 + back * 3.9), state = put(s, solo ? 0 : slot % 2 ? -2.3 : 2.3, own?.single)
      const laps = new Laps(state.spot.s, driver ? null : best)
      state.meter = own?.tank ?? state.meter
      return {
        name: driver?.name ?? 'You', color: (driver ?? you).color, state, before: { ...state }, laps,
        finish: null, driver, mind: mind(), skill: own, tuning: driver || own ? { ...tuning } : tuning, stuck: 0, hits: 0,
        fruit: driver ? 2 : stock(own), since: Infinity, side: 1, kind: 0, aim: null, shield: 0, patience: 9 + slot * 2.5, splats: 0,
        tips: 0, landing: null, lapped: null,
        get distance() { return this.laps.distance },
      }
    }
    // The quickest rivals start in front and the players start last, in level pairs.
    const skills = [skill, ...more], ahead = solo ? 0 : grid - skills.length
    this.rivals = solo ? [] : drivers.slice(0, ahead).map((d, i) => make(d, i, null))
    this.players = skills.map((own, i) => make(null, ahead + i, own, skills.length > 1 ? ahead + Math.floor(i / 2) * 2 + 0.5 : ahead))
    this.me = this.players[0]
    this.racers = [...this.players, ...this.rivals]
  }

  get tips() { return this.me.tips }
  get landing() { return this.me.landing }
  /** Nobody is left at the controls. */
  get over() { return this.players.every((p) => p.finish !== null) }
  get running() { return this.countdown <= 0 }
  /** Everyone, first to last. */
  order() {
    return [...this.racers].sort((a, b) => (a.finish ?? Infinity) - (b.finish ?? Infinity) || b.distance - a.distance)
  }
  place(r: Racer = this.me) { return this.order().indexOf(r) + 1 }

  /** Set a racer back on the road, standing still. */
  recover(r: Racer) {
    const { meter, spot, single } = r.state
    const clear = (s: number) => this.racers.every((o) => o === r || hypot(o.state.x - point(s).x, o.state.z - point(s).z) > 5)
    let s = spot.s
    for (let k = 0; k < 8 && !clear(s); k++) s = (s - 5 + length) % length
    r.state = put(s, r.driver ? line[Math.round(s / spacing) % line.length] : 0, single)
    r.state.meter = meter
    r.before = { ...r.state }
    r.stuck = 0
  }

  /** Who a player's passengers would throw at now. */
  aim(r: Racer) { return this.solo || !this.running || this.time < opening || r.finish !== null ? null : target(r, this.racers) }
  get mark() { return this.aim(this.me) }
  /** Ask a racer's passengers to throw. False when they cannot. */
  toss(r: Racer): boolean {
    if (this.solo || !this.running || this.time < opening || r.finish !== null || !r.fruit || r.since < swing) return false
    const at = target(r, this.racers)
    if (!at) return false
    r.fruit--
    r.since = 0
    r.aim = at
    r.kind = Math.floor(this.chance() * kinds.length)
    // The passenger on the target's side throws. Only one of the rivals' does.
    r.side = r.driver ? -1 : at.state.spot.off >= r.state.spot.off ? 1 : -1
    return true
  }
  private orchard(dt: number) {
    const tell = (what: News['what'], by: Racer, at: Racer, f: { x: number; y: number; z: number; vx: number; vz: number; kind: number }) =>
      this.news.push({ what, by, at, x: f.x, y: f.y, z: f.z, vx: f.vx, vz: f.vz, kind: f.kind })
    for (const r of this.racers) {
      r.shield = max(0, r.shield - dt)
      const was = r.since
      r.since += dt
      if (r.aim && was < windup && r.since >= windup) {
        const miss = r.driver ? this.level.wild : wild(r.skill), spread = () => (this.chance() + this.chance() - 1) * miss
        const f = launch(r, r.aim, r.side, r.kind, spread(), spread() * 1.5)
        this.fruits.push(f)
        tell('throw', r, r.aim, f)
        r.aim = null
      }
      // Sellers hand up fruit as a remork goes by.
      const s = r.state.spot.s, last = r.before.spot.s
      if (r.fruit < basket && r.finish === null && s > last && s - last < 5 && sellers.some((q) => last < q && q <= s)) {
        r.fruit++
        tell('restock', r, r, { x: r.state.x, y: 1.2, z: r.state.z, vx: 0, vz: 0, kind: 0 })
      }
      if (!r.driver || r.finish !== null) continue
      r.patience -= dt * this.level.throws
      if (r.patience > 0 || !r.fruit) continue
      const at = target(r, this.racers)
      // One fruit at a time for each target, and none in the first seconds.
      const busy = at && (this.fruits.some((f) => f.at === at) || this.racers.some((o) => o.aim === at))
      if (at && !busy && this.toss(r)) r.patience = (at.driver ? 17 : 7) + 10 * this.chance()
      else r.patience = 0.5
    }
    for (let i = this.fruits.length - 1; i >= 0; i--) {
      const f = this.fruits[i], hit = fly(f, this.racers, dt)
      if (!hit) continue
      this.fruits.splice(i, 1)
      // A second fruit on someone already hit only makes a mess.
      if (hit === 'ground' || hit.shield > 0) tell('ground', f.by, f.at, f)
      else {
        tell('hit', f.by, hit, f)
        knock(hit.state, f.vx, f.vz, hit.driver ? 1.6 : 0.95 * (hit.skill?.daze ?? 1))
        hit.shield = f.by.driver ? respite : mercy
        hit.splats++
        if (!f.by.driver && f.by.finish === null) {
          f.by.tips += 0.5
          f.by.state.meter = min(1, f.by.state.meter + 0.1)
        }
      }
    }
  }

  /** One physics step, with the controls of each player in turn. Returns the
   *  first player's lap time when a lap ends. */
  tick(input: Input | Input[], dt: number): number | null {
    const inputs = Array.isArray(input) ? input : [input]
    this.news = []
    this.bumps = []
    for (const r of this.racers) {
      r.before = { ...r.state }
      r.landing = r.lapped = null
    }
    if (this.countdown > 0) {
      this.countdown = max(0, this.countdown - dt)
      return null
    }
    this.time += dt
    this.racers.forEach((r, i) => { r.lapped = this.move(r, r.driver || r.finish !== null ? null : inputs[i] ?? idle, dt) })
    for (let i = 0; i < this.racers.length; i++)
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i], b = this.racers[j]
        // A pair that stays locked together may pass through each other.
        const key = i * 8 + j, held = this.held[key] ?? 0
        const hit = bump(a.state, b.state, held < 0.5)
        this.held[key] = hit < 0 ? 0 : held + dt
        if (hit > 2.5 && this.time - this.knock > 0.3) {
          this.knock = this.time
          a.hits++
          b.hits++
          this.bumps.push([a, b])
        }
      }
    if (!this.solo) this.orchard(dt)
    // Judge after all contacts, including a fruit hit on the landing step.
    for (const r of this.racers) {
      const { state, before, skill, driver, finish } = r
      const rough = state.impact > 2.5 || state.swerve || state.jack || state.dazed > 0
      if (state.flight && rough) state.flight.spoiled = true
      const f = before.flight
      if (!f?.trick || state.flight || finish !== null) continue
      const clean = !f.spoiled && !rough && surfaceAt(state.spot) !== 'grass' && surfaceAt(state.towSpot) !== 'grass'
      const reward = clean ? 0.25 * (skill?.tips ?? 1) : 0
      if (!driver) r.landing = { trick: f.trick, tip: reward * 3 }
      state.meter = min(1, state.meter + reward)
    }
    for (const p of this.players) {
      if (p.finish !== null) continue
      const { state, before, landing } = p
      // Pay for the trick even when the boost tank is full.
      const earned = landing?.tip ?? max(0, state.meter - before.meter) * 3
      p.tips = max(0, p.tips + earned - (state.impact > 2.5 ? 0.06 * state.impact : 0))
    }
    return this.me.lapped
  }

  private move(r: Racer, input: Input | null, dt: number) {
    if (!input) {
      const who = r.driver ?? you
      if (r.driver) {
        // Mild catch-up with the nearest player: rivals ease off in front and push from behind.
        let gap = Infinity
        for (const p of this.players) if (p.finish === null && Math.abs(r.distance - p.distance) < Math.abs(gap)) gap = r.distance - p.distance
        const lead = r.finish === null && gap < Infinity ? clamp(gap / 70, -1, 1) : 0
        const pace = who.pace * this.level.pace * course.pace * (1 - lead * this.level.chase) * (r.finish === null ? 1 : 0.75)
        r.tuning.topSpeed = this.tuning.topSpeed * pace
        r.tuning.boostSpeed = this.tuning.boostSpeed * min(1, pace)
        r.tuning.engine = this.tuning.engine * min(1.05, pace)
        input = this.time < who.react ? idle : drive(who, r, this.racers, r.mind, r.tuning, pace, this.time, dt)
      } else input = drive(who, r, this.racers, r.mind, r.tuning, 0.8, this.time, dt)
      if (r.finish !== null) input = { ...input, boost: false, throttle: input.throttle * 0.7 }
    }
    const { skill, state } = r, had = state.meter
    if (skill) handling(this.tuning, skill, r.tuning)
    step(state, input, r.tuning, dt)
    if (skill) {
      const more = state.meter - had
      if (more > 0) state.meter = min(1, had + more * (skill.tips ?? 1))
      else if (state.boosting && state.impact <= 2.5) state.meter = had + more * (skill.burn ?? 1)
      // Someone who comes round sooner spends the time faster.
      if (state.dazed > 0) state.dazed -= dt * (1 / (skill.daze ?? 1) - 1)
    }
    // Rivals, and a player pushing against something, are put back on the road.
    if (r.driver || r.finish !== null || (!this.solo && input.throttle > 0.5)) {
      r.stuck = speedOf(r.state) < 1.2 ? r.stuck + dt : 0
      if (r.stuck > 1.5) this.recover(r)
    }
    const lap = r.laps.update(r.state.spot.s, dt)
    if (!this.solo && r.finish === null && r.laps.times.length >= lapsToRun) r.finish = this.time
    return lap
  }
}
export const ordinal = (n: number) => n + (['', 'st', 'nd', 'rd'][n] ?? 'th')
