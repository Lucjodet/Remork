// A gate of Angkor Thom, built from Bayon's blocks and portraits. The outline
// follows photographs of the South Gate: a tall pointed passage, one large
// face over each end, two lower towers that look sideways, and three-headed
// elephants in the corners with their trunks for pillars. Widened by a fifth
// so that two remorks fit through. Block sizes, joints and losses are invented.
import * as T from 'three'
import { visibility } from '@bayon/occlusion.mjs'
import { carvedPortrait, registerPanels, type Panel } from '@bayon/src/carvedPortrait'
import { studies, lotusTowers } from '@bayon/src/lotusStudies'
import { Mason, random, turn } from '@bayon/src/masonry'
import { sculpture } from '@bayon/src/sculpture'
import { melt, mesh, ball, egg, limb, type Field, type P } from './sculpt'

const { abs, max, min, sin, cos, PI } = Math
/** Half width of the passage at a height: upright walls, then corbels. */
export const opening = (y: number) => (y < 6 ? 2.74 : max(0, 2.74 * (1 - ((y - 6) / 5.3) ** 1.25)))

/** Three elephant heads side by side, trunks reaching the ground, facing +Z. */
function elephants(): { field: Field; low: P; high: P } {
  const one = (x: number, y: number, z: number, s: number) => {
    let d = egg(x, y, z, [0, 5.0, 0], [0.62, 0.78, 0.72])
    d = melt(d, ball(abs(x), y, z, [0.26, 5.52, 0.1], 0.36), 0.3) // twin domes of the skull
    const sway = 0.12 * sin(y * 1.3 + s)
    d = melt(d, limb(x, y, z, [0, 4.75, 0.5], [0, 3.9, 0.86], 0.36, 0.33), 0.3)
    d = melt(d, limb(x + sway * 0.4, y, z, [0, 3.9, 0.86], [0, 0.75, 0.86], 0.34, 0.22) - 0.012 * sin(y * 15), 0.16)
    d = melt(d, limb(x, y, z, [0, 0.75, 0.86], [0.18, 0.35, 1.2], 0.22, 0.17), 0.14)
    for (const k of [0, 1, 2, 3, 4]) d = min(d, egg(x, y, z, [0.34 * cos(k * 1.26), 0.3, 0.98 + 0.34 * sin(k * 1.26)], [0.2, 0.36, 0.2])) // lotus buds
    d = melt(d, limb(abs(x), y, z, [0.34, 4.42, 0.45], [0.46, 4.02, 1.08], 0.1, 0.05), 0.07) // tusks
    d = melt(d, egg(abs(x), y, z, [0.86, 4.85, -0.05], [0.42, 0.74, 0.12]), 0.1) // ears
    return melt(d, egg(abs(x), y, z, [0.36, 5.02, 0.52], [0.09, 0.06, 0.09]), 0.05)
  }
  return {
    low: [-2.1, -0.1, -1.2], high: [2.1, 6.2, 1.9],
    field: (x, y, z) => {
      let d = one(x, y, z, 0)
      for (const a of [-1, 1]) {
        const c = cos(a * 0.95), s = sin(a * 0.95), X = x - a * 0.72, Z = z + 0.42
        d = melt(d, one(X * c - Z * s, y + 0.18, X * s + Z * c, a), 0.12)
      }
      return melt(d, egg(x, y, z, [0, 4.6, -0.8], [1.25, 1.2, 0.8]), 0.3)
    },
  }
}

/** `lone`: one tower with four faces and no elephants, as at Ta Prohm. */
interface Look { seed: number; faces: [centre: number, left: number, right: number]; ruin: number; lone?: boolean }
export function cityGate(maps: any, at: { x: number; z: number; q: number }, look: Look) {
  const m = new Mason(false, { ...maps, portraitId: look.faces[0], stoneOffset: [0.41 * look.seed, 0.77 * look.seed], turnIndex: 1, galleryTurn: maps.galleryAxial, galleryPatina: maps.galleryGatePatina })
  const r = random(911 * look.seed)
  m.random = random(77 * look.seed)
  m.dressed = true
  const field = sculpture(m, 'Axial')
  const block = (x: number, y: number, z: number, w: number, h: number, d: number, tone = 0.9, band = -1, bevel = 0.028) => m.box(x, y, z, w, h, d, tone, band, bevel, 3)
  /** One course of stones along X with its outer face at z, open where the passage is. */
  function run(x0: number, x1: number, y: number, h: number, z: number, deep: number, open: boolean, band = -1, tone = 0.9, loss = 0) {
    const gap = open ? opening(y - h * 0.4) : 0
    for (const [a, b] of gap > 0.05 ? [[x0, -gap], [gap, x1]] : [[x0, x1]]) {
      if (b - a < 0.12) continue
      const n = max(1, Math.round((b - a) / (1.15 + 0.9 * r())))
      let x = a
      for (let k = 0; k < n; k++) {
        const e = k === n - 1 ? b : a + ((b - a) * (k + 1 + (r() - 0.5) * 0.44)) / n
        if (r() > loss) block((x + e) / 2, y, z - deep / 2 - 0.09 * r() ** 2, e - x + 0.012, h + 0.008, deep, tone, band)
        x = e
      }
    }
  }
  const h = 0.46
  /** The four outer sides of a storey, course by course. */
  function storey(w: number, d: number, y0: number, y1: number, open: boolean, bands: Record<number, number> = {}, loss = 0, x = 0, z = 0) {
    const rows = Math.round((y1 - y0) / h), rise = (y1 - y0) / rows
    m.at(x, 0, z, 0, 1, () => {
      for (let j = 0; j < rows; j++) {
        const y = y0 + (j + 0.5) * rise, band = bands[j] ?? bands[j - rows] ?? -1, out = band >= 0 ? 0.1 : 0
        const gone = j > rows - 3 ? loss : 0
        for (const s of [0, 2]) m.at(0, 0, 0, s * turn, 1, () => run(-w / 2 - out, w / 2 + out, y, rise, d / 2 + out, 0.85, open, band, 0.92, gone))
        for (const s of [1, 3]) m.at(0, 0, 0, s * turn, 1, () => run(-d / 2 - out, d / 2 + out, y, rise, w / 2 + out, 0.85, false, band, 0.92, gone))
      }
    })
  }
  const solid = (x: number, y0: number, y1: number, z: number, w: number, d: number) => { m.low = true; m.box(x, (y0 + y1) / 2, z, w, y1 - y0, d, 0.72); m.low = false }
  const D = 11.5 // length of the passage

  m.at(at.x, 0, at.z, at.q * turn, 1, () => {
    // Passage: long upright stones, then corbels closing to a point.
    for (let j = 0; j < 25; j++) {
      const y = (j + 0.5) * h, gap = opening(y - h * 0.4)
      if (gap < 0.05) break
      for (const s of [-1, 1]) m.at(0, 0, 0, s * turn, 1, () => {
        // Looking from the wall towards the passage: x runs along it.
        const n = 7, deep = 1.1 + max(0, y - 6) * 0.25
        for (let k = 0; k < n; k++) block(-D / 2 + ((k + 0.5) * D) / n + (j % 2 ? 0.3 : -0.3) * (k % (n - 1) ? 1 : 0), y, gap + deep / 2 + 0.05 * r(), D / n + (look.lone && k % (n - 1) === 0 ? 0.68 : 0.03), h + 0.01, deep, 0.82 - 0.012 * j)
      })
    }
    // Solid stone behind the skins, so no light leaks through the joints.
    for (const s of [-1, 1]) {
      solid(s * 4.75, 0, 6.2, 0, 2.7, D - 1.2)
      for (let k = 0; k < 6; k++) { const y = 6.2 + k * 0.95, a = opening(y) + 0.9; solid((s * (a + 6.0)) / 2, y, y + 0.96, 0, 6.0 - a, D - 1.2) }
      solid(s * 8.6, 0, 7.5, 0, 4.7, 5.5)
      solid(s * 12.2, 0, 5.4, 0, 4.4, 3.9)
    }
    // Central body with a pointed gable over each end of the passage.
    storey(13.2, D, 0, 11.7, true, { 0: 3, 1: 3, 2: 0, 4: 3, 13: 3, 14: 0, 15: 3, [-1]: 3, [-2]: 0, [-3]: 1, [-4]: 3 })
    solid(0, 11.3, 12.4, 0, 12, D - 0.8)
    storey(12.4, D - 1.2, 11.7, 12.6, false, { 0: 0, 1: 3 }, 0.1)
    for (const s of [0, 2]) m.at(0, 0, 0, s * turn, 1, () => {
      for (const k of [-1, 1]) {
        // Door posts with rounded colonnettes, and a stepped frame up to the point.
        for (let j = 0; j < 12; j++) block(k * 3.32, 0.25 + j * 0.5, D / 2 + 0.24, 0.86, 0.505, 0.62, 0.94, j === 0 || j === 11 ? 3 : -1)
        m.lathe(k * 3.98, 0.4, D / 2 + 0.3, [[0, 0.22], [0.3, 0.25], [0.5, 0.17], [1.5, 0.18], [1.6, 0.23], [1.8, 0.17], [3.2, 0.17], [3.4, 0.24], [3.6, 0.17], [5.0, 0.17], [5.2, 0.24], [5.6, 0.25]], 0.93, 0, 1, 12)
        for (let j = 0; j < 12; j++) {
          const y = 6.2 + j * 0.44, a = opening(y - 0.2)
          block(k * (a + 0.5), y, D / 2 + 0.2 + 0.05 * r(), 0.92, 0.45, 0.62, 0.95, -1, 0.07)
          if (j % 2 === 0) block(k * (a + 1.12), y + 0.1, D / 2 + 0.12, 0.42, 0.5, 0.5, 1, -1, 0.14)
        }
        // Rows of worshippers beside the arch, and guardians in the piers.
        for (let i = 0; i < 2; i++) field.panel((i + (k > 0 ? 0 : 2)) % 4, k * 5.55, 8.0 + i * 1.55, D / 2 + 0.03, 1.75, 1.45, 0.12, 0.72)
        field.panel(k > 0 ? 9 : 10, k * 5.0, 10.75, D / 2 + 0.12, 2.6, 0.8, 0.09, 0.72)
        field.panel(k > 0 ? 1 : 3, k * 5.35, 3.85, D / 2 + 0.03, 1.5, 3.1, 0.13, 0.75)
        for (const e of [-1, 1]) for (let j = 0; j < 6; j++) block(k * 5.35 + e * 0.92, 2.45 + j * 0.56, D / 2 + 0.06, 0.2, 0.56, 0.3, 0.95)
        block(k * 5.35, 5.75, D / 2 + 0.1, 2.3, 0.26, 0.42, 1, 3)
      }
    })
    // Wings, then the low ends that meet the city wall.
    for (const s of [-1, 1]) {
      storey(5.4, 6.2, 0, 7.6, false, { 0: 3, 1: 3, 2: 0, 12: 3, [-1]: 3, [-2]: 0 }, 0.08 + look.ruin, s * 8.4)
      storey(4.4, 4.6, 7.6, 8.7, false, { [-1]: 3 }, 0.3 + look.ruin, s * 8.1)
      solid(s * 8.1, 7.3, 8.6, 0, 3.8, 4.0)
      storey(4.6, 4.6, 0, 5.5, false, { 0: 3, [-1]: 3 }, 0.15 + look.ruin, s * 12.4)
      for (const f of [0, 2]) m.at(0, 0, 0, f * turn, 1, () => {
        field.panel(s > 0 ? 1 : 3, s * 10.1, 3.2, 3.13, 1.3, 2.7, 0.12, 0.75)
        field.panel(s > 0 ? 8 : 11, s * 9.6, 6.2, 3.13, 2.4, 0.9, 0.1, 0.72)
        // A false window with turned bars.
        for (let k = -2; k <= 2; k++) m.lathe(s * 12.4 + k * 0.3, 1.5, 2.34, [[0, 0.11], [0.3, 0.13], [0.5, 0.08], [1.0, 0.12], [1.5, 0.08], [1.7, 0.13], [2.0, 0.11]], 0.95, 0, 1, 8)
      })
    }

    /** A tower: a storey of faces under rings that shrink to a lotus. */
    const panels: Panel[] = []
    function tower(x: number, y0: number, scale: number, id: number, sides: number[], tiers: number, top: number, loss: number) {
      const t = lotusTowers.find((v) => v.id === id)!
      m.at(x, y0 - t.base * scale, 0, 0, scale, () => {
        const w = 2 * t.seat, up = t.base + t.height
        m.box(0, t.base - 0.5, 0, w + 0.5, 0.5, w + 0.5, 0.9, 3)
        m.box(0, t.base - 0.12, 0, w + 0.3, 0.3, w + 0.3, 0.95, 0)
        for (let i = 0; i < 9; i++) m.box(0, t.base + ((i + 0.5) * t.height) / 9, 0, w - 0.02, t.height / 9 + 0.006, w - 0.02, 0.8)
        for (let q = 0; q < 4; q++) m.at(0, 0, 0, q * turn, 1, () => {
          if (sides.includes(q)) panels.push(carvedPortrait(m, t, q, studies[id][q], t.browDrop))
          else for (let i = 0; i < 8; i++) for (const k of [-1, 0, 1]) block(k * 1.05 + (i % 2) * 0.12, t.base + ((i + 0.5) * t.height) / 8, t.seat + 0.02, 1.02 - 0.2 * r(), t.height / 8, 0.3 + 0.2 * r(), 0.9)
          // Ribbed corners carry the side of the headdress down.
          for (let i = 0; i < 9; i++) block(t.seat, t.base + ((i + 0.5) * t.height) / 9, t.seat, 0.62 + 0.14 * sin(i * 2.2), t.height / 9 + 0.01, 0.62 + 0.14 * sin(i * 2.2), 0.9)
        })
        let y = up
        for (let j = 0; j < tiers; j++) {
          const k = j / top, wide = t.seat * 1.16 * (1 - k ** 1.5 * 0.86), rise = 0.74 - 0.05 * j
          m.lathe(0, y, 0, [[0, wide * 0.9], [rise, wide * 0.84]], 0.75, 0, 1, 16)
          // Each ring is a course of upright leaves over a moulding.
          const n = max(9, Math.round(wide * 8.5))
          for (let a = 0; a < n; a++) {
            if (r() < loss * (0.4 + k)) continue
            const b = ((a + 0.5 * (j % 2)) / n) * 2 * PI, s = 0.86 + 0.24 * r()
            m.at(sin(b) * wide * 0.93, y, cos(b) * wide * 0.93, b, 1, () => {
              block(0, 0.12, 0, ((2 * PI * wide) / n) * 1.02, 0.25, 0.34, 0.95)
              m.lathe(0, 0.2, 0.04, [[0, 0.15], [0.12, 0.22], [0.3, 0.2], [0.46 * s, 0.1], [0.58 * s, 0]].map(([p, q]) => [p, q * min(1.25, (15 * wide) / n)]), 0.95, 0, 0.75, 8)
            })
          }
          y += rise
        }
        if (tiers >= top) m.lathe(0, y - 0.05, 0, [[0, 0.62], [0.2, 0.7], [0.4, 0.5], [0.55, 0.42], [0.75, 0.5], [0.95, 0.36], [1.2, 0.16], [1.5, 0]], 0.95, 8, 1, 24)
        else m.lathe(0, y, 0, [[0, t.seat * 0.8], [0.1, t.seat * 0.74], [0.12, 0]], 0.8)
      })
    }
    tower(0, 13.0, 1.36, look.faces[0], look.lone ? [0, 1, 2, 3] : [0, 2], look.lone ? 5 : 6, 6, 0.1 + look.ruin * 0.4)
    registerPanelsLater = panels
    if (look.lone) return
    solid(-5.0, 12, 13, 0, 4.2, 4.6); solid(5.0, 12, 13, 0, 4.2, 4.6)
    tower(-4.75, 12.9, 0.94, look.faces[1], [3], look.ruin > 0.2 ? 2 : 3, 7, 0.16 + look.ruin)
    tower(4.75, 12.9, 0.94, look.faces[2], [1], 3, 7, 0.16 + look.ruin)

    // Elephants, given to the mason as one more run of vertices.
    const e = elephants(), s = mesh(e.field, e.low, e.high, 0.075)
    for (const [x, z, a] of [[1, 1, PI / 4], [-1, 1, -PI / 4], [1, -1, (3 * PI) / 4], [-1, -1, (-3 * PI) / 4]]) m.at(x * 7.75, 0, z * 4.35, a, 1.12, () => {
      const first = m.stone.p.length / 3
      for (let i = 0; i < s.position.length; i += 3) {
        const [X, Y, Z] = s.position.subarray(i, i + 3)
        m.v(m.stone, X, Y, Z, 0.8 * X + 0.5 * Z, 0.8 * Y, 0.95 * (0.9 + 0.16 * sin(X * 3 + Y * 5)) * (abs((Y / 0.9) % 1) < 0.025 ? 0.62 : 1))
      }
      for (const i of s.index) m.stone.i.push(first + i)
    })
  })
  // The portraits are paler in Bayon than on the gates. Bring them to the
  // grey of the stones around them.
  const c = m.heads.c
  for (let i = 0; i < c.length; i += 3) { c[i] *= 0.62; c[i + 1] *= 0.7; c[i + 2] *= 0.76 }
  field.add()
  const group = m.finish(true, true)
  // Heads are the last batch; keep that one last for Bayon's own bookkeeping.
  const heads = group.children.at(-1)!
  registerPanels(group, look.faces[0], registerPanelsLater)
  heads.name = 'Portraits'
  return group
}
let registerPanelsLater: Panel[] = []

/** Sky light at every vertex, as Bayon's own build computes it. */
export function openSky(group: T.Group, x: number, z: number) {
  const moved = group.children.map((c) => {
    const g = (c as T.Mesh).geometry, copy = new T.BufferGeometry()
    copy.setAttribute('position', g.attributes.position.clone().applyMatrix4(new T.Matrix4().makeTranslation(-x, 0, -z)))
    copy.setAttribute('normal', g.attributes.normal)
    copy.setIndex(g.index)
    return { geometry: copy }
  })
  const sky = visibility({ children: moved }, 36, 12, 34) as unknown as Uint8Array
  let at = 0
  for (const c of group.children as T.Mesh[]) {
    const n = c.geometry.attributes.position.count
    c.geometry.setAttribute('skyAccess', new T.Uint8BufferAttribute(sky.slice(at, (at += n)), 1, true))
  }
}
