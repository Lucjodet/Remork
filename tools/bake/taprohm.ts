// Ta Prohm as the road sees it: a face-tower gate, the gallery round the temple
// with its corner towers, the Hall of Dancers and a shrine, all far gone. The
// plan and proportions are compressed; which stones have fallen is invented.
import * as T from 'three'
import { Mason, random, turn } from '@bayon/src/masonry'
import { sculpture } from '@bayon/src/sculpture'
import { ruin } from '../../src/courses'
import { cityGate, openSky } from './citygate'

const { abs, max, min, sin, cos, hypot, PI, round } = Math
const h = 0.44 // a course of stone

/** Where a wall has come down: middle, half width and what still stands. */
type Break = [x: number, wide: number, left: number]

function yard(maps: any, seed: number) {
  const m = new Mason(false, { ...maps, stoneOffset: [0.31 * seed, 0.53 * seed], turnIndex: 1, galleryTurn: maps.galleryAxial, galleryPatina: maps.galleryGatePatina })
  const r = random(613 * seed)
  m.random = random(41 * seed)
  m.dressed = true
  const sheet = sculpture(m, 'Axial')
  let carved = false
  const reliefs = {
    panel: ((...a) => { carved = true; sheet.panel(...a) }) as typeof sheet.panel,
    add: () => carved && sheet.add(),
  }
  const block = (x: number, y: number, z: number, w: number, tall: number, d: number, tone = 0.88, band = -1, bevel = 0.036) => m.box(x, y, z, w, tall, d, tone, band, bevel, 3)
  const solid = (x: number, y0: number, y1: number, z: number, w: number, d: number) => { if (y1 > y0) { m.low = true; m.box(x, (y0 + y1) / 2, z, w, y1 - y0, d, 0.6); m.low = false } }
  /** A block lying at any angle. */
  function tilted(x: number, y: number, z: number, e: T.Euler, w: number, tall: number, d: number, band = -1) {
    const lists = [m.stone, m.patterns], first = lists.map((b) => b.p.length)
    const { x: X, y: Y, z: Z, co, si, scale } = m
    Object.assign(m, { x: 0, y: 0, z: 0, co: 1, si: 0, scale: 1 })
    block(0, 0, 0, w, tall, d, 0.88, band, 0.06)
    Object.assign(m, { x: X, y: Y, z: Z, co, si, scale })
    const q = new T.Matrix4().makeRotationY(Math.atan2(si, co)).setPosition(X, Y, Z).multiply(new T.Matrix4().makeRotationFromEuler(e).setPosition(x, y, z)), v = new T.Vector3()
    lists.forEach((b, k) => { for (let i = first[k]; i < b.p.length; i += 3) v.fromArray(b.p, i).applyMatrix4(q).toArray(b.p, i) })
  }
  /** A spill of fallen blocks, higher in the middle. */
  function heap(x: number, z: number, wide: number, deep: number, tall: number, n: number) {
    for (let k = 0; k < n; k++) {
      const a = r() * 2 * PI, d = r() ** 0.7, up = tall * (1 - d) ** 0.8 * (0.75 + 0.4 * r())
      const w = 0.7 + 0.8 * r() ** 1.5, t = 0.34 + 0.2 * r()
      tilted(x + cos(a) * d * wide, up + t * 0.3, z + sin(a) * d * deep, new T.Euler((r() - 0.5) * 0.9, r() * PI, (r() - 0.5) * 0.9), w, t, 0.45 + 0.35 * r(), r() < 0.16 ? 3 : -1)
    }
    if (tall > 0.8) for (let k = 0; k < 4; k++) solid(x, k * tall * 0.17, (k + 1) * tall * 0.17, z, wide * (1.15 - 0.26 * k), deep * (1.15 - 0.26 * k))
  }
  return { m, r, block, solid, tilted, heap, reliefs }
}
type Yard = ReturnType<typeof yard>

const full = 7.4
/** How high the stones still stand at x. */
const standing = (breaks: Break[], x: number) => breaks.reduce((top, [at, wide, left]) => min(top, left + (full - left) * min(1, abs(x - at) / wide) ** 1.7), full)

/** A vaulted gallery along X, its outer face towards +Z at z = 0. */
function gallery({ m, r, block, solid, heap, reliefs }: Yard, len: number, breaks: Break[], deep = 4.6) {
  const a = -len / 2, b = len / 2
  function course(y: number, z: number, d: number, tall: number, band = -1, tone = 0.88, bevel = 0.036, long = 1.2) {
    const n = max(1, round(len / long))
    let x = a
    for (let k = 0; k < n; k++) {
      const e = k === n - 1 ? b : a + (len * (k + 1 + (r() - 0.5) * 0.4)) / n, mid = (x + e) / 2
      if (y + tall * 0.3 < standing(breaks, mid) + (r() - 0.6) * 0.5 && r() > (y > 4.4 ? 0.03 : 0.006)) block(mid, y, z - d / 2 - 0.08 * r() ** 2, e - x + 0.012, tall + 0.008, d, tone, band, bevel)
      x = e
    }
  }
  // Plinth, wall, cornice.
  ;[[0.2, 0.62, 0.4, 3], [0.58, 0.44, 0.36, -1], [0.9, 0.3, 0.3, 0]].forEach(([y, out, tall, band]) => course(y, out, 1.4, tall, band))
  for (let j = 0; j < 7; j++) course(1.05 + (j + 0.5) * h, 0, 0.85, h, j === 6 ? 3 : -1)
  course(4.3, 0.16, 1.1, 0.3, 0, 0.95)
  course(4.58, 0.34, 1.3, 0.28, 3, 0.95)
  // The vault: corbelled courses cut to look like tiles, closing at the ridge.
  const vault = (j: number) => { const t = j / 8; return [4.72 + 2.1 * sin((t * PI) / 2) ** 0.92, 0.1 - 2.35 * (1 - cos((t * PI) / 2)) ** 0.9] }
  for (let j = 0; j < 8; j++) {
    const [y0, z0] = vault(j), [y1] = vault(j + 1)
    course((y0 + y1) / 2, z0, 1.0, y1 - y0 + 0.02, -1, 0.82, 0.1, 0.42)
  }
  for (let x = a + 0.4; x < b; x += 0.62) if (standing(breaks, x) > 7.2 && r() > 0.45) m.lathe(x, 6.8, -2.2, [[0, 0.2], [0.18, 0.24], [0.4, 0.13], [0.62, 0]], 0.9, 0, 1, 8)
  // The far side and the dark inside.
  const parts = round(len / 1.1)
  for (let k = 0; k < parts; k++) {
    const x = a + ((k + 0.5) * len) / parts, top = standing(breaks, x) - 0.35, w = len / parts + 0.01
    solid(x, 0, min(top, 4.5), -0.8, w, 1.0)
    solid(x, 0, min(top, 4.5), -deep + 0.4, w, 0.8)
    if (top > 4.4) solid(x, 4.3, min(top, 5.5), -2.25, w, 3.6)
    if (top > 5.5) solid(x, 5.4, min(top, 6.5), -2.25, w, 2.2)
  }
  // Bays: windows with turned bars, some with the blind half down, between goddesses.
  const bays = max(1, Math.floor(len / 3.3))
  for (let k = 0; k < bays; k++) {
    const x = a + ((k + 0.5) * len) / bays, top = min(standing(breaks, x - 0.9), standing(breaks, x + 0.9))
    if (top < 4) continue
    if (k % 2) {
      for (const s of [-1, 1]) block(x + s * 0.92, 2.5, 0.12, 0.24, 1.9, 0.3, 0.95)
      block(x, 3.52, 0.14, 2.15, 0.26, 0.36, 0.97, 3)
      block(x, 1.5, 0.12, 2.15, 0.2, 0.34, 0.95)
      const blind = r() < 0.4
      for (let i = -3; i <= 3; i++) if (r() > 0.13) m.lathe(x + i * 0.235, 1.6, 0.06, [[0, 0.1], [0.25, 0.115], [0.42, 0.075], [0.9, 0.11], [1.35, 0.075], [1.55, 0.115], [1.8, 0.1]], 0.95, 0, 1, 8)
      if (blind) block(x, 3.0, 0.12, 1.6, 0.8, 0.3, 0.9)
    } else {
      reliefs.panel([1, 3, 9, 10][k % 4], x, 2.45, 0.03, 1.15, 2.1, 0.13, 0.78)
      for (const s of [-1, 1]) block(x + s * 0.72, 2.45, 0.05, 0.18, 2.2, 0.22, 0.95)
      reliefs.panel(k % 3 ? 8 : 11, x, 3.75, 0.04, 1.5, 0.6, 0.1, 0.75)
    }
  }
  for (const [x, wide, left] of breaks) heap(x, 0.9 - left * 0.1, wide * 0.85, 2.6, max(0.7, 2.7 - left * 0.4), round(wide * 11))
}

/** A square tower in shrinking storeys with a doorway on each side. */
function prasat({ m, r, block, solid, reliefs }: Yard, w: number, tiers: number, loss: number, door = true) {
  let y = 0
  const skin = (wide: number, y0: number, y1: number, away: number, bands: Record<number, number>) => {
    const rows = max(2, round((y1 - y0) / h)), rise = (y1 - y0) / rows
    solid(0, y0, y1 - 0.1, 0, wide - 0.9, wide - 0.9)
    for (let q = 0; q < 4; q++) m.at(0, 0, 0, q * turn, 1, () => {
      // The middle of each side stands forward, twice.
      for (const [half, out] of [[wide / 2, 0], [wide * 0.36, wide * 0.055], [wide * 0.24, wide * 0.1]]) for (let j = 0; j < rows; j++) {
        const band = bands[j] ?? bands[j - rows] ?? -1, z = wide / 2 + out + (band >= 0 ? 0.13 : 0), n = max(1, round((2 * half) / 1.05))
        for (let k = 0; k < n; k++) {
          if (r() < away * (j / rows) ** 2 * (1 + (k === 0 || k === n - 1 ? 1.2 : 0))) continue
          block(-half + ((k + 0.5) * 2 * half) / n, y0 + (j + 0.5) * rise, z - 0.35 - 0.06 * r(), (2 * half) / n + 0.01, rise + 0.008, 0.7, 0.88, band)
        }
      }
    })
  }
  skin(w, 0, 5.2, loss * 0.3, { 0: 3, 1: 0, [-1]: 3, [-2]: 0, [-3]: 3 })
  for (let q = 0; q < 4; q++) m.at(0, 0, 0, q * turn, 1, () => {
    const z = w / 2 + w * 0.1
    if (door) {
      for (const s of [-1, 1]) { block(s * 0.86, 1.95, z + 0.12, 0.4, 3.1, 0.5, 0.95); m.lathe(s * 1.2, 0.5, z + 0.18, [[0, 0.16], [0.5, 0.12], [1.4, 0.13], [1.5, 0.17], [2.4, 0.12], [2.9, 0.17]], 0.93, 0, 1, 10) }
      m.low = true; m.box(0, 1.9, z - 0.02, 1.35, 3.0, 0.1, 0.22); m.low = false
      block(0, 3.75, z + 0.16, 2.9, 0.62, 0.6, 0.98, 1)
      reliefs.panel(9, 0, 4.7, z + 0.1, 2.6, 1.25, 0.13, 0.8)
    }
    for (const s of [-1, 1]) reliefs.panel(s > 0 ? 1 : 3, s * w * 0.42, 2.5, w / 2 + 0.03, w * 0.13, 2.1, 0.12, 0.78)
  })
  y = 5.2
  let wide = w
  for (let t = 0; t < tiers; t++) {
    wide *= 0.86 - 0.025 * t
    const tall = max(1.1, 2.1 - 0.24 * t), gone = loss * (0.35 + 0.65 * (t / tiers))
    skin(wide, y, y + tall, gone, { 0: 3, [-1]: 3, [-2]: 0 })
    // Miniature gables and corner towers on every ledge.
    for (let q = 0; q < 4; q++) m.at(0, 0, 0, q * turn, 1, () => {
      for (const [x, s] of [[0, 1.25], [-wide * 0.3, 0.85], [wide * 0.3, 0.85], [wide * 0.54, 1]]) if (r() > gone * 1.3) m.lathe(x, y - 0.05, wide * (x > wide / 2 ? 0.54 : 0.6), [[0, 0.24 * s], [0.25, 0.3 * s], [0.5, 0.25 * s], [0.8, 0.15 * s], [1.05 * s, 0]], 0.9, 0, 0.7, 8)
    })
    y += tall
  }
  if (loss < 0.4) m.lathe(0, y - 0.1, 0, [[0, wide * 0.52], [0.3, wide * 0.56], [0.6, wide * 0.42], [0.8, wide * 0.34], [1.05, wide * 0.4], [1.35, wide * 0.22], [1.7, 0]], 0.92, 8, 1, 24)
}

/** Pillars and lintels without a roof, open towards the inside. */
function hall({ m, r, block, heap, solid }: Yard, w: number, d: number) {
  const row = (len: number, lost: [number, number][]) => {
    const n = round(len / 2.1), gone = (x: number) => lost.some(([p, q]) => abs(x - p) < q)
    for (let k = 0; k <= n; k++) {
      const x = -len / 2 + (k * len) / n, stump = gone(x)
      solid(x, 0, 0.5, -0.35, len / n, 1.3)
      block(x, 0.25, 0, len / n + 0.02, 0.5, 1.5, 0.85, 3)
      const tall = stump ? 0.4 + 1.8 * r() ** 2 : 3.2
      block(x, 0.5 + tall / 2, -0.3, 0.52, tall, 0.52, 0.93)
      if (!stump) { block(x, 0.65, -0.3, 0.66, 0.3, 0.66, 0.95, 0); block(x, 3.6, -0.3, 0.7, 0.26, 0.7, 0.95, 0) }
      const mid = x + len / n / 2
      if (k < n && !gone(mid) && !gone(x) && !gone(x + len / n)) {
        block(mid, 3.98, -0.3, len / n + 0.01, 0.5, 0.75, 0.95)
        block(mid, 4.42, -0.22, len / n + 0.01, 0.46, 0.95, 0.98, 1) // the dancers
        if (r() > 0.25) block(mid, 4.76, -0.2, len / n + 0.01, 0.24, 1.1, 0.95, 3)
        if (r() > 0.6) block(mid, 5.1, -0.35, 1.2, 0.44, 0.8, 0.9)
        if (k % 3 === 1) for (let j = 0; j < 6; j++) block(mid, 0.72 + j * h, -0.3, len / n - 0.5, h, 0.5, 0.84)
      }
    }
  }
  m.at(0, 0, d / 2, 0, 1, () => row(w, [[-w * 0.18, 2.6]]))
  m.at(0, 0, -d / 2, 2 * turn, 1, () => row(w, [[2, 4]]))
  m.at(w / 2, 0, 0, turn, 1, () => row(d, [[0, 6]]))
  m.at(-w / 2, 0, 0, -turn, 1, () => row(d, [[d * 0.24, 2.4]]))
  for (const z of [-d * 0.22, d * 0.22]) m.at(0, 0, z, 0, 1, () => row(w * 0.62, [[w * 0.16, 2.4]]))
  heap(-w * 0.18, d / 2 + 0.6, 3.4, 1.9, 1.3, 34)
  heap(-w / 2 - 0.5, d * 0.24 * -1, 1.8, 3, 1.2, 30)
  heap(1, 0, 5, 3.4, 1.7, 40)
}

/** Lichen and moss: green where it is damp and level, grey-white in blotches. */
function age(group: T.Group) {
  const wave = (x: number, y: number, z: number) => sin(x * 0.9 + 1.7 * sin(z * 0.41)) * sin(z * 0.77 + 1.3 * sin(y * 0.9 + x * 0.3)) + 0.5 * sin(x * 2.9 + y * 2.1) * sin(z * 3.1 - y * 1.7)
  for (const o of group.children as T.Mesh[]) {
    const { position: p, normal: n, color: c } = o.geometry.attributes
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), w = wave(x, y, z)
      const green = min(1, max(0, 0.22 + 0.42 * w + 0.35 * max(0, n.getY(i)) + 0.4 * max(0, 1 - y / 2.2) - 0.02 * y))
      const pale = max(0, wave(z * 1.7 + 9, y * 1.4, x * 1.7) - 0.45) * 0.5
      const lift = 1.32
      c.setXYZ(i, lift * c.getX(i) * (1 - 0.42 * green + pale), lift * c.getY(i) * (1 - 0.14 * green + pale), lift * c.getZ(i) * (1 - 0.6 * green + pale * 0.8))
    }
  }
}

/** `quick` skips the sky light, for a first look. */
export async function taProhm(maps: any, casters: T.Object3D[] = [], quick = false) {
  const all = new T.Group()
  const sky = (g: T.Group, x: number, z: number) => {
    if (!quick) return openSky(g, x, z)
    for (const o of g.children as T.Mesh[]) o.geometry.setAttribute('skyAccess', new T.Uint8BufferAttribute(new Uint8Array(o.geometry.attributes.position.count).fill(175), 1, true))
  }
  const { gallery: g, hall: q, shrine: k } = ruin
  const place = (x: number, z: number, a: number, seed: number, draw: (y: Yard) => void) => {
    const y = yard(maps, seed)
    y.m.at(x, 0, z, a, 1, () => draw(y))
    y.reliefs.add()
    const one = y.m.finish(true, true)
    one.updateMatrixWorld(true)
    sky(one, x, z)
    age(one)
    all.add(...one.children)
  }
  const gate = cityGate(maps, { x: ruin.west, z: 0, q: 1 }, { seed: 5, faces: [51, 49, 44], ruin: 0.3, lone: true })
  sky(gate, ruin.west, 0)
  age(gate)
  all.add(...gate.children)

  const wide = g.east - g.west, long = g.south - g.north, cx = (g.east + g.west) / 2, cz = (g.north + g.south) / 2
  const room = 3.4 // the corner towers stand in the corners
  // North side: a gate tower in the middle and roots over the western half.
  const half = wide / 2 - room - 3.6
  place(cx - 3.6 - half / 2, g.north, 2 * turn, 11, (y) => gallery(y, half, [[-9.5, 4.6, 1.6]]))
  place(cx + 3.6 + half / 2, g.north, 2 * turn, 12, (y) => gallery(y, half, [[2, 5.6, 0.9]]))
  place(cx, g.north + 2.6, 0, 13, (y) => prasat(y, 7.2, 3, 0.5))
  place(g.east, cz, turn, 14, (y) => gallery(y, long - 2 * room, [[-13, 5, 1.2], [21, 4.5, 2.2]]))
  place(g.west, cz - long / 4 - 1, -turn, 15, (y) => gallery(y, long / 2 - room - 2, [[9, 5, 1.4]]))
  place(g.west, cz + long / 4, -turn, 16, (y) => gallery(y, long / 2 - room, [[-6, 6, 0.8]]))
  ;[[g.west, g.north, 0.3], [g.east, g.north, 0.62], [g.east, g.south, 0.25], [g.west, g.south, 0.7]].forEach(([x, z, loss], i) =>
    place(x + (x < 0 ? 2.6 : -2.6), z + (z < 0 ? 2.6 : -2.6), 0, 20 + i, (y) => prasat(y, 6.6, loss > 0.5 ? 2 : 4, loss)))
  // Five towers in the middle, one at each corner and the tallest between them.
  ;[[0, 0, 8.6, 6, 0.12], [-12, -11, 6.4, 4, 0.2], [12, -11, 6.4, 4, 0.35], [12, 11, 6.4, 4, 0.2], [-12, 11, 6.4, 3, 0.5]].forEach(([x, z, w, tiers, loss], i) =>
    place(cx + x, cz + z, 0, 30 + i, (y) => prasat(y, w, tiers, loss, false)))
  place((q.west + q.east) / 2, (q.north + q.south) / 2, 0, 40, (y) => hall(y, q.east - q.west, q.south - q.north))
  place((k.west + k.east) / 2, (k.north + k.south) / 2, 0, 41, (y) => {
    prasat(y, 7, 4, 0.34)
    y.heap(4.4, -4.6, 2.2, 1.8, 0.9, 20)
    y.heap(-4.8, 4.9, 1.9, 1.9, 0.8, 16)
  })
  // Whatever only throws shade: roots and crowns.
  for (const o of casters) all.add(o)
  all.updateMatrixWorld(true)
  return all
}
/** Distance to the nearest building, for aiming the bake's cameras. */
export const near = (x: number, z: number) => {
  const away = (b: { west: number; east: number; north: number; south: number }) => hypot(max(b.west - x, 0, x - b.east), max(b.north - z, 0, z - b.south))
  return min(away(ruin.gallery), away(ruin.hall), away(ruin.shrine), hypot(x - ruin.west, z) - 7)
}
