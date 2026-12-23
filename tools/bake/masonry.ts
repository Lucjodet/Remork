// Turns one Bayon building into light meshes and a texture atlas.
//   1. Wrap every block in a single continuous surface, then simplify it.
//   2. Photograph the original from each side: colour, sky visibility, normals.
//   3. Give each light triangle the photograph that sees it best.
import * as T from 'three'
import { MeshoptSimplifier as M } from 'meshoptimizer/simplifier'

type Mode = 0 | 1 | 2 | 3 // lit, colour + sky, normal, depth
const mode = { value: 0 }
const range = { value: new T.Vector2(0, 1) }

/** Let a finished Bayon material write its surface instead of its lighting. */
function instrument(material: T.Material) {
  if (material.userData.instrumented) return
  material.userData.instrumented = true
  const before = material.onBeforeCompile,
    key = material.customProgramCacheKey.call(material) + before.toString().length
  material.customProgramCacheKey = () => 'bake-' + key
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.uniforms.bakeMode = mode
    shader.uniforms.bakeRange = range
    const sky = shader.fragmentShader.includes('float skyV') ? 'skyV' : '1.'
    const end = shader.fragmentShader.lastIndexOf('}')
    shader.fragmentShader =
      'uniform int bakeMode; uniform vec2 bakeRange;\n' +
      shader.fragmentShader.slice(0, end) +
      `
      if (bakeMode == 1) gl_FragColor = vec4(pow(clamp(diffuseColor.rgb, 0., 1.), vec3(1. / 2.2)), max(.02, ${sky}));
      if (bakeMode == 2) gl_FragColor = vec4(normalize(inverse(mat3(viewMatrix)) * normal) * .5 + .5, 1.);
      if (bakeMode == 3) gl_FragColor = vec4((vViewPosition.z - bakeRange.x) / bakeRange.y, 0., 0., 1.);
    }`
  }
  material.needsUpdate = true
}

export interface View {
  camera: T.OrthographicCamera
  w: number // metres
  h: number
  near: number
  facing: T.Vector3 // towards the camera
  detail: number
  x: number
  y: number
  pw: number
  ph: number
  depth?: Float32Array
}
const up = new T.Vector3(0, 1, 0)
function view(box: T.Box3, facing: T.Vector3, slab: number, detail: number): View {
  const c = box.getCenter(new T.Vector3()),
    s = box.getSize(new T.Vector3())
  const top = facing.y > 0.9
  const w = top ? s.x : Math.abs(facing.x) * s.z + Math.abs(facing.z) * s.x
  const h = top ? s.z : s.y
  const reach = top ? s.y / 2 : (Math.abs(facing.x) * s.x + Math.abs(facing.z) * s.z) / 2
  const pad = 0.15
  const camera = new T.OrthographicCamera(-w / 2 - pad, w / 2 + pad, h / 2 + pad, -h / 2 - pad, 0, reach * 2 + 2)
  camera.up.copy(top ? new T.Vector3(0, 0, -1) : up)
  camera.position.copy(c).addScaledVector(facing, reach + 1)
  camera.lookAt(c)
  camera.near = slab * reach * 2
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)
  return { camera, w: w + 2 * pad, h: h + 2 * pad, near: camera.near, facing, detail, x: 0, y: 0, pw: 0, ph: 0 }
}

/** Shelf-pack the views at the highest density that fits. */
function pack(views: View[], size: number) {
  const gap = 8
  const fit = (density: number) => {
    let x = gap, y = gap, row = 0
    for (const v of [...views].sort((a, b) => b.h * b.detail - a.h * a.detail)) {
      v.pw = Math.ceil(v.w * v.detail * density)
      v.ph = Math.ceil(v.h * v.detail * density)
      if (x + v.pw + gap > size) { x = gap; y += row + gap; row = 0 }
      if (v.pw + 2 * gap > size) return false
      v.x = x; v.y = y
      x += v.pw + gap
      row = Math.max(row, v.ph)
    }
    return y + row + gap <= size
  }
  let low = 1, high = 400
  for (let i = 0; i < 24; i++) { const mid = (low + high) / 2; if (fit(mid)) low = mid; else high = mid }
  fit(low)
  return low
}

function capture(renderer: T.WebGLRenderer, scene: T.Scene, v: View, what: Mode, over: number, float = false) {
  const w = v.pw * over, h = v.ph * over
  const target = new T.WebGLRenderTarget(w, h, { type: float ? T.FloatType : T.UnsignedByteType, minFilter: T.NearestFilter, magFilter: T.NearestFilter })
  mode.value = what
  renderer.setRenderTarget(target)
  renderer.setClearColor(0, 0)
  renderer.clear()
  renderer.render(scene, v.camera)
  const out = float ? new Float32Array(w * h * 4) : new Uint8Array(w * h * 4)
  renderer.readRenderTargetPixels(target, 0, 0, w, h, out)
  renderer.setRenderTarget(null)
  target.dispose()
  mode.value = 0
  return out
}

function soup(group: T.Group) {
  const index: number[] = []
  let base = 0
  const p = new T.Vector3()
  const parts: Float32Array[] = []
  group.traverse((o: any) => {
    if (!o.isMesh) return
    const g = o.geometry, n = g.attributes.position.count
    for (let c = 0; c < (o.isInstancedMesh ? o.count : 1); c++) {
      const m = o.matrixWorld.clone()
      if (o.isInstancedMesh) { const q = new T.Matrix4(); o.getMatrixAt(c, q); m.multiply(q) }
      const out = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) p.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m).toArray(out, i * 3)
      parts.push(out)
      const ix = g.index ? g.index.array : Array.from({ length: n }, (_, i) => i)
      for (let i = 0; i < ix.length; i++) index.push(ix[i] + base)
      base += n
    }
  })
  const all = new Float32Array(base * 3)
  let at = 0
  for (const q of parts) { all.set(q, at); at += q.length }
  return { position: all, index: new Uint32Array(index) }
}
export function weld(tris: Float32Array) {
  const seen = new Map<string, number>(), out: number[] = [], index = new Uint32Array(tris.length / 3)
  for (let i = 0; i < index.length; i++) {
    const x = tris[i * 3], y = tris[i * 3 + 1], z = tris[i * 3 + 2]
    const k = Math.round(x * 5000) + ',' + Math.round(y * 5000) + ',' + Math.round(z * 5000)
    let n = seen.get(k)
    if (n === undefined) { n = out.length / 3; seen.set(k, n); out.push(x, y, z) }
    index[i] = n
  }
  return { position: new Float32Array(out), index: index.filter((_, i) => { const a = i - (i % 3); return index[a] !== index[a + 1] && index[a + 1] !== index[a + 2] && index[a] !== index[a + 2] }) }
}

/** Drop triangles that no viewpoint outside the building can see. */
function cull(renderer: T.WebGLRenderer, position: Float32Array, index: Uint32Array) {
  const n = index.length / 3
  const p = new Float32Array(n * 9), c = new Float32Array(n * 9)
  for (let t = 0; t < n; t++)
    for (let k = 0; k < 3; k++) {
      p.set(position.subarray(index[t * 3 + k] * 3, index[t * 3 + k] * 3 + 3), t * 9 + k * 3)
      const id = t + 1
      c.set([(id & 255) / 255, ((id >> 8) & 255) / 255, ((id >> 16) & 255) / 255], t * 9 + k * 3)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(p, 3))
  g.setAttribute('tag', new T.BufferAttribute(c, 3))
  g.computeBoundingSphere()
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: 'attribute vec3 tag; varying vec3 v; void main(){ v = tag; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'varying vec3 v; void main(){ gl_FragColor = vec4(v,1.); }',
  })
  const scene = new T.Scene().add(new T.Mesh(g, mat))
  const { center, radius } = g.boundingSphere!
  const size = 1600, target = new T.WebGLRenderTarget(size, size), pixels = new Uint8Array(size * size * 4)
  const cam = new T.OrthographicCamera(-radius, radius, radius, -radius, 0, radius * 4)
  const seen = new Uint8Array(n)
  renderer.setClearColor(0, 0)
  for (const tilt of [-6, 2, 9, 28, 58])
    for (let a = 0; a < 18; a++) {
      const e = (tilt * Math.PI) / 180, b = ((a + tilt * 0.13) * Math.PI) / 9
      cam.position.set(Math.sin(b) * Math.cos(e), Math.sin(e), Math.cos(b) * Math.cos(e)).multiplyScalar(radius * 2).add(center)
      cam.lookAt(center)
      renderer.setRenderTarget(target)
      renderer.clear()
      renderer.render(scene, cam)
      renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels)
      for (let i = 0; i < pixels.length; i += 4) {
        const id = pixels[i] | (pixels[i + 1] << 8) | (pixels[i + 2] << 16)
        if (id) seen[id - 1] = 1
      }
    }
  renderer.setRenderTarget(null)
  target.dispose()
  g.dispose()
  // Keep the neighbours of visible triangles too: slivers can fall between the
  // pixels of every view and would otherwise leave pinholes.
  const near = new Uint8Array(position.length / 3)
  for (let t = 0; t < n; t++) if (seen[t]) for (let k = 0; k < 3; k++) near[index[t * 3 + k]] = 1
  const kept: number[] = []
  for (let t = 0; t < n; t++) if (near[index[t * 3]] + near[index[t * 3 + 1]] + near[index[t * 3 + 2]] > 1) kept.push(index[t * 3], index[t * 3 + 1], index[t * 3 + 2])
  return new Uint32Array(kept)
}

export interface Light { position: Float32Array; uv: Float32Array; index: Uint32Array; triangles: number }
export interface Baked { lods: Light[]; size: number; color: Uint8Array; normal: Uint8Array; density: number; missed: number }

export async function bake(
  renderer: T.WebGLRenderer,
  group: T.Group,
  opt: { size: number; lods: [triangles: number, voxels: number][]; slabs: number[]; top: number },
): Promise<Baked> {
  await M.ready
  group.traverse((o: any) => { if (o.isMesh) { instrument(o.material); o.frustumCulled = false } })
  const scene = new T.Scene().add(group)
  scene.updateMatrixWorld(true)
  const box = new T.Box3().setFromObject(group)

  // Photographs
  const sides = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]].map((v) => new T.Vector3(...(v as [number, number, number])))
  const views = [
    ...opt.slabs.flatMap((s, n) => sides.map((d) => view(box, d, s, n ? 0.7 : 1))),
    view(box, up, 0, opt.top),
  ]
  const density = pack(views, opt.size)
  const N = opt.size
  const color = new Uint8Array(N * N * 4), normal = new Uint8Array(N * N * 4)
  const over = 3
  for (const v of views) {
    const a = capture(renderer, scene, v, 1, over) as Uint8Array, b = capture(renderer, scene, v, 2, over) as Uint8Array
    range.value.set(0, 100)
    const d = capture(renderer, scene, v, 3, 1, true) as Float32Array
    v.depth = new Float32Array(v.pw * v.ph)
    for (let i = 0; i < v.depth.length; i++) v.depth[i] = d[i * 4 + 3] ? d[i * 4] * 100 : Infinity
    for (let y = 0; y < v.ph; y++)
      for (let x = 0; x < v.pw; x++) {
        const s = [0, 0, 0, 0], t = [0, 0, 0]
        let hits = 0
        for (let j = 0; j < over; j++)
          for (let i = 0; i < over; i++) {
            const q = ((y * over + j) * v.pw * over + x * over + i) * 4
            if (!a[q + 3]) continue
            hits++
            for (let k = 0; k < 4; k++) s[k] += k < 3 ? (a[q + k] / 255) ** 2.2 : a[q + k]
            for (let k = 0; k < 3; k++) t[k] += b[q + k] - 127.5
          }
        if (!hits) continue
        const o = ((v.y + y) * N + v.x + x) * 4
        for (let k = 0; k < 3; k++) color[o + k] = Math.round(255 * (s[k] / hits) ** (1 / 2.2))
        color[o + 3] = Math.max(1, Math.round(s[3] / hits))
        const len = Math.hypot(t[0], t[1], t[2]) || 1
        for (let k = 0; k < 3; k++) normal[o + k] = Math.round(127.5 + (127.5 * t[k]) / len)
        normal[o + 3] = 255
      }
  }
  spread(color, normal, N)

  // Light meshes
  const raw = soup(group)
  console.log(`original ${raw.index.length / 3} triangles, ${density.toFixed(0)} px/m`)
  let missed = 0
  const lods: Light[] = []
  for (const [count, voxels] of opt.lods) {
    // Each level gets its own wrap. Coarser voxels close the small gaps that
    // would otherwise use up the triangles of a distant version.
    const mesh = weld(M.remesh(raw.index, raw.position, 3, voxels, ['Solve']))
    const outside = cull(renderer, mesh.position, mesh.index)
    let [ix, error] = M.simplify(outside, mesh.position, 3, count * 3, 0.05)
    ix = cull(renderer, mesh.position, ix)
    const light = project(mesh.position, ix, views, N)
    if (!lods.length) missed = light.missed
    lods.push(light)
    console.log(`  ${mesh.index.length / 3} wrapped, ${light.triangles} kept, off by up to ${(error * M.getScale(mesh.position, 3) * 100).toFixed(1)} cm`)
  }
  return { lods, size: N, color, normal, density, missed }
}

/** Fill empty texels from their neighbours so mipmaps do not bleed black. */
function spread(color: Uint8Array, normal: Uint8Array, n: number) {
  let edge: number[] = []
  for (let i = 0; i < n * n; i++) if (color[i * 4 + 3]) edge.push(i)
  while (edge.length) {
    const next: number[] = []
    for (const i of edge) {
      const x = i % n
      for (const j of [x ? i - 1 : -1, x < n - 1 ? i + 1 : -1, i - n, i + n]) {
        if (j < 0 || j >= n * n || color[j * 4 + 3]) continue
        color.copyWithin(j * 4, i * 4, i * 4 + 4)
        normal.copyWithin(j * 4, i * 4, i * 4 + 4)
        next.push(j)
      }
    }
    edge = next
  }
}

function project(position: Float32Array, index: Uint32Array, views: View[], N: number) {
  const P: number[] = [], UV: number[] = [], out: number[] = [], seen = new Map<number, number>()
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3(), q = new T.Vector3()
  let area = 0, lost = 0
  const matrices = views.map((v) => v.camera.matrixWorldInverse)
  const place = (v: View, m: T.Matrix4, p: T.Vector3) => {
    q.copy(p).applyMatrix4(m)
    return [(q.x / v.w + 0.5) * v.pw, (q.y / v.h + 0.5) * v.ph, -q.z] as const
  }
  for (let t = 0; t < index.length; t += 3) {
    a.fromArray(position, index[t] * 3); b.fromArray(position, index[t + 1] * 3); c.fromArray(position, index[t + 2] * 3)
    n.subVectors(b, a).cross(q.subVectors(c, a))
    const size = n.length()
    n.divideScalar(size || 1)
    let best = -1, bestScore = -1, clear = false
    views.forEach((v, k) => {
      const face = n.dot(v.facing)
      if (face < 0.08) return
      let hits = 0, tries = 0
      for (const [i, j] of [[0.33, 0.33], [0.7, 0.15], [0.15, 0.7], [0.15, 0.15]]) {
        const p = new T.Vector3().addScaledVector(a, 1 - i - j).addScaledVector(b, i).addScaledVector(c, j)
        const [x, y, d] = place(v, matrices[k], p)
        tries++
        if (d < v.near - 0.05) continue
        const s = v.depth![Math.min(v.ph - 1, Math.max(0, y | 0)) * v.pw + Math.min(v.pw - 1, Math.max(0, x | 0))]
        if (Math.abs(s - d) < 0.22) hits++
      }
      const score = (hits / tries) * (0.25 + face) + face * 0.05
      if (score > bestScore) { bestScore = score; best = k; clear = hits > 1 }
    })
    if (best < 0) best = views.reduce((m, v, k) => (n.dot(v.facing) > n.dot(views[m].facing) ? k : m), 0)
    area += size
    if (!clear) lost += size
    const v = views[best]
    for (let k = 0; k < 3; k++) {
      const id = index[t + k], key = id * 32 + best
      let at = seen.get(key)
      if (at === undefined) {
        at = P.length / 3
        seen.set(key, at)
        const p = [a, b, c][k]
        const [x, y] = place(v, matrices[best], p)
        P.push(p.x, p.y, p.z)
        UV.push((v.x + x) / N, (v.y + y) / N)
      }
      out.push(at)
    }
  }
  return { position: new Float32Array(P), uv: new Float32Array(UV), index: new Uint32Array(out), triangles: out.length / 3, missed: lost / area }
}
