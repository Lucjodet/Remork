// The whole Bayon as seen from the road: Bayon's own model under its own sun,
// photographed into a few atlases and wrapped onto a light mesh.
//   1. Cut the site into 16 m cells and wrap each in one surface.
//   2. Throw away whatever no point of the track can see, then simplify.
//   3. Photograph each cell, lit and shadowed, from the sides and above.
//   4. Cut the photographs into islands, sharper the closer the road passes.
import * as T from 'three'
import { MeshoptSimplifier as M } from 'meshoptimizer/simplifier'
import { temple } from '@bayon/src/temple'
import { upperTowers } from '@bayon/src/upperSurvey'
import { libraries } from '@bayon/src/libraryPlan'
import { gates } from '@bayon/src/gopuraPlan'
import { corners } from '@bayon/src/cornerPlan'
import { innerCorners } from '@bayon/src/innerCornerPlan'
import { innerGates } from '@bayon/src/innerGatePlan'
import { lotusTowers } from '@bayon/src/lotusStudies'
import { portraitDetail } from '@bayon/src/lotusFaces'
import { samples } from '../../src/track'
import { sunlight } from '../../src/sun'
import { bayonMaps } from './models'
import { weld } from './masonry'

const cell = 16, lap = 0.12
const say = (s: string) => console.log(s)

/** What to photograph: a scene in its own frame, and how that frame sits in the game's. */
export interface Site {
  name: string
  build(): Promise<T.Group>
  origin: number // game z minus scene z
  floor: number // ground level in the scene
  /** Where a driver at this place looks; undefined where nothing is in sight. */
  aim(x: number, z: number): [number, number] | undefined
  middle: [number, number] // for splitting the result by direction
  /** Look from twice as many places: for walls close beside the road. */
  close?: boolean
}
let site: Site, origin = 0, floor = 0
const bayonSite: Site = { name: 'temple', build: original, origin: 19, floor: -12.54, aim: () => [25, 0], middle: [20, 0] }

/** Bayon's 2026 temple with the sky visibility its own build computed. */
async function original() {
  const maps = await bayonMaps()
  const group = temple(false, maps) as T.Group
  const named = (n: string) => group.getObjectByName(n)!
  const monuments = [
    group.children[0], named('Central sanctuary'),
    ...upperTowers.map((t: any) => named('Chamber ' + t.id)),
    ...libraries.map((p: any) => named('Library ' + p.id)),
    ...gates.map((p: any) => named('Gate BY.' + p.id)),
    ...corners.map((p: any) => named('Corner BY.' + p.id)),
    ...innerCorners.map((p: any) => named('Inner corner BY.' + p.id)),
    ...innerGates.map((p: any) => named('Inner gate BY.' + p.id)),
    ...lotusTowers.map((t: any) => named('Lotus BY.' + t.id)),
  ]
  const bakes = (await (await fetch('/bakes')).json())[0] as string[]
  let stale = 0
  monuments.forEach((monument, i) => {
    const sky = atob(bakes[i])
    const meshes = monument.children as T.Mesh[]
    const total = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0)
    if (total !== sky.length) stale++
    let at = 0
    for (const m of meshes) {
      const n = m.geometry.attributes.position.count, data = new Uint8Array(n)
      for (let k = 0; k < n; k++) data[k] = total === sky.length ? sky.charCodeAt(at++) : 165
      m.geometry.setAttribute('skyAccess', new T.Uint8BufferAttribute(data, 1, true))
    }
  })
  if (stale) say(`note: ${stale} monuments changed since Bayon was last built; they use average sky light`)
  for (const t of lotusTowers as any[]) portraitDetail(named('Lotus BY.' + t.id) as T.Group, t)(t.x, 0, t.s)
  // Keep the finest version of anything with several.
  const drop: T.Object3D[] = []
  group.traverse((o: any) => {
    if (o.isLOD) {
      o.autoUpdate = false
      o.levels.forEach((l: any, i: number) => { l.object.visible = !i; if (i) drop.push(l.object) })
    }
    if (o.isLight || o.isSprite || o.isPoints) drop.push(o)
  })
  drop.forEach((o) => o.removeFromParent())
  group.updateMatrixWorld(true)
  return group
}

interface Part { mesh: T.Mesh; m: T.Matrix4; patch: Uint32Array; boxes: Float32Array; bySize: number[] }
/** Split a geometry into its connected patches, so whole faces move together. */
function patches(g: T.BufferGeometry) {
  const ix = g.index!.array, p = g.attributes.position.array as Float32Array, n = g.attributes.position.count
  const root = new Uint32Array(n)
  for (let i = 0; i < n; i++) root[i] = i
  const find = (i: number) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i }
  for (let i = 0; i < ix.length; i += 3) { const a = find(ix[i]); root[find(ix[i + 1])] = a; root[find(ix[i + 2])] = a }
  const id = new Int32Array(n).fill(-1), patch = new Uint32Array(ix.length / 3), boxes: number[] = []
  let count = 0
  for (let t = 0; t < patch.length; t++) {
    const r = find(ix[t * 3])
    if (id[r] < 0) { id[r] = count++; boxes.push(1e9, 1e9, 1e9, -1e9, -1e9, -1e9) }
    const k = (patch[t] = id[r]) * 6
    for (let c = 0; c < 3; c++) for (let a = 0; a < 3; a++) {
      const v = p[ix[t * 3 + c] * 3 + a]
      if (v < boxes[k + a]) boxes[k + a] = v
      if (v > boxes[k + 3 + a]) boxes[k + 3 + a] = v
    }
  }
  return { patch, boxes: new Float32Array(boxes) }
}
type Cell = {
  x: number; z: number; dist: number
  use: Map<T.Mesh, number[]> // original triangles in or touching the cell
  position: Float32Array; index: Uint32Array
}
function clip(poly: number[][], axis: number, at: number, sign: number) {
  const out: number[][] = []
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], da = sign * (a[axis] - at), db = sign * (b[axis] - at)
    if (da >= 0) out.push(a)
    if (da * db < 0) { const t = da / (da - db); out.push(a.map((v, k) => v + t * (b[k] - v))) }
  })
  return out
}
const nearest = (x: number, z: number) => {
  // Track coordinates to Bayon's: same x, z shifted by the origin.
  let d = 1e9
  for (const p of samples) d = Math.min(d, Math.hypot(p.x - x, p.z - origin - z))
  return d
}

/** Which triangles can be seen from the road. Everything hides everything. */
function fromRoad(renderer: T.WebGLRenderer, cells: Cell[], step: number) {
  const total = cells.reduce((n, c) => n + c.index.length / 3, 0)
  if (total > 16_000_000) throw Error('too many triangles to tag: ' + total)
  const p = new Float32Array(total * 9), c = new Uint8Array(total * 9)
  let t = 0
  for (const q of cells) for (let i = 0; i < q.index.length; i += 3, t++)
    for (let k = 0; k < 3; k++) {
      const v = q.index[i + k] * 3
      p[t * 9 + k * 3] = q.position[v]; p[t * 9 + k * 3 + 1] = q.position[v + 1]; p[t * 9 + k * 3 + 2] = q.position[v + 2]
      const id = t + 1
      c[t * 9 + k * 3] = id & 255; c[t * 9 + k * 3 + 1] = (id >> 8) & 255; c[t * 9 + k * 3 + 2] = id >> 16
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(p, 3))
  g.setAttribute('tag', new T.BufferAttribute(c, 3, true))
  const scene = new T.Scene().add(new T.Mesh(g, new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: 'attribute vec3 tag; varying vec3 v; void main(){ v = tag; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'varying vec3 v; void main(){ gl_FragColor = vec4(v,1.); }',
  })))
  scene.children[0].frustumCulled = false
  const W = 2048, H = 1100, target = new T.WebGLRenderTarget(W, H), px = new Uint8Array(W * H * 4), ids = new Uint32Array(px.buffer)
  const seen = new Uint8Array(total + 1), cam = new T.PerspectiveCamera(56, W / H, 0.5, 400)
  renderer.setClearColor(0, 0)
  let n = 0
  for (let i = 0; i < samples.length; i += step, n++) {
    const s = samples[i], off = (n % 3 - 1) * s.half, aim = site.aim(s.x, s.z)
    if (!aim) continue
    cam.position.set(s.x + s.tz * off, floor + [1.5, 3.9, 5][n % 3], s.z - s.tx * off - origin)
    const home = Math.atan2(aim[0] - cam.position.x, aim[1] - cam.position.z - origin)
    for (const turn of [-1.35, 0, 1.35]) {
      const a = home + turn
      cam.lookAt(cam.position.x + Math.sin(a), cam.position.y + 0.12, cam.position.z + Math.cos(a))
      renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam)
      renderer.readRenderTargetPixels(target, 0, 0, W, H, px)
      for (let k = 0; k < ids.length; k++) if (ids[k]) seen[ids[k] & 0xffffff] = 1
    }
  }
  renderer.setRenderTarget(null); target.dispose(); g.dispose()
  t = 1
  let kept = 0
  for (const q of cells) {
    const near = new Uint8Array(q.position.length / 3), start = t
    for (let i = 0; i < q.index.length; i += 3, t++) if (seen[t]) for (let k = 0; k < 3; k++) near[q.index[i + k]] = 1
    t = start
    const out: number[] = []
    for (let i = 0; i < q.index.length; i += 3, t++)
      if (seen[t] || near[q.index[i]] + near[q.index[i + 1]] + near[q.index[i + 2]] === 3) out.push(q.index[i], q.index[i + 1], q.index[i + 2])
    q.index = new Uint32Array(out)
    kept += out.length / 3
  }
  say(`  ${total} triangles, ${kept} visible from ${n} places on the road`)
}

interface Shot { cam: T.OrthographicCamera; dir: T.Vector3; w: number; h: number; near: number; depth: Float32Array; dw: number; dh: number }
const depthPx = 14
export async function bakeTemple(renderer: T.WebGLRenderer, opt = { atlases: 2, size: 4096, fine: 1 }, what = bayonSite) {
  site = what
  origin = site.origin
  floor = site.floor
  await M.ready
  const clock = performance.now(), lapTime = () => ((performance.now() - clock) / 1000).toFixed(0) + ' s'
  const group = await site.build()
  say('original built at ' + lapTime())
  const known = new Map<T.BufferGeometry, ReturnType<typeof patches>>()
  const parts: { mesh: T.Mesh; patch: Uint32Array; boxes: T.Box3[] }[] = []
  let count = 0
  group.traverse((o: any) => {
    if (!o.isMesh || !o.visible || o.isSkinnedMesh || o.material.transparent) return
    if (!o.geometry.index) o.geometry.setIndex([...Array(o.geometry.attributes.position.count).keys()])
    let q = known.get(o.geometry)
    if (!q) known.set(o.geometry, (q = patches(o.geometry)))
    const box: T.Box3[] = []
    for (let i = 0; i < q.boxes.length; i += 6) box.push(new T.Box3(new T.Vector3().fromArray(q.boxes, i), new T.Vector3().fromArray(q.boxes, i + 3)).applyMatrix4(o.matrixWorld))
    parts.push({ mesh: o, patch: q.patch, boxes: box })
    count += o.geometry.index.count / 3
  })
  say(`${count} triangles in ${parts.length} meshes`)

  // 1. Cells
  say('patches found at ' + lapTime())
  const cells = new Map<string, Cell>()
  for (const { mesh, patch, boxes } of parts) {
    const where = boxes.map((b) => {
      const list: Cell[] = []
      if (b.max.y < floor) return list
      for (let i = Math.floor((b.min.x - lap) / cell); i <= Math.floor((b.max.x + lap) / cell); i++)
        for (let j = Math.floor((b.min.z - lap) / cell); j <= Math.floor((b.max.z + lap) / cell); j++) {
          const key = i + ',' + j
          let c = cells.get(key)
          if (!c) {
            const x = (i + 0.5) * cell, z = (j + 0.5) * cell
            cells.set(key, (c = { x, z, dist: Math.max(6, nearest(x, z) - cell * 0.6), use: new Map(), position: null!, index: null! }))
          }
          list.push(c)
        }
      return list
    })
    for (let t = 0; t < patch.length; t++) for (const c of where[patch[t]]) {
      let l = c.use.get(mesh)
      if (!l) c.use.set(mesh, (l = []))
      l.push(t)
    }
  }
  const list = [...cells.values()].filter((c) => [...c.use.values()].reduce((n, l) => n + l.length, 0) > 1)
  say('cells filled at ' + lapTime())
  let wrapped = 0, clipping = 0, wrapping = 0
  const world = new Map<T.Mesh, Float32Array>()
  for (const { mesh } of parts) {
    const p = mesh.geometry.attributes.position.array as Float32Array, out = new Float32Array(p.length), e = mesh.matrixWorld.elements
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2]
      out[i] = e[0] * x + e[4] * y + e[8] * z + e[12]
      out[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
      out[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
    }
    world.set(mesh, out)
  }
  for (const c of list) {
    const t0 = performance.now()
    const x0 = c.x - cell / 2 - lap, z0 = c.z - cell / 2 - lap, x1 = c.x + cell / 2 + lap, z1 = c.z + cell / 2 + lap, y0 = floor - 0.4
    let soup = new Float32Array(9 * 1.2 * [...c.use.values()].reduce((n, l) => n + l.length, 0) + 999), n = 0, tall = 0
    const push = (x: number, y: number, z: number) => {
      if (n + 3 > soup.length) { const more = new Float32Array(soup.length * 2); more.set(soup); soup = more }
      soup[n++] = x; soup[n++] = y; soup[n++] = z
      if (y - floor > tall) tall = y - floor
    }
    for (const [mesh, tris] of c.use) {
      const p = world.get(mesh)!, ix = mesh.geometry.index!.array
      for (const t of tris) {
        const i = ix[t * 3] * 3, j = ix[t * 3 + 1] * 3, k = ix[t * 3 + 2] * 3
        let inside = true
        for (const v of [i, j, k]) if (p[v] < x0 || p[v] > x1 || p[v + 2] < z0 || p[v + 2] > z1 || p[v + 1] < y0) { inside = false; break }
        if (inside) { push(p[i], p[i + 1], p[i + 2]); push(p[j], p[j + 1], p[j + 2]); push(p[k], p[k + 1], p[k + 2]); continue }
        let poly = [i, j, k].map((v) => [p[v], p[v + 1], p[v + 2]])
        for (const [axis, at, sign] of [[0, x0, 1], [0, x1, -1], [2, z0, 1], [2, z1, -1], [1, y0, 1]]) poly = clip(poly, axis, at, sign)
        for (let q = 2; q < poly.length; q++) for (const v of [poly[0], poly[q - 1], poly[q]]) push(v[0], v[1], v[2])
      }
    }
    soup = soup.slice(0, n)
    clipping += performance.now() - t0
    if (n < 9) { c.index = new Uint32Array(0); c.position = new Float32Array(0); continue }
    const extent = Math.max(cell, tall), voxels = Math.min(256, Math.max(48, Math.round(extent / Math.max(0.06, c.dist * 0.0028))))
    const t1 = performance.now()
    const m = weld(M.remesh(Uint32Array.from({ length: n / 3 }, (_, i) => i), soup, 3, voxels, ['Solve']))
    wrapped += m.index.length / 3
    c.index = M.simplify(m.index, m.position, 3, 0, Math.max(0.012, c.dist * 0.0006) / M.getScale(m.position, 3), ['LockBorder'])[0]
    c.position = m.position
    wrapping += performance.now() - t1
  }
  world.clear()
  say(`clipping ${(clipping / 1000) | 0} s, wrapping ${(wrapping / 1000) | 0} s`)
  say(`${list.length} cells wrapped (${wrapped} triangles) at ${lapTime()}`)

  // 2. Only what the road sees
  fromRoad(renderer, list, site.close ? 4 : 9)
  for (const c of list) if (c.index.length) {
    const goal = Math.max(0.034, c.dist * 0.0023) * opt.fine
    c.index = M.simplify(c.index, c.position, 3, 0, goal / M.getScale(c.position, 3), ['Prune'])[0]
  }
  fromRoad(renderer, list, site.close ? 3 : 7)
  say('simplified at ' + lapTime())
  const live = list.filter((c) => c.index.length > 3)

  // Sink the feet of the walls so they never stop short of the grass.
  for (const c of list) for (let i = 1; i < c.position.length; i += 3) if (c.position[i] < floor + 0.16) c.position[i] = floor - 0.5

  // 3. Photographs
  const stage = new T.Scene().add(group)
  stage.add(new T.HemisphereLight(0xc9e1ff, 0xffdbb1, 1.44))
  const sun = new T.DirectionalLight(0xffe7c9, 4.87), toSun = new T.Vector3(...sunlight).normalize()
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  sun.shadow.bias = -0.00012
  sun.shadow.normalBias = 0.02
  sun.shadow.autoUpdate = false
  const bounce = new T.DirectionalLight(0xffeed8, 0.46)
  bounce.position.set(-sunlight[0], 10, -sunlight[2])
  stage.add(sun, sun.target, bounce)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.toneMapping = T.NoToneMapping
  const flat = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: 'varying float d; void main(){ vec4 p = modelViewMatrix * vec4(position,1.); d = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'varying float d; void main(){ gl_FragColor = vec4(d,0.,0.,1.); }',
  })
  const whole = parts.map(({ mesh }) => ({ mesh, index: mesh.geometry.index! }))
  parts.forEach(({ mesh }) => (mesh.frustumCulled = false))
  /** Show only the triangles of one cell, or everything. */
  const only = (c?: Cell) => {
    for (const { mesh, index } of whole) { mesh.visible = !c || c.use.has(mesh); if (!c) mesh.geometry.setIndex(index) }
  }
  const stand = new Map<T.Mesh, T.Mesh>()
  for (const { mesh } of parts) {
    // Shared buffers, own index: several meshes may use one geometry.
    const g = new T.BufferGeometry()
    for (const [k, a] of Object.entries(mesh.geometry.attributes)) g.setAttribute(k, a)
    const s = new T.Mesh(g, mesh.material)
    s.matrixAutoUpdate = false
    s.matrix.copy(mesh.matrixWorld)
    s.receiveShadow = true
    s.frustumCulled = s.visible = false
    stand.set(mesh, s)
    stage.add(s)
  }
  stage.updateMatrixWorld(true)
  const target = (w: number, h: number) => new T.WebGLRenderTarget(w, h, { type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter })
  const grab = (cam: T.Camera, w: number, h: number) => {
    const t = target(w, h), out = new Float32Array(w * h * 4)
    renderer.setRenderTarget(t); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(stage, cam)
    renderer.readRenderTargetPixels(t, 0, 0, w, h, out)
    renderer.setRenderTarget(null); t.dispose()
    return out
  }
  const dirs = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]].map((d) => new T.Vector3(...(d as [number, number, number])))
  interface Island { cell: Cell; shot: number; x0: number; y0: number; x1: number; y1: number; px: number; atlas: number; ax: number; ay: number; w: number; h: number }
  const work = new Map<Cell, { shots: Shot[]; islands: Island[]; of: Int32Array; view: Int16Array }>()
  let lost = 0, area = 0
  const prepare = (c: Cell) => {
    for (const s of stand.values()) s.visible = false
    group.visible = false
    for (const [mesh, tris] of c.use) {
      const s = stand.get(mesh)!, src = mesh.geometry.index!.array, ix = new Uint32Array(tris.length * 3)
      tris.forEach((t, i) => { ix[i * 3] = src[t * 3]; ix[i * 3 + 1] = src[t * 3 + 1]; ix[i * 3 + 2] = src[t * 3 + 2] })
      s.geometry.setIndex(new T.BufferAttribute(ix, 1))
      s.visible = true
    }
  }
  const release = (c: Cell) => { for (const mesh of c.use.keys()) { const g = stand.get(mesh)!.geometry; g.index && g.setIndex(null); stand.get(mesh)!.visible = false } }
  const a = new T.Vector3(), b = new T.Vector3(), d = new T.Vector3(), n = new T.Vector3(), q = new T.Vector3()
  for (const c of live) {
    let top = -1e9, low = 1e9
    for (const i of c.index) { top = Math.max(top, c.position[i * 3 + 1]); low = Math.min(low, c.position[i * 3 + 1]) }
    prepare(c)
    stage.overrideMaterial = flat
    const mid = (top + low) / 2, h = top - low + 0.6, w = cell + 2 * lap + 0.3
    const shots: Shot[] = []
    const add = (dir: T.Vector3, near: number, w: number, h: number, reach: number) => {
      const cam = new T.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, near, reach * 2 + 1)
      cam.up.set(0, dir.y ? 0 : 1, dir.y ? -1 : 0)
      cam.position.set(c.x, mid, c.z).addScaledVector(dir, reach)
      cam.lookAt(c.x, mid, c.z)
      cam.updateMatrixWorld(true)
      const dw = Math.ceil(w * depthPx), dh = Math.ceil(h * depthPx), raw = grab(cam, dw, dh), depth = new Float32Array(dw * dh)
      for (let i = 0; i < depth.length; i++) depth[i] = raw[i * 4 + 3] ? raw[i * 4] : 1e9
      shots.push({ cam, dir, w, h, near, depth, dw, dh })
    }
    for (const dir of dirs) for (let k = 0; k < 4; k++) add(dir, 0.01 + k * 4, w, h, cell / 2 + 1)
    add(new T.Vector3(0, 1, 0), 0.01, w, w, h / 2 + 1)
    stage.overrideMaterial = null
    release(c)
    // Pick a photograph for every triangle.
    const tris = c.index.length / 3, view = new Int16Array(tris)
    for (let t = 0; t < tris; t++) {
      a.fromArray(c.position, c.index[t * 3] * 3); b.fromArray(c.position, c.index[t * 3 + 1] * 3); d.fromArray(c.position, c.index[t * 3 + 2] * 3)
      n.subVectors(b, a).cross(q.subVectors(d, a))
      const size = n.length()
      n.divideScalar(size || 1)
      let best = -1, score = -1, sure = false
      shots.forEach((s, k) => {
        const face = n.dot(s.dir)
        if (face < 0.1) return
        let hits = 0
        for (const [i, j] of [[0.33, 0.33], [0.72, 0.14], [0.14, 0.72], [0.14, 0.14]]) {
          q.copy(a).multiplyScalar(1 - i - j).addScaledVector(b, i).addScaledVector(d, j).applyMatrix4(s.cam.matrixWorldInverse)
          if (-q.z < s.near - 0.05) continue
          const x = Math.min(s.dw - 1, Math.max(0, ((q.x / s.w + 0.5) * s.dw) | 0)), y = Math.min(s.dh - 1, Math.max(0, ((q.y / s.h + 0.5) * s.dh) | 0))
          if (Math.abs(s.depth[y * s.dw + x] + q.z) < 0.24) hits++
        }
        const value = (hits / 4) * (0.35 + face) + face * 0.04 - (k % 4) * 0.012
        if (value > score) { score = value; best = k; sure = hits > 1 }
      })
      if (best < 0) best = n.y > 0.5 ? 16 : dirs.reduce((m, x, k) => (n.dot(x) > n.dot(dirs[m]) ? k : m), 0) * 4
      view[t] = best
      area += size
      if (!sure) lost += size
    }
    shots.forEach((s) => (s.depth = null!))
    // Neighbours sharing a photograph form an island.
    const root = Int32Array.from({ length: tris }, (_, i) => i)
    const find = (i: number) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i }
    const last = new Map<number, number>()
    for (let t = 0; t < tris; t++) for (let k = 0; k < 3; k++) {
      const key = c.index[t * 3 + k] * 32 + view[t], o = last.get(key)
      if (o === undefined) last.set(key, t); else root[find(t)] = find(o)
    }
    const boxes = new Map<number, Island>()
    for (let t = 0; t < tris; t++) {
      const r = find(t), s = shots[view[t]]
      let i = boxes.get(r)
      if (!i) boxes.set(r, (i = { cell: c, shot: view[t], x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, px: 0, atlas: 0, ax: 0, ay: 0, w: 0, h: 0 }))
      for (let k = 0; k < 3; k++) {
        q.fromArray(c.position, c.index[t * 3 + k] * 3).applyMatrix4(s.cam.matrixWorldInverse)
        i.x0 = Math.min(i.x0, q.x); i.x1 = Math.max(i.x1, q.x); i.y0 = Math.min(i.y0, q.y); i.y1 = Math.max(i.y1, q.y)
      }
    }
    // One photograph often covers a smaller island beside it. Share it.
    const bySize = [...boxes].sort((p, r) => (r[1].x1 - r[1].x0) * (r[1].y1 - r[1].y0) - (p[1].x1 - p[1].x0) * (p[1].y1 - p[1].y0))
    const kept: Island[] = [], to = new Map<number, number>()
    for (const [r, i] of bySize) {
      let home = kept.findIndex((k) => {
        if (k.shot !== i.shot) return false
        const x0 = Math.min(k.x0, i.x0), x1 = Math.max(k.x1, i.x1), y0 = Math.min(k.y0, i.y0), y1 = Math.max(k.y1, i.y1)
        const grown = (x1 - x0) * (y1 - y0), apart = (k.x1 - k.x0) * (k.y1 - k.y0) + (i.x1 - i.x0 + 0.2) * (i.y1 - i.y0 + 0.2)
        if (grown > apart * 1.04) return false
        Object.assign(k, { x0, x1, y0, y1 })
        return true
      })
      if (home < 0) home = kept.push(i) - 1
      to.set(r, home)
    }
    const of = Int32Array.from({ length: tris }, (_, t) => to.get(find(t))!)
    for (const i of kept) i.px = Math.min(54, 900 / c.dist)
    work.set(c, { shots, islands: kept, of, view })
  }
  say(`${live.reduce((s, c) => s + c.index.length / 3, 0)} triangles, ${[...work.values()].reduce((s, w) => s + w.islands.length, 0)} islands, ${((100 * lost) / area).toFixed(1)}% without a clear photograph, at ${lapTime()}`)

  // 4. Pack. Walk the cells around the site so each atlas is one sector.
  const N = opt.size, pad = 3
  const far = (c: Cell) => c.dist > 30
  const order = live.slice().sort((p, r) => Number(far(p)) - Number(far(r)) || Math.atan2(p.x - site.middle[0], p.z + origin - site.middle[1]) - Math.atan2(r.x - site.middle[0], r.z + origin - site.middle[1]))
  const pack = (k: number) => {
    const all = order.map((c) => work.get(c)!.islands)
    let total = 0
    for (const l of all) for (const i of l) {
      i.w = Math.ceil((i.x1 - i.x0) * i.px * k) + 2 * pad
      i.h = Math.ceil((i.y1 - i.y0) * i.px * k) + 2 * pad
      if (i.w > N || i.h > N) return false
      total += i.w * i.h
    }
    const share = total / opt.atlases, bins: Island[][] = Array.from({ length: opt.atlases }, () => [])
    let sum = 0
    for (const l of all) { const bin = Math.min(opt.atlases - 1, Math.floor((sum + 1) / share)); for (const i of l) { bins[bin].push(i); sum += i.w * i.h } }
    return bins.every((bin, at) => {
      // Skyline packing.
      const sky = new Int32Array(N)
      for (const i of bin.sort((p, r) => r.h - p.h || r.w - p.w)) {
        let bx = -1, by = N
        for (let x = 0; x + i.w <= N; ) {
          let y = 0, edge = x
          for (let j = x; j < x + i.w; j++) if (sky[j] > y) { y = sky[j]; edge = j }
          if (y < by) { by = y; bx = x }
          let next = edge + 1
          while (next < N && sky[next] === sky[edge]) next++
          x = y <= 0 ? x + i.w : Math.max(x + 1, Math.min(next, x + 24))
        }
        if (bx < 0 || by + i.h > N) return false
        i.ax = bx; i.ay = by; i.atlas = at
        sky.fill(by + i.h, bx, bx + i.w)
      }
      return true
    })
  }
  let lowK = 0.1, highK = 3
  for (let i = 0; i < 9; i++) { const m = (lowK + highK) / 2; if (pack(m)) lowK = m; else highK = m }
  if (!pack(lowK)) throw Error('atlases do not fit')
  say(`sharpness ${(lowK * 54).toFixed(0)} px/m beside the road, at ${lapTime()}`)
  const atlas = Array.from({ length: opt.atlases }, () => new Uint8Array(N * N * 4))
  const curve = Uint8Array.from({ length: 4097 }, (_, i) => Math.round(255 * new T.Color(i / 4096, 0, 0).getRGB({ r: 0, g: 0, b: 0 }, T.SRGBColorSpace).r))
  for (const c of live) {
    const { shots, islands } = work.get(c)!
    // Shadows come from the entire temple.
    group.visible = true
    for (const s of stand.values()) s.visible = false
    sun.target.position.set(c.x, floor + 14, c.z)
    sun.position.copy(toSun).multiplyScalar(130).add(sun.target.position)
    Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 30, bottom: -30, near: 1, far: 260 })
    sun.shadow.camera.updateProjectionMatrix()
    stage.updateMatrixWorld(true)
    sun.shadow.needsUpdate = true
    grab(new T.OrthographicCamera(900, 901, 1, 0, 0.1, 0.2), 1, 1)
    prepare(c)
    for (const [k, s] of shots.entries()) {
      const mine = islands.filter((i) => i.shot === k)
      if (!mine.length) continue
      const px = mine[0].px * lowK, over = 3
      for (const i of mine) {
        // Frame exactly this island, border included, at three times the size.
        const m = pad / px, cam = s.cam
        const x0 = i.x0 - m, y0 = i.y0 - m
        cam.left = x0; cam.right = x0 + i.w / px; cam.bottom = y0; cam.top = y0 + i.h / px
        cam.updateProjectionMatrix()
        const raw = grab(cam, i.w * over, i.h * over), out = atlas[i.atlas]
        for (let y = 0; y < i.h; y++) for (let x = 0; x < i.w; x++) {
          let r = 0, gr = 0, bl = 0, hits = 0
          for (let v = 0; v < over; v++) for (let u = 0; u < over; u++) {
            const o = ((y * over + v) * i.w * over + x * over + u) * 4
            if (raw[o + 3] < 0.5) continue
            hits++; r += Math.min(2, raw[o]); gr += Math.min(2, raw[o + 1]); bl += Math.min(2, raw[o + 2])
          }
          if (!hits) continue
          const o = ((i.ay + y) * N + i.ax + x) * 4, e = 2048 / hits
          out[o] = curve[Math.min(4096, (r * e) | 0)]; out[o + 1] = curve[Math.min(4096, (gr * e) | 0)]; out[o + 2] = curve[Math.min(4096, (bl * e) | 0)]; out[o + 3] = 255
        }
      }
    }
    release(c)
  }
  say('photographed at ' + lapTime())
  atlas.forEach((x) => fill(x, N))

  // One mesh per atlas, in the game's coordinates.
  // Split by direction as well, so the camera can skip the parts behind it.
  const meshes = Array.from({ length: opt.atlases * 8 }, (_, i) => ({ atlas: i >> 3, position: [] as number[], uv: [] as number[], index: [] as number[] }))
  for (const c of live) {
    const { shots, islands, of } = work.get(c)!, seen = new Map<string, number>()
    const sector = Math.floor((Math.atan2(c.x - site.middle[0], c.z + origin - site.middle[1]) / Math.PI + 1) * 3.999)
    for (let t = 0; t < of.length; t++) {
      const i = islands[of[t]], s = shots[i.shot], m = meshes[i.atlas * 8 + sector], px = i.px * lowK
      for (let k = 0; k < 3; k++) {
        const id = c.index[t * 3 + k], key = id + ',' + of[t]
        let at = seen.get(key)
        if (at === undefined) {
          q.fromArray(c.position, id * 3)
          at = m.position.length / 3
          seen.set(key, at)
          m.position.push(q.x, q.y - floor, q.z + origin)
          q.applyMatrix4(s.cam.matrixWorldInverse)
          m.uv.push((i.ax + pad + (q.x - i.x0) * px) / N, (i.ay + pad + (q.y - i.y0) * px) / N)
        }
        m.index.push(at)
      }
    }
  }
  await Promise.all([
    ...atlas.map((x, i) => fetch(`/save/${site.name}.${i}.rgba`, { method: 'POST', body: x as BufferSource })),
    fetch(`/save/${site.name}.json`, { method: 'POST', body: JSON.stringify(meshes.filter((m) => m.index.length)) }),
  ])
  say('done at ' + lapTime())
  return { original: count, triangles: meshes.map((m) => m.index.length / 3) }
}
/** Grow colours into the empty texels between islands. */
function fill(px: Uint8Array, n: number) {
  let edge: number[] = []
  for (let i = 0; i < n * n; i++) if (px[i * 4 + 3]) edge.push(i)
  while (edge.length) {
    const next: number[] = []
    for (const i of edge) for (const j of [i % n ? i - 1 : -1, (i + 1) % n ? i + 1 : -1, i - n, i + n])
      if (j >= 0 && j < n * n && !px[j * 4 + 3]) { px.copyWithin(j * 4, i * 4, i * 4 + 4); next.push(j) }
    edge = next
  }
}
