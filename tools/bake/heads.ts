// The heads of the grown-ups. Each driver's is sculpted to fit one of Bayon's
// generated portraits of nobody real, which is then wrapped round it with its
// own hairline, sideburns and wrinkles. The rivals and all passengers share three
// heads, made so that any of the faces for them fits. Positions are metres from the pivot of
// the neck used by the bodies in riders.ts; +Z is forward.
import { MeshoptSimplifier as M } from 'meshoptimizer/simplifier'
import { cast, type Rider } from '../../src/drivers'
import { cloths } from '../../src/people'
import { add, clamp, dot, evened, lerp, linear, lines, noise, pleat, random, smooth, sub, unit } from './kit'
import { ball, carve, egg, limb, melt, mesh, type Field, type P } from './sculpt'

const { abs, atan2, cos, hypot, max, min, sin, sqrt, PI } = Math

interface Face {
  /** Portraits on Bayon's sheet, and how much of each; more than one makes somebody new. */
  from: [number, number][]
  wide: number // the jaw and cheeks, against the usual
  hair: { up: number; back: number; long: number; wave: number; part: number; line: number }
  beard?: number
  woman?: boolean
  /** Marks to fit, in place of the portraits' own, and the colour of the skin. */
  like?: number[]
  tone?: P
  dye?: number // the hair, where src/drivers.ts does not say
  hat?: number // the height of its brim: there is no loose hair above it
  helmet?: boolean
  shaved?: boolean
  distant?: boolean // only ever seen from the road
}
const faces: Record<string, Face> = {
  Kosal: { from: [[7, 1]], wide: 1, hair: { up: 0.3, back: 0.8, long: 0.03, wave: 0.6, part: -0.03, line: 0 } },
  Sotheara: { from: [[5, 1]], wide: 1, hair: { up: 0.2, back: 1, long: 0.028, wave: 0.4, part: 0.02, line: 0 } },
  Sophak: { from: [[2, 1]], wide: 1.02, hair: { up: 0.45, back: 1, long: 0.04, wave: 0.7, part: 0.03, line: 0 } },
  Oddom: { from: [[8, 1]], wide: 0.98, hair: { up: 0.8, back: 0.9, long: 0.04, wave: 0.5, part: 0.035, line: -0.002 }, beard: 1 },
  Visoth: { from: [[5, 0.5], [2, 0.5]], wide: 1.05, hair: { up: 0.4, back: 0.7, long: 0.042, wave: 1.3, part: -0.02, line: 0.002 } },
}
export const names = Object.keys(faces)
const under = { up: 0, back: 0.7, long: 0.022, wave: 0.3, part: 0.02, line: 0 }, black = 0x1a1715
const man = { like: [214, 175, 66, 274, 318, 409], tone: [0.375, 0.16, 0.102] as P, hair: under, wide: 1, hat: 0.052, dye: black }
const woman = { like: [214, 179, 65, 275, 319, 411], tone: [0.42, 0.193, 0.124] as P, hair: { ...under, long: 0.04, line: -0.002 }, wide: 0.92, hat: 0.052, dye: black, woman: true }
/** The rivals and passengers: faces on a sheet, men on the left and women on the
 *  right, and the heads any of them fit. Mixing portraits makes somebody new. */
const party: Record<string, Face> = {
  man0: { ...man, from: [[5, 0.6], [8, 0.4]] },
  man1: { ...man, from: [[7, 0.6], [2, 0.4]], dye: 0x3b3835 },
  man2: { ...man, from: [[7, 0.65], [5, 0.35]] },
  man3: { ...man, from: [[8, 0.6], [2, 0.4]], beard: 0.45 },
  man4: { ...man, from: [[2, 0.7], [5, 0.3]] },
  woman0: { ...woman, from: [[3, 1]] },
  woman1: { ...woman, from: [[4, 1]], dye: 0x2b2624 },
  woman2: { ...woman, from: [[6, 1]] },
  woman3: { ...woman, from: [[3, 0.5], [4, 0.5]] },
  monk0: { ...man, from: [[0, 1]], tone: [0.43, 0.2, 0.128], shaved: true },
  monk1: { ...man, from: [[1, 1]], tone: [0.43, 0.2, 0.128], shaved: true },
  driver: { ...man, from: [], helmet: true },
  rider0: { ...man, from: [] },
  rider1: { ...woman, from: [] },
  gent: { ...man, from: [], hat: undefined, distant: true, hair: { up: 0.4, back: 0.9, long: 0, wave: 0.7, part: 0.03, line: 0 } },
  lady: { ...woman, from: [], hat: undefined, distant: true, hair: { up: 0.1, back: 1, long: 0, wave: 0.3, part: 0, line: -0.002 } },
  monk: { ...man, from: [], tone: [0.43, 0.2, 0.128], hat: undefined, distant: true, shaved: true },
}
export const guests = Object.keys(party)
/** How many faces are above each other (the monks' are last, side by side), the row each head shows first, and how
 *  far a picture goes on past the back of the head, where it meets itself. */
const tiers = 6, starts: Record<string, number> = { driver: 0, rider0: 2, rider1: 0, gent: 4, lady: 3, monk: 5 }, past = 1.1
const bun: P = [0, -0.045, -0.104]
/** One row of the sheet for each head, and one for all the ears. */
const rows = names.length + 1, earWide = 0.18
/** Where a point of an ear is on the photograph of one, which faces right. */
const onEar = (x: number, y: number, z: number, s: number): [number, number] => { const a = x * s - 0.0765, back = z + 0.01, u = (-back * 0.88 + a * 0.47) / 1.18, v = (y + 0.027 - 0.12 * u) / 1.2; return [clamp(0.5 - u / 0.0475, 0.02, 0.98), clamp(0.49 - v / 0.0575, 0.02, 0.98)] }

// In pixels of a 418-pixel cell: middle of the nose, eyes, half the space
// between them, bottom of the nose, lips and chin; measured for Bayon.
const marks: Record<number, number[]> = { 0: [212, 179, 66.5, 270, 319, 402], 1: [210, 173, 65, 268, 319, 405], 2: [214, 182, 64, 280, 325, 412], 3: [214, 183, 65, 280, 322, 413], 4: [210, 173, 64, 269, 314, 408], 5: [216, 170, 66, 267, 309, 403], 6: [218, 180, 66, 277, 321, 413], 7: [212, 172, 68, 275, 316, 410], 8: [214, 175, 66, 274, 320, 411] }
const cell = 418, more = 3, size = cell * more, apart = 0.0315
/** The pivot is below the eyes by this much. */
const eyes = -0.004

const tall = 0.262, low = -0.132, axis = -0.012
const wrap = (x: number, y: number, z: number): [number, number] => [0.5 + atan2(x, z - axis) / (2 * PI), 1 - (y - low) / tall]

function sculpture(face: Face) {
  const m = face.like ?? [0, 1, 2, 3, 4, 5].map((k) => face.from.reduce((a, [id, w]) => a + marks[id][k] * w, 0)), px = m[2] / apart
  const [ny, ly, cy] = [3, 4, 5].map((k) => (m[1] - m[k]) / px), w = face.wide, she = face.woman ? 1 : 0, hat = face.hat ?? 9
  const skull: Field = (x, y, z) => {
    const a = abs(x)
    let f = egg(x, y, z, [0, 0.036, -0.018], [0.0765, 0.082, 0.099])
    f = melt(f, egg(x, y, z, [0, 0.04, 0.03], [0.062, 0.05, 0.051]), 0.03) // forehead
    f = melt(f, egg(x, y, z, [0, -0.03, 0.02], [0.064 * w, 0.058, 0.061]), 0.03)
    f = melt(f, egg(a, y, z, [0.047 * w, -0.029, 0.044], [0.0225, 0.0185, 0.0235]), 0.022) // cheekbones
    f = melt(f, egg(x, y, z, [0, ly + 0.004, 0.016], [0.0585 * w, 0.044, 0.056]), 0.03) // jaw
    f = melt(f, limb(a, y, z, [(0.0505 - 0.0045 * she) * w, ly + 0.006 + 0.005 * she, -0.012], [0.025 - 0.005 * she, cy + 0.02, 0.052], 0.0145, 0.0155), 0.03)
    f = melt(f, egg(x, y, z, [0, cy + 0.0165, 0.0655], [0.0215, 0.0165, 0.0165]), 0.018) // chin
    f = melt(f, egg(x, y, z, [0, ly + 0.003, 0.063], [0.03, 0.021, 0.0205]), 0.016) // round the mouth
    f = melt(f, limb(a, y, z, [0.012, 0.0165, 0.0745], [0.047, 0.0165, 0.057], 0.0085 - 0.0025 * she, 0.0075 - 0.0015 * she), 0.012) // brow
    f = carve(f, egg(a, y, z, [0.0315, -0.002, 0.0965], [0.0185, 0.0115, 0.0225]), 0.014) // sockets
    f = melt(f, egg(a, y, z, [0.0315, -0.0008, 0.061], [0.0165, 0.0108, 0.0145]), 0.005) // eyes under their lids
    f = melt(f, limb(x, y, z, [0, 0.004, 0.0765], [0, ny + 0.0135, 0.0925], 0.0062 - 0.0006 * she, 0.0098 - 0.001 * she), 0.011) // nose
    f = melt(f, ball(x, y, z, [0, ny + 0.0105, 0.0925], 0.0108 - 0.0009 * she), 0.006)
    f = melt(f, egg(a, y, z, [0.0152, ny + 0.0078, 0.0795], [0.0079, 0.0076, 0.0112]), 0.0055)
    f = carve(f, egg(a, y, z, [0.0092, ny + 0.0012, 0.0895], [0.0042, 0.003, 0.0055]), 0.003) // nostrils
    f = carve(f, limb(x, y, z, [0, ny - 0.003, 0.0875], [0, ly + 0.0085, 0.0885], 0.0016), 0.004)
    f = melt(f, limb(a, y, z, [0, ly + 0.0036, 0.0815], [0.0235, ly + 0.0002, 0.0695], 0.0044 + 0.0006 * she, 0.0016), 0.005) // lips
    f = melt(f, limb(a, y, z, [0, ly - 0.0058, 0.0805], [0.021, ly - 0.0012, 0.0695], 0.0052 + 0.0007 * she, 0.0018), 0.005)
    return carve(f, limb(a, y, z, [0, ly - 0.0004, 0.0875], [0.0225, ly - 0.0002, 0.0735], 0.0009, 0.0006), 0.0022)
  }
  const line = [[0, 0.063], [20, 0.0625], [34, 0.054], [46, 0.034], [56, 0.014], [66, -0.01], [76, -0.017], [86, 0.0], [100, 0.004], [114, -0.03], [138, -0.056], ...(she ? [[153, -0.092], [180, -0.096]] : [[180, -0.064]])]
  /** How far above the hairline a point is. */
  const above = (x: number, y: number, z: number) => {
    const t = abs(atan2(x, z - axis)) * 57.3
    let i = 1
    while (i < line.length - 1 && t > line[i][0]) i++
    const [[a, b], [c, d]] = [line[i - 1], line[i]]
    return y - face.hair.line - lerp(b, d, smooth(a, c, t))
  }
  /** How much hair there is: 1 on the scalp, 0 on the face and neck. */
  const hairy = (x: number, y: number, z: number) => smooth(-0.003, 0.011, above(x, y, z) - 0.004 * (noise(x * 240, y * 40, z * 240) - 0.5))
  const { up: quiff, wave, part } = face.hair
  /** The way hair is combed: off the parting, then back and down. */
  const comb = (p: P, n: P): P => {
    if (she) { const to = unit(add(sub(bun, p), [noise(p[0] * 60, p[1] * 60, p[2] * 60) - 0.5, 0.4, 0], 0.03)); return unit(add(to, n, -dot(to, n))) } // tied at the back
    const side = smooth(0.045, 0.075, abs(p[0])) * smooth(0.095, 0.05, p[1]), s = Math.sign(p[0] - part) || 1, front = smooth(0.03, 0.065, p[2]) * smooth(0.11, 0.08, p[1]) * (hat < 1 ? 0 : 1)
    const way: P = [lerp(s * 0.55, 0, side) * (1 - 0.5 * front) + wave * 0.5 * (noise(p[0] * 30 + 5, p[1] * 30, p[2] * 30) - 0.5), lerp(0.1 + 1.3 * front, -0.85, side) + (p[2] < -0.07 ? -0.9 : 0), -0.9 * face.hair.back - 0.1]
    return unit(add(way, n, -dot(way, n)))
  }
  const bulk = (x: number, y: number, z: number) => {
    const top = smooth(-0.01, 0.1, y), front = smooth(0.0, 0.07, z), inside = smooth(0.001, lerp(0.014, 0.034, front), above(x, y, z)) // it rises gently from the forehead
    const locks = pleat(x * 42 + z * 12 * wave, y * 16, z * 20 * wave + x * 15)
    return face.shaved ? 0 : inside * smooth(hat + 0.012, hat - 0.014, y) * (0.0025 + top * (0.0075 + 0.012 * quiff * front) + 0.0045 * wave * locks * (0.35 + top))
  }
  const smoothed: Field = (x, y, z) => skull(x, y, z) - bulk(x, y, z) * 0.9
  const scalp: Field = !she ? smoothed : (x, y, z) => melt(smoothed(x, y, z), egg(x, y, z, bun, [0.036, 0.034, 0.029]) - 0.0025 * pleat(atan2(x, y - bun[1]) * 2, hypot(x, y - bun[1]) * 90, 1), 0.004)
  return { m, px, skull, scalp, hairy, comb, ny, ly, cy }
}
const ear = (s: number): Field => (x, y, z) => {
  // Seen from the side: u backwards, v up, w out from the head.
  const a = x * s - 0.0765, back = z + 0.01, u = (-back * 0.88 + a * 0.47) / 1.18, w = (a * 0.88 + back * 0.47) / 1.18, v = (y + 0.027 - 0.12 * u) / 1.2
  const wide = 0.0168 * (v > 0 ? 1 : 1 + 0.36 * v / 0.0265), r = hypot(u / wide, v / 0.0275), flare = 0.4 * max(u, 0)
  let f = max((r - 1) * 0.0165, abs(w - 0.0018 - flare) - 0.0021)
  f = melt(f, hypot((r - 0.94) * 0.0175, w - 0.0062 - flare) - 0.0026, 0.0028) // the rim
  f = carve(f, egg(u, v, w, [-0.0036, -0.0045, 0.0062], [0.0068, 0.0092, 0.0052]), 0.0022) // the hollow
  f = carve(f, limb(u, v, w, [0.008, 0.013, 0.0095], [0.0115, -0.006, 0.0105], 0.0018, 0.0016), 0.002) // inside the rim
  f = melt(f, ball(u, v, w, [-0.0035, -0.0235, 0.0036], 0.0052), 0.005) // the lobe
  f = melt(f, limb(u, v, w, [0.0015, 0.013, 0.0042], [0.0066, -0.011, 0.0058], 0.0022, 0.0024), 0.006)
  f = melt(f, egg(u, v, w, [-0.0135, -0.0045, 0.005], [0.0032, 0.0052, 0.0036]), 0.0035)
  return melt(f, limb(u, v, w, [-0.008, 0.012, -0.012], [-0.008, -0.014, -0.012], 0.009), 0.008) * 1.18
}

/** The portraits this face is made of, lined up, sharpened up and evenly lit. */
function portrait(face: Face, cells: Record<number, Uint8Array>, m: number[]) {
  const mix = new Uint8Array(size * size * 3), sum = new Float32Array(size * size * 3)
  for (const [id, share] of face.from) {
    const b = marks[id], from = cells[id], ys = [[0, max(0, b[1] - m[1] * b[2] / m[2])], [m[1], b[1]], [m[3], b[3]], [m[4], b[4]], [m[5], b[5]], [cell, cell]]
    for (let j = 0; j < size; j++) {
      const y = j / more
      let k = 0
      while (k < ys.length - 2 && y > ys[k + 1][0]) k++
      const sy = clamp((ys[k][1] + ((y - ys[k][0]) / (ys[k + 1][0] - ys[k][0])) * (ys[k + 1][1] - ys[k][1])) * more, 6, size - 8), y0 = Math.floor(sy), v = sy - y0
      for (let i = 0; i < size; i++) {
        const sx = clamp((b[0] + ((i / more - m[0]) * b[2]) / m[2]) * more, 6, size - 8), x0 = Math.floor(sx), u = sx - x0
        for (let n = 0; n < 3; n++) { const at = (p: number, q: number) => from[((y0 + q) * size + x0 + p) * 3 + n]; sum[(j * size + i) * 3 + n] += share * lerp(lerp(at(0, 0), at(1, 0), u), lerp(at(0, 1), at(1, 1), u), v) }
      }
    }
  }
  sum.forEach((v, i) => (mix[i] = Math.round(v)))
  const [cx, ey, , , ly, cy] = m.map((v) => v * more)
  return evened(mix, size, { lit: size, strength: 0.4, radius: 60, least: 0.4, shine: 1.45, bare(x, y) {
    const off = (dx: number, dy: number, rx: number, ry: number) => hypot((abs(x - cx) - dx * more) / rx / more, (y - dy) / ry / more) > 1
    return y > ey - 95 * more && y < cy + 2 && hypot((x - cx) / (128 * more), (y - ey - 60 * more) / (185 * more)) < 1 && off(m[2], ey, 36, 14) && off(m[2], ey - 32 * more, 44, 14) && off(0, ly, 56, 16) && off(0, m[3] * more, 30, 9)
  } })
}

export async function head(name: string, cells: Record<number, Uint8Array>, lobe: Uint8Array, lobeSize: number, W: number, H: number) {
  await M.ready
  // A driver has a picture and a head; the others are one or the other.
  const guest = name in party, face = guest ? party[name] : faces[name], look = cast.find((d) => d.name === name) as Rider | undefined, s = sculpture(face), { skull, scalp, hairy, comb, m, px, ly, ny, cy } = s
  const shot = face.from.length ? portrait(face, cells, m) : { rgb: new Float32Array(), tone: face.tone! }, { rgb } = shot, dye = linear(look?.hair ?? face.dye!), dim = 0.86, tone = face.tone ?? shot.tone
  if (face.tone) for (let i = 0; i < rgb.length; i++) rgb[i] *= tone[i % 3] / shot.tone[i % 3]
  // What the face is worth on the rest of the skin
  const skin = tone.map((v, k) => v * dim * [1.1, 1.1, 1.08][k]) as P
  /** Where a beard grows, and how thickly. */
  const beard = (x: number, y: number, z: number) => {
    if (!face.beard || z < 0.0) return 0
    const a = abs(x), lip = smooth(0.0095, 0.004, abs(y - ly - 0.0125 + 6 * a * a)) * smooth(0.031, 0.024, a)
    const edge = lerp(ly - 0.0115, ly + 0.03, smooth(0.024, 0.066, a)), jaw = smooth(0.004, -0.012, y - edge) * smooth(-0.004, 0.022, z) * smooth(0.95, 1.25, hypot(a / 0.0265, (y - ly) / 0.0105))
    return face.beard * max(lip, jaw)
  }

  // First the shape on a coarse net, which is slow, then the colours.
  const paint = () => {
  const nw = 384, nh = 192, net = new Float32Array(nw * (nh + 1) * 2)
  for (let j = 0; j <= nh; j++) for (let i = 0; i < nw; i++) {
    const a = (i / nw - 0.5) * 2 * PI, y = low + tall * (1 - j / nh), sx = sin(a), sz = cos(a)
    let r = 0.14
    for (let k = 0; k < 40; k++) { const d = skull(sx * r, y, axis + sz * r); r -= d * 0.75; if (abs(d) < 1e-4 || r < 0.002) break }
    r = max(r, 0.002)
    const x = sx * r, z = axis + sz * r, e = 0.0015, nx = skull(x + e, y, z) - skull(x - e, y, z), nyy = skull(x, y + e, z) - skull(x, y - e, z), nz = skull(x, y, z + e) - skull(x, y, z - e)
    net.set([r, nz / (hypot(nx, nyy, nz) || 1)], (j * nw + i) * 2)
  }
  const map = new Uint8Array(W * H * 4)
  const sample = (x: number, y: number): P => {
    const u = clamp((m[0] + x * px) * more, 0, size - 2), v = clamp((m[1] - y * px) * more, 0, size - 2), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j
    return [0, 1, 2].map((k) => lerp(lerp(rgb[(j * size + i) * 3 + k], rgb[(j * size + i + 1) * 3 + k], a), lerp(rgb[((j + 1) * size + i) * 3 + k], rgb[((j + 1) * size + i + 1) * 3 + k], a), b)) as P
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = ((i + 0.5) / W) * (guest ? past : 1), v = (j + 0.5) / H, gu = u * nw, gv = v * nh, i0 = Math.floor(gu), j0 = Math.floor(gv), fu = gu - i0, fv = gv - j0
    const get = (k: number) => { const at = (p: number, q: number) => net[(min(j0 + q, nh) * nw + ((i0 + p) % nw)) * 2 + k]; return lerp(lerp(at(0, 0), at(1, 0), fu), lerp(at(0, 1), at(1, 1), fu), fv) }
    const a = (u - 0.5) * 2 * PI, r = get(0), facing = get(1), x = sin(a) * r, y = low + tall * (1 - v), z = axis + cos(a) * r, side = abs(x)
    const mottle = 0.5 * noise(x * 60, y * 60, z * 60) + 0.5 * noise(x * 190, y * 190, z * 190), pore = noise(x * 900, y * 900, z * 900)
    let c = tone.map((t) => t * (0.88 + 0.16 * mottle + 0.06 * (pore - 0.5))) as P
    // The portrait covers all that faces forward; its edge is drawn a little inwards.
    const wide = y > -0.02 ? lerp(0.0705, 0.057, smooth(0.005, 0.045, y)) : lerp(0.0705, 0.036, smooth(-0.02, cy + 0.008, y)), seen = smooth(0.14, 0.42, facing) * smooth(wide, wide - 0.012, side) * smooth(cy - 0.004, cy + 0.009, y) * smooth(0.07, 0.061, y)
    const seenAs = sample(x * 0.975, y)
    c = c.map((t, k) => lerp(t, seenAs[k] * (0.97 + 0.06 * pore), seen)) as P
    const grown = hairy(x, y, z), lock = noise(a * 26 + y * 30, y * 40, z * 30), thin = noise(a * 200 + y * 170, y * 60, z * 110)
    const cover = clamp(grown * 2.6 * (0.45 + 1.1 * thin) - 0.45 * (1 - grown)) * (face.shaved ? 0.13 : 1) * (1 - 0.92 * seen * smooth(0.055, 0.035, y)), dark = 0.4 + 1.9 * lock * thin
    c = c.map((t, k) => lerp(t, dye[k] * dark / dim, cover)) as P
    const growth = beard(x, y, z), bristle = noise(x * 1500, y * 420, z * 900) * 0.6 + noise(x * 700, y * 260, z * 500) * 0.4
    c = c.map((t, k) => lerp(t, 0.012 / dim, clamp(growth * (0.38 + 0.34 * smooth(0.3, 0.7, bristle))) * (k ? 1 : 0.94))) as P
    const at = (ex: number, ey: number, rx: number, ry: number) => smooth(1.1, 0.7, hypot((side - ex) / rx, (y - ey) / ry)) * (z > 0 ? 1 : 0)
    const wet = max(at(apart, 0, 0.0125, 0.0045), 0.55 * at(0, ly, 0.022, 0.0085), 0.42 * at(0, ny + 0.014, 0.011, 0.012), 0.36 * at(0, 0.045, 0.04, 0.02), 0.27) * (1 - 0.6 * max(cover, growth))
    const o = (j * W + i) * 4, grey = 0.3 * c[0] + 0.55 * c[1] + 0.15 * c[2]
    c.forEach((t, k) => { const q = lerp(t, grey, -0.04) * dim; map[o + k] = 255 * clamp(q <= 0.0031308 ? q * 12.92 : 1.055 * q ** (1 / 2.4) - 0.055) })
    map[o + 3] = 255 * clamp(wet, 0.05)
  }

    return map
  }
  const map = face.from.length ? paint() : undefined
  if (guest && map) return { map, sizes: name }

  // The ear, its colour scaled to this skin
  const earW = Math.round(W * (guest ? 0.5 : earWide)), ears = new Uint8Array(earW * H * 4), lit = [0, 1, 2].map((k) => { let sum = 0; for (let i = 0; i < lobeSize * lobeSize; i++) sum += (lobe[i * 3 + k] / 255) ** 2.2; return sum / lobeSize ** 2 })
  for (let j = 0; j < H; j++) for (let i = 0; i < earW; i++) {
    const from = Math.floor((j / H) * lobeSize) * lobeSize + Math.floor((i / earW) * lobeSize), o = (j * earW + i) * 4
    for (let k = 0; k < 3; k++) ears[o + k] = 255 * clamp(skin[k] * [1.0, 0.92, 0.9][k] * ((lobe[from * 3 + k] / 255) ** 2.2 / lit[k]) ** 0.85) ** (1 / 2.2)
    ears[o + 3] = 70
  }

  // Loose hair, then the beard
  const hairs: P[] = []
  const land = (d: P, f: Field) => { let p: P = [0, 0.01, -0.005]; for (let i = 0; i < 60; i++) p = add(p, d, -f(...p) * 0.8); return p }
  const slope = (p: P): P => { const e = 0.0025; return unit([scalp(p[0] + e, p[1], p[2]) - scalp(p[0] - e, p[1], p[2]), scalp(p[0], p[1] + e, p[2]) - scalp(p[0], p[1] - e, p[2]), scalp(p[0], p[1], p[2] + e) - scalp(p[0], p[1], p[2] - e)]) }
  for (let q = 0; q < (face.helmet || face.distant ? 0 : guest ? 2200 : 4000); q++) {
    const fringe = q % 4 === 3 // these stand along the front, to break up its edge
    let p: P
    do { const a = random() * 2 * PI, h = random() * 1.5 - 0.5, k = sqrt(max(0, 1 - h * h)); p = land([cos(a) * k, h, sin(a) * k], scalp) } while (hairy(...p) < (fringe ? 0.08 : 0.25) + 0.5 * random() || (fringe && (p[2] < 0.01 || hairy(...p) > 0.97)) || (guest && (p[1] > face.hat! - 0.01 || p[2] < -0.1 && face.woman)))
    const sides = smooth(0.06, 0.0, p[1]), long = face.hair.long * (0.7 + 0.6 * random()) * lerp(1, 0.4, sides), stray = random() ** 8, edge = smooth(0.95, 0.4, hairy(...p)) * smooth(0.02, 0.06, p[2])
    let n = slope(p), way = unit(add(comb(p, n), n, edge * quiffed(face) + 0.12))
    for (let i = 0; i <= 5; i++) {
      hairs.push(p)
      p = add(p, way, long / 5)
      n = slope(p)
      const clear = scalp(...p), t = i / 5, lift = 0.0004 + (0.0012 + 0.006 * stray + 0.004 * edge * face.hair.up) * sin(PI * min(1, t + 0.1)) * lerp(1, 0.35, sides)
      p = add(p, n, lift - clear)
      const jitter: P = [random() - 0.5, random() - 0.5, random() - 0.5]
      way = unit(add(add(way, comb(p, n), 0.6), jitter, 0.18 + 0.3 * stray))
      way = unit(add(way, n, -dot(way, n)))
      if (guest) p[1] = min(p[1], face.hat! - 0.003)
    }
  }
  if (face.beard) for (let q = 0; q < 1500; q++) {
    let p: P
    do { const a = (random() - 0.5) * 2.6; p = land(unit([sin(a), -1.3 * random() + 0.1, cos(a)]), skull) } while (beard(...p) < 0.15 + 0.8 * random())
    const e = 0.002, n = unit([skull(p[0] + e, p[1], p[2]) - skull(p[0] - e, p[1], p[2]), skull(p[0], p[1] + e, p[2]) - skull(p[0], p[1] - e, p[2]), skull(p[0], p[1], p[2] + e) - skull(p[0], p[1], p[2] - e)])
    const down: P = [p[0] * 5 + 0.4 * (random() - 0.5), -1, 0.15 * random()], way = unit(add(unit(add(down, n, -dot(down, n))), n, 0.35)), long = 0.0035 + 0.003 * random()
    for (let i = 0; i <= 5; i++) hairs.push(add(add(p, way, (long * i) / 5), n, 0.0003))
  }

  // The guests' ears are smaller and lie flatter, flattest in a helmet.
  const small = face.woman ? 1.28 : 1.14, tuck = face.helmet ? 1.5 : 1.2
  const eased = ([x, y, z]: P): P => guest ? [Math.sign(x) * (0.0765 + (abs(x) - 0.0765) * small * tuck), -0.024 + (y + 0.024) * small, -0.01 + (z + 0.01) * small] : [x, y, z]

  // The meshes, each point knowing how much sky it sees
  const parts: { position: number[]; normal: number[]; color: number[]; kind: number[]; index: number[]; top: boolean; goals: number[] }[] = []
  const make = (f: Field, lowest: P, highest: P, step: number, top: boolean, goals: number[]) => {
    const g = mesh(f, lowest, highest, step), count = g.position.length / 3, brim: Field = !face.hat ? () => 9 : (x, y, z) => max(hypot(x, z) - (face.woman ? 0.185 : 0.135), abs(y - 0.057) - 0.006)
    const e = 0.0011, normal: number[] = [], color: number[] = [], kind: number[] = []
    for (let i = 0; i < count; i++) {
      const [x, y, z] = g.position.subarray(i * 3, i * 3 + 3), n = unit([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)])
      let shut = 0
      for (const d of top ? [0.005, 0.012, 0.026, 0.05] : [0.003, 0.006, 0.011]) shut += max(0, d - min(f(x + n[0] * d, y + n[1] * d, z + n[2] * d), top ? limb(x + n[0] * d, y + n[1] * d, z + n[2] * d, [0, -0.2, -0.03], [0, -0.08, -0.03], 0.055) : 9, brim(x + n[0] * d, y + n[1] * d, z + n[2] * d))) / d / (top ? 4 : 3)
      normal.push(...n)
      color.push(...(top ? skin : [skin[0] * 1.02, skin[1] * 0.9, skin[2] * 0.86]))
      kind.push(cloths.skin, top ? 255 : guest ? Math.round(255 * smooth(0, 0.4, n[0] * Math.sign(x))) : n[0] * Math.sign(x) > -0.1 ? 255 : 0, Math.round(255 * clamp(1.08 - shut * (top ? 1.05 : 1.7), 0.12, 1)), 0)
    }
    // Nobody sees what is inside a hat.
    const index = [...g.index].filter((_, i, a) => { const t = i - (i % 3); return !face.hat || [0, 1, 2].some((k) => g.position[a[t + k] * 3 + 1] < 0.08) })
    parts.push({ position: [...g.position], normal, color, kind, index, top, goals })
  }
  make(scalp, [-0.1, low + 0.004, -0.14], [0.1, 0.15, 0.115], 0.0022, true, guest ? [face.distant ? 0 : 6000, 1300, 200] : [9000, 2200, 420])
  for (const e of [-1, 1]) make(guest ? (x, y, z) => ear(e)(...eased([x, y, z])) / (small * tuck) : ear(e), [e < 0 ? -0.118 : 0.05, -0.068, -0.055], [e < 0 ? -0.05 : 0.118, 0.02, 0.03], 0.0014, false, guest ? [face.distant ? 0 : 1000, 200, 0] : [1500, 320, 30])

  /** Where that is on the whole sheet. The guests' ears have its last corner. */
  const spot = (top: boolean, u: number, v: number): [number, number] => {
    const lady = face.woman ? 1 : 0, at = names.indexOf(name)
    if (!guest) return [top ? u : (at + u) * earWide, ((top ? at : names.length) + v) / rows]
    return top ? [(lady + min(u / past, 0.999)) / 2, (starts[name] + v) / tiers] : [0.5 + (lady + clamp(u, 0.01, 0.99)) / 4, (4 + v) / tiers]
  }
  const list: object[] = [], total = [0, 0, 0]
  for (let level = 0; level < 3; level++) {
    const o = { name: `${name}-${guest ? 'face' : 'head'}-${level}`, pivot: [0, 0, 0], position: [] as number[], normal: [] as number[], color: [] as number[], uv: [] as number[], kind: [] as number[], index: [] as number[], loose: true }
    for (const r of parts) {
      if (!r.goals[level]) continue
      const w = level === 2 ? 0 : 0.12, ix = M.simplifyWithAttributes(new Uint32Array(r.index), new Float32Array(r.position), 3, new Float32Array(r.normal), 3, [w, w, w], null, r.goals[level] * 3, 1, ['Prune'])[0]
      const to = new Map<string, number>(), base = o.position.length / 3
      for (let t = 0; t < ix.length; t += 3) {
        const v = [...ix.subarray(t, t + 3)], uvs = v.map((k): [number, number] => r.top ? wrap(r.position[k * 3], r.position[k * 3 + 1], r.position[k * 3 + 2]) : onEar(...eased([r.position[k * 3], r.position[k * 3 + 1], r.position[k * 3 + 2]]), Math.sign(r.position[k * 3])))
        // Behind the head the picture meets itself.
        if (r.top) { const far = max(...uvs.map((q) => q[0])); for (const q of uvs) if (far - q[0] > 0.5) q[0] += 1 }
        v.forEach((k, j) => {
          const key = k + (uvs[j][0] > 1 ? '+' : '')
          if (!to.has(key)) {
            to.set(key, base + to.size)
            o.position.push(r.position[k * 3], r.position[k * 3 + 1] + eyes, r.position[k * 3 + 2])
            o.normal.push(...r.normal.slice(k * 3, k * 3 + 3)); o.color.push(...r.color.slice(k * 3, k * 3 + 3)); o.uv.push(...spot(r.top, uvs[j][0], clamp(uvs[j][1], 0.002, 0.998))); o.kind.push(...r.kind.slice(k * 4, k * 4 + 4))
          }
          o.index.push(to.get(key)!)
        })
      }
    }
    total[level] = o.index.length / 3
    list.push(o)
  }
  return { list, map, ears, hair: lines(hairs.map(([x, y, z]) => [x, y + eyes, z] as P)), skin, sizes: `${name} ${total.join('/')}` }
}
const quiffed = (f: Face) => 0.9 * f.hair.up
