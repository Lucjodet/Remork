// Sculpting with distance fields: rounded shapes melted together, then turned
// into a mesh. Every function returns metres to the surface, negative inside.
export type P = [number, number, number]
export type Field = (x: number, y: number, z: number) => number
const { abs, max, min, hypot, sqrt } = Math
const clamp = (v: number, a: number, b: number) => max(a, min(b, v))

/** Join with a soft crease of radius k. */
export const melt = (a: number, b: number, k: number) => {
  const h = max(k - abs(a - b), 0) / k
  return min(a, b) - h * h * h * k * (1 / 6)
}
/** Cut b out of a, softly. */
export const carve = (a: number, b: number, k: number) => -melt(-a, b, k)
export const ball = (x: number, y: number, z: number, c: P, r: number) => hypot(x - c[0], y - c[1], z - c[2]) - r
export const egg = (x: number, y: number, z: number, c: P, r: P) => {
  const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2]
  const k0 = hypot(a, b, d), k1 = hypot(a / r[0], b / r[1], d / r[2])
  return k1 < 1e-9 ? -min(...r) : (k0 * (k0 - 1)) / k1
}
/** A limb that tapers from radius r to radius s. */
export const limb = (x: number, y: number, z: number, a: P, b: P, r: number, s = r) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
  const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1)
  return hypot(x - a[0] - t * dx, y - a[1] - t * dy, z - a[2] - t * dz) - r - (s - r) * t
}
export const slab = (x: number, y: number, z: number, c: P, h: P, round: number) => {
  const a = abs(x - c[0]) - h[0] + round, b = abs(y - c[1]) - h[1] + round, d = abs(z - c[2]) - h[2] + round
  return hypot(max(a, 0), max(b, 0), max(d, 0)) + min(max(a, b, d), 0) - round
}
/** A ring round the vertical axis through c, stretched in depth. */
export const band = (x: number, y: number, z: number, c: P, r: number, thick: number, deep = 1) =>
  hypot(hypot(x - c[0], (z - c[2]) / deep) - r, y - c[1]) - thick

export interface Shape { position: Float32Array; normal: Float32Array; index: Uint32Array }
/** Surface nets: one vertex in every cell the surface passes through. */
export function mesh(field: Field, low: P, high: P, step: number): Shape {
  const nx = Math.ceil((high[0] - low[0]) / step) + 1, ny = Math.ceil((high[1] - low[1]) / step) + 1, nz = Math.ceil((high[2] - low[2]) / step) + 1
  const v = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1)
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[at(i, j, k)] = field(low[0] + i * step, low[1] + j * step, low[2] + k * step)
  const position: number[] = [], index: number[] = []
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = [0, 1, 2, 3, 4, 5, 6, 7].map((b) => v[at(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))])
    let x = 0, y = 0, z = 0, n = 0
    for (const [a, b] of edges) if (c[a] < 0 !== c[b] < 0) {
      const t = c[a] / (c[a] - c[b])
      x += (a & 1) + t * ((b & 1) - (a & 1)); y += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1)); z += (a >> 2) + t * ((b >> 2) - (a >> 2)); n++
    }
    if (!n) continue
    id[at(i, j, k)] = position.length / 3
    position.push(low[0] + (i + x / n) * step, low[1] + (j + y / n) * step, low[2] + (k + z / n) * step)
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => (flip ? index.push(a, c, b, a, d, c) : index.push(a, b, c, a, c, d))
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = v[at(i, j, k)] < 0
    if (o !== v[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !o)
    if (o !== v[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !o)
    if (o !== v[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !o)
  }
  return { position: new Float32Array(position), normal: normals(field, position), index: new Uint32Array(index) }
}
export function normals(field: Field, position: ArrayLike<number>) {
  const out = new Float32Array(position.length), e = 0.004
  for (let i = 0; i < out.length; i += 3) {
    const [x, y, z] = [position[i], position[i + 1], position[i + 2]]
    const a = field(x + e, y, z) - field(x - e, y, z), b = field(x, y + e, z) - field(x, y - e, z), c = field(x, y, z + e) - field(x, y, z - e)
    const l = sqrt(a * a + b * b + c * c) || 1
    out[i] = a / l; out[i + 1] = b / l; out[i + 2] = c / l
  }
  return out
}
/** How open each point is to the sky, from the field itself: 0 shut, 1 open. */
export function openness(field: Field, s: { position: ArrayLike<number>; normal: ArrayLike<number> }, reach = 0.5) {
  const n = s.position.length / 3, out = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    let shut = 0
    for (const d of [0.04, 0.1, 0.2, 0.36, reach]) {
      const [x, y, z] = [0, 1, 2].map((k) => s.position[i * 3 + k] + (s.normal[i * 3 + k] + (k === 1 ? 0.35 : 0)) * d)
      shut += max(0, d - field(x, y, z)) / d / 5
    }
    out[i] = clamp(1 - shut * 1.15, 0.12, 1)
  }
  return out
}
