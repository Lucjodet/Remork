import * as T from 'three'

/** Collects boxes and draws them all as one instanced mesh. */
export class Boxes {
  private matrices: T.Matrix4[] = []
  private colors: T.Color[] = []
  /** Centre x and z, base y, then width, height, depth and rotation. */
  add(x: number, y: number, z: number, w: number, h: number, d: number, color: number, turn = 0, shade = 1) {
    this.matrices.push(
      new T.Matrix4().compose(
        new T.Vector3(x, y + h / 2, z),
        new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), turn),
        new T.Vector3(w, h, d),
      ),
    )
    this.colors.push(new T.Color(color).multiplyScalar(shade))
  }
  mesh() {
    return instances(new T.BoxGeometry(), new T.MeshLambertMaterial(), this.matrices, this.colors)
  }
}
export function instances(g: T.BufferGeometry, m: T.Material, matrices: T.Matrix4[], colors?: T.Color[]) {
  const mesh = new T.InstancedMesh(g, m, matrices.length)
  matrices.forEach((q, i) => mesh.setMatrixAt(i, q))
  colors?.forEach((c, i) => mesh.setColorAt(i, c))
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  return mesh
}
