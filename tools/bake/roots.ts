// The giant trees of Ta Prohm. Roots are drawn as paths that cling to whatever
// they grow over, painted into a grid as distances, melted together and meshed.
//   rider    a silk-cotton tree sitting on a gallery, its roots down the wall
//   arch     a strangler fig that swallowed a doorway: the road runs between its legs
//   buttress a free-standing tree with plank roots
//   fallen   a trunk lying across a broken wall
import * as T from 'three'
import { MeshoptSimplifier as M } from 'meshoptimizer/simplifier'
import { melt, mesh, type P } from './sculpt'

const { abs, ceil, floor, hypot, max, min, PI, sin, cos } = Math
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const dice = (seed: number) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 0) / 4294967296 }

/** Distances on a grid, so that hundreds of strands cost only their own boxes. */
class Clay {
  n: P
  v: Float32Array
  constructor(public low: P, public high: P, public step: number) {
    this.n = [0, 1, 2].map((k) => ceil((high[k] - low[k]) / step) + 1) as P
    this.v = new Float32Array(this.n[0] * this.n[1] * this.n[2]).fill(2)
  }
  /** One tapering strand, `flat` times as deep as it is wide where it lies on the ground. */
  strand(a: P, b: P, r: number, s: number, soft: number) {
    const { low, step, n, v } = this, pad = max(r, s) + soft + step * 2
    const from = [0, 1, 2].map((k) => max(0, floor((min(a[k], b[k]) - pad - low[k]) / step))), to = [0, 1, 2].map((k) => min(n[k] - 1, ceil((max(a[k], b[k]) + pad - low[k]) / step)))
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = dx * dx + dy * dy + dz * dz || 1e-9
    for (let k = from[2]; k <= to[2]; k++) for (let j = from[1]; j <= to[1]; j++) for (let i = from[0]; i <= to[0]; i++) {
      const x = low[0] + i * step - a[0], y = low[1] + j * step - a[1], z = low[2] + k * step - a[2]
      const t = max(0, min(1, (x * dx + y * dy + z * dz) / len)), d = hypot(x - t * dx, y - t * dy, z - t * dz) - mix(r, s, t), q = i + n[0] * (j + n[1] * k)
      v[q] = melt(v[q], d, soft)
    }
  }
  path(points: P[], r: number, s: number, soft: number) {
    for (let i = 1; i < points.length; i++) this.strand(points[i - 1], points[i], mix(r, s, (i - 1) / (points.length - 1)), mix(r, s, i / (points.length - 1)), soft)
  }
  at = (x: number, y: number, z: number) => {
    const { low, step, n, v } = this
    const [i, j, k] = [x, y, z].map((c, a) => max(0, min(n[a] - 1.001, (c - low[a]) / step))), I = floor(i), J = floor(j), K = floor(k)
    const g = (a: number, b: number, c: number) => v[I + a + n[0] * (J + b + n[1] * (K + c))]
    const X = i - I, Y = j - J, Z = k - K
    return mix(mix(mix(g(0, 0, 0), g(1, 0, 0), X), mix(g(0, 1, 0), g(1, 1, 0), X), Y), mix(mix(g(0, 0, 1), g(1, 0, 1), X), mix(g(0, 1, 1), g(1, 1, 1), X), Y), Z)
  }
}
/** A trunk of strands that wind round each other and thin out at the top, where
 *  the smooth tube of `boughs` takes over. */
function trunk(c: Clay, rnd: () => number, x: number, z: number, low: number, top: number, r: number, twist: number) {
  c.path([[x, low, z], [x, top - 1.6, z], [x, top, z]], r * 0.8, r * 0.62, 0.1)
  for (let k = 0; k < 13; k++) {
    const a = k * 0.483 + 0.2 * rnd(), w = r * (0.16 + 0.14 * rnd()), wave = rnd() * 6, points: P[] = []
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, b = a + twist * t + 0.14 * sin(wave + t * 7), out = r * (0.84 - 0.42 * max(0, t - 0.7) / 0.3)
      points.push([x + cos(b) * out, mix(low, top, t), z + sin(b) * out])
    }
    c.path(points, w * 1.25, w * 0.8, 0.1)
  }
}
/** Trunk and boughs above the grid. */
function boughs(rnd: () => number, foot: P, r: number, top: number, spread: number) {
  const out: { path: P[]; r: number; s: number; sides: number }[] = []
  const lean = [(rnd() - 0.5) * 1.6, (rnd() - 0.5) * 1.6], fork = foot[1] + (top - foot[1]) * 0.5
  const stem = [0, 0.25, 0.5, 0.75, 1].map((t): P => [foot[0] + lean[0] * t * t, mix(foot[1], fork, t), foot[2] + lean[1] * t * t])
  out.push({ path: stem, r, s: r * 0.74, sides: 12 })
  for (let k = 0; k < 6; k++) {
    const a = k * 2.4 + rnd(), out1 = spread * (0.55 + 0.45 * rnd()), base = stem[k < 3 ? 4 : 3], rise = top - base[1]
    out.push({ path: [0, 0.3, 0.6, 1].map((t): P => [base[0] + cos(a) * out1 * t ** 0.8, base[1] + rise * (0.75 + 0.2 * rnd()) * t ** 1.25 - 0.2, base[2] + sin(a) * out1 * t ** 0.8]), r: r * 0.5, s: 0.08, sides: 7 })
  }
  return out
}
function tubes(list: ReturnType<typeof boughs>) {
  const position: number[] = [], normal: number[] = [], index: number[] = []
  for (const b of list) {
    const c = new T.CatmullRomCurve3(b.path.map((p) => new T.Vector3(...p))), rows = b.sides > 8 ? 10 : 7, g = c.computeFrenetFrames(rows, false), first = position.length / 3
    for (let j = 0; j <= rows; j++) {
      const p = c.getPointAt(j / rows), r = mix(b.r, b.s, j / rows)
      for (let i = 0; i <= b.sides; i++) {
        const a = (i / b.sides) * 2 * PI, n = g.normals[j].clone().multiplyScalar(cos(a)).addScaledVector(g.binormals[j], sin(a)), w = r * (1 + 0.07 * sin(a * 3 + j))
        position.push(p.x + n.x * w, p.y + n.y * w, p.z + n.z * w)
        normal.push(n.x, n.y, n.z)
        if (i && j) { const v = first + j * (b.sides + 1) + i; index.push(v - b.sides - 2, v - b.sides - 1, v - 1, v - 1, v - b.sides - 1, v) }
      }
    }
  }
  return { position, normal, index }
}

/** Down the vault and wall of the gallery and out over the ground: metres travelled
 *  from the ridge to a height and depth. Matches `gallery` in taprohm.ts. */
const skin: [d: number, y: number, z: number][] = [[0, 6.9, -2.25], [1.6, 6.3, -1], [3.1, 4.9, 0.25], [3.5, 4.5, 0.45], [4.2, 3.9, 0.12], [7, 1.2, 0.1], [7.5, 0.8, 0.5], [8.2, 0.12, 0.85], [14, 0.02, 6.6]]
function onSkin(d: number): [number, number] {
  const k = max(1, skin.findIndex((s) => s[0] >= d)), a = skin[k - 1], b = skin[k], t = min(1, max(0, (d - a[0]) / (b[0] - a[0])))
  return [mix(a[1], b[1], t), mix(a[2], b[2], t)]
}
function rider() {
  const rnd = dice(31), c = new Clay([-6.4, -0.25, -4.2], [6.4, 11, 6], 0.075), foot = 6.6
  trunk(c, rnd, 0, -1.7, foot - 0.5, 10.9, 0.98, 0.5)
  const root = (x0: number, x1: number, r: number, far: number, from: number, depth: number) => {
    const wave = rnd() * 6, points: P[] = [], n = ceil((far - from) / 0.45)
    for (let i = 0; i <= n; i++) {
      const t = i / n, d = mix(from, far, t), [y, z] = onSkin(d), thick = mix(r, r * 0.42, t)
      // Out from the trunk quickly, then mostly down, wandering between the blocks.
      const x = mix(x0, x1, 1 - (1 - t) ** 1.9) + 0.2 * sin(wave + d * 1.3) * min(1, t * 4) + 0.09 * sin(wave * 3 + d * 3.4)
      const start = max(0, 1 - i / 3)
      points.push([x, y + thick * 0.35 + (from ? 0 : start * 1.5), z + thick * 0.45 * (d > 3 && d < 8 ? 1 : 0.2) - (from ? 0 : start * 0.1)])
      if (depth < 2 && i > 2 && i < n - 3 && rnd() < 0.15) root(x, x + (rnd() - 0.5) * 3.4, thick * 0.62, min(13, far + rnd()), d, depth + 1)
    }
    c.path(points, r, r * 0.42, 0.15)
  }
  const reach = [-5.2, -3.6, -2.5, -1.5, -0.7, 0.25, 1.1, 2.1, 3.3, 5]
  reach.forEach((x, i) => root(x * 0.12, x + 0.3 * rnd(), i % 3 === 1 ? 0.4 : 0.27 + 0.1 * rnd(), 10.2 + 2.6 * rnd(), 0, 0))
  // A few creep along the roof and hang down behind.
  for (const s of [-1, 1]) c.path([[s * 0.5, 7, -1.9], [s * 2, 6.75, -2.3], [s * 4, 6.6, -2.2], [s * 5.8, 6.4, -1.9]], 0.24, 0.1, 0.14)
  for (const s of [-1, 0, 1]) c.path([[s * 0.4, 7.2, -2], [s * 1.2, 6.6, -3.1], [s * 1.6, 5, -4], [s * 1.7, 3.9, -4.3]], 0.3, 0.2, 0.14)
  return { clay: c, up: boughs(rnd, [0, 8.6, -1.7], 0.86, 32, 8.5) }
}
function arch() {
  const rnd = dice(77), c = new Clay([-8.4, -0.25, -3.6], [8.4, 11.6, 3.6], 0.08)
  trunk(c, rnd, 0, 0, 7.1, 11.5, 0.95, 0.8)
  for (const s of [-1, 1]) for (let k = 0; k < 19; k++) {
    const u = k / 18, out = 4.7 + 3.4 * rnd() ** 1.6, z = (u - 0.5) * 4.2 + 0.3 * (rnd() - 0.5), r = 0.1 + 0.17 * rnd() ** 1.5, wave = rnd() * 6, lift = 0.7 * rnd()
    const at = (x: number, y: number, k: number): P => [s * x, y, z * k]
    const line = new T.CatmullRomCurve3([at(out + 0.4, -0.12, 1.5), at(mix(4.75, out, 0.45), 0.5, 1.15), at(4.5 + 0.7 * rnd(), 2.3, 0.85), at(4.25 + 0.65 * rnd(), 4.1 + lift, 0.6), at(3.0 + 0.7 * rnd(), 5.7 + lift, 0.42), at(1.35 + 0.4 * rnd(), 7 + 0.6 * lift, 0.3), at(0.72, 8.6 + lift, 0.2)].map((p) => new T.Vector3(...p)))
    c.path(line.getPoints(34).map((p, i): P => [p.x + s * 0.13 * abs(sin(wave + i * 0.45)), p.y, p.z + 0.16 * sin(wave * 2 + i * 0.4)]), r * 0.8, r * 1.35, 0.06)
  }
  // Cross roots that have grown into one another, and loose ones hanging in the arch.
  for (let k = 0; k < 16; k++) { const s = k % 2 ? 1 : -1, y = 0.8 + 3.6 * rnd(); c.path([[s * 4.5, y, -0.9 + rnd()], [s * 4.75, y + 0.4 * rnd(), 0], [s * 4.5, y + 0.8 * rnd(), 0.9 - rnd()]], 0.1, 0.13, 0.1) }
  for (let k = 0; k < 7; k++) { const x = (rnd() - 0.5) * 4.6, low = 4.75 + 0.7 * rnd(), z = (rnd() - 0.5) * 1.3; c.path([[x * 0.6, 7.3, z * 0.5], [x, 6.1, z], [x + 0.08, low, z]], 0.1, 0.045, 0.06) }
  return { clay: c, up: boughs(rnd, [0, 9.2, 0], 0.8, 27, 7.5) }
}
function buttress() {
  const rnd = dice(5), c = new Clay([-4.6, -0.25, -4.6], [4.6, 8, 4.6], 0.08)
  trunk(c, rnd, 0, 0, -0.2, 7.8, 0.84, 0.25)
  for (let k = 0; k < 7; k++) {
    const a = k * 0.898 + 0.4 * rnd(), far = 2.6 + 1.5 * rnd(), high = 2.6 + 2.6 * rnd(), curl = (rnd() - 0.5) * 0.7
    // A plank is a fan of thin strands from the trunk to the root below it.
    for (let i = 0; i <= 9; i++) {
      const t = i / 9, d = far * (0.14 + 0.86 * t), y = high * (1 - t) ** 1.5, b = a + curl * t * t
      c.strand([cos(a) * 0.35, y + 0.5, sin(a) * 0.35], [cos(b) * d, max(0, y * 0.35 - 0.05), sin(b) * d], 0.13, 0.12, 0.1)
      if (i) { const u = (i - 1) / 9, e = far * (0.14 + 0.86 * u), q = a + curl * u * u; c.strand([cos(q) * e, 0, sin(q) * e], [cos(b) * d, 0, sin(b) * d], 0.21, 0.19, 0.12) }
    }
  }
  return { clay: c, up: boughs(rnd, [0, 5.6, 0], 0.72, 30, 8) }
}
function fallen() {
  // Along +X from the root plate at the origin, resting on a wall 5 m further on.
  const rnd = dice(12), c = new Clay([-2.4, -0.3, -2.7], [13.4, 6.6, 2.7], 0.08)
  const slope = (x: number) => 1.5 + x * 0.33
  for (let k = 0; k < 7; k++) c.strand([0, slope(0) + 0.24 * cos(k * 0.9), 0.24 * sin(k * 0.9)], [13.2, slope(13.2) + 0.12 * cos(k * 0.9), 0.12 * sin(k * 0.9)], 0.62, 0.42, 0.18)
  for (let k = 0; k < 15; k++) {
    const a = k * 0.42 + 0.2 * rnd(), far = 1.4 + 1.1 * rnd(), y = slope(0)
    c.path([[0.5, y + 0.4 * cos(a), 0.4 * sin(a)], [-0.3, y + 0.55 * far * cos(a), 0.6 * far * sin(a)], [-0.7 - 0.8 * rnd(), max(-0.1, y + far * cos(a)), far * sin(a)]], 0.26, 0.06, 0.14)
  }
  return { clay: c, up: [] }
}

const makers = { rider, arch, buttress, fallen }
const goals = { rider: [17000, 3000], arch: [18000, 3200], buttress: [6000, 1100], fallen: [3600, 800] }
export async function sculptRoots() {
  await M.ready
  const out: { name: string; position: number[]; normal: number[]; color: number[]; index: number[]; uv: number[] }[] = []
  for (const [name, make] of Object.entries(makers)) {
    const { clay: c, up } = make(), fine = mesh(c.at, c.low, c.high, c.step), wood = tubes(up)
    goals[name as keyof typeof goals].forEach((goal, level) => {
      const index = M.simplify(fine.index, fine.position, 3, goal * 3, 0.3)[0]
      const to = new Map<number, number>(), position: number[] = []
      const ix = [...index].map((i) => to.get(i) ?? (position.push(...fine.position.subarray(i * 3, i * 3 + 3)), to.set(i, to.size), to.size - 1))
      const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(position, 3)).setIndex(ix)
      g.computeVertexNormals()
      const normal = [...g.attributes.normal.array], color: number[] = []
      for (let i = 0; i < position.length; i += 3) {
        // Dark in the creases between strands.
        let shut = 0
        for (const d of [0.12, 0.25, 0.45, 0.8]) shut += max(0, d - c.at(position[i] + normal[i] * d, position[i + 1] + (normal[i + 1] + 0.2) * d, position[i + 2] + normal[i + 2] * d)) / d / 4
        const light = max(0.16, min(1, 1.08 - shut * 1.25))
        color.push(light, light, light)
      }
      const base = position.length / 3
      out.push({ name: `${name}-${level}`, position: position.concat(wood.position), normal: normal.concat(wood.normal), color: color.concat(wood.position.map(() => 0.92)), index: ix.concat(wood.index.map((i) => i + base)), uv: [] })
      const o = out.at(-1)!
      o.uv = o.position.flatMap((_, i) => (i % 3 ? [] : [0, 0]))
    })
  }
  return out
}
export async function roots() {
  const out = await sculptRoots()
  await fetch('/save/roots.json', { method: 'POST', body: JSON.stringify(out) })
  return out.map((o) => `${o.name} ${o.index.length / 3}`).join(', ')
}
/** The giants where they stand, to shade the stones while these are photographed.
 *  Transparent meshes throw shadows but the bake leaves them out. */
export async function casters(show = false) {
  const { ruin } = await import('../../src/courses')
  const parts = new Map((await sculptRoots()).map((o) => [o.name, new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(o.position, 3)).setAttribute('color', new T.Float32BufferAttribute(o.color, 3)).setAttribute('normal', new T.Float32BufferAttribute(o.normal, 3)).setIndex(o.index)]))
  const wood = new T.MeshStandardMaterial({ color: 0x9a8d78, roughness: 1, vertexColors: true, transparent: !show })
  const rnd = dice(9), out: T.Object3D[] = []
  const leaf = new T.InstancedMesh(new T.PlaneGeometry(1.1, 0.8), new T.MeshStandardMaterial({ color: 0x3a4a1c, side: T.DoubleSide, transparent: true }), ruin.giants.length * 420)
  let n = 0
  for (const [model, x, z, turn, size] of ruin.giants) {
    const o = new T.Mesh(parts.get(model + '-0')!, wood)
    o.position.set(x, 0, z)
    o.rotation.y = turn
    o.scale.setScalar(size)
    o.castShadow = o.receiveShadow = true
    out.push(o)
    // Sprays of leaves break the sun into patches.
    if (model !== 'fallen') for (let k = 0; k < 420; k++) {
      const a = rnd() * 2 * PI, d = 9 * rnd() ** 0.6
      leaf.setMatrixAt(n++, new T.Matrix4().makeRotationFromEuler(new T.Euler(rnd() * 6, rnd() * 6, 0)).setPosition(x + cos(a) * d, 17 + 14 * rnd(), z + sin(a) * d))
    }
  }
  leaf.count = n
  leaf.castShadow = true
  leaf.frustumCulled = false
  if (!show) out.push(leaf)
  return out
}
