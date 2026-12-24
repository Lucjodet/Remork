// Market stalls and spectators, drawn in two levels of detail.
import * as T from 'three'
import { detail } from './device'
import type { loadCrowd } from './library'
import type { Place } from './scenery'

type Crowd = Awaited<ReturnType<typeof loadCrowd>>
export function roadside(crowd: Crowd, site: { stalls: Place[]; people: Place[] }) {
  const group = new T.Group(), sphere = new T.Sphere(), frustum = new T.Frustum(), clip = new T.Matrix4()
  const sets = ([['stall', site.stalls, 30], ['stand', site.people, 17]] as const).flatMap(([name, places, swap]) =>
    [...new Set(places.map((p) => p.kind))].map((kind) => {
      const here = places.filter((p) => p.kind === kind)
      const matrices = here.map((p, i) => {
        const s = name === 'stand' ? 0.95 + 0.09 * ((i * 0.618) % 1) : 1
        return new T.Matrix4().makeRotationY(p.turn).scale(new T.Vector3(s, s, s)).setPosition(p.x, 0.02, p.z)
      })
      const levels = [0, 1].map((l) => {
        const m = new T.InstancedMesh(crowd.parts[`${name}-${kind}-${l}`], crowd.material, here.length)
        m.castShadow = m.receiveShadow = true
        m.frustumCulled = false
        group.add(m)
        return m
      })
      return { here, matrices, levels, swap: swap * detail.closer, big: name === 'stall' ? 3 : 1.6 }
    }),
  )
  return {
    group,
    update(camera: T.Camera) {
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      for (const s of sets) {
        const n = [0, 0]
        s.here.forEach((p, i) => {
          const d = Math.hypot(p.x - camera.position.x, p.z - camera.position.z)
          sphere.center.set(p.x, 1.3, p.z)
          sphere.radius = s.big + (d < 20 ? 3 : 0) // keep nearby shadows
          if (d > 190 || !frustum.intersectsSphere(sphere)) return
          const l = d < s.swap ? 0 : 1
          s.levels[l].setMatrixAt(n[l]++, s.matrices[i])
        })
        s.levels.forEach((m, l) => {
          m.count = n[l]
          m.visible = n[l] > 0
          m.instanceMatrix.needsUpdate = true
        })
      }
    },
  }
}
