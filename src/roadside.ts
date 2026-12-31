// Market stalls and spectators, drawn in two levels of detail.
import * as T from 'three'
import { detail } from './device'
import { clothed, standing, type Bystander, type People } from './people'
import type { Place } from './scenery'
import { behind, stall } from './stalls'
import { outdoors, surface } from './surface'

/** Who each kind of spectator in scenery.ts is; two and five are monks. */
const who: Bystander[] = ['stand0', 'stand1', 'stand2', 'stand3', 'stand4', 'stand2']
const shirts = [0xffffff, 0xd98f6a, 0x8fb2c9, 0xe3c27a, 0xa9bf94, 0xc77f8d, 0xb7a6cf, 0x6f8fa8], robes = [0xc9560c, 0x9c2f0e, 0xd9780f]

export function roadside(people: People, shine: T.Texture, site: { stalls: Place[]; people: Place[] }) {
  const group = new T.Group(), sphere = new T.Sphere(), frustum = new T.Frustum(), clip = new T.Matrix4(), open = outdoors(0.85)
  const wear = clothed(people.party, shine, open), wares = surface(shine, null, open)
  interface Stand { x: number; z: number; matrix: T.Matrix4; face: number; tint: T.Color }
  const at = (p: Place, size = 1) => new T.Matrix4().makeRotationY(p.turn).scale(new T.Vector3(size, size, size)).setPosition(p.x, 0.02, p.z)
  const set = (here: Stand[], shapes: T.BufferGeometry[], material: T.Material, swap: number, big: number) => ({
    here, swap: swap * detail.closer, big,
    levels: shapes.map((g, l) => {
      const m = new T.InstancedMesh(g, material, here.length)
      m.castShadow = m.receiveShadow = true
      m.frustumCulled = false
      if (material === wear) {
        g.setAttribute('who', new T.InstancedBufferAttribute(new Float32Array(here.length), 1))
        m.setColorAt(0, here[0].tint)
        // Up close they carry a coarser set of triangles for the shadow pass.
        const { count } = g.drawRange, total = g.index!.count
        if (!l) {
          m.onBeforeShadow = () => g.setDrawRange(count, total - count)
          m.onAfterShadow = () => g.setDrawRange(0, count)
        }
      }
      group.add(m)
      return m
    }),
  })
  const crowd = new Map<Bystander, Stand[]>(), join = (name: Bystander, s: Stand) => crowd.set(name, [...(crowd.get(name) ?? []), s])
  site.people.forEach((p, i) => {
    const name = who[p.kind], colors = name === 'stand2' ? robes : shirts
    join(name, { x: p.x, z: p.z, matrix: at(p, 0.95 + 0.09 * ((i * 0.618) % 1)), face: i % 20, tint: new T.Color(colors[(i * 3 + p.kind) % colors.length]) })
  })
  site.stalls.forEach((p, i) => {
    const matrix = at(p).multiply(new T.Matrix4().makeTranslation(...behind))
    join(`seller${(i % 2) as 0 | 1}`, { x: p.x, z: p.z, matrix, face: (i >> 1) + 1, tint: new T.Color(shirts[(i * 5 + 1) % shirts.length]) })
  })
  const sets = [
    ...[...crowd].map(([name, here]) => { const { near, far } = standing(people, name, wear); return set(here, [near, far], wear, 21, 1.6) }),
    ...[0, 1, 2].map((kind) => [kind, site.stalls.filter((p) => p.kind === kind)] as const).filter(([, here]) => here.length).map(([kind, here]) =>
      set(here.map((p) => ({ x: p.x, z: p.z, matrix: at(p), face: 0, tint: new T.Color() })), [stall(kind, false), stall(kind, true)], wares, 30, 3)),
  ]
  return {
    group,
    update(camera: T.Camera) {
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      for (const s of sets) {
        const n = [0, 0]
        s.here.forEach((p) => {
          const d = Math.hypot(p.x - camera.position.x, p.z - camera.position.z)
          sphere.center.set(p.x, 1.3, p.z)
          sphere.radius = s.big + (d < 20 ? 3 : 0) // keep nearby shadows
          if (d > 190 || !frustum.intersectsSphere(sphere)) return
          const l = d < s.swap ? 0 : 1, m = s.levels[l], face = m.geometry.attributes.who as T.BufferAttribute | undefined
          if (face) {
            face.setX(n[l], p.face)
            m.setColorAt(n[l], p.tint)
          }
          m.setMatrixAt(n[l]++, p.matrix)
        })
        s.levels.forEach((m, l) => {
          m.count = n[l]
          m.visible = n[l] > 0
          m.instanceMatrix.needsUpdate = true
          if (m.instanceColor) m.instanceColor.needsUpdate = m.geometry.attributes.who.needsUpdate = true
        })
      }
    },
  }
}
