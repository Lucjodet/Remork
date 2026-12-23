// Shared access to Bayon's own textures.
// The Bayon project is only ever read. See `bayon` in run.mjs for its path.
import * as T from 'three'
import { textures } from '@bayon/src/masonry'

// occlusion.mjs was written for Node and returns base64. Hand back the bytes.
Object.assign(globalThis, {
  Buffer: { from: (a: ArrayLike<number>) => ({ toString: () => Uint8Array.from(a) }) },
})
let maps: Promise<any> | undefined
export const bayonMaps = () => (maps ??= textures())

export const triangles = (o: T.Object3D) => {
  let n = 0
  o.traverse((c: any) => {
    if (c.isMesh) n += ((c.geometry.index?.count ?? c.geometry.attributes.position.count) / 3) * (c.isInstancedMesh ? c.count : 1)
  })
  return n
}
