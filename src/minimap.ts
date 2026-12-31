// Both players share the same map. The track stays put for the life of the page.
import { city, ruin } from './courses'
import { replay, type Lap } from './ghost'
import { tint } from './hud'
import { max, min } from './math'
import { facing, type Race } from './race'
import { course, point, samples } from './track'

const [west, east, north, south] = [min(...samples.map((p) => p.x)), max(...samples.map((p) => p.x)), min(...samples.map((p) => p.z)), max(...samples.map((p) => p.z))]
const fit = min(276 / (east - west), 226 / (south - north))
const mapAt = (x: number, z: number) => [150 + (x - (west + east) / 2) * fit, 125 + (z - (north + south) / 2) * fit] as const
const ring = new Path2D()
samples.forEach((p, i) => (i ? ring.lineTo(...mapAt(p.x, p.z)) : ring.moveTo(...mapAt(p.x, p.z))))
ring.closePath()
export function drawMap(map: CanvasRenderingContext2D, race: Race, ghost: Lap | null) {
  map.clearRect(0, 0, 300, 250)
  map.lineJoin = 'round'
  const area = (x0: number, z0: number, x1: number, z1: number, color: string) => {
    const [a, b] = mapAt(x0, z0), [c, d] = mapAt(x1, z1)
    map.fillStyle = color
    map.fillRect(a, b, c - a, d - b)
  }
  if (course.id === 'bayon') area(-60, -58, 68, 58, 'rgb(239 207 143 / .3)')
  else if (course.id === 'taprohm') {
    const stone = 'rgb(239 207 143 / .5)'
    for (const b of [ruin.gallery, ruin.hall, ruin.shrine]) area(b.west, b.north, b.east, b.south, stone)
    area(ruin.west - 1.5, north - 14, ruin.west + 1.5, ruin.south + 1.5, stone)
    area(ruin.west - 1.5, ruin.south - 1.5, east + 14, ruin.south + 1.5, stone)
  } else {
    // The moat round the corner of the city, and the wall inside it.
    const water = 'rgb(120 170 190 / .45)', wall = 'rgb(239 207 143 / .6)'
    area(west - 14, city.south[0], city.moat[1], city.south[1], water)
    area(city.moat[0], north - 10, city.moat[1], city.south[0], water)
    area(west - 14, -2, city.east + 2, 2, wall)
    area(city.east - 2, north - 10, city.east + 2, 2, wall)
  }
  map.strokeStyle = 'rgb(32 26 20 / .75)'
  map.lineWidth = 12
  map.stroke(ring)
  map.strokeStyle = '#fff6e2'
  map.lineWidth = 4
  map.stroke(ring)
  const dot = (x: number, z: number, r: number, c: string) => {
    map.fillStyle = c
    map.beginPath()
    map.arc(...mapAt(x, z), r, 0, 7)
    map.fill()
  }
  const ramp = point(course.jump)
  map.save()
  map.translate(...mapAt(ramp.x, ramp.z))
  map.rotate(-facing(course.jump))
  map.beginPath()
  map.moveTo(-8, -6)
  map.lineTo(0, 3)
  map.lineTo(8, -6)
  map.strokeStyle = '#642317'
  map.lineWidth = 10
  map.stroke()
  map.strokeStyle = '#ffd46f'
  map.lineWidth = 5
  map.stroke()
  map.restore()
  dot(samples[0].x, samples[0].z, 5, '#201a14')
  const { laps } = race.me
  const past = race.solo && ghost && laps.lap ? replay(ghost, laps.time) : null
  for (const r of race.rivals) {
    dot(r.state.x, r.state.z, 7, '#201a14')
    dot(r.state.x, r.state.z, 5.5, tint(r.color))
  }
  if (past) dot(past.x, past.z, 5.5, '#bfe6ff')
  for (const { state, color } of [...race.players].reverse()) {
    dot(state.x, state.z, 9, '#fff6e2')
    dot(state.x, state.z, 6.5, tint(color))
  }
}
