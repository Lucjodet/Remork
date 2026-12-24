// Small kit for building painted metal, cloth and rubber parts. Everything
// added to one part is merged into one mesh per finish.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { sorts } from './surface'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type Finish = keyof typeof sorts
export type V = [number, number, number]
/** One material does every finish; see surface.ts. */
export type Finishes = T.Material

/** Rivals share one mesh per moving part, built plainer. Colours listed here
 *  become the rival's own. */
export const plain = { on: false, dyed: true }
const livery = new Map([[0x96170f, 0.62], [0x7d1a14, 0.5], [0x4f100c, 0.26], [0x16407c, 0.28]])

export class Part {
  readonly group = new T.Group()
  private list: T.BufferGeometry[] = []
  /** Pieces too thin or small to throw a shadow anyone would see. */
  private trim: T.BufferGeometry[] = []
  /** Keep the trim in a mesh of its own, out of the shadow pass. */
  split = false
  constructor(parent: T.Object3D, x = 0, y = 0, z = 0) {
    this.group.position.set(x, y, z)
    parent.add(this.group)
  }
  add(g: T.BufferGeometry, color: number, finish: Finish = 'paint', at: V = [0, 0, 0], turn: V = [0, 0, 0], thin = Infinity) {
    const flat = g.index ? g.toNonIndexed() : g.clone()
    for (const k of Object.keys(flat.attributes)) if (k !== 'position' && k !== 'normal') flat.deleteAttribute(k)
    if (!flat.attributes.normal) flat.computeVertexNormals()
    flat.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...turn)).setPosition(...at))
    const dye = plain.on && plain.dyed ? livery.get(color) : undefined
    const c = dye ? new T.Color(dye, dye, dye) : new T.Color(color), n = flat.attributes.position.count, data = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(data, i * 3)
    flat.setAttribute('color', new T.BufferAttribute(data, 3))
    flat.setAttribute('sort', new T.BufferAttribute(new Float32Array(n).fill(sorts[finish] + (dye ? 10 : 0)), 1))
    flat.computeBoundingBox()
    const small = thin < 0.01 || flat.boundingBox!.getSize(new T.Vector3()).length() < 0.12
    ;(this.split && small ? this.trim : this.list).push(flat)
    return this
  }
  box(at: V, size: V, color: number, finish: Finish = 'paint', turn: V = [0, 0, 0], round = 0.02) {
    if (plain.on) return this.add(new T.BoxGeometry(...size), color, finish, at, turn)
    return this.add(new RoundedBoxGeometry(...size, 2, Math.min(round, Math.min(...size) / 2.02)), color, finish, at, turn)
  }
  tube(points: V[], r: number, color: number, finish: Finish = 'chrome', steps = points.length * 5, sides = 8) {
    if (plain.on) {
      steps = Math.ceil(steps * 0.45)
      sides = 4
    }
    const path = points.length === 2 ? new T.LineCurve3(new T.Vector3(...points[0]), new T.Vector3(...points[1])) : new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    return this.add(new T.TubeGeometry(path, points.length === 2 ? 1 : steps, r, sides), color, finish, undefined, undefined, r)
  }
  rod(a: V, b: V, r0: number, r1: number, color: number, finish: Finish = 'paint', sides = 14) {
    const from = new T.Vector3(...a), to = new T.Vector3(...b), d = to.clone().sub(from)
    const g = new T.CylinderGeometry(r1, r0, d.length(), plain.on ? Math.min(sides, 5) : sides, 1, plain.on)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()))
    return this.add(g, color, finish, from.add(to).multiplyScalar(0.5).toArray() as V, undefined, r0)
  }
  /** Loft rounded cross-sections along Z: [z, y centre, half width, half height, squareness]. */
  loft(rows: [number, number, number, number, number?][], color: number, finish: Finish = 'paint', x = 0, sides = 20) {
    if (plain.on) sides = 10
    const position: number[] = [], index: number[] = []
    rows.forEach(([z, y, w, h, k = 0.6], j) => {
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a)
        position.push(x + Math.sign(c) * Math.abs(c) ** k * w, y + Math.sign(s) * Math.abs(s) ** k * h, z)
        if (i && j) {
          const v = j * (sides + 1) + i
          index.push(v - sides - 2, v - sides - 1, v - 1, v - 1, v - sides - 1, v)
        }
      }
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    return this.add(g, color, finish)
  }
  /** A surface from a function of two numbers between 0 and 1. */
  sheet(n: number, m: number, at: (u: number, v: number) => V, color: number, finish: Finish = 'paint') {
    const position: number[] = [], index: number[] = []
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      position.push(...at(i / n, j / m))
      if (i && j) {
        const v = i * (m + 1) + j
        index.push(v - m - 2, v - m - 1, v - 1, v - 1, v - m - 1, v)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    return this.add(g, color, finish)
  }
  build(kit: Finishes) {
    const m = new T.Mesh(mergeGeometries(this.list), kit)
    m.castShadow = m.receiveShadow = true
    this.group.add(m)
    if (this.trim.length) {
      const fine = new T.Mesh(mergeGeometries(this.trim), kit)
      fine.receiveShadow = true
      this.group.add(fine)
    }
    this.list = []
    this.trim = []
    return this.group
  }
}
export function wheel(p: Part, r: number, wide: number, spokes: number, rim = 0xc9c9c6) {
  if (plain.on) {
    p.add(new T.TorusGeometry(r - wide, wide, 5, 18).rotateY(Math.PI / 2), 0x141312, 'rubber')
    p.add(new T.TorusGeometry(r - wide * 1.9, wide * 0.42, 4, 18).rotateY(Math.PI / 2).scale(1.9, 1, 1), rim, 'chrome')
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI, l = r - wide * 2
      p.rod([0, -Math.cos(a) * l, -Math.sin(a) * l], [0, Math.cos(a) * l, Math.sin(a) * l], 0.007, 0.007, 0xd5d5d0, 'chrome', 3)
    }
    return
  }
  p.add(new T.TorusGeometry(r - wide, wide, 12, 36).rotateY(Math.PI / 2), 0x141312, 'rubber')
  p.add(new T.TorusGeometry(r - wide * 1.9, wide * 0.42, 8, 32).rotateY(Math.PI / 2).scale(1.9, 1, 1), rim, 'chrome')
  p.add(new T.CylinderGeometry(0.055, 0.055, wide * 2.1, 14).rotateZ(Math.PI / 2), 0x8d8d8a, 'chrome')
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2, b = a + (i % 2 ? 0.32 : -0.32), s = i % 2 ? 1 : -1, l = r - wide * 1.9
    p.rod([s * wide * 0.8, Math.cos(a) * 0.05, Math.sin(a) * 0.05], [0, Math.cos(b) * l, Math.sin(b) * l], 0.0045, 0.0045, 0xd5d5d0, 'chrome', 4)
  }
}
