// The racing line: the smoothest path that stays on the road and clear of the
// stalls and trunks. Rivals follow it and take their corner speeds from it.
import { abs, clamp, hypot, max, min } from './math'
import { at, count, length, locate, obstacles, samples, spacing } from './track'

/** How far left (`hi`) and right (`lo`) of the centre a driver may aim. */
export const hi = samples.map((p) => p.half - 1.1)
export const lo = samples.map((p) => 1.1 - p.half)
for (const c of obstacles) {
  const spot = locate(c.x, c.z), room = c.r + 1.3, reach = Math.ceil((c.r + 3.5) / spacing)
  for (let k = -reach; k <= reach; k++) {
    const i = (spot.i + k + count) % count
    if (spot.off > 0) hi[i] = min(hi[i], spot.off - room)
    else lo[i] = max(lo[i], spot.off + room)
  }
}

function relax() {
  // Bend a loop of points about 5 m apart until its corners are as open as
  // the road allows, then read it back at every sample.
  const n = Math.round(length / 5), step = count / n
  const knots = Array.from({ length: n }, (_, k) => {
    const i = Math.round(k * step) % count, p = samples[i]
    let a = -Infinity, b = Infinity
    for (let d = -5; d <= 5; d++) {
      a = max(a, lo[(i + d + count) % count])
      b = min(b, hi[(i + d + count) % count])
    }
    return { x: p.x, z: p.z, nx: p.tz, nz: -p.tx, off: 0, a, b }
  })
  const px = (k: number) => { const q = knots[(k + n) % n]; return q.x + q.nx * q.off }
  const pz = (k: number) => { const q = knots[(k + n) % n]; return q.z + q.nz * q.off }
  for (let turn = 0; turn < 1500; turn++)
    for (let k = 0; k < n; k++) {
      const q = knots[k]
      const gx = px(k - 2) - 4 * px(k - 1) + 6 * px(k) - 4 * px(k + 1) + px(k + 2)
      const gz = pz(k - 2) - 4 * pz(k - 1) + 6 * pz(k) - 4 * pz(k + 1) + pz(k + 2)
      q.off = clamp(q.off - (gx * q.nx + gz * q.nz) / 6, q.a, q.b)
    }
  return samples.map((_, i) => {
    const k = Math.floor(i / step), t = i / step - k, off = (j: number) => knots[(k + j + n) % n].off
    const [p0, p1, p2, p3] = [off(-1), off(0), off(1), off(2)]
    const v = p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)))
    return clamp(v, lo[i], hi[i])
  })
}
/** Metres left of the centre at each sample. */
export const line = relax()
/** Curvature of the line, 1/m, averaged over about 5 m. */
export const bends = samples.map((_, i) => {
  const spot = (j: number) => {
    const k = (j + count) % count, p = at(k)
    return [p.x + p.tz * line[k], p.z - p.tx * line[k]] as const
  }
  const [ax, az] = spot(i - 6), [bx, bz] = spot(i), [cx, cz] = spot(i + 6)
  const area = abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax))
  return (2 * area) / (hypot(bx - ax, bz - az) * hypot(cx - bx, cz - bz) * hypot(cx - ax, cz - az))
})
