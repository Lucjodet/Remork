// Fruit thrown by the passengers: who they aim at, how it flies and what it
// does. No drawing here; src/orchard.ts shows it.
import { abs, clamp, cos, hypot, max, sign, sin } from './math'
import { axle, speedOf, type Remork } from './remork'
import { length, locate, obstacles, point } from './track'

export const kinds = ['mango', 'dragonfruit', 'coconut'] as const
export const basket = 5 // most fruit a remork carries
export const windup = 0.24 // seconds from the call to the fruit leaving the hand
export const swing = 0.62 // and to the arm being back
const gravity = 9.81
/** How far passengers throw, in metres along the road. */
export const reach = { ahead: 30, behind: 15, near: 3.5 }
/** Nobody throws in the first seconds, while the grid spreads out. */
export const opening = 3
/** Seconds of peace after being hit: by the player, and by a rival. Rivals are
 *  many, so their fruit would otherwise decide the race. */
export const mercy = 4.5, respite = 11

export interface Thrower { state: Remork; distance: number; finish: number | null; shield: number }
export interface Fruit<R> {
  kind: number
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  age: number
  by: R
  at: R
}
/** Where along the road a seller hands up another fruit. */
export const sellers = obstacles.filter((o) => o.kind === 'stall').map((o) => locate(o.x, o.z).s).sort((a, b) => a - b).filter((s, i, all) => !i || s - all[i - 1] > 6)

/** The best target: the nearest one ahead, or failing that the nearest behind. */
export function target<R extends Thrower>(me: R, all: R[]): R | null {
  let best: R | null = null, near = Infinity
  for (const o of all) {
    if (o === me || o.finish !== null || o.shield > 0) continue
    const d = o.distance - me.distance
    if (abs(d) < reach.near ? abs(o.state.spot.off - me.state.spot.off) < 1.2 : d > reach.ahead || d < -reach.behind) continue
    // Someone behind counts as much further away.
    const far = d > -reach.near ? abs(d) : 40 - d
    if (far < near) { near = far; best = o }
  }
  return best
}
/** The hand of a passenger, or of whoever is in the stroller, as they let go; `side` is 1 for the left seat. */
export function hand(r: Remork, side: number) {
  if (r.single) {
    const s = sin(r.heading), c = cos(r.heading), back = 0.2
    return { x: r.x + c * 0.24 * side - s * back, y: r.height + 1.18, z: r.z - s * 0.24 * side - c * back }
  }
  const a = axle(r)
  return { x: a.x + cos(r.tow) * 0.7 * side - sin(r.tow) * 0.38, y: r.height + 1.78, z: a.z - sin(r.tow) * 0.7 * side - cos(r.tow) * 0.38 }
}
/** Throw so the fruit lands where the target will be if they hold their line. */
export function launch<R extends Thrower>(by: R, at: R, side: number, kind: number, wideX = 0, wideS = 0): Fruit<R> {
  const from = hand(by.state, side), { spot } = at.state, v = speedOf(at.state)
  const now = hypot(at.state.x - from.x, at.state.z - from.z), time = clamp(now / 24, 0.3, 1.05)
  const p = point((spot.s + v * time - 1 + wideS + length) % length, spot.off + wideX)
  return { kind, ...from, vx: (p.x - from.x) / time, vy: (1.15 - from.y) / time + 0.5 * gravity * time, vz: (p.z - from.z) / time, age: 0, by, at }
}
/** Move a fruit on. Returns whoever it hit, 'ground' when it lands, or null. */
export function fly<R extends Thrower>(f: Fruit<R>, all: R[], dt: number): R | 'ground' | null {
  f.age += dt
  f.x += f.vx * dt
  f.y += f.vy * dt - 0.5 * gravity * dt * dt
  f.z += f.vz * dt
  f.vy -= gravity * dt
  for (const o of all) {
    const y = f.y - o.state.height
    const { single } = o.state
    if (o === f.by || o.finish !== null || y < 0 || y >= (single ? 1.6 : 2.35)) continue
    const a = axle(o.state)
    if (hypot(f.x - o.state.x, f.z - o.state.z) < 0.8 && y < 1.9 || hypot(f.x - a.x, f.z - a.z) < (single ? 0.8 : 1.15)) return o
  }
  return f.y <= 0.08 ? 'ground' : null
}
/** Knock a remork off its line, towards the nearer edge of the road. */
export function knock(r: Remork, vx: number, vz: number, seconds: number) {
  const off = r.spot.off, p = point(r.spot.s)
  const across = (vx * (point(r.spot.s, 1).x - p.x) + vz * (point(r.spot.s, 1).z - p.z))
  r.swerve = (abs(off) > 0.7 ? sign(off) : sign(across) || 1) * seconds
  r.meter = max(0, r.meter - 0.12)
  r.drift = 0
}
