// The remork as Siem Reap knows it, built from photographs: an underbone
// motorbike and a painted carriage hitched over its back seat, with facing
// benches under a canvas roof. Local +Z is forward.
import * as T from 'three'
import { light } from './device'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { abs, clamp, cos, damp, max, min, PI, sin } from './math'
import type { Attitude } from './jump'
import { hitchBack, tongue } from './remork'
import { cast, type Livery, type Look, type Rider } from './drivers'
import { clothed, combed, crowned, dress, person, places, throwing, type People } from './people'
import { stroller } from './stroller'
import { contact, settle, surface } from './surface'
import { Part, plain, wheel, type Finishes, type V } from './workshop'

const red = 0x96170f, canvas = 0x7d1a14, deep = 0x4f100c, seat = 0x5c1a16, bikeBlue = 0x16407c
const gold = 0xc08a2c, cream = 0xd8cba8, black = 0x171615, steel = 0xc4c4be, iron = 0x24221f, teak = 0x7a4322, drab = 0x4a5140, trim = 0xa88f5e
const wheelR = 0.29, hitchY = 0.98, floorY = 0.47
export const cartR = 0.345

const css = (color: number) => '#' + color.toString(16).padStart(6, '0')
/** The signwriting: lotus scrollwork for the tail, and the number plate below it. */
function painted(c: HTMLCanvasElement, { body, line, petal: heart }: Livery) {
  c.width = 1024
  c.height = 512
  const x = c.getContext('2d')!, ink = css(line)
  x.fillStyle = css(body)
  x.fillRect(0, 0, 1024, 384)
  x.strokeStyle = x.fillStyle = ink
  x.lineWidth = 9
  x.strokeRect(20, 20, 984, 344)
  x.lineWidth = 3
  x.strokeRect(36, 36, 952, 312)
  const petal = (px: number, py: number, a: number, l: number, w: number, fill: boolean) => {
    x.save()
    x.translate(px, py)
    x.rotate(a)
    x.beginPath()
    x.moveTo(0, 0)
    x.bezierCurveTo(w, -l * 0.35, w * 0.7, -l * 0.8, 0, -l)
    x.bezierCurveTo(-w * 0.7, -l * 0.8, -w, -l * 0.35, 0, 0)
    if (fill) x.fill()
    x.lineWidth = 4
    x.stroke()
    x.restore()
  }
  for (const [k, l, w] of [[-3, 92, 24], [3, 92, 24], [-2, 118, 30], [2, 118, 30], [-1, 138, 34], [1, 138, 34], [0, 150, 36]]) {
    x.fillStyle = Math.abs(k) % 2 ? css(heart) : ink
    petal(512, 238, k * 0.36, l, w, true)
  }
  x.fillStyle = ink
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
    // Vines that curl and shrink towards the edges.
    const px = 512 + s * (135 + k * 88), r = 44 - k * 5, up = k % 2 ? 1 : -1
    x.lineWidth = 8 - k
    x.beginPath()
    for (let t = 0; t <= 40; t++) {
      const a = (t / 40) * PI * 2.6, q = r * (1 - t / 52)
      x[t ? 'lineTo' : 'moveTo'](px + s * Math.cos(a) * q, 178 + up * Math.sin(a) * q)
    }
    x.stroke()
    for (const d of [-0.7, 0.2, 1.1]) petal(px + s * 38, 178 - up * 34, s * d + (up > 0 ? 0 : PI), 40 - k * 3, 11, true)
  }
  x.font = '600 52px "Khmer Sangam MN", "Khmer MN", "Leelawadee UI", "Noto Sans Khmer", sans-serif'
  x.textAlign = 'center'
  x.fillStyle = ink
  x.fillText('សៀមរាប', 512, 318) // Siem Reap
  // An invented number
  x.fillStyle = '#dedbd0'
  x.fillRect(0, 384, 320, 128)
  x.strokeStyle = x.fillStyle = '#1d3478'
  x.lineWidth = 5
  x.strokeRect(9, 393, 302, 110)
  x.font = '600 27px "Khmer Sangam MN", "Khmer MN", "Leelawadee UI", "Noto Sans Khmer", sans-serif'
  x.fillText('សៀមរាប', 160, 428)
  x.font = '700 56px "DIN Condensed", "Arial Narrow", sans-serif'
  x.fillText('1AB-0726', 160, 490)
}
/** Repaint a remork: the parts built in these colours take the driver's own. */
const slots = new Map<number, keyof Livery>([[red, 'body'], [canvas, 'roof'], [deep, 'inside'], [bikeBlue, 'bike'], [seat, 'seat'], [gold, 'line']])
function repaint(root: T.Object3D, livery: Livery) {
  const old = [...slots].map(([color, slot]) => [new Float32Array(new T.Color(color).toArray()), new T.Color(livery[slot]).toArray()] as const)
  root.traverse((o) => {
    const g = (o as T.Mesh).geometry, a = g?.attributes.sort && (g.attributes.color as T.BufferAttribute)
    if (!a) return
    const was: Float32Array = g.userData.was ??= (a.array as Float32Array).slice(), to = a.array as Float32Array
    for (let i = 0; i < was.length; i += 3) for (const [from, now] of old) if (was[i] === from[0] && was[i + 1] === from[1] && was[i + 2] === from[2]) {
      to.set(now, i)
      break
    }
    a.needsUpdate = true
  })
}

function motorbike(roll: T.Object3D, kit: Finishes) {
  const p = new Part(roll)
  // Engine, frame and running gear
  p.tube([[0, 0.8, 0.4], [0, 0.55, 0.28], [0, 0.42, 0.05], [0, 0.5, -0.22]], 0.035, black, 'paint')
  p.box([0, 0.33, 0.0], [0.17, 0.17, 0.26], 0x8d8d8a, 'chrome', [0, 0, 0], 0.05)
  // Crankcase covers, the forward-leaning cylinder and its carburettor
  for (const s of [-1, 1]) {
    p.add(new T.CylinderGeometry(0.085, 0.098, 0.05, plain.on ? 8 : 24).rotateZ(-s * PI / 2), 0x9a9a96, 'chrome', [s * 0.105, 0.32, 0.03])
    if (!plain.on) for (let i = 0; i < 5; i++) p.add(new T.SphereGeometry(0.007, 6, 4), steel, 'chrome', [s * 0.128, 0.32 + sin(i * 1.257) * 0.078, 0.03 + cos(i * 1.257) * 0.078])
  }
  p.box([0.06, 0.44, 0.1], [0.06, 0.06, 0.08], 0x6d6d6a, 'chrome')
  p.box([-0.115, 0.31, -0.33], [0.03, 0.075, 0.5], iron, 'paint', [-0.04, 0, 0], 0.03)
  if (!plain.on) for (let i = 0; i < 6; i++) p.box([0, 0.4, 0.2 + i * 0.022], [0.17, 0.15, 0.009], 0x8d8d90, 'chrome')
  for (const s of [-1, 1]) {
    p.rod([s * 0.13, 0.29, -0.62], [s * 0.13, 0.66, -0.5], 0.02, 0.02, black, 'paint')
    if (!plain.on) for (let i = 0; i < 6; i++) p.add(new T.TorusGeometry(0.03, 0.007, 6, 12).rotateX(PI / 2), steel, 'chrome', [s * 0.13, 0.42 + i * 0.03, -0.578 + i * 0.0098])
    p.rod([s * 0.1, 0.3, -0.05], [s * 0.1, 0.29, -0.64], 0.022, 0.018, black, 'paint')
    p.rod([s * 0.08, 0.28, 0.06], [s * 0.25, 0.28, 0.06], 0.013, 0.013, black, 'rubber')
    p.rod([s * 0.12, 0.33, -0.3], [s * 0.24, 0.33, -0.3], 0.012, 0.012, black, 'rubber')
  }
  p.tube([[0.09, 0.34, 0.22], [0.12, 0.2, 0.16], [0.14, 0.19, -0.1], [0.17, 0.25, -0.38]], 0.018, steel, 'chrome')
  p.rod([0.17, 0.245, -0.34], [0.18, 0.32, -0.86], 0.035, 0.04, steel, 'chrome')
  // Leg shield, side covers, tail and seat
  for (const s of [-1, 1]) p.loft([[0.47, 0.66, 0.04, 0.2], [0.42, 0.62, 0.1, 0.25, 0.8], [0.34, 0.56, 0.1, 0.22, 0.8], [0.31, 0.54, 0.09, 0.2]], bikeBlue, 'paint', s * 0.1)
  p.loft([[0.44, 0.86, 0.05, 0.05], [0.36, 0.72, 0.075, 0.1], [0.2, 0.58, 0.085, 0.1], [0.02, 0.58, 0.1, 0.11], [-0.25, 0.64, 0.12, 0.1], [-0.6, 0.71, 0.1, 0.07], [-0.86, 0.77, 0.04, 0.03]], bikeBlue)
  p.loft([[0.16, 0.71, 0.05, 0.025], [0.1, 0.735, 0.1, 0.045], [-0.1, 0.755, 0.13, 0.05], [-0.3, 0.77, 0.14, 0.05], [-0.62, 0.8, 0.12, 0.045], [-0.72, 0.805, 0.06, 0.02]], 0x1c1a19, 'vinyl')
  p.box([0, 0.76, -0.87], [0.12, 0.06, 0.05], 0xb01c12, 'glow')
  p.box([0, 0.6, -0.945], [0.17, 0.12, 0.006], 0xd9d6cb, 'paint', [0.3, 0, 0], 0.003)
  p.tube([[0, 0.42, -0.92], [0, 0.58, -0.86], [0, 0.63, -0.64], [0, 0.58, -0.42]], 0.045, black, 'paint', 14, 6)
  // The hitch: a steel saddle clamped over the back seat
  p.box([0, 0.86, -hitchBack], [0.3, 0.05, 0.26], 0x3b3a38)
  p.rod([0, 0.86, -hitchBack], [0, hitchY + 0.04, -hitchBack], 0.045, 0.035, steel, 'chrome')
  for (const s of [-1, 1]) p.tube([[s * 0.14, 0.86, -hitchBack], [s * 0.17, 0.68, -0.72], [s * 0.13, 0.42, -0.64]], 0.014, 0x3b3a38, 'paint')
  p.build(kit)

  const rear = new Part(roll, 0, wheelR, -0.62)
  wheel(rear, wheelR, 0.042, 28)
  rear.build(kit)

  // Steering turns about a raked axis.
  const rake = new T.Group()
  rake.position.set(0, wheelR, 0.68)
  rake.rotation.x = -0.36
  roll.add(rake)
  const fork = new Part(rake)
  for (const s of [-1, 1]) {
    fork.rod([s * 0.075, 0, 0], [s * 0.075, 0.38, 0], 0.024, 0.024, 0x2a2a2a)
    fork.rod([s * 0.075, 0.34, 0], [s * 0.075, 0.6, 0], 0.016, 0.016, steel, 'chrome')
    fork.tube([[s * 0.03, 0.72, 0], [s * 0.17, 0.76, 0.0], [s * 0.34, 0.76, -0.14]], 0.012, steel, 'chrome')
    fork.rod([s * 0.25, 0.762, -0.066], [s * 0.37, 0.76, -0.165], 0.018, 0.018, black, 'rubber')
    fork.tube([[s * 0.2, 0.77, -0.02], [s * 0.22, 0.88, 0.0], [s * 0.27, 0.95, -0.04]], 0.006, black, 'paint')
    fork.box([s * 0.28, 0.98, -0.045], [0.11, 0.075, 0.018], black, 'paint', [0.36, 0, 0], 0.03)
    fork.box([s * 0.28, 0.98, -0.056], [0.095, 0.06, 0.004], 0xaebfca, 'chrome', [0.36, 0, 0])
    fork.box([s * 0.15, 0.62, 0.09], [0.07, 0.045, 0.04], 0xc9700f, 'glow')
  }
  fork.loft([[0.13, 0.66, 0.075, 0.07], [0.09, 0.67, 0.11, 0.1], [0, 0.69, 0.12, 0.1], [-0.08, 0.72, 0.06, 0.05]], bikeBlue)
  fork.add(new T.SphereGeometry(0.066, plain.on ? 8 : 16, plain.on ? 5 : 10).scale(1, 1, 0.4), 0xc9c6b8, 'glow', [0, 0.655, 0.125])
  fork.add(new T.TorusGeometry(0.066, 0.008, plain.on ? 4 : 8, plain.on ? 8 : 28), steel, 'chrome', [0, 0.655, 0.122])
  fork.box([0, 0.74, -0.04], [0.1, 0.03, 0.06], black)
  // Front mudguard, crowned and closed at the sides
  fork.sheet(plain.on ? 7 : 22, plain.on ? 3 : 8, (u, v) => {
    const a = -0.75 + 2.1 * u, t = 2 * v - 1, r = wheelR + 0.035 - 0.05 * abs(t) ** 2.4
    return [t * 0.062, cos(a) * r, -sin(a) * r + 0.0]
  }, bikeBlue)
  for (const s of [-1, 1]) if (!plain.on) fork.tube([[s * 0.1, 0.7, 0.02], [s * 0.14, 0.6, 0.12], [s * 0.05, 0.5, 0.08], [s * 0.06, 0.2, 0.02]], 0.005, black, 'rubber', 18, 5)
  // A jasmine garland on the bars
  if (!plain.on) for (let i = 0; i < 15; i++) {
    const a = (i / 15) * PI * 2
    fork.add(new T.IcosahedronGeometry(0.016, 0), i % 5 ? 0xfaf6e6 : 0xe9a72c, 'cloth', [sin(a) * 0.075, 0.6 + cos(a) * 0.11, 0.17])
  }
  fork.build(kit)
  const front = new Part(fork.group)
  wheel(front, wheelR, 0.036, 28)
  front.build(kit)
  return { fork: fork.group, front: front.group, rear: rear.group }
}

/** Outline of the painted side: high at both benches, dipped at the way in. */
const ease = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const top = (z: number) => 0.9 - 0.3 * ease(-0.42, -0.1, z) + 0.24 * ease(0.36, 0.7, z)
const bottom = (z: number) => 0.4 + 0.17 * ease(0.55, 1.12, z)

function carriage(tow: T.Object3D, kit: Finishes, panel: T.Material | null) {
  // Tongue: arches from the hitch down to the chassis.
  const bar = new Part(tow)
  bar.tube([[0, hitchY, 0], [0, hitchY + 0.04, -0.12], [0, hitchY - 0.03, -0.36], [0, 0.68, -0.78], [0, 0.44, -1.08], [0, 0.37, -1.5]], 0.032, iron, 'paint', 30, 10)
  bar.add(new T.SphereGeometry(0.05, plain.on ? 6 : 14, plain.on ? 4 : 10), steel, 'chrome', [0, hitchY, 0])
  if (!plain.on) bar.tube([[0.03, hitchY - 0.02, -0.02], [0.06, 0.8, -0.3], [0.05, 0.58, -0.8], [0.05, 0.4, -1.2]], 0.006, black, 'rubber', 18, 5)
  bar.build(kit)

  const b = new Part(tow, 0, 0, -tongue)
  b.split = !plain.on
  const W = 0.63, front = 1.1, back = -1.02, roofY = 1.98, fine = !plain.on
  /** How far the side bows out at a height between its edges. */
  const bow = (t: number) => 0.035 * sin(clamp(t, 0, 1) * PI)
  const side = (s: number, z: number, t: number, lift = 0): V => [s * (W + bow(t) + lift), bottom(z) + (top(z) - bottom(z)) * t, z]

  // Chassis, springs, axle and floor
  for (const s of [-1, 1]) {
    b.rod([s * 0.5, 0.37, back], [s * 0.5, 0.37, 0.8], 0.026, 0.026, iron)
    b.rod([0, 0.37, 0.92], [s * 0.5, 0.37, 0.5], 0.024, 0.024, iron)
    for (let i = 0; i < 4; i++) {
      const l = 0.36 - i * 0.075
      b.tube([[s * 0.68, cartR + 0.05 + i * 0.012, -l], [s * 0.68, cartR + 0.025 + i * 0.012, 0], [s * 0.68, cartR + 0.05 + i * 0.012, l]], 0.008, iron, 'paint', 8, 5)
    }
    for (const z of [-0.36, 0.36]) b.rod([s * 0.68, cartR + 0.05, z], [s * 0.6, 0.41, z], 0.012, 0.012, iron)
  }
  b.rod([-0.8, cartR, 0], [0.8, cartR, 0], 0.024, 0.024, iron)
  b.box([0, floorY - 0.03, -0.05], [2 * W, 0.035, 1.9], 0x3b2a20, 'wood')
  if (fine) for (let i = 0; i < 6; i++) b.box([-0.5 + i * 0.2, floorY - 0.006, 0.13], [0.192, 0.014, 0.78], 0x6b4a30, 'wood')

  for (const s of [-1, 1]) {
    // Painted side, bowed like a boat's, with a rolled edge and two pinstripes
    const n = fine ? 44 : 14, m = fine ? 6 : 3
    b.sheet(n, m, (u, v) => side(s, back + u * (front - back), v), red)
    b.sheet(n, 1, (u, v) => { const z = back + u * (front - back); return [s * (W - 0.03), bottom(z) + v * (top(z) - bottom(z)), z] }, deep)
    const along = (f: (z: number) => V, k = fine ? 34 : 12) => Array.from({ length: k + 1 }, (_, i) => f(back + 0.02 + (i / k) * (front - back - 0.04)))
    b.tube(along((z) => [s * (W - 0.012), top(z), z]), 0.021, red, 'paint', fine ? 60 : 24, 8)
    b.tube(along((z) => [s * (W - 0.005), bottom(z), z]), 0.016, iron, 'paint', fine ? 40 : 18, 6)
    if (fine) for (const [gap, r, color] of [[0.05, 0.0055, gold], [0.072, 0.003, cream]] as const) {
      const h = (z: number) => top(z) - bottom(z), z0 = back + 0.05, z1 = front - 0.05, line: V[] = []
      for (let i = 0; i <= 30; i++) { const z = z0 + (i / 30) * (z1 - z0); line.push(side(s, z, 1 - gap / h(z), 0.002)) }
      for (let i = 30; i >= 0; i--) { const z = z0 + (i / 30) * (z1 - z0); line.push(side(s, z, gap / h(z), 0.002)) }
      b.tube([...line, line[0]], r, color, 'paint', 150, 4)
    }
    // Mudguard: a crowned steel arch with a rolled lip and stays
    const R = cartR + 0.075, arc = (u: number) => -1.32 + 2.64 * u
    b.sheet(fine ? 26 : 9, fine ? 6 : 2, (u, v) => {
      const a = arc(u), t = 2 * v - 1, r = R - 0.03 * t * t
      return [s * 0.8 + t * 0.105, cartR + cos(a) * r, sin(a) * r]
    }, red)
    for (const t of [-1, 1]) b.tube(Array.from({ length: 13 }, (_, i): V => [s * 0.8 + t * 0.105, cartR + cos(arc(i / 12)) * (R - 0.03), sin(arc(i / 12)) * (R - 0.03)]), 0.008, t === s ? gold : red, 'paint', fine ? 34 : 14, 5)
    if (fine) for (const a of [-0.9, 0.9]) b.rod([s * 0.7, cartR + cos(a) * (R - 0.02), sin(a) * (R - 0.02)], [s * 0.62, 0.44, sin(a) * 0.3], 0.008, 0.008, iron)
    b.box([s * 0.8, 0.27, -R + 0.03], [0.19, 0.24, 0.008], black, 'rubber', [0.1, 0, 0], 0.004)
    // Drop step
    b.box([s * 0.7, 0.29, 0.62], [0.2, 0.018, 0.3], iron, 'paint', [0, 0, 0], 0.006)
    for (const z of [0.5, 0.74]) b.tube([[s * 0.6, 0.42, z], [s * 0.6, 0.3, z], [s * 0.78, 0.285, z]], 0.01, iron, 'paint', 12, 6)
    // Plain steel posts standing in sockets on the rail
    for (const z of [back + 0.05, -0.34, 0.6, front - 0.06]) {
      const y = top(z)
      b.rod([s * (W - 0.012), y - 0.04, z], [s * (W - 0.02), roofY + 0.01, z], 0.0135, 0.0135, steel, 'chrome', 10)
      if (fine) {
        b.rod([s * (W - 0.012), y - 0.01, z], [s * (W - 0.012), y + 0.07, z], 0.02, 0.018, iron, 'paint', 10)
        b.box([s * (W + 0.022), y - 0.045, z], [0.01, 0.07, 0.045], iron, 'paint', [0, 0, 0], 0.004)
        for (const e of [-0.02, 0.02]) b.add(new T.SphereGeometry(0.007, 6, 4), steel, 'chrome', [s * (W + 0.028), y - 0.045 + e, z])
      }
    }
    // Carved armrests on turned spindles
    for (const [z0, z1, y] of [[-0.86, -0.36, 1.13], [0.62, 1.02, 1.09]]) {
      b.loft([[z0, y, 0.022, 0.014], [z0 + 0.05, y + 0.004, 0.034, 0.02], [z1 - 0.12, y + 0.008, 0.036, 0.02], [z1 - 0.04, y, 0.038, 0.024], [z1, y - 0.016, 0.026, 0.016]], teak, 'wood', s * (W - 0.03), 14)
      const k = fine ? 5 : 2
      for (let i = 0; i < k; i++) {
        const z = z0 + 0.08 + (i / (k - 1)) * (z1 - z0 - 0.2), y0 = top(z) + 0.01, h = y - 0.012 - y0
        if (!fine) b.rod([s * (W - 0.03), y0, z], [s * (W - 0.03), y0 + h, z], 0.012, 0.012, teak, 'wood', 5)
        else b.add(new T.LatheGeometry([[0.012, 0], [0.016, 0.06], [0.009, 0.16], [0.02, 0.36], [0.011, 0.56], [0.009, 0.66], [0.018, 0.78], [0.01, 0.9], [0.014, 1]].map(([r, t]) => new T.Vector2(r, t * h)), 9), teak, 'wood', [s * (W - 0.03), y0, z])
      }
    }
    b.rod([s * (W - 0.018), 1.34, back + 0.05], [s * (W - 0.018), 1.34, -0.34], 0.01, 0.01, steel, 'chrome')
    // Rain curtain, rolled unevenly and strapped under the eave
    const roll: V[] = Array.from({ length: 12 }, (_, i) => [s * (W + 0.045 + 0.006 * sin(i * 2.3)), roofY - 0.035 - 0.008 * sin(i * 1.7), back + 0.03 + (i / 11) * (front - back + 0.05)])
    b.tube(roll, 0.036, drab, 'cloth', fine ? 40 : 6, 9)
    if (fine) for (const z of [-0.8, -0.28, 0.24, 0.76]) {
      b.box([s * (W + 0.045), roofY - 0.037, z], [0.088, 0.086, 0.03], 0x2b2a22, 'cloth', [0, 0, 0.1], 0.03)
      // Elastic cords hang ready to tie it down.
      b.tube([[s * W, roofY - 0.02, z + 0.05], [s * (W + 0.02), roofY - 0.16, z + 0.12], [s * (W + 0.02), roofY - 0.17, z + 0.22], [s * W, roofY - 0.02, z + 0.3]], 0.0045, [0xc9a23a, 0x2f7f74][s > 0 ? 0 : 1], 'cloth', 16, 5)
    }
  }
  // Tail: a painted board between the posts, a ledge below and lamps in steel boxes
  b.sheet(fine ? 20 : 5, fine ? 6 : 2, (u, v) => [(u * 2 - 1) * W, 0.4 + v * 0.5, back - 0.045 * (1 - (2 * u - 1) ** 4) * sin(v * PI * 0.8 + 0.3)], red)
  b.box([0, 0.65, back + 0.035], [2 * W, 0.5, 0.012], deep)
  b.rod([-W, 0.9, back], [W, 0.9, back], 0.021, 0.021, red)
  b.box([0, 0.415, back - 0.1], [2 * W + 0.2, 0.045, 0.15], red)
  b.rod([-W - 0.1, 0.44, back - 0.175], [W + 0.1, 0.44, back - 0.175], 0.009, 0.009, gold)
  b.rod([-W - 0.08, 0.385, back - 0.17], [W + 0.08, 0.385, back - 0.17], 0.015, 0.015, steel, 'chrome')
  for (const s of [-1, 1]) {
    b.box([s * 0.525, 0.545, back - 0.075], [0.17, 0.095, 0.055], steel, 'chrome', [0, 0, 0], 0.012)
    b.box([s * 0.525, 0.545, back - 0.1], [0.155, 0.08, 0.016], 0x191512, 'rubber', [0, 0, 0], 0.01)
    for (const [e, c] of [[-0.038, 0xc21d12], [0.038, 0xd9720f]]) {
      b.add(new T.CylinderGeometry(0.031, 0.034, 0.02, fine ? 20 : 8).rotateX(-PI / 2), c, 'glow', [s * (0.525 + s * e), 0.545, back - 0.114])
      if (fine) b.add(new T.TorusGeometry(0.033, 0.004, 6, 20), steel, 'chrome', [s * (0.525 + s * e), 0.545, back - 0.112])
    }
  }
  b.box([0, 0.318, back - 0.14], [0.31, 0.125, 0.008], 0xd9d6cb, 'paint', [0, 0, 0], 0.004)

  // Two facing benches in stitched vinyl; the rear one has a tall back
  const pad = (x: number, y: number, z: number, w: number, h: number, d: number, lean: number) => b.box([x, y, z], [w, h, d], seat, 'vinyl', [lean, 0, 0], fine ? 0.045 : 0.01)
  b.box([0, floorY + 0.17, -0.72], [2 * W - 0.1, 0.32, 0.44], deep)
  b.box([0, floorY + 0.14, 0.84], [2 * W - 0.1, 0.26, 0.36], deep)
  const pads = fine ? 4 : 1, wide = (2 * W - 0.1) / pads
  for (let i = 0; i < pads; i++) {
    const x = -W + 0.05 + wide * (i + 0.5)
    pad(x, floorY + 0.36, -0.69, wide - 0.003, 0.11, 0.52, 0)
    pad(x, floorY + 0.62, -0.965, wide - 0.003, 0.5, 0.1, -0.1)
    pad(x, floorY + 0.31, 0.82, wide - 0.003, 0.09, 0.4, 0)
    pad(x, floorY + 0.53, 1.03, wide - 0.003, 0.3, 0.08, 0.12)
    if (fine) for (const y of [0.52, 0.7]) b.add(new T.SphereGeometry(0.011, 8, 5).scale(1, 1, 0.5), seat, 'vinyl', [x, floorY + y, -0.925 - (y - 0.62) * 0.1])
  }
  if (fine) {
    for (const [y, z] of [[floorY + 0.865, -1.0], [floorY + 0.685, 1.02]]) b.rod([-W + 0.04, y, z], [W - 0.04, y, z], 0.009, 0.009, cream, 'vinyl', 8)
    b.rod([-W + 0.05, floorY + 0.41, -0.435], [W - 0.05, floorY + 0.41, -0.435], 0.006, 0.006, cream, 'vinyl', 8)
  }
  // The back of the tall seat, boarded and strapped
  b.box([0, floorY + 0.63, back + 0.0], [2 * W - 0.08, 0.46, 0.014], seat, 'vinyl', [-0.1, 0, 0], 0.005)
  if (fine) {
    for (const x of [-0.4, 0, 0.4]) b.box([x, floorY + 0.62, back - 0.012], [0.035, 0.47, 0.012], iron, 'paint', [-0.1, 0, 0], 0.004)
    for (const y of [0.42, 0.84]) b.rod([-W + 0.05, floorY + y, back - 0.012 + (0.63 - y) * 0.1], [W - 0.05, floorY + y, back - 0.012 + (0.63 - y) * 0.1], 0.008, 0.008, iron)
  }
  // Cool box with a proper lid and handle, and a rolled mat
  b.box([0.3, floorY + 0.475, 0.81], [0.34, 0.2, 0.23], 0xb8431c, 'rubber', [0, 0.06, 0], 0.022)
  b.box([0.3, floorY + 0.595, 0.81], [0.36, 0.045, 0.25], 0xd8d3c5, 'rubber', [0, 0.06, 0], 0.018)
  if (fine) b.tube([[0.12, floorY + 0.55, 0.82], [0.13, floorY + 0.63, 0.82], [0.3, floorY + 0.645, 0.81], [0.47, floorY + 0.63, 0.8], [0.48, floorY + 0.55, 0.8]], 0.008, 0xd8d3c5, 'rubber', 20, 6)
  b.rod([-0.5, floorY + 0.4, 0.76], [-0.04, floorY + 0.4, 0.78], 0.046, 0.046, 0xa98a52, 'cloth')
  b.sheet(fine ? 14 : 4, fine ? 4 : 1, (u, v) => [(u * 2 - 1) * W, bottom(front) + v * (top(front) - bottom(front)), front + 0.03 * (1 - (2 * u - 1) ** 4)], red)
  b.rod([-W, top(front), front], [W, top(front), front], 0.021, 0.021, red)

  // Roof: canvas stretched over a light steel frame, sagging between the ribs
  const RX = 0.83, Z0 = back - 0.16, Z1 = front + 0.42, ribs = [0, 0.29, 0.55, 0.8, 1]
  const lift = (u: number, v: number) => {
    let sag = 0
    for (let i = 0; i < 4; i++) if (v >= ribs[i] && v <= ribs[i + 1]) sag = sin(((v - ribs[i]) / (ribs[i + 1] - ribs[i])) * PI)
    const across = 1 - abs(u) ** 2.4
    return 0.115 * across * (1 - abs(2 * v - 1) ** 7) - 0.017 * sag * (0.35 + 0.65 * across) + 0.0035 * sin(u * 21 + v * 9) * abs(u)
  }
  const roof = (h: number) => (u: number, v: number): V => [(2 * u - 1) * RX, roofY + 0.045 + h + lift(2 * u - 1, v), Z0 + v * (Z1 - Z0)]
  b.sheet(fine ? 26 : 9, fine ? 48 : 16, roof(0), canvas, 'cloth')
  b.sheet(fine ? 14 : 4, fine ? 24 : 6, roof(-0.014), 0x8f8468, 'cloth')
  for (const v of ribs) b.tube(Array.from({ length: 9 }, (_, i) => roof(-0.022)(0.03 + 0.94 * (i / 8), clamp(v, 0.012, 0.988))), 0.0105, steel, 'chrome', fine ? 24 : 8, 6)
  for (const s of [-1, 1]) b.rod([s * (W - 0.02), roofY + 0.012, Z0 + 0.02], [s * (W - 0.02), roofY + 0.012, Z1 - 0.02], 0.012, 0.012, steel, 'chrome')
  if (fine) for (const v of ribs.slice(1, 4)) for (const d of [-0.007, 0.007]) b.tube(Array.from({ length: 13 }, (_, i) => roof(0.002)(i / 12, v + d)), 0.0018, 0x3a1512, 'cloth', 30, 3)
  // Hem: a turned edge that hangs unevenly where the canvas is laced on
  const rim: [V, V][] = [[[-RX, 0, Z0], [RX, 0, Z0]], [[RX, 0, Z0], [RX, 0, Z1]], [[RX, 0, Z1], [-RX, 0, Z1]], [[-RX, 0, Z1], [-RX, 0, Z0]]]
  for (const [a, c] of rim) {
    const long = Math.hypot(c[0] - a[0], c[2] - a[2]), n = Math.round(long * (fine ? 26 : 4)), nx = (c[2] - a[2]) / long, nz = -(c[0] - a[0]) / long
    const hem = (t: number, v: number, out = 0): V => {
      const x = a[0] + (c[0] - a[0]) * t, z = a[2] + (c[2] - a[2]) * t, k = t * long
      const wave = v * (0.009 * sin(k * 23) + 0.006 * sin(k * 41 + 2)), drop = v * (0.078 + 0.01 * abs(sin(k * 11)))
      return [x + nx * (wave + out), roofY + 0.045 + lift(x / RX, (z - Z0) / (Z1 - Z0)) - drop, z + nz * (wave + out)]
    }
    b.sheet(n, fine ? 3 : 1, (u, v) => hem(u, v), canvas, 'cloth')
    b.tube(Array.from({ length: n + 1 }, (_, i) => hem(i / n, 1)), 0.0055, trim, 'cloth', n, 4)
    b.tube(Array.from({ length: n + 1 }, (_, i) => hem(i / n, 0, 0.001)), 0.008, trim, 'cloth', n, 5)
  }
  const body = b.build(kit)
  if (panel) {
    // The signwriter's board sits proud of the tail; the plate hangs below.
    const quad = (w: number, h: number, y: number, z: number, u: number, v0: number, v1: number) => {
      const g = new T.PlaneGeometry(w, h, 8, 2).rotateY(PI).translate(0, y, z).toNonIndexed(), a = g.attributes.uv
      for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, v0 + a.getY(i) * (v1 - v0))
      return g
    }
    const g = mergeGeometries([quad(0.8, 0.3, 0.7, back - 0.052, 1, 0.25, 1), quad(0.3, 0.12, 0.318, back - 0.147, 0.3125, 0, 0.25)]), n = g.attributes.position.count
    g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3).fill(1), 3))
    g.setAttribute('sort', new T.BufferAttribute(new Float32Array(n).fill(1), 1))
    const board = new T.Mesh(g, panel)
    board.receiveShadow = true
    body.add(board)
  }
  const wheels = [-1, 1].map((s) => {
    const w = new Part(tow, s * 0.8, cartR, -tongue)
    wheel(w, cartR, 0.047, 24, 0xb9b8b2)
    return w.build(kit)
  })
  return { body, wheels }
}

/** An open-faced helmet, around a head whose middle is the origin. */
export function helmet(parent: T.Object3D, skin: T.Material, shell: number, rest0: V) {
  const p = new Part(parent), few = plain.on
  // The lower edge runs from the nape, past the ears, up over the brow.
  const edge = (a: number) => 1.98 - 0.62 * ease(0.35, 0.95, cos(a)) - 0.12 * ease(0.2, 0.9, -cos(a))
  const at = (a: number, t: number, grow = 1): V => [sin(a) * sin(t) * 0.122 * grow, 0.022 + cos(t) * 0.137 * grow, -0.012 + cos(a) * sin(t) * 0.143 * grow]
  p.sheet(few ? 12 : 36, few ? 5 : 14, (u, v) => at(u * PI * 2, v * edge(u * PI * 2)), shell)
  p.sheet(few ? 8 : 24, few ? 2 : 6, (u, v) => at(u * PI * 2, 0.7 + v * (edge(u * PI * 2) - 0.7), 0.95), 0x121110, 'rubber')
  p.tube(Array.from({ length: 25 }, (_, i) => at((i / 24) * PI * 2, edge((i / 24) * PI * 2), 0.985)), 0.006, 0x121110, 'rubber', few ? 24 : 60, 6)
  // Tinted visor, pushed up, on two studs
  p.sheet(few ? 5 : 16, few ? 1 : 5, (u, v) => at(-1.25 + 2.5 * u, 0.72 + 0.5 * v, 1.05), 0x1a1712, 'glow')
  if (!few) {
    for (const s of [-1, 1]) {
      p.add(new T.CylinderGeometry(0.014, 0.014, 0.012, 14).rotateZ(PI / 2), steel, 'chrome', at(s * 1.35, 1.25, 1.06))
      p.tube([at(s * 1.25, 1.78, 0.93), [s * 0.085, -0.075, 0.02], [s * 0.03, -0.128, 0.055]], 0.0055, 0x121110, 'cloth', 14, 5)
    }
    p.sheet(26, 3, (u, v) => at((v - 0.5) * 0.3 * (u < 0.5 ? 1 : 1) + PI, 0.15 + u * 1.45, 1.006), cream)
    p.sheet(26, 2, (u, v) => at((v - 0.5) * 0.12 + PI, 0.15 + u * 1.45, 1.01), red)
  }
  return resting(p.build(skin), rest0)
}
/** Tell something a rider wears where it sits on the vehicle. */
function resting(group: T.Group, rest0: V) {
  const g = (group.children[0] as T.Mesh).geometry, q = g.attributes.position, rest = new Float32Array(q.count * 4)
  for (let i = 0; i < q.count; i++) rest.set([q.getX(i) + rest0[0], q.getY(i) + rest0[1], q.getZ(i) + rest0[2], 1], i * 4)
  g.setAttribute('rest', new T.BufferAttribute(rest, 4))
  return group
}

/** A cotton cap with a curved peak, around the same head. */
function cap(parent: T.Object3D, skin: T.Material, color: number, rest0: V) {
  const p = new Part(parent), few = plain.on, W = 0.098, L = 0.119, base = 0.046, zc = -0.012
  const at = (a: number, t: number, grow = 1): V => {
    // Six panels, a little flat on top and higher at the front.
    const r = sin(t) ** 0.82 * grow, tall = 0.088 + 0.012 * max(cos(a), 0)
    return [sin(a) * r * W, base - 0.012 * max(-cos(a), 0) * sin(t) + cos(t) ** 0.8 * tall * grow, zc + cos(a) * r * L]
  }
  p.sheet(few ? 14 : 48, few ? 5 : 16, (u, v) => at(u * PI * 2, 0.001 + v * (PI / 2 - 0.001)), color, 'fabric')
  p.sheet(few ? 12 : 40, 2, (u, v) => { const [x, y, z] = at(u * PI * 2, PI / 2, 1.004 - 0.05 * v); return [x, y + 0.012 * v, z] }, 0x2a241e, 'fabric')
  const peak = (u: number, v: number, drop = 0): V => {
    const a = (2 * u - 1) * 0.98, [x, y, z] = at(a, PI / 2, 0.99), out = v * 0.072 * (1 - (2 * u - 1) ** 4)
    return [x * (1 + 0.1 * v * (1 - (2 * u - 1) ** 2)), y + 0.004 - 0.2 * out - 0.022 * (2 * u - 1) ** 2 * v - drop, z + out]
  }
  p.sheet(few ? 8 : 26, few ? 2 : 7, peak, color, 'fabric')
  p.sheet(few ? 8 : 26, few ? 1 : 4, (u, v) => peak(u, v, 0.004), 0x4a4034, 'fabric')
  p.tube(Array.from({ length: 13 }, (_, i) => peak(i / 12, 1, 0.002)), 0.0028, color, 'fabric', few ? 12 : 36, 5)
  if (!few) {
    for (let i = 0; i < 6; i++) p.tube(Array.from({ length: 9 }, (_, k) => at((i / 6) * PI * 2, 0.02 + (k / 8) * (PI / 2 - 0.02), 1.002)), 0.0013, 0x6b5b45, 'fabric', 20, 4)
    p.add(new T.SphereGeometry(0.0075, 10, 6).scale(1, 0.6, 1), color, 'fabric', at(0, 0.001))
  }
  return resting(p.build(skin), rest0)
}
/** A watch on a dark strap, for a forearm that runs from the origin to `wrist`. */
function watch(parent: T.Object3D, skin: T.Material, wrist: T.Vector3, rest0: V) {
  const p = new Part(parent), way = wrist.clone().normalize(), turn = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), way), at = way.clone().multiplyScalar(wrist.length() - 0.022)
  const band = new T.TorusGeometry(0.0272, 0.0052, plain.on ? 4 : 8, plain.on ? 10 : 28).scale(1, 1, 1.9).applyQuaternion(turn)
  p.add(band, 0x14181a, 'rubber', at.toArray())
  const up = new T.Vector3(0, 1, 0).addScaledVector(way, -way.y).normalize(), face = new T.CylinderGeometry(0.0175, 0.0185, 0.009, plain.on ? 8 : 24)
  face.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), up))
  p.add(face, 0x23464a, 'chrome', at.clone().addScaledVector(up, 0.031).toArray())
  return resting(p.build(skin), rest0)
}

/** Carry a driver's wrist round with the handlebars. */
export function steered(wrist: T.Vector3, steer: number, root: T.Object3D) {
  return wrist.clone().add(root.position).sub(axle).applyAxisAngle(X, 0.36).applyAxisAngle(Y, steer * 0.42).applyAxisAngle(X, -0.36).add(axle)
    .sub(root.position).applyQuaternion(root.quaternion.clone().invert())
}
const axle = new T.Vector3(0, wheelR, 0.68), X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0)

/** What a remork's body remembers from one frame to the next. */
export const motion = () => ({ turned: 0, clock: 0, tilt: 0 })
/** The moving frame of a remork, without its riders. */
export function chassis(kit: Finishes, panel: T.Material | null, grounded = true) {
  const root = new T.Group(), bike = new T.Group(), roll = new T.Group(), tow = new T.Group()
  bike.add(roll)
  root.add(bike, tow)
  const { fork, front, rear } = motorbike(roll, kit), { body, wheels } = carriage(tow, kit, panel)
  tow.position.z = -hitchBack
  settle(root, [rear, front, ...wheels], !!panel)
  const shadows: T.Group[] = []
  if (grounded) for (const [parent, w, d, z] of [[bike, 0.75, 2.1, 0], [tow, 2.5, 3.1, -tongue + 0.05]] as const) {
    const m = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-PI / 2), contact)
    m.position.set(0, 0.045, z)
    const shadow = new T.Group()
    shadow.add(m)
    parent.add(shadow)
    shadows.push(shadow)
  }
  return {
    root, roll, tow, body, fork, rolling: [rear, front, ...wheels],
    pose(view: Pose, dt: number, m: ReturnType<typeof motion>) {
      m.clock += dt
      m.turned += view.ahead * dt
      // Turn the whole rig about its centre of mass, keeping the hitch joined.
      const back = (hitchBack + tongue) / 2, height = view.height ?? 0
      root.position.set(view.x - sin(view.heading) * back, height + hitchY, view.z - cos(view.heading) * back)
      root.rotation.set(view.pitch ?? 0, view.heading + (view.twist ?? 0), view.bank ?? 0, 'YXZ')
      bike.position.set(0, -hitchY, back)
      tow.position.set(0, -hitchY, back - hitchBack)
      tow.rotation.y = view.tow - view.heading
      // Contact patches disappear as the wheels leave the road. Scale also
      // works for the instanced rivals, which only copy the world matrices.
      for (const shadow of shadows) shadow.scale.setScalar(max(0, 1 - height * 5))
      for (const w of [rear, front]) w.rotation.x = m.turned / wheelR
      for (const w of wheels) w.rotation.x = m.turned / cartR
      fork.rotation.y = view.steer * 0.42
      // The bike leans in. The carriage and its passengers lean out.
      roll.rotation.z = clamp(view.lean * 0.028, -0.5, 0.5)
      m.tilt += (clamp(-view.lean * 0.0085, -0.17, 0.17) - m.tilt) * damp(8, dt)
      const rumble = min(1, abs(view.ahead) / 12) * view.rough
      body.rotation.z = m.tilt + sin(m.clock * 31) * 0.005 * rumble
      body.rotation.x = sin(m.clock * 19) * 0.004 * rumble
      body.position.y = abs(sin(m.clock * 23)) * 0.02 * rumble
      return rumble
    },
  }
}
/** Where riders sit, in the frame of the carriage body or the bike. */
export const seats: V[] = [[-0.29, 0.94, -0.7], [0.29, 0.94, -0.7]], saddle: V = [0, 0.85, -0.25]

/** What one player drives: a remork, or a stroller for whoever has one. */
export function vehicle(look?: { people: People; shine: T.Texture }) {
  const adults = cast.filter((d): d is Rider => !d.stroller)
  // Without a look this is the ghost: one pale, see-through finish and no riders.
  const pale = new T.MeshBasicMaterial({ color: 0xd9efff, transparent: true, opacity: 0, depthWrite: false, depthFunc: T.LessEqualDepth })
  const skin = look && surface(look.shine), kit = (skin ?? pale) as T.Material
  // Phones get the rivals' simpler build, in the player's own colours.
  Object.assign(plain, { on: light, dyed: false })
  const board = look && document.createElement('canvas'), sign = board && new T.CanvasTexture(board)
  if (sign) {
    painted(board, adults[0].livery)
    sign.colorSpace = T.SRGBColorSpace
    sign.anisotropy = 8
  }
  const frame = chassis(kit, look ? surface(look.shine, sign!) : null, !!look), { roll, body } = frame, root = new T.Group()
  root.add(frame.root)
  /** Lay down depth first, so the ghost shows only its nearest surfaces. */
  const haunt = (what: T.Object3D) => {
    const depth = new T.MeshBasicMaterial({ colorWrite: false }), meshes: T.Mesh[] = []
    what.traverse((o) => { if ((o as T.Mesh).isMesh) meshes.push(o as T.Mesh) })
    for (const m of meshes) {
      m.castShadow = m.receiveShadow = false
      const under = new T.Mesh(m.geometry, depth)
      under.renderOrder = 3
      m.renderOrder = 4
      m.parent!.add(under)
    }
  }
  if (!look) haunt(frame.root)
  const wear = look && clothed(look.people.party, look.shine), behind = -hitchBack - tongue
  const seated = look ? [person(look.people, 'rider0', seats[0], behind, wear!, light ? 1 : 0), person(look.people, 'rider1', seats[1], behind, wear!, light ? 1 : 0)] : []
  // Loose hair, under their hats
  seated.forEach((r, i) => {
    const { x, y, z } = r.head.position, hair = new T.Mesh(combed(look!.people.hair['rider' + i], 0x1a1715, [seats[i][0] + x, seats[i][1] + y, seats[i][2] + z + behind], light ? 0.34 : 1, light ? 0.0019 : 0.0009), wear)
    hair.receiveShadow = true
    r.head.add(hair)
  })
  // Both builds of driver are there; whoever is chosen gets one of them.
  const own = look && clothed(look.people.heads, look.shine), aces = look ? { ace0: person(look.people, 'ace0', saddle, 0, own!, light ? 1 : 0), ace1: person(look.people, 'ace1', saddle, 0, own!, light ? 1 : 0) } : null
  let driver = aces?.ace0, hat: T.Object3D | undefined, timepiece: T.Object3D | undefined
  if (aces) {
    body.add(...seated.map((r) => r.root))
    roll.add(aces.ace0.root, aces.ace1.root)
    const { head, root: sits, arms } = aces.ace0, capped = adults.find((d) => d.cap)!
    hat = cap(head, skin!, capped.cap!, head.position.clone().add(sits.position).toArray())
    const fore = arms[1].pieces[1]
    timepiece = watch(fore, skin!, arms[1].wrist.clone().sub(fore.position), fore.position.clone().add(sits.position).toArray())
  }
  Object.assign(plain, { on: false, dyed: true })
  const spot = new T.Vector3(), up = new T.Vector3()

  const crowns: Record<string, T.Mesh> = {}
  // Built the first time someone chooses it.
  let pram: ReturnType<typeof stroller> | undefined, riding = false
  const m = motion()
  let cheer = 0, hold = 0, glance = 0, salute = 0
  return {
    root,
    /** Put this driver in the saddle and their colours on the remork, or bring out the stroller. */
    choose(who: Look) {
      riding = !!who.stroller
      if (who.stroller && !pram) {
        Object.assign(plain, { on: light, dyed: false })
        pram = stroller(who.stroller, look, pale)
        Object.assign(plain, { on: false, dyed: true })
        if (!look) haunt(pram.root)
        root.add(pram.root)
      }
      frame.root.visible = !riding
      if (pram) pram.root.visible = riding
      if (who.stroller || !aces || !sign) return
      driver = aces[who.build]
      // Each driver's head is made the first time someone chooses them.
      const head = crowns[who.name] ??= crowned(driver, look!.people, who, own!, saddle, light ? 1 : 0)
      driver.head.removeFromParent()
      driver.root.add(head)
      driver.head = head
      head.add(hat!)
      for (const a of Object.values(aces)) a.root.visible = a === driver
      hat!.visible = !!who.cap
      timepiece!.visible = !!who.watch
      dress(driver, own!, who, look!.people.skin[who.name])
      repaint(frame.root, who.livery)
      painted(board!, who.livery)
      sign.needsUpdate = true
    },
    /** Ghost only: how visible it is. */
    fade(v: number) {
      pale.opacity = v
      root.visible = v > 0.01
    },
    /** Where a thrown fruit is held; `side` is 1 for the left seat. */
    palm: (side: number, out: T.Vector3) => riding ? pram!.palm(side, out) : seated[side > 0 ? 1 : 0].arms[side > 0 ? 1 : 0].palm(out),
    /** The passenger whose place the C view takes. */
    get seat() { return riding ? pram!.seat : seated[0].root },
    /** `view` holds the interpolated pose for this frame. */
    update(view: Pose, dt: number) {
      if (riding) return pram!.update(view, dt)
      const rumble = frame.pose(view, dt, m), speed = abs(view.ahead), { clock, tilt } = m
      if (!driver) return
      cheer += ((view.thrill ?? 0) - cheer) * damp(6, dt)
      hold += (clamp((speed - 13) / 5, 0, 1) - hold) * damp(3, dt)
      glance += (clamp(view.lean * 0.05, -0.6, 0.6) - glance) * damp(5, dt)
      seated.forEach((r, i) => {
        const bounce = abs(sin(clock * 17 + i * 1.7)) * 0.022 * rumble
        r.root.position.y = r.y + bounce
        r.root.rotation.z = tilt * 2 + sin(clock * 9 + i) * 0.014 * rumble
        r.root.rotation.x = clamp(-speed * 0.002, -0.05, 0)
        r.head.rotation.set(0.05 * sin(clock * 0.7 + i * 2), glance + 0.32 * sin(clock * 0.43 + i * 2.6) * (1 - 0.6 * hold), -tilt * 1.4)
        const wave = sin(clock * 11 + i * 1.3) * 0.16 * cheer
        // Hands rest on knees. At speed one passenger holds the rail and the
        // other their hat; both throw an arm up for a drift.
        r.arms.forEach((arm, k) => {
          const s = k ? 1 : -1, outer = (i ? 1 : -1) === s, up_ = outer ? cheer : cheer * 0.35
          spot.copy(arm.wrist)
          if (outer) spot.lerp(up.set(...(i ? places.hat : places.rail)).setX(s * (i ? places.hat : places.rail)[0]), hold)
          // Keep the hand in front of the body on its way up.
          up.set(s * places.cheer[0], places.cheer[1], places.cheer[2] + 0.5 * up_ * (1 - up_))
          spot.lerp(up, up_)
          spot.x += wave * 0.5
          spot.y -= bounce * 0.7
          if (outer && view.side === s) {
            const w = throwing(view.since ?? 9, up)
            up.x *= s
            spot.lerp(up, w)
          }
          arm.reach(spot)
        })
      })
      driver.root.rotation.set(0.05 + 0.1 * hold, 0, -roll.rotation.z * 0.35)
      driver.head.rotation.set(-0.08 * hold, view.steer * 0.3 + glance * 0.4, -roll.rotation.z * 0.4)
      // A raised fist when chosen; otherwise both hands stay on the bars.
      salute += ((view.salute ? 1 : 0) - salute) * damp(9, dt)
      driver.arms.forEach((arm, k) => {
        const to = steered(arm.wrist, view.steer, driver!.root)
        if (k && salute > 0.002) to.lerp(up.set(0.33, 0.86 + 0.03 * sin(clock * 14), 0.16 + 0.35 * salute * (1 - salute)), salute)
        arm.reach(to)
      })
    },
  }
}
export interface Pose extends Partial<Attitude> {
  x: number
  z: number
  heading: number
  tow: number
  steer: number
  lean: number
  ahead: number
  rough: number
  /** The driver raises a fist. */
  salute?: boolean
  /** 0 to 1: how much there is to cheer about. */
  thrill?: number
  /** Seconds since a throw began, and by whom: 1 for the left seat. */
  since?: number
  side?: number
}
