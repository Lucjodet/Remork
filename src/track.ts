// The chosen track: its centre line, widths and surfaces. Everything else (road
// mesh, walls, laps, minimap, autopilot) derives from the control points in
// courses.ts. The choice is made once, when the page loads.
import { CatmullRomCurve3, Vector3 } from 'three'
import { courses, type Course } from './courses'
import { readSaved } from './storage'
import { abs, clamp, hypot, lerp, random, sign } from './math'

export type Surface = 'stone' | 'dirt' | 'mud' | 'grass'
export const surfaces: Record<Surface, { grip: number; drag: number; color: number }> = {
  stone: { grip: 1, drag: 0, color: 0xb9ab95 },
  dirt: { grip: 0.84, drag: 0.03, color: 0xb0764c },
  mud: { grip: 0.66, drag: 0.09, color: 0x6e4c35 },
  grass: { grip: 0.7, drag: 0.32, color: 0x7f8a4c },
}

export const trackKey = 'remork.track'
function pick(): Course {
  // Tests name a track on globalThis; the page reads ?track= or the saved choice.
  const query = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('track')
  const id = (globalThis as { remorkTrack?: string }).remorkTrack ?? query ?? readSaved(trackKey)
  return typeof id === 'string' && Object.hasOwn(courses, id) ? courses[id as keyof typeof courses] : courses.bayon
}
export const course = pick()
const { knots } = course

export const spacing = 0.5
export interface Sample {
  x: number
  z: number
  tx: number
  tz: number
  half: number
  /** Ground between the edge of the road and the wall. */
  verge: number
  surface: Surface
  name: string
  /** Signed curvature in 1/m, positive for a left turn. */
  bend: number
}
export interface Circle {
  x: number
  z: number
  r: number
  kind: 'stall' | 'trunk'
}
/** Where a point lies along the track. `off` is metres left of the centre line. */
export interface Spot {
  i: number
  s: number
  off: number
}

/** A course as a line to draw, with the box it fits in. */
export function outline({ knots }: Course) {
  const p = new CatmullRomCurve3(knots.map(([x, z]) => new Vector3(x, 0, z)), true, 'centripetal').getPoints(140)
  const xs = p.map((v) => v.x), zs = p.map((v) => v.z), edge = 16, left = Math.min(...xs) - edge, top = Math.min(...zs) - edge
  return {
    d: `M${p.map((v) => `${v.x.toFixed(1)} ${v.z.toFixed(1)}`).join('L')}Z`,
    box: [left, top, Math.max(...xs) + edge - left, Math.max(...zs) + edge - top].map(Math.round).join(' '),
  }
}

function build() {
  const curve = new CatmullRomCurve3(
    knots.map(([x, z]) => new Vector3(x, 0, z)),
    true,
    'centripetal',
  )
  curve.arcLengthDivisions = 4000
  const count = Math.round(curve.getLength() / spacing)
  const points = curve.getSpacedPoints(count).slice(0, count)
  const samples: Sample[] = points.map((p, i) => {
    const a = points[(i + count - 1) % count],
      b = points[(i + 1) % count]
    const d = hypot(b.x - a.x, b.z - a.z)
    return { x: p.x, z: p.z, tx: (b.x - a.x) / d, tz: (b.z - a.z) / d, half: 0, verge: 0, surface: 'stone', name: '', bend: 0 }
  })
  const starts = knots.map(([x, z]) => {
    let best = 0
    points.forEach((p, i) => {
      if (hypot(p.x - x, p.z - z) < hypot(points[best].x - x, points[best].z - z)) best = i
    })
    return best
  })
  let half = 6,
    verge = 2.6,
    surface: Surface = 'stone',
    name = ''
  knots.forEach((k, n) => {
    half = k[2] ?? half
    verge = k[5] ?? verge
    surface = k[3] ?? surface
    name = k[4] ?? name
    const end = n + 1 < knots.length ? starts[n + 1] : count
    for (let i = starts[n]; i < end; i++) Object.assign(samples[i], { half, verge, surface, name })
  })
  // Ease changes of width so walls have no steps.
  const reach = course.ease / spacing
  const eased = samples.map((_, i) => {
    let half = 0, verge = 0
    for (let k = -reach; k <= reach; k++) {
      const p = samples[(i + k + count) % count]
      half += p.half
      verge += p.verge
    }
    return { half: half / (2 * reach + 1), verge: verge / (2 * reach + 1) }
  })
  samples.forEach((p, i) => {
    Object.assign(p, eased[i])
    const a = samples[(i + count - 4) % count],
      b = samples[(i + 4) % count]
    p.bend = Math.asin(clamp(a.tz * b.tx - a.tx * b.tz, -1, 1)) / (8 * spacing)
  })
  return samples
}

export const samples = build()
export const count = samples.length
export const length = count * spacing
export const at = (i: number) => samples[((Math.round(i) % count) + count) % count]
/** World position at distance `s`, `off` metres left of centre. */
export function point(s: number, off = 0) {
  const p = at(s / spacing)
  return { x: p.x + p.tz * off, z: p.z - p.tx * off }
}

/** Nearest place on the track. With a hint only the neighbourhood is searched. */
export function locate(x: number, z: number, hint?: number): Spot {
  let best = 0,
    dist = Infinity
  const from = hint === undefined ? 0 : hint - 30,
    to = hint === undefined ? count : hint + 31
  for (let i = from; i < to; i++) {
    const p = at(i),
      d = (p.x - x) ** 2 + (p.z - z) ** 2
    if (d < dist) {
      dist = d
      best = (i + count) % count
    }
  }
  const p = samples[best]
  const dx = x - p.x,
    dz = z - p.z
  return {
    i: best,
    s: (best * spacing + clamp(dx * p.tx + dz * p.tz, -spacing, spacing) + length) % length,
    off: dx * p.tz - dz * p.tx,
  }
}
export function surfaceAt(spot: Spot): Surface {
  const p = samples[spot.i]
  return abs(spot.off) > p.half ? 'grass' : p.surface
}

// Obstacles come from the setting: stalls narrow the market from alternating
// sides, and trunks stand in the verge through the jungle.
function scatter() {
  const list: Circle[] = []
  const rnd = random(1296)
  const run = (name: string) => {
    const first = samples.findIndex((p) => p.name === name)
    let n = 0
    while (at(first + n).name === name) n++
    return { from: first * spacing, len: n * spacing }
  }
  let side = 1
  const market = run(course.stalls.zone)
  for (let d = course.stalls.from; d < market.len - 4; d += course.stalls.gap) {
    const p = at((market.from + d) / spacing)
    list.push({ ...point(market.from + d, side * (p.half - 0.6)), r: 1.35, kind: 'stall' })
    list.push({ ...point(market.from + d + 3.6, side * (p.half + 0.5)), r: 1.35, kind: 'stall' })
    side = -side
  }
  for (const name of course.trunks) {
    const zone = run(name)
    for (let d = 6; d < zone.len - 4; d += 8 + 7 * rnd()) {
      const p = at((zone.from + d) / spacing)
      const where = sign(rnd() - 0.5) * lerp(p.half + 0.7, p.half + p.verge - 0.4, rnd())
      list.push({ ...point(zone.from + d, where), r: 0.55, kind: 'trunk' })
    }
  }
  return list
}
export const obstacles = scatter()
