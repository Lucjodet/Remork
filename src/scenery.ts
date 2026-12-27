// Places everything along the track that does not come from a model file, and
// decides where trees and people stand.
import * as T from 'three'
import { stage } from './band'
import { gate } from './gate'
import { ground } from './ground'
import type { Site } from './jungle'
import { abs, atan2, hypot, PI, random, TAU } from './math'
import { jumpRamp } from './ramp'
import { rails } from './rails'
import { city, ruin } from './courses'
import { wet } from './moat'
import { stony } from './ruins'
import { at, course, length, locate, obstacles, point, samples, spacing } from './track'

function woods() {
  const rnd = random(2026), sites: Site[] = []
  const plant = (x: number, z: number, h: number) => sites.push({ x, z, height: h * 1.12, turn: (sites.length * 2.4) % TAU })
  for (const c of obstacles) if (c.kind === 'trunk') plant(c.x, c.z, 13 + 9 * rnd())
  let placed = 0
  if (course.id === 'bayon') for (let n = 0; n < 9000 && placed < 1100; n++) {
    const x = -190 + 450 * rnd(), z = -180 + 360 * rnd()
    if (x > -72 && x < 157 && z > -66 && z < 66) continue // the temple grounds stay open
    const spot = locate(x, z), gap = abs(spot.off) - samples[spot.i].half - samples[spot.i].verge
    if (gap < 1.6) continue
    const west = samples[spot.i].surface === 'dirt'
    // Thick beside the dirt, open beside the galleries, dense in the distance.
    if (rnd() > (west ? 0.95 : gap < 14 ? 0.3 : 0.75)) continue
    if (!west && spot.off > 0 && hypot(x, z) < 90) continue
    plant(x, z, 11 + 13 * rnd() + (gap > 25 ? 5 : 0))
    placed++
  }
  else if (course.id === 'taprohm') for (let n = 0; n < 16000 && placed < 1250; n++) {
    const x = -260 + 470 * rnd(), z = -170 + 370 * rnd()
    if (stony(x, z, 2.2) || ruin.giants.some(([, a, b]) => hypot(x - a, z - b) < 6)) continue
    if (hypot(x - stage.x, z - stage.z) < stage.radius + 2.5) continue
    const spot = locate(x, z), p = samples[spot.i], gap = abs(spot.off) - p.half - p.verge
    if (gap < 1.8) continue
    // The road runs with the temple on its right. Keep the stones in view, and
    // enough sky open on the left for the sun to reach them.
    const court = p.name === "Dancers' court"
    if (['Root gate', 'North gallery', "Dancers' court", 'East terrace'].includes(p.name) && gap < (spot.off < 0 || court ? 24 : 4)) continue
    if (['North gallery', 'Forest walk'].includes(p.name) && gap < 26 && rnd() > 0.4) continue
    if (x > ruin.gallery.west && x < ruin.gallery.east && z > ruin.gallery.north && z < ruin.gallery.south && rnd() > 0.35) continue
    // Thick inside the walls, where the jungle was left alone; a village side to the west.
    const inside = x > ruin.west && z < ruin.south
    if (rnd() > (inside ? 0.9 : p.name === 'Market' && gap < 14 ? 0.25 : 0.6)) continue
    plant(x, z, 11 + 13 * rnd() + (gap > 22 ? 6 : 0))
    placed++
  }
  else {
    // Tall trees in two lines along the avenue, as the real one has.
    for (let z = -30; z > -146; z -= 11.5) for (const s of [-1, 1]) plant(s * (11.6 + 1.2 * rnd()), z + 3 * rnd(), 23 + 7 * rnd())
    for (let n = 0; n < 16000 && placed < 1250; n++) {
      const x = -170 + 520 * rnd(), z = -300 + 590 * rnd()
      if (wet(x, z, 1.5)) continue
      // Clear of the walls and gates, and of the view up the avenue to Bayon.
      if (z < 0 !== z < 7 || (abs(z) < 7 && x < city.east + 6) || (abs(x - city.east) < 7 && z < 7)) continue
      if (hypot(x, z) < 24 || hypot(x - city.east, z - city.gate) < 24 || (abs(x) < 17 && z < -140)) continue
      if (hypot(x - stage.x, z - stage.z) < stage.radius + 2.5) continue
      const spot = locate(x, z), p = samples[spot.i], gap = abs(spot.off) - p.half - p.verge
      if (gap < 1.8) continue
      const inside = x < city.east && z < 0, woods = p.name === 'East woods'
      // Thick woods inside the city, a thin screen between the road and the moat.
      const water = !inside && (p.name === 'Moat road' ? spot.off < 0 : p.name === 'Village' && spot.off < 0)
      if (rnd() > (woods ? 0.95 : water ? 0.05 : gap < 12 ? 0.4 : inside ? 0.85 : 0.6)) continue
      plant(x, z, 11 + 13 * rnd() + (gap > 25 || inside ? 5 : 0))
      placed++
    }
  }
  return sites
}

export interface Place { x: number; z: number; turn: number; kind: number }
/** Spectators stand behind the rails, where no remork can reach them. */
function people(trees: Site[]) {
  const rnd = random(88), list: Place[] = []
  const group = (s: number, side: number, n: number, monks = false) => {
    for (let k = 0; k < n; k++) {
      const d = s + (k - n / 2) * (0.75 + 0.5 * rnd()), p = at(d / spacing)
      const q = point((d + length) % length, side * (p.half + p.verge + 1.0 + 0.9 * rnd()))
      const spot = locate(q.x, q.z)
      if (abs(spot.off) < samples[spot.i].half + samples[spot.i].verge + 0.8) continue
      if (trees.some((t) => hypot(t.x - q.x, t.z - q.z) < 1.1)) continue
      const kind = monks ? [2, 5][k % 2] : [0, 1, 3, 4][Math.floor(rnd() * 4)]
      list.push({ ...q, kind, turn: atan2(p.tx, p.tz) - (side * PI) / 2 + (rnd() - 0.5) * 0.7 })
    }
  }
  const zone = (name: string) => samples.findIndex((p) => p.name === name) * spacing
  group(9, 1, 6)
  group(11, -1, 7)
  group(-9, -1, 5)
  group(-10, 1, 4, true)
  if (course.id === 'angkor') {
    const village = zone('Village'), moat = zone('Moat road')
    for (let k = 0; k < 7; k++) group(village + 8 + k * 24, k % 2 ? 1 : -1, 3)
    group(zone('Royal avenue') + 30, -1, 5)
    group(zone('Royal avenue') + 62, 1, 4, true)
    group(zone('East woods') + 40, 1, 3)
    for (let k = 0; k < 3; k++) group(moat + 40 + k * 66, k % 2 ? 1 : -1, 3, k === 1)
    return list
  }
  if (course.id === 'taprohm') {
    const market = zone('Market')
    for (let k = 0; k < 5; k++) group(market + 5 + k * 13, k % 2 ? 1 : -1, 3)
    group(zone('Forest walk') + 26, -1, 3)
    group(zone('North gallery') + 52, 1, 4)
    group(zone("Dancers' court") + 34, -1, 3, true)
    group(zone('East terrace') + 16, 1, 4)
    return list
  }
  const market = zone('Market'), north = zone('North gallery')
  for (let k = 0; k < 6; k++) group(market + 6 + k * 11, k % 2 ? 1 : -1, 3)
  for (let k = 0; k < 5; k++) group(north + 14 + k * 24, k % 2 ? -1 : 1, k === 2 ? 4 : 3, k === 2)
  group(zone('West jungle') + 60, 1, 3)
  group(zone('South turns') + 40, 1, 4)
  group(zone('Basin run') + 34, 1, 4)
  return list
}
/** Sellers face the road from the far side of their tables. */
const stalls = () =>
  obstacles.filter((c) => c.kind === 'stall').map((c, n): Place => {
    const spot = locate(c.x, c.z), p = samples[spot.i]
    return { x: c.x, z: c.z, kind: n % 3, turn: atan2(p.tx, p.tz) - (Math.sign(spot.off) * PI) / 2 }
  })

export function scenery() {
  const group = new T.Group()
  group.add(ground(), rails(), gate(), jumpRamp())
  const trees = woods()
  return { group, trees, people: people(trees), stalls: stalls() }
}
