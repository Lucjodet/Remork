// Two light versions and eight photographs of a handful of Bayon's trees.
import * as T from 'three'
import { MeshoptSimplifier as M } from 'meshoptimizer/simplifier'
import { forest } from '@bayon/src/forest'
import { specimens } from '@bayon/src/woodland'
import { sunlight } from '../../src/sun'
import { bayonMaps } from './models'

export const chosen = [0, 4, 2, 6, 9]
export const views = 8
const cell = 256

/** Keep every nth leaf spray and enlarge it to cover for the ones removed. */
function crown(source: T.InstancedMesh, keep: number, grow: number, bend: number, wood: { position: number[] }, slack = 1) {
  const shape = new T.PlaneGeometry(1, 1, bend, 1)
  const pos = shape.attributes.position
  const position: number[] = [], normal: number[] = [], uv: number[] = [], color: number[] = [], index: number[] = []
  const m = new T.Matrix4(), v = new T.Vector3(), n = new T.Vector3(), c = new T.Color(), k = new T.Matrix3()
  const picks: number[] = []
  for (let i = 0; i < source.count; i += keep) picks.push(Math.min(source.count - 1, Math.floor(i + keep / 2)))
  // Simplifying the wood drops thin twigs, which would leave their sprays
  // hanging in the air. Keep a spray only if a chain of close neighbours leads
  // back to wood, or it belongs to the main crown.
  const at = picks.map((p) => { source.getMatrixAt(p, m); return new T.Vector3().setFromMatrixPosition(m) })
  const link = 0.62 * grow * slack, hold = 0.55 * grow * slack, group = at.map(() => -1), sizes: number[] = [], held: boolean[] = []
  at.forEach((_, first) => {
    if (group[first] >= 0) return
    const id = sizes.length, queue = [first]
    group[first] = id
    held[id] = false
    for (let q = 0; q < queue.length; q++) {
      const a = at[queue[q]]
      at.forEach((b, j) => { if (group[j] < 0 && a.distanceTo(b) < link) { group[j] = id; queue.push(j) } })
      for (let w = 0; w < wood.position.length && !held[id]; w += 3) held[id] = Math.hypot(wood.position[w] - a.x, wood.position[w + 1] - 9 - a.y, wood.position[w + 2] - a.z) < hold
    }
    sizes[id] = queue.length
  })
  const kept = picks.filter((_, i) => held[group[i]] || sizes[group[i]] > at.length * 0.2)
  console.log(`  crown: ${kept.length} of ${picks.length} sprays kept`)
  for (const pick of kept) {
    source.getMatrixAt(pick, m)
    source.getColorAt(pick, c)
    k.setFromMatrix4(m)
    const base = position.length / 3
    for (let j = 0; j < pos.count; j++) {
      const x = (pos.getX(j) + 0.046) * grow, y = (pos.getY(j) + 0.485) * grow - (grow - 1) * 0.3
      v.set(x, y, -0.52 * x * x / grow - 0.17 * y * y / grow).applyMatrix4(m)
      n.set(0, 0, 1).applyMatrix3(k).normalize()
      position.push(v.x, v.y + 9, v.z)
      normal.push(n.x, n.y, n.z)
      uv.push(shape.attributes.uv.getX(j), shape.attributes.uv.getY(j))
      color.push(c.r, c.g, c.b)
    }
    for (const q of shape.index!.array) index.push(q + base)
  }
  return { position, normal, uv, color, index }
}
function wood(mesh: T.Mesh, count: number, prune: boolean) {
  const g = mesh.geometry
  const P = g.attributes.position.array as Float32Array, U = g.attributes.uv, C = g.attributes.color
  const n = P.length / 3, extra = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) extra.set([U.getX(i), U.getY(i), C.getX(i)], i * 3)
  const [ix] = M.simplifyWithAttributes(new Uint32Array(g.index!.array), P, 3, extra, 3, [0.05, 0.05, 0.1], null, count * 3, 0.06, prune ? ['Prune'] : [])
  const map = new Map<number, number>(), position: number[] = [], normal: number[] = [], uv: number[] = [], color: number[] = []
  const index = Array.from(ix, (i) => {
    let at = map.get(i)
    if (at === undefined) {
      map.set(i, (at = position.length / 3))
      position.push(P[i * 3], P[i * 3 + 1] + 9, P[i * 3 + 2])
      normal.push(g.attributes.normal.getX(i), g.attributes.normal.getY(i), g.attributes.normal.getZ(i))
      uv.push(U.getX(i), U.getY(i))
      color.push(C.getX(i), C.getX(i), C.getX(i))
    }
    return at
  })
  return { position, normal, uv, color, index }
}

export async function trees(renderer: T.WebGLRenderer) {
  await M.ready
  const maps = await bayonMaps()
  const { stand } = forest(maps)
  const out: any[] = []
  const atlas = new Uint8Array(cell * views * cell * chosen.length * 4), W = cell * views
  const over = 4
  const target = new T.WebGLRenderTarget(cell * over, cell * over, { type: T.FloatType, samples: 4 })
  const shot = new Float32Array((cell * over) ** 2 * 4)
  renderer.toneMapping = T.NoToneMapping
  for (const [row, type] of chosen.entries()) {
    const plant = stand.children[type]
    const [bark, leaves] = plant.children as [T.Mesh, T.InstancedMesh]
    const tris = (bark.geometry.index!.count + leaves.count * leaves.geometry.index!.count) / 3
    const boughs = wood(bark, 3600, false), limbs = wood(bark, 420, true)
    const near = { wood: boughs, leaves: crown(leaves, 2, 1.36, 2, boughs) }
    const mid = { wood: limbs, leaves: crown(leaves, 7, 2.35, 1, limbs, 1.35) }
    // Photograph the untouched tree in Bayon's daylight.
    const scene = new T.Scene()
    const model = new T.Group().add(bark.clone(), leaves.clone())
    model.position.y = 9
    scene.add(model, new T.HemisphereLight(0xc9e1ff, 0xffdbb1, 1.44))
    const sun = new T.DirectionalLight(0xffe7c9, 4.87)
    sun.position.set(...sunlight)
    const bounce = new T.DirectionalLight(0xffeed8, 0.46)
    bounce.position.set(-sunlight[0], 10, -sunlight[2])
    scene.add(sun, bounce)
    leaves.frustumCulled = false
    const top = Math.max(...near.leaves.position.filter((_, i) => i % 3 === 1)) + 0.4
    const wide = Math.max(...near.leaves.position.filter((_, i) => i % 3 !== 1).map(Math.abs)) + 0.4
    const cam = new T.OrthographicCamera(-wide, wide, top, 0, 1, 200)
    for (let k = 0; k < views; k++) {
      const a = (k * Math.PI * 2) / views
      cam.position.set(Math.sin(a) * 100, 0, Math.cos(a) * 100)
      cam.lookAt(0, 0, 0)
      renderer.setRenderTarget(target)
      renderer.setClearColor(0, 0)
      renderer.clear()
      renderer.render(scene, cam)
      renderer.readRenderTargetPixels(target, 0, 0, cell * over, cell * over, shot)
      for (let y = 0; y < cell; y++)
        for (let x = 0; x < cell; x++) {
          const s = [0, 0, 0]
          let alpha = 0
          for (let j = 0; j < over; j++)
            for (let i = 0; i < over; i++) {
              const q = ((y * over + j) * cell * over + x * over + i) * 4
              const w = Math.min(1, shot[q + 3])
              alpha += w
              if (w > 0) for (let c = 0; c < 3; c++) s[c] += Math.min(2, shot[q + c]) * w
            }
          const o = ((row * cell + y) * W + k * cell + x) * 4
          // Half range leaves room for sunlit leaves brighter than white.
          for (let c = 0; c < 3; c++) atlas[o + c] = alpha ? Math.round(255 * Math.min(1, (0.5 * s[c]) / alpha) ** (1 / 2.2)) : 0
          atlas[o + 3] = Math.round((255 * alpha) / over ** 2)
        }
    }
    out.push({ name: String(specimens[type][0]), near, mid, wide, top, original: tris })
  }
  renderer.setRenderTarget(null)
  renderer.toneMapping = T.ACESFilmicToneMapping
  // Carry leaf colour into the transparent texels around it.
  const color = atlas
  let edge: number[] = []
  const H = cell * chosen.length, filled = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) if (color[i * 4 + 3] > 20) { filled[i] = 1; edge.push(i) }
  for (let pass = 0; pass < 24; pass++) {
    const next: number[] = []
    for (const i of edge)
      for (const j of [i - 1, i + 1, i - W, i + W])
        if (j >= 0 && j < W * H && !filled[j]) { filled[j] = 1; color.copyWithin(j * 4, i * 4, i * 4 + 3); next.push(j) }
    edge = next
  }
  await fetch('/save/trees.cards.rgba', { method: 'POST', body: atlas })
  await fetch('/save/trees.json', { method: 'POST', body: JSON.stringify(out) })
  return out.map((t) => ({ original: t.original, near: (t.near.wood.index.length + t.near.leaves.index.length) / 3, mid: (t.mid.wood.index.length + t.mid.leaves.index.length) / 3 }))
}
