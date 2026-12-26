// The people on a remork: a driver and two passengers. Bodies, clothes and
// hands are sculpted here; faces are Bayon's own heads and fictional portraits,
// kept at full sharpness. Positions are metres from the middle of the hips.
import * as T from 'three'
import { MeshoptSimplifier as M } from 'meshoptimizer/simplifier'
import { characterMaterial } from '@bayon/src/figure'
import { makeHead, skin } from '@bayon/src/heads'
import { bayonMaps } from './models'
import { ball, carve, egg, limb, melt, mesh, slab, type Field, type P } from './sculpt'
import { cloths } from '../../src/people'

const { abs, atan2, cos, hypot, max, min, sin, sqrt, PI } = Math
const clamp = (v: number, a = 0, b = 1) => max(a, min(b, v))
const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: P, b: P): P => add(a, b, -1)
const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: P): P => { const l = hypot(...a); return [a[0] / l, a[1] / l, a[2] / l] }
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const mid = (a: P, b: P, t: number) => add(a, sub(b, a), t)
const flip = (a: P, s: number): P => [a[0] * s, a[1], a[2]]
/** Where a joint goes when two bones span a to b, bending towards `pole`. */
function bend(a: P, b: P, l1: number, l2: number, pole: P): P {
  const d = sub(b, a), l = min(hypot(...d), (l1 + l2) * 0.999), u = unit(d)
  const along = (l * l + l1 * l1 - l2 * l2) / (2 * l), out = sqrt(max(0, l1 * l1 - along * along))
  return add(add(a, u, along), unit(add(pole, u, -dot(pole, u))), out)
}
const hash = (x: number, y: number, z: number) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s) }
function noise(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), e = (t: number) => t * t * (3 - 2 * t), u = e(x - i), v = e(y - j), w = e(z - k)
  const l = (a: number, b: number, t: number) => a + (b - a) * t
  return l(l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w)
}
/** Long soft pleats: high along winding lines, flat between them. */
const pleat = (x: number, y: number, z: number) => (1 - abs(2 * noise(x, y, z) - 1)) ** 2

interface Layer {
  field: Field; low: P; high: P; step: number
  cloth: keyof typeof cloths; tint: number
  /** Cloth coordinates in metres: round the body and along it. */
  uv?: (x: number, y: number, z: number) => [number, number]
  goals: [number, number, number]
}
interface Raw { position: number[]; normal: number[]; color: number[]; uv: number[]; kind: number[]; index: number[]; goals: [number, number, number] }
interface Piece { name: string; pivot: P; wrist?: P; layers: Layer[]; ready?: Raw[] }

/** A hand from its wrist W: D points along the fingers, N out of the back of
 *  the hand, S towards the thumb. `curl` closes the three joints in turn. */
function hand(W: P, D: P, N: P, S: P, curl: [number, number, number], spread: number, size = 1): Field {
  const at = (d: number, n: number, s: number) => add(add(add(W, D, d * size), N, n * size), S, s * size)
  const bones: [P, P, number, number][] = [], palm: [P, P, number, number][] = []
  for (let i = 0; i < 4; i++) {
    const s = 0.029 - 0.0195 * i, k = [0.94, 1, 0.95, 0.78][i], fan = spread * (1.2 - i)
    let d = [0.088, 0.09, 0.086, 0.078][i], n = 0.002, a = 0, side = s
    palm.push([at(0.012, -0.002, s * 0.55), at(d, n - 0.003, s), 0.0135, 0.0112])
    ;[0.044, 0.027, 0.022].forEach((l, j) => {
      a += curl[j] * (1 + 0.05 * i)
      const from = at(d, n, side)
      d += cos(a) * l * k; n -= sin(a) * l * k; side += fan * l * cos(a)
      bones.push([from, at(d, n, side), [0.0092, 0.0084, 0.0076][j] * (i === 3 ? 0.88 : 1), [0.0084, 0.0076, 0.0066][j] * (i === 3 ? 0.88 : 1)])
    })
  }
  // The thumb opposes the fingers when they close.
  const shut = clamp(curl[0] + curl[1] - 0.4), t0 = at(0.022, -0.008, 0.024), t1 = at(0.056, -0.012 - 0.014 * shut, 0.047 - 0.006 * shut), t2 = at(0.082, -0.014 - 0.030 * shut, 0.053 - 0.022 * shut), t3 = at(0.104 - 0.006 * shut, -0.016 - 0.036 * shut, 0.055 - 0.040 * shut)
  const thumb: typeof bones = [[t0, t1, 0.0145, 0.011], [t1, t2, 0.0105, 0.0095], [t2, t3, 0.0095, 0.0075]]
  return (x, y, z) => {
    let d = 9
    for (const [a, b, r, q] of palm) d = melt(d, limb(x, y, z, a, b, r * size, q * size), 0.012)
    for (const c of [[t0, t1, 0.0145, 0.011] as const]) d = melt(d, limb(x, y, z, c[0], c[1], c[2] * size, c[3] * size), 0.018)
    let f = 9
    for (const [a, b, r, q] of bones) f = min(f, limb(x, y, z, a, b, r * size, q * size))
    for (const [a, b, r, q] of thumb.slice(1)) f = min(f, limb(x, y, z, a, b, r * size, q * size))
    return melt(d, f, 0.007)
  }
}

interface Pose {
  name: string; woman: boolean; hip: P; seat: number; lean: number; curve: number; build: number
  knee: P; ankle: P; toe: number
  wrists: (s: number) => { at: P; D: P; N: P; curl: [number, number, number]; spread: number }
  elbow: (s: number) => P
  top: { cloth: keyof typeof cloths; tint: number; collar: boolean; sleeve: number }
  legs: { cloth: keyof typeof cloths; tint: number; cut: 'shorts' | 'straight' | 'loose' }
  face: number; hat: 'trilby' | 'sun' | null; tone: number; shoe: number; smile: number; scarf?: boolean
  sandals?: boolean; rolled?: boolean
  /** No scarf or helmet: a proper neck, and hair with some body. */
  bare?: boolean
}
function person(q: Pose, maps: any): Piece[] {
  const [cl, sl] = [cos(q.lean), sin(q.lean)], [, hy, hz] = q.hip, g = q.build
  // From the upright torso to the leaning one, and back.
  const place = (x: number, h: number, d: number): P => { const e = d + q.curve * h * h; return [x, hy + h * cl - e * sl, hz + h * sl + e * cl] }
  const upright = (y: number, z: number) => { const a = y - hy, b = z - hz, h = a * cl + b * sl; return [h, -a * sl + b * cl - q.curve * h * h] }
  const w = q.woman ? 0.9 : 1, across = (q.woman ? 0.158 : 0.178) * (0.94 + 0.06 * g)
  const shoulder = (s: number) => place(s * across, 0.392, -0.012), neck = place(0, 0.41, -0.012)
  const head: P = add(place(0, 0.44, 0), [0, q.bare ? 0.176 : 0.198, q.bare ? 0.036 : 0.03]), thick = q.bare ? 0.009 : 0
  const arms = [-1, 1].map((s) => {
    const S = shoulder(s), h = q.wrists(s), E = bend(S, h.at, 0.275 * w ** 0.5, 0.25 * w ** 0.5, q.elbow(s))
    const N = unit(add(h.N, h.D, -dot(h.N, h.D))), side = flip(cross(h.D, N), 1), T_ = side[0] * s > 0 ? add([0, 0, 0], side, -1) : side
    return { s, S, E, W: h.at, D: h.D, N, inner: T_, curl: h.curl, spread: h.spread }
  })

  const torso = (x: number, y: number, z: number, more: number) => {
    const [h, d] = upright(y, z), a = abs(x)
    let f = egg(x, h, d, [0, 0.325, -0.004], [0.158 * w + more, 0.2, (q.woman ? 0.1 : 0.106) + more])
    f = melt(f, egg(x, h, d, [0, 0.12, 0.006], [0.142 * w * g + more, 0.2, 0.104 * g + more]), 0.11)
    f = melt(f, limb(a, h, d, [0.05, 0.408, -0.014], [across, 0.392, -0.012], 0.043 + more, 0.045 + more), 0.05)
    if (q.woman) f = melt(f, egg(a, h, d, [0.066, 0.272, 0.07], [0.062, 0.062, 0.052]), 0.05)
    return melt(f, egg(x, h, d, [0, -0.015, 0.004], [0.165 + more, 0.1, 0.128 + more]), 0.06)
  }
  const round = (x: number, y: number, z: number): [number, number] => { const [h, d] = upright(y, z); return q.top.cloth === 'shirt' ? [x + (d < 0 ? 0.5 : 0), h] : [abs(atan2(x, d + 0.02)) * 0.15, h] }
  const shirt: Field = (x, y, z) => {
    const [h, d] = upright(y, z), a = abs(x)
    let f = torso(x, y, z, 0.011)
    // Cloth piles up at the lap and pulls from the armpits.
    const lap = clamp(1 - h / 0.2), pit = clamp(1 - hypot(a - across + 0.02, h - 0.32) / 0.17)
    f -= 0.012 * lap * pleat(x * 5 + 3, h * 26 + 2.2 * noise(x * 7, h * 4, d * 7), d * 5) + 0.008 * pit * pleat((a + h) * 24, h * 5, d * 9)
    f -= 0.005 * pleat(x * 11 + 9, h * 7, d * 11) - 0.004
    // Hem, lifted where it rides over the thighs
    f = max(f, -(h + 0.062 + 0.012 * sin(x * 21) - 0.03 * clamp(d / 0.12)))
    const r = hypot(x, d + 0.012)
    if (q.top.collar) {
      const c = [r, h], A = [0.069, 0.482], B = [0.108, 0.438], t = clamp(((c[0] - A[0]) * (B[0] - A[0]) + (c[1] - A[1]) * (B[1] - A[1])) / ((B[0] - A[0]) ** 2 + (B[1] - A[1]) ** 2))
      let k = hypot(c[0] - A[0] - t * (B[0] - A[0]), c[1] - A[1] - t * (B[1] - A[1])) - 0.0062
      if (d > 0) k = max(k, 0.006 + 0.7 * (h - 0.432) - a)
      f = q.bare ? melt(f, k, 0.009) : min(f, k)
      // Open at the throat
      if (d > 0) f = carve(f, (a - 0.62 * (h - 0.36)) * 0.8, 0.006)
    } else f = melt(f, hypot(r - 0.078, h - 0.443 + 0.16 * d) - 0.0075, 0.006)
    return f
  }

  const knees = [-1, 1].map((s) => flip(q.knee, s)), ankles = [-1, 1].map((s) => flip(q.ankle, s)), hips = [-1, 1].map((s): P => [s * 0.085, hy - 0.005, hz + 0.01])
  const sat = (f: number, y: number, z: number) => max(f, min(q.seat - y, 0.2 - z))
  const leg = (x: number, y: number, z: number) => {
    const i = x < 0 ? 0 : 1, H = hips[i], K = knees[i], A = ankles[i]
    let f = limb(x, y, z, H, K, 0.07 * w, 0.049)
    f = melt(f, ball(x, y, z, add(K, [0, 0.004, 0.006]), 0.05), 0.03)
    f = melt(f, limb(x, y, z, K, A, 0.047, 0.031), 0.03)
    return melt(f, egg(x, y, z, add(mid(K, A, 0.3), [0, 0, -0.02]), [0.043, 0.1, 0.043]), 0.03)
  }
  const { cut } = q.legs
  const pants: Field = (x, y, z) => {
    let f = 9
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, H = hips[i], K = knees[i], A = ankles[i]
      if (cut === 'shorts') {
        const E = mid(H, K, 0.84)
        let t = limb(x, y, z, H, E, 0.09, 0.079)
        const along = dot(sub([x, y, z], E), unit(sub(K, H)))
        t = max(t, along)
        t = carve(t, max(limb(x, y, z, mid(H, K, 0.5), K, 0.069, 0.066), -along - 0.05), 0.004)
        f = i ? melt(f, t, 0.03) : t
      } else {
        const loose = cut === 'loose', low = mid(K, A, loose ? 0.93 : 0.97)
        let t = limb(x, y, z, H, K, 0.086, loose ? 0.082 : 0.066)
        t = melt(t, limb(x, y, z, K, loose ? mid(K, A, 0.6) : low, loose ? 0.08 : 0.064, loose ? 0.078 : 0.056), 0.03)
        if (loose) t = melt(t, limb(x, y, z, mid(K, A, 0.6), low, 0.074, 0.042), 0.03)
        const along = dot(sub([x, y, z], low), unit(sub(A, K)))
        t = max(t, along)
        if (!loose) t = carve(t, max(limb(x, y, z, mid(K, A, 0.6), A, 0.046, 0.046), -along - 0.04), 0.004)
        // Cloth breaks behind the knee and stacks at the ankle.
        const near = clamp(1 - hypot(y - K[1], z - K[2]) / 0.15), ankle = clamp(1 - abs(y - low[1]) / 0.16)
        t -= 0.009 * near * pleat(x * 7 + s, (y + z) * 24, (y - z) * 6) + (loose ? 0.008 : 0.007) * ankle * pleat(loose ? atan2(x - A[0], z - A[2]) * 3 : x * 6, loose ? y * 6 : y * 30, z * 6)
        f = i ? melt(f, t, 0.03) : t
      }
    }
    f = melt(f, egg(x, y, z, [0, hy + 0.01, hz], [0.158, 0.105, 0.12]), 0.05)
    f -= 0.007 * pleat(x * 9 + 5, y * 8 + z * 9, z * 5) * clamp(1.4 - abs(z - 0.2) * 3) - 0.003
    return sat(f, y, z)
  }
  const turn = 0.12
  const foot = (x: number, y: number, z: number) => {
    const s = x < 0 ? -1 : 1, A = flip(q.ankle, s), c = cos(turn * s), n = sin(turn * s), u = x - A[0], v = z - A[2]
    return [(u * c - v * n) * s, y - q.toe, u * n + v * c] as P
  }
  const sandals = q.woman || q.scarf || q.sandals
  const barefoot: Field = (x, y, z) => {
    const [a, b, c] = foot(x, y, z)
    let f = limb(a, b, c, [0, 0.085, -0.004], [0, 0.03, -0.035], 0.031, 0.027)
    f = melt(f, limb(a, b, c, [0, 0.075, 0.012], [-0.004, 0.028, 0.112], 0.03, 0.02), 0.03)
    f = melt(f, slab(a, b, c, [-0.002, 0.025, 0.09], [0.038, 0.012, 0.045], 0.012), 0.02)
    for (let i = 0; i < 5; i++) f = melt(f, limb(a, b, c, [-0.029 + i * 0.0155, 0.022, 0.12], [-0.031 + i * 0.0165, 0.018, 0.163 - 0.0085 * i], 0.0088, i ? 0.0068 : 0.0095), 0.006)
    return max(f, 0.012 - b)
  }
  const sneaker: Field = (x, y, z) => {
    const [a, b, c] = foot(x, y, z)
    let f = limb(a, b, c, [0, 0.092, -0.01], [0, 0.045, -0.03], 0.042, 0.037)
    f = melt(f, limb(a, b, c, [0, 0.08, 0.005], [0, 0.038, 0.13], 0.04, 0.032), 0.03)
    f = melt(f, slab(a, b, c, [0, 0.032, 0.055], [0.043, 0.02, 0.115], 0.02), 0.02)
    f = max(f, b - 0.098, 0.02 - b)
    return carve(f, limb(a, b, c, [0, 0.14, -0.012], [0, 0.082, -0.01], 0.034, 0.034), 0.004)
  }
  const sole: Field = (x, y, z) => {
    const [a, b, c] = foot(x, y, z), half = 0.045 - 0.008 * clamp((0.02 - c) / 0.09)
    const flat = hypot(max(abs(a) - half + 0.04, 0), max(abs(c - 0.052) - 0.128 + 0.04, 0)) - 0.04
    return max(flat, abs(b - (sandals ? 0.006 : 0.013)) - (sandals ? 0.0075 : 0.0135))
  }
  const strap: Field = (x, y, z) => {
    const [a, b, c] = foot(x, y, z)
    const inner = max(barefoot(x, y, z) - 0.006, 0.004 - b)
    return max(inner, min(abs(c - 0.105 + a * 0.25) - 0.017, abs(hypot(c + 0.03, (b - 0.06) * 0.7) - 0.028) - 0.007))
  }

  // Everything together, for how much sky each point sees.
  const hatY = head[1] + 0.055
  const whole: Field = (x, y, z) => {
    let f = min(torso(x, y, z, 0.012), sat(leg(x, y, z) - 0.02, y, z), egg(x, y, z, [0, hy, hz], [0.16, 0.1, 0.12]))
    f = min(f, egg(x, y, z, add(head, [0, 0.005, -0.01]), [0.076, 0.115, 0.095]), limb(x, y, z, neck, add(head, [0, -0.07, -0.02]), 0.055))
    if (q.hat) f = min(f, max(hypot(x, z - head[2]) - (q.hat === 'sun' ? 0.19 : 0.15), abs(y - hatY) - 0.006))
    for (const a of arms) f = min(f, limb(x, y, z, a.S, a.E, 0.05, 0.036), limb(x, y, z, a.E, a.W, 0.034, 0.026), limb(x, y, z, a.W, add(a.W, a.D, 0.09), 0.026))
    return f
  }
  const box = (points: P[], pad: number): [P, P] => [0, 1, 2].reduce(([l, h], k) => { l[k] = min(...points.map((p) => p[k])) - pad; h[k] = max(...points.map((p) => p[k])) + pad; return [l, h] }, [[0, 0, 0], [0, 0, 0]] as [P, P])
  const [sLow, sHigh] = box([place(-across, 0.5, 0), place(across, 0.5, 0), place(0.12, -0.08, -0.14), place(0, -0.08, 0.15), place(0, 0.3, -0.12), place(0, 0.3, 0.12)], 0.07)
  const [lLow, lHigh] = box([...hips, ...knees, ...ankles, [0, hy + 0.1, hz - 0.12]], 0.1)
  const feet = box(ankles, 0.05)
  feet[0][1] = q.toe - 0.012; feet[0][2] -= 0.06; feet[1][1] = q.toe + 0.125; feet[1][2] += 0.17; feet[0][0] -= 0.04; feet[1][0] += 0.04
  const limbUv = (a: P, b: P, r: number) => { const d = unit(sub(b, a)), u = unit(cross(d, [0.3, 0.2, 1])), v = cross(d, u); return (x: number, y: number, z: number): [number, number] => { const p = sub([x, y, z], a); return [abs(atan2(dot(p, u), dot(p, v))) * r, dot(p, d)] } }
  const tone = skin[q.tone]

  const layers: Layer[] = [
    { field: shirt, low: sLow, high: sHigh, step: 0.0062, cloth: q.top.cloth, tint: q.top.tint, uv: round, goals: [2100, 620, 150] },
    { field: pants, low: lLow, high: lHigh, step: 0.0068, cloth: q.legs.cloth, tint: q.legs.tint, goals: [1900, 540, 170],
      uv: (x, y, z) => { const i = x < 0 ? 0 : 1; return z < knees[i][2] - 0.03 && y > knees[i][1] - 0.12 ? [abs(atan2(x - knees[i][0], y - hy)) * 0.08, z - hz] : [abs(atan2(x - ankles[i][0], z - ankles[i][2])) * 0.08, knees[i][2] - hz + knees[i][1] - y] } },
    { field: (x, y, z) => { const [h, d] = upright(y, z); return melt(limb(x, y, z, neck, add(head, [0, -0.06, -0.026]), 0.062 * w + thick, 0.057 * w + thick), egg(x, h, d, [0, 0.36 + thick, 0.02], [0.1 + 3 * thick, 0.09, 0.07]), 0.03 + 2 * thick) }, low: add(neck, [-0.1, -0.1, -0.09]), high: add(head, [0.1, -0.05, 0.08]), step: 0.006, cloth: 'skin', tint: tone, goals: [420, 160, 0] },
  ]
  if (cut === 'shorts') layers.push({ field: leg, low: lLow, high: lHigh, step: 0.006, cloth: 'skin', tint: tone, goals: [900, 240, 70] })
  if (sandals) layers.push(
    { field: (x, y, z) => min(barefoot(x, y, z), cut === 'loose' || cut === 'straight' ? limb(abs(x), y, z, [q.ankle[0], q.ankle[1] + 0.09, q.ankle[2]], [q.ankle[0], q.ankle[1], q.ankle[2]], 0.034, 0.03) : 9), low: feet[0], high: feet[1], step: 0.0045, cloth: 'skin', tint: tone, goals: [800, 240, 40] },
    { field: strap, low: feet[0], high: feet[1], step: 0.0042, cloth: 'leather', tint: q.shoe, goals: [420, 120, 0] })
  else layers.push({ field: sneaker, low: feet[0], high: feet[1], step: 0.0045, cloth: 'leather', tint: q.shoe, goals: [700, 220, 60] })
  layers.push({ field: sole, low: feet[0], high: feet[1], step: 0.0045, cloth: sandals ? 'leather' : 'plain', tint: sandals ? 0x2a211c : 0xcfc9bb, goals: [300, 90, 0] })
  if (q.scarf) {
    // A krama, wound once with both ends hanging in front.
    const ends = [place(0.055, 0.42, 0.075), place(0.075, 0.33, 0.122), place(0.07, 0.2, 0.128)], other = [place(-0.03, 0.42, 0.085), place(-0.045, 0.35, 0.122), place(-0.05, 0.26, 0.125)]
    layers.push({
      field: (x, y, z) => {
        const [h, d] = upright(y, z), r = hypot(x, d + 0.008), a = atan2(x, d)
        let f = hypot(r - 0.077 - 0.012 * noise(a * 2, 1, 1), (h - 0.449 + 0.24 * d) * 0.72) - 0.024 - 0.009 * pleat(a * 1.6, h * 70 + a * 2, 3)
        for (const e of [ends, other]) for (const i of [0, 1]) {
          const p = mid(e[i], e[i + 1], 0.5), t = limb(p[0] + (x - p[0]) * 0.5, y, z, e[i], e[i + 1], 0.012 + 0.003 * i, 0.015)
          f = melt(f, t - 0.005 * pleat(x * 45, h * 3, 2), 0.014)
        }
        return f * 0.8
      }, low: add(neck, [-0.13, -0.24, -0.11]), high: add(neck, [0.13, 0.09, 0.19]), step: 0.0048, cloth: 'krama', tint: 0xffffff, uv: (x, y, z) => { const [h, d] = upright(y, z); return h > 0.4 ? [h * 1.0, abs(atan2(x, d)) * 0.085] : [x, h] }, goals: [1100, 360, 60],
    })
  }
  const pieces: Piece[] = [{ name: 'body', pivot: [0, 0, 0], layers }, { name: 'head', pivot: head, layers: [], ready: headOf(q, head, maps) }]
  for (const a of arms) {
    const i = a.s < 0 ? 0 : 1, r = w ** 0.7, down = unit(sub(a.E, a.S)), cuff = mid(a.S, a.E, q.top.sleeve)
    const bone = (x: number, y: number, z: number) => melt(limb(x, y, z, a.S, a.E, 0.044 * r, 0.036 * r), egg(x, y, z, mid(a.S, a.E, 0.5), [0.036 * r, 0.07, 0.038 * r]), 0.03)
    pieces.push({ name: 'upper' + i, pivot: a.S, layers: [
      { field: (x, y, z) => {
        const along = dot(sub([x, y, z], cuff), down)
        let f = limb(x, y, z, a.S, cuff, 0.061 * r, 0.065 * r) - 0.007 * pleat(x * 15, (y + z) * 15, z * 11) + 0.003
        f = max(f, along)
        return carve(f, max(limb(x, y, z, a.S, a.E, 0.051 * r, 0.053 * r), -along - 0.035), 0.004)
      }, ...((b) => ({ low: b[0], high: b[1] }))(box([a.S, cuff], 0.075)), step: 0.0052, cloth: q.top.cloth, tint: q.top.tint, uv: (x, y, z) => { const [u, v] = limbUv(a.S, a.E, 0.06)(x, y, z); return [u + 0.3, 0.39 - v] }, goals: [620, 220, 40] },
      { field: bone, ...((b) => ({ low: b[0], high: b[1] }))(box([a.S, a.E], 0.055)), step: 0.0055, cloth: 'skin', tint: tone, goals: [420, 160, 30] },
      // A sleeve rolled up twice, its lining showing.
      ...(q.rolled ? [{ field: ((x, y, z) => {
        const t = dot(sub([x, y, z], cuff), down), turns = abs(t + 0.02) - 0.021
        const f = limb(x, y, z, add(cuff, down, -0.08), add(cuff, down, 0.04), 0.0665 * r, 0.0655 * r) - 0.004 * pleat(x * 13, (y + z) * 13, z * 9) - 0.0018 * cos((t + 0.02) * 300)
        return carve(max(f, turns), limb(x, y, z, a.S, a.E, 0.053 * r, 0.055 * r), 0.004)
      }) as Field, ...((b) => ({ low: b[0], high: b[1] }))(box([cuff], 0.11)), step: 0.0046, cloth: 'plaid' as const, tint: q.top.tint, uv: limbUv(a.S, a.E, 0.06), goals: [420, 150, 30] as [number, number, number] }] : []),
    ] })
    const flesh = mid(a.E, a.W, 0.26), closed = hand(a.W, a.D, a.N, a.inner, a.curl, a.spread, q.woman ? 0.92 : 1)
    pieces.push({ name: 'fore' + i, pivot: a.E, wrist: a.W, layers: [
      { field: (x, y, z) => melt(melt(limb(x, y, z, a.E, a.W, 0.036 * r, 0.0245 * r), ball(x, y, z, flesh, 0.0405 * r), 0.05), closed(x, y, z), 0.02), ...((b) => ({ low: b[0], high: b[1] }))(box([a.E, a.W, add(a.W, a.D, 0.12), add(a.W, a.inner, 0.05)], 0.065)), step: 0.0034, cloth: 'skin', tint: tone, goals: [1500, 420, 60] },
      ...(q.woman && a.s < 0 || q.scarf && a.s > 0 ? [{ field: ((x, y, z) => { const c = mid(a.W, a.E, 0.07), d = unit(sub(a.W, a.E)), p = sub([x, y, z], c), t = dot(p, d), n = add(p, d, -t); return hypot(hypot(...n) - 0.0275 * r, t) - 0.0046 }) as Field, ...((b) => ({ low: b[0], high: b[1] }))(box([a.W], 0.06)), step: 0.003, cloth: 'krama' as const, tint: 0xffffff, goals: [260, 60, 0] as [number, number, number] }] : []),
    ] })
  }

  // Sculpt, light, and drop what other layers hide.
  const all = pieces.flatMap((p) => p.layers)
  for (const p of pieces) for (const l of p.layers) {
    const fine = mesh(l.field, l.low, l.high, l.step), n = fine.position.length / 3
    const others = p.layers.filter((o) => o !== l && (l.cloth === 'skin' || o.cloth !== 'skin')).map((o) => o.field)
    if (p.name === 'body' && l.cloth === 'skin') others.push(shirt)
    const deep = new Uint8Array(n)
    for (let i = 0; i < n; i++) { const [x, y, z] = fine.position.subarray(i * 3, i * 3 + 3); if (others.some((f) => f(x, y, z) < -0.009)) deep[i] = 1 }
    const index = [...fine.index].filter((_, i, a) => { const t = i - (i % 3); return !(deep[a[t]] && deep[a[t + 1]] && deep[a[t + 2]]) })
    const position = [...fine.position], c = new T.Color(l.tint)
    const uv: number[] = [], color: number[] = [], kind: number[] = []
    for (let i = 0; i < n; i++) {
      const [x, y, z] = fine.position.subarray(i * 3, i * 3 + 3)
      uv.push(...(l.uv?.(x, y, z) ?? [0, 0]))
      color.push(c.r, c.g, c.b)
      kind.push(cloths[l.cloth], 0, 0, 0)
    }
    ;(p.ready ??= []).push({ position, normal: [...fine.normal], color, uv, kind, index, goals: l.goals })
  }
  void all
  for (const p of pieces) for (const r of p.ready!) for (let i = 0; i < r.position.length / 3; i++) {
    let shut = 0
    for (const d of [0.02, 0.05, 0.1, 0.18, 0.3]) shut += max(0, d - whole(r.position[i * 3] + r.normal[i * 3] * d, r.position[i * 3 + 1] + (r.normal[i * 3 + 1] + 0.3) * d, r.position[i * 3 + 2] + r.normal[i * 3 + 2] * d)) / d / 5
    r.kind[i * 4 + 2] = Math.round(255 * clamp(1.02 - shut * 1.1, 0.1, 1))
  }
  return pieces
}

/** Bayon's head, its hair, and a new hat. */
function headOf(q: Pose, at: P, maps: any): Raw[] {
  const id = q.woman ? 3 : 7, group = new T.Group(), out: Raw[] = []
  makeHead(group, characterMaterial(maps), id, false)
  const face = group.children[0] as T.Mesh, g = face.geometry, p = g.attributes.position, nrm = g.attributes.normal, layer = g.attributes.fabric, uv = g.attributes.uv, col = g.attributes.color
  const faceEnd = 105 * 85, earEnd = faceEnd + 2 * (29 * 13 + 17 * 9), hairEnd = earEnd + 89 * 20
  const [smile, , cheeks] = [1, 2, 3].map((k) => g.morphAttributes.position[k])
  const take = (from: number, to: number, cloth: keyof typeof cloths, goals: Raw['goals']) => {
    const r: Raw = { position: [], normal: [], color: [], uv: [], kind: [], index: [], goals }
    for (let i = from; i < to; i++) {
      const k = (a: string) => (p as any)[a](i) + q.smile * ((smile as any)[a](i) + 0.6 * (cheeks as any)[a](i))
      r.position.push(k('getX') + at[0], k('getY') + at[1], k('getZ') + at[2])
      r.normal.push(nrm.getX(i), nrm.getY(i), nrm.getZ(i))
      if (cloth === 'hair') {
        const [u, v] = [(i - from) % 89 / 88, Math.floor((i - from) / 89) / 19]
        const c = new T.Color(q.woman ? 0x15110f : 0x1c1917)
        if (q.bare) {
          // Combed over from a parting: higher at the front, nothing at the edge.
          const e = r.position.length - 3, [px, py, pz] = [0, 1, 2].map((k) => r.position[e + k] - at[k]), n = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)]
          const root = clamp((1 - v) / 0.45), top = clamp((py - 0.045) / 0.06), front = clamp((pz + 0.02) / 0.09)
          const wave = pleat(px * 26 + pz * 9 + 4, pz * 11 - px * 5, py * 9)
          const lift = root * root * (3 - 2 * root) * (0.001 + top * (0.004 + 0.016 * front) + 0.0075 * wave * (0.15 + top))
          for (let k = 0; k < 3; k++) r.position[e + k] += n[k] * lift
        }
        r.color.push(c.r, c.g, c.b); r.uv.push(abs(2 * u - 1) * 0.3, v * 0.2); r.kind.push(cloths.hair, 0, 0, 0)
      } else {
        const l = layer.getX(i), ear = i >= faceEnd && l > 2.5
        r.color.push(col.getX(i), col.getY(i), col.getZ(i))
        // The sheet: men above, women below, the ear in the last place.
        if (ear) r.uv.push(0.75 + clamp(uv.getX(i)) * 0.25, 1 - clamp(uv.getY(i)) * 0.5)
        else r.uv.push((clamp(uv.getX(i) * 3 - (id % 3)) + q.face) * 0.25, 1 - 0.5 * (clamp(uv.getY(i) * 3 - (2 - Math.floor(id / 3))) + (q.woman ? 0 : 1)))
        r.kind.push(cloths.skin, Math.round(255 * (ear ? 1 : i < faceEnd ? clamp(-l - 1) : 0)), 0, 0)
      }
    }
    for (let t = 0; t < g.index!.count; t += 3) { const v = [0, 1, 2].map((k) => g.index!.getX(t + k)); if (v.every((i) => i >= from && i < to)) r.index.push(...v.map((i) => i - from)) }
    out.push(r)
  }
  take(0, faceEnd, 'skin', [3000, 700, 90])
  take(faceEnd, earEnd, 'skin', [520, 130, 0])
  take(earEnd, hairEnd, 'hair', [700, 220, 0])
  if (q.woman) {
    const f: Field = (x, y, z) => egg(x, y, z, [0, -0.045, -0.108], [0.042, 0.038, 0.034]) - 0.003 * pleat(atan2(x, y + 0.045) * 2, hypot(x, y + 0.045) * 90, 1)
    const m = mesh(f, [-0.06, -0.1, -0.16], [0.06, 0.01, -0.06], 0.004), n = m.position.length / 3, c = new T.Color(0x15110f)
    out.push({ position: [...m.position].map((v, i) => v + at[i % 3]), normal: [...m.normal], index: [...m.index], goals: [260, 80, 0], color: Array.from({ length: n * 3 }, (_, i) => c.toArray()[i % 3]), uv: Array.from({ length: n * 2 }, (_, i) => (i % 2 ? hypot(m.position[(i >> 1) * 3], m.position[(i >> 1) * 3 + 1] + 0.045) : abs(atan2(m.position[(i >> 1) * 3], m.position[(i >> 1) * 3 + 1] + 0.045)) * 0.05)), kind: Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : cloths.hair)) })
  }
  if (!q.hat) return out
  // Hats are turned on a lathe with an oval block, then bent by hand.
  const sheet = (n: number, m: number, cloth: keyof typeof cloths, tint: number, goals: Raw['goals'], f: (a: number, v: number) => [number, number, number, number]) => {
    const s = new T.BufferGeometry(), pos: number[] = [], uvs: number[] = [], ix: number[] = []
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const a = (i / n) * 2 * PI, [x, y, z, along] = f(a, j / m)
      pos.push(x + at[0], y + at[1], z + at[2]); uvs.push(min(a, 2 * PI - a) * 0.1, along)
      if (i && j) { const k = j * (n + 1) + i; ix.push(k - n - 2, k - 1, k - n - 1, k - 1, k, k - n - 1) }
    }
    s.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); s.setIndex(ix); s.computeVertexNormals()
    const nn = s.attributes.normal, c = new T.Color(tint), count = pos.length / 3
    for (let j = 0; j <= m; j++) { const a = j * (n + 1), b = a + n, v = new T.Vector3().fromBufferAttribute(nn, a).add(new T.Vector3().fromBufferAttribute(nn, b)).normalize(); nn.setXYZ(a, v.x, v.y, v.z); nn.setXYZ(b, v.x, v.y, v.z) }
    out.push({ position: pos, normal: [...nn.array], index: ix, goals, uv: uvs, color: Array.from({ length: count * 3 }, (_, i) => c.toArray()[i % 3]), kind: Array.from({ length: count * 4 }, (_, i) => (i % 4 ? 0 : cloths[cloth])) })
  }
  const sun = q.hat === 'sun', straw = sun ? 0xcaa468 : 0xd9c598, tall = sun ? 0.15 : 0.158, W = 0.09, L = 0.113, zc = -0.01, base = 0.05
  const crown = (a: number, v: number): [number, number, number, number] => {
    // Up the side, over the shoulder, across the top.
    const up = clamp(v / 0.62), over = clamp((v - 0.62) / 0.38), r = (1 - 0.13 * up ** 2) * cos(over * PI / 2) ** 0.8, front = cos(a)
    const pinch = sun ? 0 : 0.16 * clamp(front) ** 2 * up * (1 - over) * (abs(sin(a)) > 0.12 ? 1 : 0.5)
    const dent = sun ? 0 : 0.026 * clamp(over * 1.5) * Math.exp(-((sin(a) * r / 0.42) ** 2))
    return [sin(a) * W * r * (1 - pinch), base + (tall - base) * (0.88 * up + 0.12 * sin(over * PI / 2)) - dent, zc + cos(a) * L * r, 0.12 * v]
  }
  const brim = (a: number, v: number): [number, number, number, number] => {
    const wide = sun ? 0.098 : 0.05, e = v * wide, s = abs(sin(a))
    const y = sun ? -0.22 * e - 2.0 * e * e + 0.009 * v * sin(3 * a + 1) + 0.005 * v * sin(7 * a) : 0.018 * v * v * s ** 3 - 0.012 * v * clamp(cos(a)) + 0.012 * v * clamp(-cos(a))
    return [sin(a) * (W + e), base + y, zc + cos(a) * (L + e), 0.12 + e]
  }
  sheet(52, 22, 'straw', straw, [700, 220, 40], crown)
  sheet(64, 7, 'straw', straw, [620, 220, 70], (a, v) => brim(a, v))
  sheet(64, 3, 'straw', new T.Color(straw).multiplyScalar(0.94).getHex(), [240, 90, 0], (a, v) => { const [x, y, z, w] = brim(a, 1 - v * 0.25); return [x, y - 0.004 * sin(v * PI), z, w] })
  sheet(48, 3, 'plain', sun ? 0x8c2f3c : 0x2a2724, [300, 100, 0], (a, v) => { const [x, y, z, w] = crown(a, 0.02 + v * (sun ? 0.2 : 0.16)); return [x * 1.022, y, zc + (z - zc) * 1.018, w] })
  return out
}

/** Portraits lined up on the same eyes, nose, mouth and chin, so that any face
 *  fits any head; alpha says how wet the surface is. */
async function faces(maps: any) {
  const size = 418, W = size * 4, H = size * 2, image = maps.portraits.image, canvas = document.createElement('canvas')
  canvas.width = image.width; canvas.height = image.height
  const x = canvas.getContext('2d', { willReadFrequently: true })!
  x.drawImage(image, 0, 0)
  const from = x.getImageData(0, 0, canvas.width, canvas.height).data, cell = canvas.width / 3
  // Nose centre, eye height, half eye spacing, nose, lips, chin: heads.ts.
  const marks: Record<number, number[]> = { 2: [214, 182, 64, 280, 325, 412], 3: [214, 183, 65, 280, 322, 413], 4: [210, 173, 64, 269, 314, 408], 5: [216, 170, 66, 267, 309, 403], 6: [218, 180, 66, 277, 321, 413], 7: [212, 172, 68, 275, 316, 410], 8: [214, 175, 66, 274, 320, 411] }
  const out = new Uint8Array(W * H * 4), lin = (v: number) => (v / 255) ** 2.2, srgb = (v: number) => Math.round(255 * clamp(v) ** (1 / 2.2))
  ;[[5, 7, 2, 8], [3, 4, 6]].forEach((row, r) => row.forEach((id, c) => {
    const a = marks[r ? 3 : 7], b = marks[id], tone = new T.Color(skin[r ? 3 : 7]), own = new T.Color(skin[id]), gain = [0.81 * tone.r / own.r, 0.76 * tone.g / own.g, 0.71 * tone.b / own.b]
    const ys = [[0, max(0, b[1] - a[1] * b[2] / a[2])], [a[1], b[1]], [a[3], b[3]], [a[4], b[4]], [a[5], b[5]], [size, size]]
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      let k = 0
      while (k < ys.length - 2 && j > ys[k + 1][0]) k++
      const sy = ys[k][1] + ((j - ys[k][0]) / (ys[k + 1][0] - ys[k][0])) * (ys[k + 1][1] - ys[k][1]), sx = b[0] + ((i - a[0]) * b[2]) / a[2]
      const fx = clamp(sx, 1, size - 3) * cell / size + (id % 3) * cell, fy = clamp(sy, 1, size - 3) * cell / size + Math.floor(id / 3) * cell, x0 = Math.floor(fx), y0 = Math.floor(fy), u = fx - x0, v = fy - y0
      const o = ((r * size + j) * W + c * size + i) * 4
      for (let n = 0; n < 3; n++) { const s = (p: number, q: number) => lin(from[((y0 + q) * canvas.width + x0 + p) * 4 + n]); out[o + n] = srgb(((s(0, 0) * (1 - u) + s(1, 0) * u) * (1 - v) + (s(0, 1) * (1 - u) + s(1, 1) * u) * v) * gain[n]) }
      const eye = 1 - clamp((hypot((abs(i - a[0]) - a[2]) / 21, (j - a[1]) / 8) - 0.75) * 4), lip = 1 - clamp((hypot((i - a[0]) / 46, (j - a[4]) / 15) - 0.7) * 3)
      out[o + 3] = 70 + 185 * max(eye, 0.4 * lip)
    }
  }))
  // The ear, its colour scaled to match the skin around it.
  const ear = maps.dermis.image, tone = new T.Color(skin[3])
  canvas.width = canvas.height = size
  x.drawImage(ear, ear.width * 0.004, ear.height * 0.504, ear.width * 0.492, ear.height * 0.492, 0, 0, size, size)
  const e = x.getImageData(0, 0, size, size).data
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const o = ((size + j) * W + 3 * size + i) * 4, s = (j * size + i) * 4
    ;[2.07 * tone.r, 6.06 * tone.g, 9.8 * tone.b].forEach((k, n) => { out[o + n] = srgb(lin(e[s + n]) * k) })
    out[o + 3] = 70
  }
  await fetch('/save/riders.rgba', { method: 'POST', body: out })
}

export async function riders() {
  await M.ready
  const maps = await bayonMaps()
  // The handlebar grip, from vehicle.ts, seen from the driver's saddle.
  const c = cos(-0.36), s = sin(-0.36), fork = (p: P): P => [p[0], 0.29 + p[1] * c - p[2] * s, 0.68 + p[1] * s + p[2] * c]
  const saddle: P = [0, 0.85, -0.25], grip = (side: number) => { const a = fork([side * 0.25, 0.762, -0.066]), b = fork([side * 0.37, 0.76, -0.165]); return { at: sub(mid(a, b, 0.55), saddle), axis: unit(sub(b, a)) } }
  const riding = {
    woman: false, hip: [0, 0.05, -0.02], seat: -0.032, lean: 0.17, curve: 0.22, build: 1.02,
    knee: bend([0.085, 0.045, 0], [0.165, -0.47, 0.25], 0.42, 0.4, [0.35, 0.4, 1]), ankle: [0.165, -0.47, 0.25], toe: -0.557,
    wrists: (k) => { const { at, axis } = grip(k), N = unit([0.0, 1, -0.32]), D = unit(cross(axis, N)), F: P = D[2] > 0 ? D : [-D[0], -D[1], -D[2]], n = unit(cross(F, axis)), up: P = n[1] > 0 ? n : [-n[0], -n[1], -n[2]]; return { at: add(add(at, F, -0.094), up, 0.026), D: F, N: up, curl: [0.62, 1.25, 1.0], spread: 0 } },
    elbow: (k) => [k * 0.9, -0.55, -0.25],
  }
  const list = [
    person({
      name: 'driver', ...riding,
      top: { cloth: 'polo', tint: 0xffffff, collar: true, sleeve: 0.62 }, legs: { cloth: 'twill', tint: 0x2c2e33, cut: 'straight' },
      face: 0, hat: null, tone: 7, shoe: 0x33241a, smile: 0.25, scarf: true,
    }, maps),
    person({
      name: 'rider0', woman: false, hip: [0, 0.02, 0], seat: -0.05, lean: -0.13, curve: 0.2, build: 1.1,
      knee: bend([0.085, 0.015, 0.01], [0.135, -0.385, 0.36], 0.42, 0.4, [0.12, 1, 0.8]), ankle: [0.135, -0.385, 0.36], toe: -0.468,
      wrists: (k) => ({ at: [k * 0.135, 0.108, 0.245], D: unit([-k * 0.1, -0.22, 1]), N: unit([k * 0.15, 1, 0.2]), curl: [0.32, 0.4, 0.25], spread: 0.09 }),
      elbow: (k) => [k * 0.8, -0.5, -0.6],
      top: { cloth: 'shirt', tint: 0x86a3b8, collar: true, sleeve: 0.68 }, legs: { cloth: 'twill', tint: 0x8d7a5c, cut: 'shorts' },
      face: 1, hat: 'trilby', tone: 7, shoe: 0x3d4a58, smile: 0.9,
    }, maps),
    person({
      name: 'rider1', woman: true, hip: [0, 0.015, 0], seat: -0.05, lean: -0.1, curve: 0.14, build: 0.96,
      knee: bend([0.085, 0.01, 0.01], [0.095, -0.385, 0.34], 0.41, 0.39, [0.05, 1, 0.8]), ankle: [0.095, -0.385, 0.34], toe: -0.468,
      wrists: (k) => ({ at: [k * 0.085, 0.105, 0.215], D: unit([-k * 0.42, -0.18, 1]), N: unit([k * 0.1, 1, 0.2]), curl: [0.28, 0.35, 0.25], spread: 0.05 }),
      elbow: (k) => [k * 0.8, -0.6, -0.5],
      top: { cloth: 'blouse', tint: 0xd8cfc0, collar: false, sleeve: 0.55 }, legs: { cloth: 'print', tint: 0x2b4a63, cut: 'loose' },
      face: 0, hat: 'sun', tone: 3, shoe: 0x6b4a30, smile: 1,
    }, maps),
    // The drivers to choose from. Their colours are put on by src/drivers.ts.
    person({
      name: 'ace0', ...riding, build: 0.97,
      top: { cloth: 'shirt', tint: 0xffffff, collar: true, sleeve: 0.66 }, legs: { cloth: 'twill', tint: 0xffffff, cut: 'straight' },
      face: 0, hat: null, tone: 7, shoe: 0xffffff, smile: 0.7, sandals: true, bare: true,
    }, maps),
    person({
      name: 'ace1', ...riding, build: 1.1,
      top: { cloth: 'shirt', tint: 0xffffff, collar: true, sleeve: 0.86 }, legs: { cloth: 'twill', tint: 0xffffff, cut: 'straight' },
      face: 0, hat: null, tone: 7, shoe: 0xffffff, smile: 0.5, rolled: true, bare: true,
    }, maps),
  ]
  const out: object[] = [], sizes: string[] = []
  for (const [i, name] of ['driver', 'rider0', 'rider1', 'ace0', 'ace1'].entries()) for (const p of list[i]) {
    const total = [0, 0, 0]
    for (let level = 0; level < 3; level++) {
      const o = { name: `${name}-${p.name}-${level}`, pivot: p.pivot, wrist: p.wrist, position: [] as number[], normal: [] as number[], color: [] as number[], uv: [] as number[], kind: [] as number[], index: [] as number[], loose: true }
      for (const r of p.ready!) {
        if (!r.goals[level] || !r.index.length) continue
        const pos = new Float32Array(r.position), n = pos.length / 3, attrs = new Float32Array(n * 5)
        for (let k = 0; k < n; k++) attrs.set([r.normal[k * 3], r.normal[k * 3 + 1], r.normal[k * 3 + 2], r.uv[k * 2], r.uv[k * 2 + 1]], k * 5)
        const w = level === 2 ? 0 : 0.12, picture = r.kind[1] || r.kind.some((v, k) => k % 4 === 1 && v) ? 2 : 0
        const ix = r.index.length / 3 <= r.goals[level] ? r.index : [...M.simplifyWithAttributes(new Uint32Array(r.index), pos, 3, attrs, 5, [w, w, w, picture, picture], null, r.goals[level] * 3, 1, ['Prune'])[0]]
        const to = new Map<number, number>(), base = o.position.length / 3
        for (const v of ix) {
          if (!to.has(v)) {
            to.set(v, base + to.size)
            o.position.push(r.position[v * 3] - p.pivot[0], r.position[v * 3 + 1] - p.pivot[1], r.position[v * 3 + 2] - p.pivot[2])
            o.normal.push(...r.normal.slice(v * 3, v * 3 + 3)); o.color.push(...r.color.slice(v * 3, v * 3 + 3)); o.uv.push(...r.uv.slice(v * 2, v * 2 + 2)); o.kind.push(...r.kind.slice(v * 4, v * 4 + 4))
          }
          o.index.push(to.get(v)!)
        }
      }
      total[level] = o.index.length / 3
      out.push(o)
    }
    sizes.push(`${name}-${p.name} ${total.join('/')}`)
  }
  await Promise.all([faces(maps), fetch('/save/riders.json', { method: 'POST', body: JSON.stringify(out) })])
  return sizes.join(', ')
}
