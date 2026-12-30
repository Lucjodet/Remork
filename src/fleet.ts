// The rivals. One remork is posed for each of them in turn, and every moving
// part is drawn once for all five, so a full grid costs about ten draw calls.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clothed, person, places, thrifty, throwing, type People } from './people'
import { contact, surface } from './surface'
import { cartR, chassis, helmet, motion, saddle, seats, type Pose } from './vehicle'
import { hitchBack, tongue } from './remork'
import { plain, type V } from './workshop'

/** People frozen as they sit, as a single mesh with a coarse one for shadows. */
function sitting(people: People, wear: T.Material, who: ['driver' | 'rider0' | 'rider1', V, number, (arms: ReturnType<typeof person>['arms']) => void][]) {
  const near: T.BufferGeometry[] = [], far: T.BufferGeometry[] = []
  for (const [name, at, back, pose] of who) {
    const p = person(people, name, at, back, wear, 1)
    pose(p.arms)
    p.root.updateMatrixWorld(true)
    const loose: T.Object3D[] = name === 'rider0' ? p.arms[0].pieces : []
    for (const o of p.root.children as T.Mesh[]) {
      if (loose.includes(o)) continue
      const g = o.geometry.clone(), all = g.index!, { count } = g.drawRange
      const cut = (from: number, to: number) => { const c = g.clone(); c.setIndex(new T.BufferAttribute((all.array as Uint32Array).slice(from, to), 1)); return c.applyMatrix4(o.matrixWorld) }
      near.push(cut(0, Math.min(count, all.count)))
      if (all.count > count) far.push(cut(count, all.count))
    }
  }
  const mesh = new T.Mesh(mergeGeometries(near))
  thrifty(mesh, mergeGeometries(far))
  return mesh.geometry
}

/** Which faces a party has, as steps along the sheet, and their shirts. */
const faces = [1, 2, 0, 1, 2], shirts = [0xffffff, 0xd9b48a, 0x9db7a0, 0xc98f86, 0xb9a9c9]

export function fleet({ people, shine }: { people: People; shine: T.Texture }, colors: number[]) {
  const group = new T.Group(), many = colors.length
  const paint = surface(shine), wear = clothed(people.faces, shine), behind = -hitchBack - tongue
  plain.on = true
  const frame = chassis(paint, null)
  plain.on = false

  const parts: { nodes: T.Object3D[]; mesh: T.InstancedMesh }[] = []
  const draw = (nodes: T.Object3D[], geometry: T.BufferGeometry, material: T.Material, shadow: boolean) => {
    const mesh = new T.InstancedMesh(geometry, material, many * nodes.length)
    mesh.castShadow = shadow
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    const c = new T.Color()
    for (let i = 0; i < many; i++) nodes.forEach((_, k) => mesh.setColorAt(i * nodes.length + k, material === paint ? c.set(colors[i]) : c.set(shirts[i % shirts.length])))
    // People bring a second, coarser set of triangles for the shadow pass.
    const { start, count } = geometry.drawRange, total = geometry.index?.count ?? 0
    if (material === wear) {
      geometry.setAttribute('who', new T.InstancedBufferAttribute(Float32Array.from(colors, (_, i) => faces[i % faces.length]), 1))
      mesh.onBeforeShadow = () => geometry.setDrawRange(count, total - count)
      mesh.onAfterShadow = () => geometry.setDrawRange(start, count)
    }
    parts.push({ nodes, mesh })
    group.add(mesh)
  }
  // Wheels are one mesh, twenty times over.
  const turning = new Set<T.Object3D>(frame.rolling)
  const wheel = (frame.rolling[0].children[0] as T.Mesh).geometry
  const hubs = frame.rolling.map((w, i) => {
    const hub = new T.Object3D()
    if (i > 1) hub.scale.setScalar(cartR / 0.29)
    w.add(hub)
    return hub
  })
  draw(hubs, wheel, paint, false)
  frame.root.traverse((o) => {
    const m = o as T.Mesh
    if (m.isMesh && !turning.has(m.parent!)) {
      m.geometry.applyMatrix4(m.matrix.compose(m.position, m.quaternion, m.scale))
      draw([m.parent!], m.geometry, m.material as T.Material, m.material !== contact && (m.parent === frame.roll.children[0] || m.parent === frame.body))
    }
  })
  // The man's outer arm is drawn apart from him, so it can throw.
  const thrower = person(people, 'rider0', seats[0], behind, wear, 1), arm = thrower.arms[0], rest = new T.Vector3(-places.rail[0], places.rail[1], places.rail[2])
  frame.body.add(thrower.root)
  for (const o of arm.pieces) draw([o], o.geometry, wear, true)
  const palms = colors.map(() => new T.Vector3()), goal = new T.Vector3(), swung = new T.Vector3()
  const lift = (k: number, x: number, y: number, z: number) => new T.Vector3(k ? x : -x, y, z)
  draw([frame.body], sitting(people, wear, [
    ['rider0', seats[0], behind, () => {}],
    ['rider1', seats[1], behind, (arms) => arms[1].reach(lift(1, 0.3, 0.9, 0.16))],
  ]), wear, true)
  draw([frame.roll], sitting(people, wear, [['driver', saddle, 0, () => {}]]), wear, true)
  plain.on = true
  const top = new T.Vector3(...people.pivots['driver-head-0']).add(new T.Vector3(...saddle)).toArray()
  const hat = helmet(new T.Group(), paint, 0x96170f, top)
  plain.on = false
  draw([frame.roll], (hat.children[0] as T.Mesh).geometry.translate(...top), paint, false)

  const memory = colors.map(motion)
  return {
    group,
    palms,
    triangles: parts.reduce((n, p) => n + ((p.mesh.geometry.index?.count ?? p.mesh.geometry.attributes.position.count) / 3) * p.nodes.length, 0),
    update(poses: Pose[], dt: number) {
      poses.forEach((pose, i) => {
        frame.pose(pose, dt, memory[i])
        const w = throwing(pose.since ?? 9, swung)
        swung.x *= -1
        arm.reach(goal.copy(rest).lerp(swung, w))
        frame.root.updateMatrixWorld(true)
        arm.palm(palms[i])
        for (const { nodes, mesh } of parts) nodes.forEach((n, k) => mesh.setMatrixAt(i * nodes.length + k, n.matrixWorld))
      })
      for (const { nodes, mesh } of parts) {
        // A second player leaves one rival fewer.
        mesh.count = poses.length * nodes.length
        mesh.instanceMatrix.needsUpdate = true
      }
    },
  }
}
