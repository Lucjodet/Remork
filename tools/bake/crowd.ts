// Bayon's market stalls and people as light props. Everyone who rides in the
// remork is baked in pieces (body, head, arms) so the game can move them.
import * as T from 'three'
import { market, population } from '@bayon/src/people'
import { visibility } from '@bayon/occlusion.mjs'
import { bake } from './masonry'
import { bayonMaps } from './models'

const W = 4096, H = 2048
interface Job { name: string; group: T.Group; size: number; lods: [number, number][]; slabs: number[]; top: number; pivot: number[]; ground: boolean }

/** Freeze a posed branch into plain meshes, relative to `base`. */
function freeze(from: T.Object3D[], base: T.Matrix4, skip: T.Object3D[] = []) {
  const out = new T.Group(), inverse = base.clone().invert()
  const walk = (o: any) => {
    if (skip.includes(o) || !o.visible) return
    if (o.isMesh && !o.material.transparent) {
      const m = new T.Mesh(o.geometry, o.material)
      m.matrixAutoUpdate = false
      m.matrix.multiplyMatrices(inverse, o.matrixWorld)
      out.add(m)
    }
    o.children.forEach(walk)
  }
  from.forEach(walk)
  out.updateMatrixWorld(true)
  return out
}

export async function crowd(renderer: T.WebGLRenderer) {
  const maps = await bayonMaps()
  const site = new T.Group(), people = population(false, maps)
  market(site, false, maps)
  site.add(people.group)
  for (let i = 0; i < 12; i++) people.update(6.2 + i / 30, 1 / 30, 0)
  site.updateMatrixWorld(true)
  const one = (n: string) => people.group.getObjectByName(n) as T.Group
  const jobs: Job[] = []

  // Stalls with their sellers behind the counter.
  const stands = site.children.filter((c) => c !== people.group) as T.Group[]
  for (const [k, i] of [0, 2, 3].entries())
    jobs.push({ name: `stall-${k}`, group: freeze([stands[i], one('Vendor ' + (i + 1))], stands[i].matrixWorld), size: 1024, lods: [[7000, 256], [1500, 110]], slabs: [0, 0.35, 0.6], top: 0.7, pivot: [0, 0, 0], ground: true })

  // People at the roadside, standing still.
  for (const [k, n] of ['Tourist 2', 'Tourist 6', 'Monk 1', 'Visitor', 'Tourist 5', 'Monk 4'].entries()) {
    const p = one(n)
    p.position.set(0, 0, 0)
    p.rotation.set(0, 0, 0)
    p.updateMatrixWorld(true)
    jobs.push({ name: `stand-${k}`, group: freeze([p], new T.Matrix4()), size: 512, lods: [[1800, 150], [420, 64]], slabs: [0, 0.5], top: 0.4, pivot: [0, 0, 0], ground: true })
  }

  // Riders. Angles follow the rig: forward is negative on hips and shoulders.
  const seat = (name: string, who: string, pose: { hip: number; knee: number; splay: number; arm: [number, number]; elbow: number; lean: number; lap?: number }) => {
    const p = one(who)
    p.position.set(0, 0, 0)
    p.rotation.set(0, 0, 0)
    const body = p.children[0] as T.Group
    body.rotation.set(0, 0, 0)
    const chest = body.children[0] as T.Group
    chest.rotation.set(pose.lean, 0, 0)
    const hips = body.children.filter((c) => c !== chest && (c as any).isGroup) as T.Group[]
    // A standing skirt cannot sit, so give the lap its own fold of cloth.
    for (const c of body.children) if ((c as any).isMesh) c.visible = false
    for (const hip of hips) {
      const s = Math.sign(hip.position.x)
      hip.rotation.set(pose.hip, 0, s * pose.splay)
      const knee = hip.children.find((c) => (c as any).isGroup) as T.Group
      knee.rotation.set(pose.knee, 0, 0)
      ;(knee.children.find((c) => (c as any).isGroup) as T.Group).rotation.set(0, 0, 0)
    }
    if (pose.lap) {
      const lap = new T.Mesh(new T.CapsuleGeometry(0.115, 0.3, 6, 16).scale(1.75, 1, 0.86).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: pose.lap }))
      lap.position.set(0, -0.005, 0.2)
      body.add(lap)
    }
    const arms = chest.children.filter((c) => (c as any).isGroup && c.name !== 'Head' && Math.abs(c.position.x) > 0.1) as T.Group[]
    const head = chest.getObjectByName('Head')!
    arms.forEach((a) => {
      const s = Math.sign(a.position.x), elbow = a.children.find((c) => (c as any).isGroup) as T.Group
      a.rotation.set(0, 0, 0)
      if (elbow) elbow.rotation.set(pose.elbow, 0, 0)
      a.userData.rest = [pose.arm[0], 0, s * pose.arm[1]]
    })
    p.updateMatrixWorld(true)
    const base = body.matrixWorld.clone()
    const at = (o: T.Object3D) => new T.Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(base.clone().invert()).toArray()
    const local = (o: T.Object3D) => new T.Matrix4().setPosition(new T.Vector3().setFromMatrixPosition(o.matrixWorld))
    jobs.push({ name: `${name}-body`, group: freeze([body], base, [head, ...arms]), size: 512, lods: [[2000, 140]], slabs: [0, 0.45], top: 0.9, pivot: [0, 0, 0], ground: false })
    jobs.push({ name: `${name}-head`, group: freeze([head], local(head)), size: 256, lods: [[1000, 90]], slabs: [0], top: 0.7, pivot: at(head), ground: false })
    arms.forEach((a) => jobs.push({ name: `${name}-arm${a.position.x < 0 ? 0 : 1}`, group: freeze([a], local(a)), size: 256, lods: [[420, 80]], slabs: [0], top: 0.7, pivot: at(a), ground: false }))
  }
  seat('rider0', 'Tourist 1', { hip: -1.42, knee: 1.4, splay: 0.09, arm: [-0.3, 0.1], elbow: -1.05, lean: -0.08 })
  seat('rider1', 'Tourist 7', { hip: -1.42, knee: 1.4, splay: 0.04, arm: [-0.3, 0.08], elbow: -1.05, lean: -0.08, lap: 0x5d6f86 })
  seat('driver', 'Player', { hip: -1.12, knee: 1.42, splay: 0.3, arm: [-0.95, 0.2], elbow: -0.42, lean: 0.12 })

  // Bake each one, then lay the pictures out on one shared sheet.
  const sheet = new Uint8Array(W * H * 4), parts: any[] = []
  let x = 0, y = 0, row = 0
  renderer.toneMapping = T.NoToneMapping
  for (const j of jobs.sort((a, b) => b.size - a.size)) {
    const b = await bake(renderer, j.group, { size: j.size, lods: j.lods, slabs: j.slabs, top: j.top })
    if (x + j.size > W) { x = 0; y += row; row = 0 }
    if (y + j.size > H) throw Error('the crowd sheet is full')
    for (let r = 0; r < j.size; r++) sheet.set(b.color.subarray(r * j.size * 4, (r + 1) * j.size * 4), ((y + r) * W + x) * 4)
    b.lods.forEach((l, level) => {
      // Smooth normals and sky light, shared across picture seams.
      const box = new T.Box3().setFromArray(l.position as any), span = box.getSize(new T.Vector3()).length() * 1.05, mid = box.getCenter(new T.Vector3())
      const where = new Map<string, number>(), same = Array.from({ length: l.position.length / 3 }, (_, i) => {
        const k = [0, 1, 2].map((a) => Math.round(l.position[i * 3 + a] * 4000)).join()
        return where.get(k) ?? (where.set(k, where.size), where.size - 1)
      })
      const sum = new Float32Array(where.size * 3), a = new T.Vector3(), c = new T.Vector3(), d = new T.Vector3()
      for (let t = 0; t < l.index.length; t += 3) {
        const [p, q, r] = [0, 1, 2].map((k) => l.index[t + k])
        a.fromArray(l.position, p * 3); c.fromArray(l.position, q * 3).sub(a); d.fromArray(l.position, r * 3).sub(a)
        c.cross(d)
        for (const v of [p, q, r]) { sum[same[v] * 3] += c.x; sum[same[v] * 3 + 1] += c.y; sum[same[v] * 3 + 2] += c.z }
      }
      const normal = new Float32Array(l.position.length)
      same.forEach((s, i) => { a.fromArray(sum, s * 3).normalize().toArray(normal, i * 3) })
      const g = new T.BufferGeometry(), moved = l.position.slice()
      for (let i = 0; i < moved.length; i += 3) { moved[i] -= mid.x; moved[i + 2] -= mid.z }
      g.setAttribute('position', new T.BufferAttribute(moved, 3))
      g.setAttribute('normal', new T.BufferAttribute(normal, 3))
      g.setIndex(new T.BufferAttribute(l.index, 1))
      const sky = visibility({ children: [new T.Mesh(g)] }, 64, mid.y, Math.max(1, span)) as unknown as Uint8Array
      const uv = l.uv.slice()
      for (let i = 0; i < uv.length; i += 2) { uv[i] = (x + uv[i] * j.size) / W; uv[i + 1] = (y + uv[i + 1] * j.size) / H }
      const color = new Float32Array(moved.length)
      for (let i = 0; i < sky.length; i++) color.fill(2 * (0.3 + 0.7 * Math.min(1, sky[i] / 215)), i * 3, i * 3 + 3)
      parts.push({ name: `${j.name}-${level}`, position: [...l.position], uv: [...uv], normal: [...normal], color: [...color], index: [...l.index], pivot: j.pivot })
    })
    x += j.size
    row = Math.max(row, j.size)
  }
  renderer.toneMapping = T.ACESFilmicToneMapping
  await Promise.all([
    fetch('/save/crowd.rgba', { method: 'POST', body: sheet }),
    fetch('/save/crowd.json', { method: 'POST', body: JSON.stringify(parts) }),
  ])
  return parts.map((p) => `${p.name} ${p.index.length / 3}`).join(', ')
}
