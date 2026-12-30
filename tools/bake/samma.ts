// Samma, sculpted like the riders and in the same movable pieces, but with a
// baby's proportions. The face is photos/samma.jpg, a generated picture of
// nobody real: its shadows are evened out and it is wrapped round a head shaped
// to match. Positions are metres from the middle of the hips; +Z is forward.
import { MeshoptSimplifier as M } from 'meshoptimizer/simplifier'
import { cast } from '../../src/drivers'
import { cloths } from '../../src/people'
import { ball, carve, egg, limb, melt, mesh, normals, slab, type Field, type P } from './sculpt'

const { abs, atan2, cos, exp, hypot, max, min, sin, sqrt, PI } = Math
const clamp = (v: number, a = 0, b = 1) => max(a, min(b, v))
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: P, b: P): P => add(a, b, -1)
const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: P): P => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const mid = (a: P, b: P, t: number) => add(a, sub(b, a), t)
const hash = (x: number, y: number, z: number) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s) }
function noise(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), e = (t: number) => t * t * (3 - 2 * t), u = e(x - i), v = e(y - j), w = e(z - k), l = lerp
  return l(l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w)
}
const pleat = (x: number, y: number, z: number) => (1 - abs(2 * noise(x, y, z) - 1)) ** 2
/** The same numbers every time. */
let seed = 7
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

const look = cast.find((d) => d.stroller)!.stroller!
const linear = (hex: number): P => [16, 8, 0].map((s) => { const c = ((hex >> s) & 255) / 255; return c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }) as P

// The head, about its own middle. The photograph is `px` pixels to a metre
// here, with its middle at `cx`, `cy`; every feature below was placed on it.
const head: P = [0, 0.392, 0.012], big = 1.1, px = 1 / 0.000215, cx = 988, cy = 780
const skull: Field = (x, y, z) => {
  const a = abs(x)
  let f = egg(x, y, z, [0, 0.022, -0.026], [0.0775, 0.079, 0.094])
  f = melt(f, egg(x, y, z, [0, 0.03, 0.018], [0.064, 0.05, 0.052]), 0.03) // forehead
  f = melt(f, egg(x, y, z, [0, -0.045, 0.004], [0.06, 0.055, 0.06]), 0.03)
  f = melt(f, egg(a, y, z, [0.034, -0.049, 0.027], [0.0345, 0.034, 0.036]), 0.022) // cheeks
  f = melt(f, egg(a, y, z, [0.03, -0.074, 0.012], [0.032, 0.026, 0.036]), 0.02) // and what hangs under them
  f = melt(f, egg(x, y, z, [0, -0.09, 0.034], [0.024, 0.0165, 0.022]), 0.02) // chin
  f = melt(f, egg(x, y, z, [0, -0.066, 0.043], [0.03, 0.022, 0.0225]), 0.014) // round the mouth
  f = carve(f, egg(a, y, z, [0.03, -0.006, 0.086], [0.019, 0.0125, 0.019]), 0.018) // eye sockets
  f = melt(f, egg(a, y, z, [0.0295, -0.0085, 0.0475], [0.0165, 0.0115, 0.0145]), 0.006) // eyes under their lids
  f = melt(f, limb(x, y, z, [0, -0.008, 0.056], [0, -0.03, 0.0665], 0.0075, 0.0105), 0.014) // nose
  f = melt(f, egg(a, y, z, [0.0115, -0.034, 0.062], [0.008, 0.0065, 0.0085]), 0.006)
  f = melt(f, limb(a, y, z, [0, -0.0572, 0.064], [0.019, -0.0605, 0.053], 0.0036, 0.0022), 0.006) // lips
  f = melt(f, limb(a, y, z, [0, -0.0755, 0.0625], [0.019, -0.066, 0.053], 0.0044, 0.0022), 0.006)
  return carve(f, egg(x, y, z, [0.0015, -0.0655, 0.071], [0.0165, 0.006, 0.0075]), 0.005)
}
/** How much hair there is: 1 on the scalp, 0 on the face and neck. */
function hairy(x: number, y: number, z: number) {
  const t = abs(atan2(x, z + 0.02)) * 57.3, line = [[0, 0.061], [22, 0.058], [40, 0.042], [55, 0.021], [68, 0.0], [84, 0.004], [98, 0.006], [112, -0.03], [135, -0.05], [180, -0.056]]
  let i = 1
  while (i < line.length - 1 && t > line[i][0]) i++
  const [[a, b], [c, d]] = [line[i - 1], line[i]]
  return smooth(-0.006, 0.026, y - lerp(b, d, smooth(a, c, t)) - 0.007 * (noise(x * 260, y * 60, z * 260) - 0.5))
}
const scalp: Field = (x, y, z) => skull(x, y, z) - 0.0035 * hairy(x, y, z) * (0.6 + 0.8 * pleat(x * 60 + y * 25, y * 22, z * 45))
const ear = (s: number): Field => (x, y, z) => {
  // Seen from the side: u backwards, v up, w out from the head.
  const a = x * s - 0.0715, back = z + 0.012, u = -back * 0.86 + a * 0.5, w = a * 0.86 + back * 0.5, v = y + 0.036 - 0.1 * u
  const wide = 0.0165 * (v > 0 ? 1 : 1 + 0.35 * v / 0.026), r = hypot(u / wide, v / 0.0265)
  let f = max((r - 1) * 0.0165, abs(w - 0.0025 - 0.35 * max(u, 0)) - 0.0022)
  f = melt(f, hypot((r - 0.93) * 0.0175, w - 0.0068 - 0.35 * max(u, 0)) - 0.003, 0.003) // the rim
  f = carve(f, egg(u, v, w, [-0.003, -0.004, 0.0066], [0.0068, 0.0094, 0.0048]), 0.0025) // the hollow
  f = melt(f, ball(u, v, w, [-0.002, -0.0225, 0.0045], 0.0052), 0.005) // the lobe
  f = melt(f, limb(u, v, w, [0.0035, 0.013, 0.0062], [0.0072, -0.011, 0.0078], 0.0026, 0.003), 0.004)
  f = melt(f, egg(u, v, w, [-0.0135, -0.004, 0.005], [0.0032, 0.0055, 0.0035]), 0.004)
  return melt(f, limb(u, v, w, [-0.008, 0.012, -0.012], [-0.008, -0.014, -0.012], 0.009), 0.008)
}

// Below the neck
const S = (s: number): P => [s * 0.09, 0.245, 0], W = (s: number): P => [s * 0.086, 0.191, 0.199]
function elbow(s: number): P {
  const a = S(s), b = W(s), l1 = 0.112, l2 = 0.105, d = sub(b, a), l = min(hypot(...d), (l1 + l2) * 0.998), u = unit(d), k = (l * l + l1 * l1 - l2 * l2) / (2 * l)
  const pole: P = [s * 0.7, -1, -0.2]
  return add(add(a, u, k), unit(add(pole, u, -dot(pole, u))), sqrt(max(0, l1 * l1 - k * k)))
}
const torso = (x: number, y: number, z: number) => {
  let f = egg(x, y, z, [0, 0.2, 0], [0.086, 0.085, 0.068])
  f = melt(f, egg(x, y, z, [0, 0.105, 0.012], [0.094, 0.1, 0.086]), 0.06)
  f = melt(f, limb(abs(x), y, z, [0.03, 0.252, -0.006], [0.088, 0.245, 0], 0.034, 0.036), 0.03)
  return melt(f, egg(x, y, z, [0, 0.015, -0.004], [0.104, 0.072, 0.09]), 0.05)
}
const neckline = (x: number, y: number, z: number) => hypot(hypot(x, (z - 0.004) * 0.98) - 0.0565, (y - 0.283 + 0.42 * (z - 0.004)) * 0.8)
const shirt: Field = (x, y, z) => {
  const lap = clamp(1 - (y - 0.03) / 0.12), pit = clamp(1 - hypot(abs(x) - 0.085, y - 0.2) / 0.09)
  let f = torso(x, y, z) - 0.006
  f -= 0.011 * lap * pleat(x * 9 + 3, y * 42 + 2 * noise(x * 11, y * 8, z * 11), z * 9) + 0.006 * pit * pleat((abs(x) + y) * 38, y * 9, z * 14) + 0.0025 * pleat(x * 19 + 9, y * 14, z * 19) - 0.002
  f = max(f, 0.012 + 0.006 * sin(x * 40) - y)
  return max(f, -max(hypot(x, z - 0.004) - 0.055, 0.262 - 0.42 * (z - 0.004) - y))
}
const collar: Field = (x, y, z) => neckline(x, y, z) - 0.0075 + 0.0008 * sin(atan2(x, z) * 130)
const neck: Field = (x, y, z) => melt(limb(x, y, z, [0, 0.235, -0.004], [0, 0.32, 0.0], 0.05, 0.046), egg(x, y, z, [0, 0.302, 0.028], [0.044, 0.022, 0.03]), 0.02)
const H = (s: number): P => [s * 0.052, 0.012, 0.01], K = (s: number): P => [s * 0.108, 0.04, 0.142], A = (s: number): P => [s * 0.088, -0.022, 0.243]
const trousers: Field = (x, y, z) => {
  let f = egg(x, y, z, [0, 0.018, -0.006], [0.109, 0.073, 0.095])
  const s = x < 0 ? -1 : 1, h = H(s), k = K(s), a = A(s), hem = mid(k, a, 0.86)
  let t = limb(x, y, z, h, k, 0.056, 0.05)
  t = melt(t, limb(x, y, z, k, hem, 0.047, 0.036), 0.025)
  const along = dot(sub([x, y, z], hem), unit(sub(a, k))), fold = clamp(1 - hypot(...sub([x, y, z], k)) / 0.085), low = clamp(1 - abs(along) / 0.05)
  t -= 0.01 * fold * pleat(x * 12 + s, (y + z) * 36, (y - z) * 9) + 0.004 * low * pleat(x * 9, (y - z) * 40, 3)
  t = melt(max(t, along), hypot(max(hypot(...add(sub([x, y, z], hem), unit(sub(a, k)), -along)) - 0.0345, 0), max(abs(along) - 0.008, 0)) - 0.0042, 0.004) // the cuff
  f = melt(f, t, 0.03) - 0.003 * pleat(x * 15 + 5, y * 13 + z * 12, z * 8)
  return f
}
const foot = (s: number): Field => (x, y, z) => {
  // d from heel to toes, n out of the top of the foot, o outwards
  const p = sub([x, y, z], A(s)), D = unit([s * 0.22, 0.86, 0.46]), N0 = unit([0, 0.5, -0.86]), N = unit(add(N0, D, -dot(N0, D))), O0 = cross(D, N), O: P = O0[0] * s > 0 ? O0 : [-O0[0], -O0[1], -O0[2]]
  const d = dot(p, D), n = dot(p, N), o = dot(p, O)
  let f = limb(x, y, z, mid(K(s), A(s), 0.6), A(s), 0.031, 0.0245)
  f = melt(f, ball(d, n, o, [-0.004, -0.012, 0], 0.0215), 0.012)
  f = melt(f, limb(d, n, o, [0.008, -0.008, 0], [0.046, -0.014, 0.001], 0.0205, 0.0155), 0.014)
  f = melt(f, limb(d, n, o, [0.05, -0.014, -0.0125], [0.05, -0.014, 0.0135], 0.0125, 0.0105), 0.009)
  let toes = 9
  for (let i = 0; i < 5; i++) { const at = -0.0165 + i * 0.0088, far = 0.0705 - 0.0028 * i - (i ? 0 : 0.0005); toes = min(toes, limb(d, n, o, [0.054, -0.013, at * 0.9], [far, -0.0115, at * 1.06], i ? 0.0056 : 0.0078, i ? 0.0049 - 0.0002 * i : 0.0072)) }
  return melt(f, toes, 0.0035)
}
/** A fat little hand closed round something, thumb inwards. */
function fist(s: number): Field {
  const w = W(s), D = unit(sub(w, elbow(s))), N0: P = [0, 1, 0.05], N = unit(add(N0, D, -dot(N0, D))), I0 = cross(D, N), I: P = I0[0] * s < 0 ? I0 : [-I0[0], -I0[1], -I0[2]]
  const fingers: [P, P, number, number][] = []
  for (let i = 0; i < 4; i++) {
    const o = 0.0165 - 0.0112 * i, k = [0.95, 1, 0.96, 0.82][i]
    let d = 0.037, n = 0.003, a = 0.12
    ;[0.0165, 0.0125, 0.0105].forEach((l, j) => { const from: P = [d, n, o]; a += [0.45, 1.05, 0.95][j]; d += cos(a) * l * k; n -= sin(a) * l * k; fingers.push([from, [d, n, o * (1 - 0.04 * j)], 0.0074 - j * 0.0006, 0.007 - j * 0.0008]) })
  }
  return (x, y, z) => {
    const p = sub([x, y, z], w), d = dot(p, D), n = dot(p, N), o = dot(p, I)
    let f = limb(d, n, o, [-0.02, 0, 0], [0.004, 0, 0], 0.0185, 0.0165)
    f = melt(f, slab(d, n, o, [0.024, 0, 0.0005], [0.022, 0.0115, 0.0235], 0.0112), 0.01)
    f = melt(f, egg(d, n, o, [0.016, -0.006, 0.013], [0.017, 0.01, 0.012]), 0.008)
    let g = 9
    for (const [a, b, r, q] of fingers) g = min(g, limb(d, n, o, a, b, r, q))
    g = min(g, melt(limb(d, n, o, [0.012, -0.006, 0.02], [0.028, -0.014, 0.0255], 0.0088, 0.0078), limb(d, n, o, [0.028, -0.014, 0.0255], [0.04, -0.021, 0.0165], 0.0076, 0.0062), 0.003))
    // Dimples where grown-ups have knuckles
    return melt(f, g, 0.0042) + 0.0016 * exp(-((d - 0.037) ** 2) / 1.2e-5) * (n > 0 ? 1 : 0) * (0.5 + 0.5 * cos((o - 0.0053) * 561))
  }
}
const strap: Field = (x, y, z) => {
  const a = abs(x), over = a - lerp(0.02, 0.05, clamp((y - 0.07) / 0.17)), waist = hypot(max(abs(y - 0.062) - 0.0095, 0), 0)
  const web = min(max(abs(over) - 0.0105, 0.068 - y), max(waist, -z - 0.02))
  return max(abs(torso(x, y, z) - 0.0142) - 0.0025, web)
}
const front = (x: number, y: number) => { let z = 0.16; for (let i = 0; i < 60; i++) z -= torso(x, y, z) * 0.8; return z }
const buckle = front(0, 0.066) + 0.0135

interface Layer { field: Field; low: P; high: P; step: number; cloth: keyof typeof cloths; tint: number; goals: [number, number, number]; uv?: (x: number, y: number, z: number) => [number, number] }
interface Raw { position: number[]; normal: number[]; color: number[]; uv: number[]; kind: number[]; index: number[]; goals: [number, number, number]; ready?: boolean }

const box = (points: P[], pad: number): { low: P; high: P } => ({ low: [0, 1, 2].map((k) => min(...points.map((p) => p[k])) - pad) as P, high: [0, 1, 2].map((k) => max(...points.map((p) => p[k])) + pad) as P })
const whole: Field = (x, y, z) => {
  let f = min(torso(x, y, z), trousers(x, y, z), skull(x, y - head[1], z - head[2]), neck(x, y, z))
  for (const s of [-1, 1]) f = min(f, limb(x, y, z, S(s), elbow(s), 0.034, 0.029), limb(x, y, z, elbow(s), W(s), 0.028, 0.021))
  return f
}

// The head's picture goes once round it: across is the angle, up is the height.
const low = -0.122, tall = 0.236, axis = -0.02
const wrap = (x: number, y: number, z: number): [number, number] => [0.5 + atan2(x, z - axis) / (2 * PI), 1 - (y - low) / tall]

/** The photograph with its light taken out, as linear colour. */
function evened(photo: Uint8Array, size: number) {
  const n = size * size, rgb = new Float32Array(n * 3), mask = new Float32Array(n), bright = new Float32Array(n)
  const inside = (x: number, y: number, ex: number, ey: number, rx: number, ry: number) => hypot((x - ex) / rx, (y - ey) / ry) < 1
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { const c = photo[i * 3 + k] / 255; rgb[i * 3 + k] = c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
    const x = i % size, y = (i / size) | 0, l = 0.3 * rgb[i * 3] + 0.55 * rgb[i * 3 + 1] + 0.15 * rgb[i * 3 + 2]
    bright[i] = max(l, 0.002)
    // Bare skin only: not hair, eyes, brows, nostrils, mouth, clothes or paper.
    const face = hypot((x - 985) / 318, (y - 880) / (y < 880 ? 400 : 385)) < 1 && y > 500
    mask[i] = +(face && !inside(x, y, 842, 814, 112, 44) && !inside(x, y, 1142, 812, 112, 44) && !inside(x, y, 1000, 1088, 135, 78) && !inside(x, y, 1000, 950, 90, 32) && !inside(x, y, 835, 735, 115, 38) && !inside(x, y, 1160, 730, 115, 38))
  }
  const blur = (from: Float32Array, r: number) => {
    let a = from
    for (let pass = 0; pass < 3; pass++) for (const [step, line] of [[1, size], [size, 1]]) {
      const b = new Float32Array(n)
      for (let j = 0; j < size; j++) {
        let sum = 0
        const at = (i: number) => a[j * line + clamp(i, 0, size - 1) * step]
        for (let i = -r; i <= r; i++) sum += at(i)
        for (let i = 0; i < size; i++) { b[j * line + i * step] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r) }
      }
      a = b
    }
    return a
  }
  // Each colour on its own, because light bouncing in the shadows is redder.
  const soft = blur(mask, 5), weight = blur(mask, 26), tone: P = [0, 1, 2].map((k) => { const v: number[] = []; for (let i = 0; i < n; i += 7) if (mask[i] && i % size < 940) v.push(rgb[i * 3 + k]); return v.sort((a, b) => a - b)[v.length >> 1] }) as P
  for (let k = 0; k < 3; k++) {
    const part = new Float32Array(n)
    for (let i = 0; i < n; i++) part[i] = Math.log(max(rgb[i * 3 + k], 0.003)) * mask[i]
    const light = blur(part, 26)
    for (let i = 0; i < n; i++) if (weight[i] > 0.001) {
      const here = light[i] / weight[i], gain = clamp(exp((Math.log(tone[k]) - here) * 0.86 * smooth(0.001, 0.06, weight[i])), 0.55, 4)
      let c = rgb[i * 3 + k] * gain
      const top = tone[k] * 1.12
      if (c > top) c = top + (c - top) * 0.25 // shine
      // Shadows in the folds stay, but soft: the game's own light adds to them.
      const least = tone[k] * 0.84
      if (c < least) c = lerp(c, least + (c - least) * 0.3, soft[i])
      rgb[i * 3 + k] = c
    }
  }
  return { rgb, tone }
}

function picture({ rgb, tone }: ReturnType<typeof evened>, size: number, W_: number, H_: number) {
  const out = new Uint8Array(W_ * H_ * 4), hair = linear(look.hair)
  const sample = (x: number, y: number): P => {
    const u = clamp(cx + x * px, 0, size - 2), v = clamp(cy - y * px, 0, size - 2), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j
    return [0, 1, 2].map((k) => lerp(lerp(rgb[(j * size + i) * 3 + k], rgb[(j * size + i + 1) * 3 + k], a), lerp(rgb[((j + 1) * size + i) * 3 + k], rgb[((j + 1) * size + i + 1) * 3 + k], a), b)) as P
  }
  for (let j = 0; j < H_; j++) for (let i = 0; i < W_; i++) {
    const a = ((i + 0.5) / W_ - 0.5) * 2 * PI, y = low + tall * (1 - (j + 0.5) / H_), sx = sin(a), sz = cos(a)
    let r = 0.13
    for (let k = 0; k < 40; k++) { const d = skull(sx * r, y, axis + sz * r); r -= d * 0.75; if (abs(d) < 1e-4 || r < 0.002) break }
    r = max(r, 0.002)
    const x = sx * r, z = axis + sz * r, e = 0.0015
    const nx = skull(x + e, y, z) - skull(x - e, y, z), ny = skull(x, y + e, z) - skull(x, y - e, z), nz = skull(x, y, z + e) - skull(x, y, z - e), facing = nz / (hypot(nx, ny, nz) || 1)
    // Skin: the photograph in front, its own colour with some mottling round the sides.
    const mottle = 0.5 * noise(x * 60, y * 60, z * 60) + 0.5 * noise(x * 170, y * 170, z * 170), rosy = smooth(0.035, 0.0, hypot(abs(x) - 0.05, y + 0.045, z - 0.035))
    let c = tone.map((t, k) => t * (0.9 + 0.14 * mottle) * [1 + 0.05 * rosy, 1 - 0.1 * rosy, 1 - 0.08 * rosy][k]) as P
    // One side of the photograph is in shadow, so the lit side stands in for it,
    // from next to the nose and the mouth outwards.
    const nostril = smooth(-0.016, -0.026, y) * smooth(-0.046, -0.041, y), low_ = smooth(-0.038, -0.046, y), from = lerp(0.006, 0.0005, low_) + 0.0145 * nostril
    const other = smooth(from, from + lerp(0.009, 0.003, low_), x), near = sample(-x * 0.965 + lerp(0.0022, 0.004, low_), y), left = sample(x * 0.965, y)
    const shot = left.map((v, k) => lerp(v, near[k], other)) as P
    const wide = y > 0.02 ? lerp(0.064, 0.056, smooth(0.02, 0.05, y)) : lerp(0.064, 0.034, smooth(-0.058, -0.1, y))
    const seen = smooth(0.2, 0.5, facing) * smooth(wide, wide - 0.012, abs(x)) * smooth(-0.107, -0.092, y) * smooth(0.078, 0.06, y)
    c = c.map((v, k) => lerp(v, shot[k], seen)) as P
    // Some light gets into an open mouth.
    const inner = smooth(1.15, 0.6, hypot((x - 0.002) / 0.019, (y + 0.0645) / 0.0085)) * (z > 0 ? 1 : 0)
    c = c.map((v, k) => v + [0.075, 0.016, 0.014][k] * inner * smooth(0.12, 0.03, v)) as P
    // Fine dark hair, thin enough at the edge to see through.
    const grown = hairy(x, y, z), way = atan2(x, z + 0.05), lock = noise(way * 34 + y * 40, y * 55, z * 30), thin = noise(way * 230 + y * 210, y * 60, z * 120)
    const cover = clamp(grown * 1.75 * (0.62 + 0.75 * thin) - 0.55 * (1 - grown)) * (1 - 0.5 * seen * smooth(0.012, 0.0, y - 0.052) * smooth(0.045, 0.03, abs(x))), dark = 0.45 + 2.4 * lock * thin * thin
    c = c.map((v, k) => lerp(v, hair[k] * dark, cover)) as P
    // Wet or oily: eyes and lips most, then the nose and forehead.
    const at = (ex: number, ey: number, rx: number, ry: number) => smooth(1.1, 0.7, hypot((x - ex) / rx, (y - ey) / ry)) * (z > 0 ? 1 : 0)
    const wet = max(at(-0.0285, -0.0075, 0.0125, 0.0052), at(0.031, -0.0065, 0.0125, 0.0052), 0.85 * at(0.002, -0.0665, 0.024, 0.0155), 0.32, 0.5 * at(0, -0.031, 0.012, 0.01)) * (1 - 0.6 * cover)
    const o = (j * W_ + i) * 4
    const grey = 0.3 * c[0] + 0.55 * c[1] + 0.15 * c[2]
    c = c.map((v) => lerp(v, grey, 0.08) * 1.04) as P
    c.forEach((v, k) => (out[o + k] = 255 * clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)))
    out[o + 3] = 255 * clamp(wet, 0.05)
  }
  return out
}

/** Loose hair: thin ribbons that leave the scalp and follow the way it is combed. */
function strands(count: number, wide: number, goals: Raw['goals']): Raw {
  const r: Raw = { position: [], normal: [], color: [], uv: [], kind: [], index: [], goals, ready: true }, tint = linear(look.hair), whorl: P = [0.006, 0.098, -0.05]
  const slope = (p: P): P => { const [n0, n1, n2] = normals(scalp, p); return [n0, n1, n2] }
  for (let q = 0; q < count; q++) {
    const tuft = q < count * 0.03, fair = 1 + 4 * random() ** 2
    let p: P
    do {
      const a = random() * 2 * PI, h = random() * 2 - 1, k = sqrt(1 - h * h), d: P = tuft ? unit([-0.02 + 0.13 * (random() - 0.5), 1, -0.02 + 0.2 * (random() - 0.5)]) : [cos(a) * k, h, sin(a) * k]
      p = [0, 0.01, -0.02]
      for (let i = 0; i < 40; i++) p = add(p, d, max(-scalp(...p), 0.0002))
    } while (hairy(...p) < 0.22 + 0.5 * random())
    const long = (tuft ? 0.03 : 0.022) + 0.02 * random(), steps = tuft ? 7 : 5, swirl = 0.45 + 1.5 * (noise(p[0] * 38, p[1] * 38, p[2] * 38) - 0.5) + 0.3 * (random() - 0.5), rise = tuft ? 1 : 0.02 + 0.6 * random() ** 9, id = random() * 9
    let n = slope(p), way = unit(add(sub(p, whorl), n, -dot(sub(p, whorl), n)))
    way = unit(add(add(way, cross(n, way), swirl), [0, -0.35, p[2] > 0.02 ? 0.1 : 0]))
    if (tuft) way = unit([-0.5 + 0.9 * (random() - 0.5), 0.9, 0.25 + 0.7 * (random() - 0.5)])
    const width = wide * (0.7 + 0.6 * random())
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, side = unit(cross(n, way)), half = width * (1 - t) ** 0.6 * 0.5 + 0.00012
      for (const e of [-1, 1]) {
        const v = add(p, side, e * half)
        r.position.push(...add(v, head)); r.normal.push(...unit(add(n, side, e * 0.45))); r.color.push(...tint.map((c) => c * fair)); r.uv.push(id + e * 0.0012, t * 0.05); r.kind.push(cloths.hair, 0, 255, 0)
      }
      if (i) { const b = r.position.length / 3; r.index.push(b - 4, b - 3, b - 2, b - 2, b - 3, b - 1) }
      // The hairline stays short.
      if (!tuft && i > 1 && hairy(...p) < 0.2 && random() < 0.93) break
      p = add(p, way, long / steps)
      if (tuft) { way = unit(add(way, [-0.22, -0.16 * i, 0.05])); n = unit(add([0, 0.3, 1], way, -dot([0, 0.3, 1], way))); continue }
      n = slope(p)
      p = add(p, n, 0.0003 + 0.0008 * (1 - hairy(...p)) + rise * 0.009 * t - scalp(...p))
      way = unit(add(add(way, n, -dot(way, n)), [0, -0.12, 0]))
    }
  }
  return r
}

const shade = (r: Raw, at: P = [0, 0, 0]) => {
  for (let i = 0; i < r.position.length / 3; i++) {
    let shut = 0
    for (const d of [0.01, 0.025, 0.05, 0.09, 0.15]) shut += max(0, d - whole(r.position[i * 3] + at[0] + r.normal[i * 3] * d, r.position[i * 3 + 1] + at[1] + (r.normal[i * 3 + 1] + 0.3) * d, r.position[i * 3 + 2] + at[2] + r.normal[i * 3 + 2] * d)) / d / 5
    r.kind[i * 4 + 2] = Math.round(255 * clamp(1.04 - shut * 1.15, 0.08, 1))
  }
}
/** One share of the work, so that several can be done at once. */
export async function samma(part: 'picture' | 'body' | 'head' | 'arms', photo: Uint8Array, size: number, W_: number, H_: number) {
  await M.ready
  const light = evened(photo, size), { tone } = light
  if (part === 'picture') return { map: picture(light, size, W_, H_) }
  const skin = tone.map((v, k) => v * [1.13, 1.15, 1.12][k]) as P
  const shaded = (l: Layer, hidden: Field[] = []): Raw => {
    const fine = mesh(l.field, l.low, l.high, l.step), n = fine.position.length / 3, tint = l.cloth === 'skin' ? skin : linear(l.tint)
    const deep = Uint8Array.from({ length: n }, (_, i) => { const [x, y, z] = fine.position.subarray(i * 3, i * 3 + 3); return +hidden.some((f) => f(x, y, z) < -0.005) })
    const r: Raw = { position: [...fine.position], normal: [], color: [], uv: [], kind: [], index: [...fine.index].filter((_, i, a) => { const t = i - (i % 3); return !(deep[a[t]] && deep[a[t + 1]] && deep[a[t + 2]]) }), goals: l.goals }
    // Small shapes need a finer slope than the sculpting kit takes.
    for (let i = 0; i < n; i++) {
      const [x, y, z] = fine.position.subarray(i * 3, i * 3 + 3), e = 0.0012
      r.normal.push(...unit([l.field(x + e, y, z) - l.field(x - e, y, z), l.field(x, y + e, z) - l.field(x, y - e, z), l.field(x, y, z + e) - l.field(x, y, z - e)]))
      r.color.push(...tint)
      r.uv.push(...(l.uv?.(x, y, z) ?? [0, 0]))
      r.kind.push(cloths[l.cloth], 0, 255, 0)
    }
    shade(r)
    return r
  }
  const round = (x: number, y: number, z: number): [number, number] => [atan2(x, z) * 0.09, y]
  const cream = look.suit, hood = look.hood, web = 0x2a2b2e
  const pieces: { name: string; pivot: P; wrist?: P; raws: Raw[] }[] = []
  let top: Raw | undefined
  if (part === 'body') pieces.push({ name: 'body', pivot: [0, 0, 0], raws: [
    shaded({ field: shirt, ...box([[-0.1, 0, -0.08], [0.1, 0.3, 0.1]], 0.035), step: 0.0036, cloth: 'jersey', tint: cream, uv: round, goals: [3400, 900, 220] }),
    shaded({ field: collar, ...box([[-0.06, 0.24, -0.06], [0.06, 0.33, 0.065]], 0.015), step: 0.0026, cloth: 'jersey', tint: hood, uv: (x, y, z) => [y, atan2(x, z) * 0.06], goals: [900, 260, 40] }),
    shaded({ field: neck, ...box([[-0.05, 0.24, -0.05], [0.05, 0.33, 0.06]], 0.012), step: 0.004, cloth: 'skin', tint: 0, goals: [500, 160, 0] }),
    shaded({ field: trousers, ...box([H(-1), H(1), K(-1), K(1), A(-1), A(1), [0, 0.05, -0.09]], 0.07), step: 0.0038, cloth: 'jersey', tint: look.trousers, uv: (x, y, z) => [x, z - y], goals: [3600, 900, 260] }),
    ...[-1, 1].map((s) => shaded({ field: foot(s), ...box([A(s), add(A(s), [s * 0.02, 0.066, 0.036])], 0.034), step: 0.0021, cloth: 'skin', tint: 0, goals: [2200, 500, 60] })),
    shaded({ field: strap, ...box([[-0.1, 0.04, -0.05], [0.1, 0.27, 0.1]], 0.025), step: 0.0021, cloth: 'webbing', tint: web, uv: (x, y) => [abs(x), y], goals: [2400, 600, 0] }),
    shaded({ field: (x, y, z) => slab(x, y, z, [0, 0.066, buckle], [0.017, 0.0185, 0.0065], 0.005), ...box([[0, 0.066, buckle]], 0.026), step: 0.002, cloth: 'leather', tint: 0x18191b, goals: [260, 80, 0] }),
    shaded({ field: (x, y, z) => slab(x, y, z, [0, 0.064, buckle + 0.0062], [0.0085, 0.0085, 0.0022], 0.002), ...box([[0, 0.064, buckle + 0.006]], 0.012), step: 0.0012, cloth: 'leather', tint: hood, goals: [160, 40, 0] }),
  ] })
  if (part === 'head') {
  top = shaded({ field: scalp, low: [-0.09, -0.118, -0.13], high: [0.09, 0.112, 0.092], step: 0.0021, cloth: 'skin', tint: 0, goals: [9000, 2200, 420] })
  shade(top, head)
  const ears = [-1, 1].map((s) => { const r = shaded({ field: ear(s), ...box([[s * 0.066, -0.066, -0.045], [s * 0.095, -0.004, 0.01]], 0.006), step: 0.0014, cloth: 'skin', tint: 0, goals: [1500, 300, 30] }, [skull])
    // Thin, so the light in them is warmer
    for (let i = 0; i < r.color.length; i += 3) { r.color[i + 1] *= 0.86; r.color[i + 2] *= 0.8 }
    // The hollow is darker than the open field above knows.
    const f = ear(s)
    for (let i = 0; i < r.position.length / 3; i++) { let shut = 0; for (const d of [0.003, 0.006, 0.011]) shut += max(0, d - f(...([0, 1, 2].map((k) => r.position[i * 3 + k] + r.normal[i * 3 + k] * d) as P))) / d / 3; r.kind[i * 4 + 2] = 255 * clamp(1.1 - shut * 2, 0.1, 1) }
    return r })
  for (const r of [top, ...ears]) for (let i = 0; i < r.position.length; i++) r.position[i] += head[i % 3]
  pieces.push({ name: 'head', pivot: head, raws: [top, ...ears, strands(1600, 0.0009, [99999, 0, 0]), strands(380, 0.0022, [0, 99999, 0])] })
  }
  if (part === 'arms') for (const s of [-1, 1]) {
    const i = s < 0 ? 0 : 1, a = S(s), e = elbow(s), w = W(s), cuff = mid(e, w, 0.88)
    const uv = (p: P, q: P) => { const d = unit(sub(q, p)), u = unit(cross(d, [0.3, 0.2, 1])), v = cross(d, u); return (x: number, y: number, z: number): [number, number] => { const o = sub([x, y, z], p); return [atan2(dot(o, u), dot(o, v)) * 0.034, dot(o, d)] } }
    pieces.push({ name: 'upper' + i, pivot: a, raws: [shaded({
      field: (x, y, z) => melt(limb(x, y, z, a, e, 0.0395, 0.035), egg(x, y, z, a, [0.04, 0.043, 0.043]), 0.02) - 0.005 * pleat(x * 26, (y + z) * 26, z * 18) + 0.002, ...box([a, e], 0.05), step: 0.0032, cloth: 'jersey', tint: cream, uv: uv(a, e), goals: [1000, 300, 60] })] })
    pieces.push({ name: 'fore' + i, pivot: e, wrist: w, raws: [
      shaded({ field: (x, y, z) => {
        const d = unit(sub(w, e)), along = dot(sub([x, y, z], cuff), d), near = clamp(1 + along / 0.05)
        let f = melt(limb(x, y, z, e, cuff, 0.0345, 0.0265), ball(x, y, z, e, 0.0345), 0.01) - 0.0055 * near * pleat(x * 10, along * 95 + noise(x * 30, y * 30, z * 30), z * 10) - 0.003 * pleat(x * 24, (y + z) * 24, z * 16) + 0.0015
        f = max(f, along)
        const off = hypot(...add(sub([x, y, z], cuff), d, -along))
        f = melt(f, hypot(max(off - 0.0235, 0), max(abs(along - 0.002) - 0.0085, 0)) - 0.0035, 0.003)
        return carve(f, max(off - 0.0215, 0.002 - along), 0.002)
      }, ...box([e, w], 0.045), step: 0.0028, cloth: 'jersey', tint: cream, uv: uv(e, w), goals: [1300, 360, 60] }),
      shaded({ field: fist(s), ...box([w, add(w, unit(sub(w, e)), 0.06)], 0.034), step: 0.0017, cloth: 'skin', tint: 0, goals: [2800, 600, 60] }),
    ] })
  }
  const list: object[] = [], sizes: string[] = []
  for (const p of pieces) {
    const total = [0, 0, 0]
    for (let level = 0; level < 3; level++) {
      const o = { name: `samma-${p.name}-${level}`, pivot: p.pivot, wrist: p.wrist, position: [] as number[], normal: [] as number[], color: [] as number[], uv: [] as number[], kind: [] as number[], index: [] as number[], loose: true }
      for (const r of p.raws) {
        if (!r.goals[level]) continue
        const pos = new Float32Array(r.position), n = pos.length / 3, w = level === 2 ? 0 : 0.12
        const ix = r.ready || r.index.length / 3 <= r.goals[level] ? r.index : [...M.simplifyWithAttributes(new Uint32Array(r.index), pos, 3, new Float32Array(r.normal), 3, [w, w, w], null, r.goals[level] * 3, 1, ['Prune'])[0]]
        const to = new Map<string, number>(), base = o.position.length / 3
        for (let t = 0; t < ix.length; t += 3) {
          const v = [ix[t], ix[t + 1], ix[t + 2]]
          const uvs = v.map((k): [number, number] => r === top ? wrap(r.position[k * 3] - head[0], r.position[k * 3 + 1] - head[1], r.position[k * 3 + 2] - head[2]) : [r.uv[k * 2], r.uv[k * 2 + 1]])
          // Behind the head the picture meets itself.
          if (r === top) { const far = max(...uvs.map((q) => q[0])); for (const q of uvs) if (far - q[0] > 0.5) q[0] += 1 }
          v.forEach((k, j) => {
            const key = k + (r === top && uvs[j][0] > 1 ? '+' : '')
            if (!to.has(key)) {
              to.set(key, base + to.size)
              for (let q = 0; q < 3; q++) o.position.push((r.position[k * 3 + q] - p.pivot[q]) * (p.name === 'head' ? big : 1))
              o.normal.push(...r.normal.slice(k * 3, k * 3 + 3)); o.color.push(...r.color.slice(k * 3, k * 3 + 3)); o.uv.push(...uvs[j])
              o.kind.push(r.kind[k * 4], r === top ? 255 : 0, Math.round(r.kind[k * 4 + 2]), 0)
            }
            o.index.push(to.get(key)!)
          })
        }
      }
      total[level] = o.index.length / 3
      list.push(o)
    }
    sizes.push(`${p.name} ${total.join('/')}`)
  }
  return { list, sizes: sizes.join(', ') }
}
