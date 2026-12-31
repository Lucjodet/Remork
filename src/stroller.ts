// A pushchair that nobody pushes: an aluminium frame on four wheels, a padded
// seat on springs under a folding hood, a small motor over the back axle and a
// baby at the bar. The baby comes from tools/bake/samma.ts. Local +Z is forward
// and the front axle is at the origin, as in remork.ts.
import * as T from 'three'
import { light } from './device'
import type { Stroller } from './drivers'
import { abs, clamp, cos, damp, max, min, PI, sin } from './math'
import { clothed, combed, person, throwing, type People } from './people'
import { halfTrack, wheelbase } from './remork'
import { contact, settle, space, surface } from './surface'
import type { Pose } from './vehicle'
import { Part, plain, type V } from './workshop'

const frontR = 0.15, backR = 0.225, half = halfTrack({ single: true })
const black = 0x1b1c1e, dark = 0x2a2c2f, steel = 0xc4c4be, tyre = 0x1a1918
/** Where the whole thing turns in the air. */
const middle = 0.65, lift = 0.03 // on top of the paving, which is a little higher than the ground
/** Where the seat tips, and the baby's hips on it. */
const sprung = 0.55, hips: V = [0, 0.7, -0.5]
/** The hood swings on this axis, at the sides of the seat. */
const hinge = { y: 0.98, z: -0.6, r: 0.47, wide: 0.3 }

/** A pram wheel: a foam tyre with a tread on a moulded rim with split spokes. */
function pramWheel(p: Part, r: number, wide: number, spokes: number) {
  const fine = !plain.on, round = fine ? 44 : 18, rim = r - wide * 1.75, turn = (points: [number, number][]) => new T.LatheGeometry(points.map(([a, b]) => new T.Vector2(a, b)), round).rotateZ(PI / 2)
  const tread: [number, number][] = []
  for (let i = 0, n = fine ? 14 : 6; i <= n; i++) { const a = -2.2 + (4.4 * i) / n; tread.push([r - wide * 0.86 + cos(a) * wide * 0.86, sin(a) * wide]) }
  p.add(turn(tread), tyre, 'rubber')
  const w = wide * 0.74
  p.add(turn([[rim - 0.004, -w * 0.5], [rim, -w], [rim + wide * 0.5, -w * 1.08], [rim + wide * 0.62, -w * 0.8], [rim + wide * 0.62, w * 0.8], [rim + wide * 0.5, w * 1.08], [rim, w], [rim - 0.004, w * 0.5], [rim - 0.004, -w * 0.5]]), dark, 'plastic')
  p.add(turn([[0.001, -w * 1.25], [0.018, -w * 1.22], [0.026, -w], [0.03, 0], [0.026, w], [0.018, w * 1.22], [0.001, w * 1.25]]), dark, 'plastic')
  for (const s of [-1, 1]) p.add(new T.CylinderGeometry(0.0125, 0.0145, 0.005, fine ? 20 : 8).rotateZ(-s * PI / 2), steel, 'alloy', [s * w * 1.27, 0, 0])
  for (let i = 0; i < spokes; i++) for (const e of fine ? [-1, 1] : [0]) {
    const a = (i / spokes) * PI * 2, b = a + e * 0.17, l = rim + 0.002
    p.tube([[0, cos(a + e * 0.32) * 0.022, sin(a + e * 0.32) * 0.022], [w * 0.28, cos(a + e * 0.1) * l * 0.55, sin(a + e * 0.1) * l * 0.55], [0, cos(b) * l, sin(b) * l]], fine ? 0.0062 : 0.009, dark, 'plastic', 8, 7)
  }
}

/** `look` is missing for the ghost, which is empty and all of one finish. */
export function stroller(colors: Stroller, look: { people: People; shine: T.Texture } | undefined, pale: T.Material) {
  const room = space(), kit = look ? surface(look.shine, null, room) : pale, solid = !!look
  const root = new T.Group(), frame = new T.Group(), body = new T.Group()
  root.add(frame)
  frame.add(body)
  const fine = !plain.on, { hood, shell, lining, trim, frame: metal } = colors

  const f = new Part(frame)
  const bolt = (s: number, x: number, y: number, z: number, r = 0.011) => {
    f.add(new T.CylinderGeometry(r, r, 0.008, fine ? 18 : 6).rotateZ(PI / 2), steel, 'alloy', [s * x, y, z])
    if (fine) f.add(new T.CylinderGeometry(r * 0.5, r * 0.5, 0.009, 6).rotateZ(PI / 2), black, 'plastic', [s * (x + 0.001), y, z])
  }
  /** An oval tube, as pushchairs are made of. */
  const rail = (points: V[], r: number, steps: number) => f.tube(points, r, metal, 'alloy', steps, 14)
  for (const s of [-1, 1]) {
    rail([[s * 0.25, 0.385, -0.02], [s * 0.262, 0.5, -0.2], [s * 0.275, 0.68, -0.48], [s * 0.285, 0.8, -0.66]], 0.0155, 22)
    rail([[s * 0.285, 0.8, -0.66], [s * 0.285, 1.0, -0.93], [s * 0.28, 1.11, -1.06]], 0.0135, 14)
    rail([[s * 0.268, 0.61, -0.37], [s * 0.292, 0.44, -0.62], [s * 0.29, backR + 0.045, -wheelbase + 0.01]], 0.0145, 16)
    // Joints: a moulded sleeve over each meeting of tubes, with its bolt
    f.rod([s * 0.284, 0.765, -0.605], [s * 0.286, 0.86, -0.745], 0.023, 0.0205, dark, 'plastic', 20)
    f.box([s * 0.292, 0.81, -0.672], [0.035, 0.062, 0.062], dark, 'plastic', [0.6, 0, 0], 0.014)
    bolt(s, 0.312, 0.81, -0.672)
    f.box([s * 0.27, 0.61, -0.372], [0.044, 0.058, 0.07], dark, 'plastic', [0.85, 0, 0], 0.014)
    bolt(s, 0.294, 0.61, -0.372)
    // Where the seat clicks in
    f.rod([s * 0.272, 0.7, -0.5], [s * 0.318, 0.7, -0.5], 0.04, 0.036, dark, 'plastic', 28)
    f.rod([s * 0.316, 0.7, -0.5], [s * 0.324, 0.7, -0.5], 0.024, 0.021, trim, 'vinyl', 24)
    // Springs over the back wheels
    f.rod([s * 0.29, backR + 0.075, -wheelbase + 0.018], [s * 0.29, backR - 0.025, -wheelbase], 0.02, 0.023, dark, 'plastic', 18)
    if (fine) f.tube(Array.from({ length: 61 }, (_, i): V => { const a = (i / 60) * PI * 2 * 6; return [s * 0.29 + cos(a) * 0.0235, backR + 0.078 + i * 0.00125, -wheelbase + 0.022 + sin(a) * 0.0235 + i * 0.0006] }), 0.0034, steel, 'alloy', 190, 6)
    // The housing over each front wheel, which turns under it
    f.rod([s * 0.25, 0.345, -0.004], [s * 0.25, 0.415, -0.012], 0.027, 0.0225, dark, 'plastic', 22)
    f.rod([s * 0.25, 0.414, -0.012], [s * 0.25, 0.421, -0.012], 0.0165, 0.013, trim, 'plastic', 18)
  }
  f.rod([-half + 0.02, backR, -wheelbase], [half - 0.02, backR, -wheelbase], 0.012, 0.012, metal, 'alloy', 16)
  f.box([0, backR + 0.004, -wheelbase], [0.5, 0.034, 0.036], dark, 'plastic', [0, 0, 0], 0.012)
  f.box([0.2, backR + 0.018, -wheelbase - 0.045], [0.085, 0.012, 0.055], 0xb5352a, 'plastic', [0.35, 0, 0], 0.005) // the brake
  f.rod([-0.25, 0.392, -0.02], [0.25, 0.392, -0.02], 0.0125, 0.0125, metal, 'alloy', 16)
  f.rod([-0.275, 0.71, -0.53], [0.275, 0.71, -0.53], 0.0105, 0.0105, metal, 'alloy', 14)
  // The handle, still waiting for someone to push: stitched leather on a bent tube
  const grip = new T.CatmullRomCurve3([[-0.28, 1.1, -1.05], [-0.279, 1.165, -1.125], [-0.225, 1.2, -1.165], [0, 1.205, -1.172], [0.225, 1.2, -1.165], [0.279, 1.165, -1.125], [0.28, 1.1, -1.05]].map((p) => new T.Vector3(...(p as V))))
  const along = (a: number, b: number, n: number, lift = 0) => Array.from({ length: n + 1 }, (_, i): V => { const p = grip.getPoint(a + ((b - a) * i) / n); return [p.x, p.y - lift * 0.6, p.z - lift * 0.8] })
  f.tube(along(0, 1, 24), 0.0135, metal, 'alloy', 44, 14)
  f.tube(along(0.2, 0.8, 16), 0.0195, trim, 'vinyl', 40, 18)
  for (const e of [0.2, 0.8]) f.tube(along(e - 0.008, e + 0.008, 2), 0.0212, dark, 'plastic', 3, 18)
  if (fine) for (let i = 0; i < 46; i++) { const a = 0.22 + (0.56 * i) / 46; f.rod(along(a, a + 0.007, 1, -0.0195)[0], along(a, a + 0.007, 1, -0.0195)[1], 0.0011, 0.0011, 0xd8b892, 'fabric', 5) }

  // The basket: a cloth bag that sags between the rails, with shopping in it
  const bag = (u: number, v: number): V => {
    const x = 2 * u - 1, z = 2 * v - 1, deep = (1 - abs(x) ** 5) * (1 - abs(z) ** 5)
    return [x * (0.225 + 0.012 * (1 - deep)), 0.435 + 0.035 * -z - 0.135 * deep ** 0.55 - 0.012 * deep * (1 - x * x) + 0.003 * sin(z * 9 + x * 5) * deep, -0.36 + z * 0.255]
  }
  f.sheet(fine ? 30 : 8, fine ? 30 : 8, bag, shell, 'fabric')
  const edge = Array.from({ length: 41 }, (_, i): V => { const t = (i / 40) * 4, k = Math.floor(t) % 4, q = t - Math.floor(t); return bag(...([[q, 0], [1, q], [1 - q, 1], [0, 1 - q]] as [number, number][])[k]) })
  f.tube(edge, 0.007, trim, 'fabric', fine ? 100 : 24, 8)
  // Two mangoes and a bottle
  const mango = (at: V, turn: V) => f.add(new T.SphereGeometry(0.047, fine ? 28 : 7, fine ? 20 : 5).scale(0.86, 0.8, 1.28), 0xd98a1e, 'plastic', at, turn)
  mango([0.1, 0.358, -0.27], [0.2, 0.5, 0.1])
  mango([0.03, 0.352, -0.35], [0.1, -0.9, 0])
  f.rod([-0.11, 0.355, -0.43], [-0.1, 0.36, -0.3], 0.029, 0.029, 0xe9e6dc, 'plastic', 26)
  f.rod([-0.1, 0.36, -0.3], [-0.098, 0.361, -0.272], 0.031, 0.029, hood, 'plastic', 26)
  f.rod([-0.098, 0.361, -0.272], [-0.096, 0.363, -0.248], 0.018, 0.007, 0xc9a877, 'plastic', 18)

  // A strimmer's motor, bolted on by someone who should have known better
  for (const s of [-1, 1]) f.box([s * 0.06, 0.275, -0.872], [0.007, 0.11, 0.07], 0x6d7073, 'alloy', [-0.25, 0, 0], 0.002)
  f.box([0, 0.325, -0.845], [0.17, 0.05, 0.15], 0x55575a, 'alloy', [0, 0, 0], 0.012)
  f.box([0, 0.385, -0.85], [0.105, 0.085, 0.105], 0x8d8d8a, 'alloy', [0, 0, 0], 0.01)
  if (fine) for (let i = 0; i < 8; i++) f.box([0, 0.356 + i * 0.0095, -0.85], [0.138, 0.0032, 0.138], 0x9a9b9c, 'alloy', [0, 0, 0], 0.0015)
  f.box([0.004, 0.462, -0.852], [0.15, 0.062, 0.135], hood, 'plastic', [0, 0, 0], 0.024)
  f.box([0.004, 0.438, -0.852], [0.154, 0.012, 0.139], black, 'plastic', [0, 0, 0], 0.005)
  f.add(new T.CylinderGeometry(0.052, 0.055, 0.03, fine ? 34 : 9).rotateZ(PI / 2), black, 'plastic', [-0.1, 0.385, -0.85])
  if (fine) for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2; f.box([-0.117, 0.385 + cos(a) * 0.034, -0.85 + sin(a) * 0.034], [0.004, 0.02, 0.006], 0x55575a, 'plastic', [a, 0, 0], 0.001) }
  f.rod([-0.112, 0.385, -0.85], [-0.124, 0.385, -0.85], 0.013, 0.011, hood, 'plastic', 18)
  // Petrol in a bottle you can see through is not easy to draw, so the tank is milky.
  f.box([0.085, 0.35, -0.79], [0.05, 0.07, 0.09], 0xd7cfae, 'plastic', [0, 0, 0], 0.018)
  f.rod([0.085, 0.384, -0.79], [0.085, 0.4, -0.79], 0.014, 0.014, black, 'plastic', 16)
  f.tube([[0.06, 0.39, -0.91], [0.13, 0.375, -0.95], [0.172, 0.37, -1.02], [0.175, 0.385, -1.12]], 0.0125, 0x8f8578, 'chrome', 26, 12)
  f.rod([0.174, 0.376, -1.045], [0.175, 0.396, -1.17], 0.023, 0.025, 0x9b9488, 'chrome', 24)
  f.rod([0.175, 0.396, -1.17], [0.1752, 0.4, -1.195], 0.0105, 0.0105, 0x6a6258, 'chrome', 16)
  // The throttle cable, tied to the frame on its way to the bar
  f.tube([[-0.05, 0.45, -0.8], [-0.17, 0.5, -0.74], [-0.272, 0.55, -0.45], [-0.292, 0.66, -0.48], [-0.3, 0.76, -0.42]], 0.0042, black, 'rubber', 44, 7)
  // A pennant on a whip, to be seen over the grass
  f.box([-0.294, 0.885, -0.785], [0.03, 0.04, 0.036], dark, 'plastic', [0.9, 0, 0], 0.009)
  f.rod([-0.305, 0.85, -0.782], [-0.31, 0.96, -0.792], 0.0085, 0.0065, dark, 'plastic', 12)
  f.rod([-0.31, 0.95, -0.79], [-0.362, 1.86, -0.94], 0.0042, 0.0018, 0xe4e2da, 'plastic', 8)
  f.sheet(fine ? 22 : 4, fine ? 8 : 2, (u, v) => [-0.361 + 0.03 * u * sin(u * 8 + v * 0.7), 1.845 - 0.085 * u - v * 0.16 * (1 - u) - 0.008 * u * sin(u * 6), -0.94 - 0.27 * u], colors.flag, 'fabric')
  f.build(kit)

  // The seat: a shell of stretched cloth, and in it a quilted mattress
  const b = new Part(body, 0, 0, 0)
  const line = new T.CatmullRomCurve3([[0, 0.575, -0.13], [0, 0.592, -0.25], [0, 0.6, -0.45], [0, 0.655, -0.6], [0, 0.88, -0.715], [0, 1.2, -0.83]].map((p) => new T.Vector3(...(p as V))))
  const seat = (grow: number, wide = 0.262) => (u: number, v: number): V => {
    const p = line.getPoint(v), t = line.getTangent(v), x = 2 * u - 1, up = 0.15 * abs(x) ** 2.6 * min(1, 0.3 + v * 1.7) + grow
    return [x * (wide - 0.25 * grow), p.y - t.z * up, p.z + t.y * up]
  }
  /** Air in the padding: full between the seams, thin at the edge. */
  const puff = (u: number, v: number) => {
    const row = v * 9.5, x = abs(2 * u - 1), side = clamp((0.96 - x) / 0.1, 0, 1), seam = abs(sin(row * PI)) ** 0.42, column = x < 0.6 ? 1 : abs(sin(clamp((x - 0.6) / 0.37, 0, 1) * PI)) ** 0.42
    return 0.008 + 0.021 * side * 1.25 * min(seam, column) * min(1, v * 14, (1 - v) * 14) + 0.0016 * sin(u * 61 + row * 5) * seam
  }
  b.sheet(fine ? 28 : 8, fine ? 34 : 10, seat(-0.008), shell, 'fabric')
  b.sheet(fine ? 64 : 10, fine ? 150 : 14, (u, v) => seat(puff(u, v), 0.25)(u, v), lining, 'fabric')
  // Thread in the seams, and the harness going through the back
  if (fine) for (let k = 1; k <= 9; k++) b.tube(Array.from({ length: 21 }, (_, i) => seat(puff(0.06 + 0.044 * i, k / 9.5) + 0.0006, 0.25)(0.06 + 0.044 * i, k / 9.5)), 0.0011, 0x6d6457, 'fabric', 40, 5)
  const at = Array.from({ length: 101 }, (_, i) => i / 100).find((v) => seat(0.02, 0.25)(0.6, v)[1] > 0.955)!, [, slotY, slotZ] = seat(0.026, 0.25)(0.6, at)
  for (const s of [-1, 1]) {
    b.box([s * 0.05, (0.968 + slotY) / 2, (slotZ - 0.53) / 2], [0.021, 0.0035, abs(slotZ + 0.53) + 0.03], 0x2a2b2e, 'fabric', [0.06, 0, 0], 0.001)
    b.box([s * 0.05, slotY, slotZ], [0.04, 0.024, 0.01], dark, 'plastic', [-0.32, 0, 0], 0.004)
  }
  for (const u of [0, 1]) b.tube(Array.from({ length: 15 }, (_, i) => seat(0.002, 0.26)(u, i / 14)), 0.0075, trim, 'fabric', fine ? 60 : 12, 9)
  b.tube(Array.from({ length: 13 }, (_, i) => seat(0.002, 0.26)(i / 12, 0)), 0.0075, trim, 'fabric', fine ? 40 : 8, 9)
  // The bar in front: foam in stitched leather, clipped to the frame at both ends
  const bar: V[] = [[-0.272, 0.735, -0.468], [-0.268, 0.81, -0.388], [-0.215, 0.853, -0.293], [-0.1, 0.862, -0.262], [0.1, 0.862, -0.262], [0.215, 0.853, -0.293], [0.268, 0.81, -0.388], [0.272, 0.735, -0.468]]
  b.tube(bar, 0.0175, trim, 'vinyl', fine ? 70 : 14, 18)
  for (const s of [-1, 1]) {
    b.rod([s * 0.272, 0.725, -0.47], [s * 0.2705, 0.77, -0.42], 0.0215, 0.0205, dark, 'plastic', 20)
    b.rod([s * 0.018, 0.862, -0.262], [s * 0.03, 0.862, -0.262], 0.0188, 0.0188, dark, 'plastic', 20)
  }

  // The hood: panels of cloth pulled over hoops, sagging between them
  const { y: hy, z: hz, r: hr, wide } = hinge, from = -1.85, to = 0.42, hoops = [0, 0.3, 0.6, 0.86, 1]
  const dome = (grow: number, tight = 0) => (u: number, v: number): V => {
    let sag = 0, k = 0
    for (let i = 0; i < 4; i++) if (v >= hoops[i] && v <= hoops[i + 1]) { k = i; sag = sin(((v - hoops[i]) / (hoops[i + 1] - hoops[i])) * PI) }
    const a = u * PI, turn = from + v * (to - from), side = 1 - sin(a)
    // Slack gathers into folds down by the hinge, where the panels meet.
    const fold = 0.007 * sag * sin(u * 34 + k * 2.1 + 3 * sin(v * 7)) * side ** 1.5 + 0.004 * sag * sin(u * 13 + k * 4)
    const r = (hr + grow) * (0.06 + 0.94 * sin(a) ** 0.6) * (1 - (1 - tight) * 0.045 * sag * (0.4 + 0.6 * sin(a))) + fold * (1 - tight)
    return [cos(a) * (wide + grow) * (1 + 0.05 * sin(a)) + Math.sign(cos(a)) * fold * (1 - tight) * 0.8, hy + cos(turn) * r, hz + sin(turn) * r]
  }
  b.sheet(fine ? 84 : 26, fine ? 64 : 16, dome(0), hood, 'fabric')
  b.sheet(fine ? 48 : 26, fine ? 40 : 16, dome(fine ? -0.009 : -0.014), lining, 'fabric')
  for (const v of hoops) {
    const last = v === 1, line = (e: number, grow: number) => Array.from({ length: 31 }, (_, i) => dome(grow, 1)(0.012 + 0.976 * (i / 30), clamp(v + e, 0, 1)))
    b.tube(line(0, last ? 0 : 0.0005), last ? 0.0085 : 0.0042, last ? trim : hood, 'fabric', fine ? 90 : 56, 9)
    // Stitches on both sides of the seam
    if (fine) for (const e of last ? [-0.028] : v ? [-0.014, 0.014] : [0.014]) {
      const path = new T.CatmullRomCurve3(line(e, 0.0012).map((p) => new T.Vector3(...p)))
      for (let i = 0; i < 100; i++) b.rod(path.getPoint((i + 0.2) / 100).toArray(), path.getPoint((i + 0.75) / 100).toArray(), 0.0009, 0.0009, 0xe8c9a4, 'fabric', 3)
    }
  }
  for (const s of [-1, 1]) {
    b.rod([s * (wide - 0.012), hy, hz], [s * (wide + 0.016), hy, hz], 0.031, 0.027, dark, 'plastic', 30)
    b.rod([s * (wide + 0.015), hy, hz], [s * (wide + 0.02), hy, hz], 0.015, 0.0135, trim, 'vinyl', 24)
    b.tube([[s * 0.288, 0.72, -0.52], [s * 0.292, 0.85, -0.56], [s * (wide - 0.004), hy, hz]], 0.0115, metal, 'alloy', 12, 12)
  }
  // A leather label on the back
  if (fine) b.sheet(8, 6, (u, v) => { const p = dome(0.003)(0.5 + (u - 0.5) * 0.085, 0.4 + v * 0.07); return p }, trim, 'vinyl')
  b.build(kit)

  const wheels: T.Group[] = [], forks: T.Group[] = []
  for (const s of [-1, 1]) {
    const w = new Part(frame, s * half, backR, -wheelbase)
    pramWheel(w, backR, 0.026, 5)
    wheels.push(w.build(kit))
    const fork = new Part(frame, s * 0.25, 0.345, -0.004)
    fork.rod([0, 0, 0], [0, -0.03, -0.004], 0.022, 0.025, dark, 'plastic', 22)
    fork.box([0, -0.036, -0.01], [0.078, 0.024, 0.05], dark, 'plastic', [0, 0, 0], 0.01)
    for (const e of [-1, 1]) {
      fork.box([e * 0.034, -0.115, -0.018], [0.0105, 0.17, 0.034], dark, 'plastic', [0.05, 0, 0], 0.005)
      fork.rod([e * 0.036, frontR - 0.345, -0.02], [e * 0.045, frontR - 0.345, -0.02], 0.0135, 0.0125, steel, 'alloy', 18)
    }
    fork.build(kit)
    const small = new Part(fork.group, 0, frontR - 0.345, -0.02)
    pramWheel(small, frontR, 0.0235, 5)
    forks.push(fork.group)
    wheels.push(small.build(kit))
  }

  // The baby. `place` sits where a passenger's hips would be for their eyes to
  // be level with these.
  const place = new T.Group(), baby = look && person(look.people, 'samma', [0, hips[1] - 0.4, 0], 0, clothed(look.people.baby, look.shine, room), light ? 1 : 0)
  place.position.set(0, 0.4, hips[2])
  body.add(place)
  const bulk: Float32Array[] = []
  if (baby) {
    place.add(baby.root)
    place.updateWorldMatrix(true, true)
    // On the vehicle rather than in the seat, for the light that reaches it
    for (const o of [baby.body, baby.head, ...baby.arms.flatMap((a) => a.pieces)]) {
      const { rest, position, _kind } = o.geometry.attributes, v = new T.Vector3()
      for (let i = 0; i < rest.count; i++) rest.setXYZ(i, rest.getX(i), rest.getY(i) + place.position.y, rest.getZ(i) + place.position.z)
      if (_kind && (o === baby.body || o === baby.head)) {
        const { array, count } = o.geometry.index!, { count: shown } = o.geometry.drawRange, tri: number[] = []
        for (let i = Math.min(shown, count); i < count; i++) tri.push(...v.fromBufferAttribute(position, array[i]).applyMatrix4(o.matrixWorld).toArray())
        bulk.push(Float32Array.from(tri))
      }
    }
  }
  if (baby) {
    const { x, y, z } = baby.head.position, hair = new T.Mesh(combed(look.people.hair.Samma, colors.hair, [x, y + hips[1], z + hips[2]], light ? 0.25 : 1, light ? 0.0021 : 0.0008), baby.head.material)
    hair.receiveShadow = true
    baby.head.add(hair)
  }
  settle(root, wheels, solid, room, bulk)
  let shadow: T.Mesh | undefined
  if (solid) {
    shadow = new T.Mesh(new T.PlaneGeometry(1.05, 1.6).rotateX(-PI / 2), contact)
    shadow.position.set(0, 0.045 - lift, -wheelbase / 2)
    frame.add(shadow)
  }

  const spot = new T.Vector3(), up = new T.Vector3()
  let turned = 0, clock = 0, tilt = 0, dip = 0, cheer = 0, glance = 0, pace = 0
  return {
    root, seat: place,
    palm: (side: number, out: T.Vector3) => baby ? baby.arms[side > 0 ? 1 : 0].palm(out) : body.localToWorld(out.set(side * 0.1, 0.86, -0.25)),
    update(view: Pose, dt: number) {
      clock += dt
      turned += view.ahead * dt
      const height = view.height ?? 0, back = wheelbase / 2
      root.position.set(view.x - sin(view.heading) * back, height + middle, view.z - cos(view.heading) * back)
      root.rotation.set(view.pitch ?? 0, view.heading + (view.twist ?? 0), view.bank ?? 0, 'YXZ')
      frame.position.set(0, lift - middle, back)
      shadow?.scale.setScalar(max(0, 1 - height * 5))
      wheels.forEach((w, i) => (w.rotation.x = turned / (i % 2 ? frontR : backR)))
      for (const w of forks) w.rotation.y = view.steer * 0.42
      // The seat rocks out of a corner on its springs, and back under power.
      const rumble = min(1, abs(view.ahead) / 12) * view.rough
      tilt += (clamp(-view.lean * 0.011, -0.2, 0.2) - tilt) * damp(8, dt)
      dip += (clamp((pace - view.ahead) / max(dt, 0.001) * 0.006, -0.09, 0.09) - dip) * damp(6, dt)
      pace = view.ahead
      body.rotation.set(dip + sin(clock * 21) * 0.008 * rumble, 0, tilt + sin(clock * 31) * 0.008 * rumble)
      body.position.set(sin(tilt) * sprung, abs(sin(clock * 23)) * 0.02 * rumble, -sin(dip) * sprung)
      cheer += ((view.thrill || view.salute ? 1 : 0) - cheer) * damp(8, dt)
      glance += (clamp(view.lean * 0.05, -0.5, 0.5) - glance) * damp(5, dt)
      if (!baby) return
      // A heavy head on a small neck: it follows late and never quite holds still.
      baby.head.rotation.set(-0.1 * cheer + 0.035 * sin(clock * 0.9) + 0.05 * sin(clock * 17) * rumble, view.steer * 0.3 + glance * 0.4 + 0.12 * sin(clock * 0.8), -tilt * 1.2 + 0.05 * sin(clock * 1.3))
      baby.body.scale.setScalar(1 + 0.006 * sin(clock * 3.4))
      baby.arms.forEach((arm, i) => {
        const s = i ? 1 : -1
        // Both hands on the bar, or in the air.
        spot.copy(arm.wrist).lerp(up.set(s * 0.185, 0.385 + 0.022 * sin(clock * 15 + i * 2), 0.115), cheer)
        spot.z += 0.06 * cheer * (1 - cheer)
        if (view.side === s) {
          const w = throwing(view.since ?? 9, up)
          up.set(s * max(up.x, 0.1) * 0.55, up.y * 0.52, up.z * 0.5)
          spot.lerp(up, w)
        }
        arm.reach(spot)
      })
    },
  }
}
