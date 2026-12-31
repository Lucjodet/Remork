// Market stalls: a table of fruit under a big umbrella. The baskets hold the same
// fruit that sellers hand to passengers.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { kinds } from './fruit'
import { cos, PI, random, sin, TAU } from './math'
import { shapes } from './orchard'
import { sorts } from './surface'
import { Part, plain, type V } from './workshop'

const looks = [
  { roof: 0x1f6f86, cloth: 0x2b7f8c }, { roof: 0xb8481c, cloth: 0xa83a22 }, { roof: 0x2f6b3c, cloth: 0x3f7a3a },
]
const cream = 0xe6dcc4, wood = 0x6d4526, cane = 0xb08a52
/** Table top, and the middle of the umbrella. */
const top = 0.8, pole: V = [0, 0, -0.12], R = 1.42, high = 2.5

/** Where the seller stands, facing the road. */
export const behind: V = [0.42, 0, -0.62]

export function stall(kind: number, few: boolean) {
  const p = new Part(new T.Group()), rnd = random(40 + kind), look = looks[kind]
  Object.assign(plain, { on: few, dyed: false })
  // Table: four legs, rails and planks that do not quite match
  for (const x of [-0.82, 0.82]) for (const z of [-0.3, 0.3]) p.box([x, 0.375, z], [0.07, 0.75, 0.07], wood, 'wood')
  for (const z of [-0.3, 0.3]) p.box([0, 0.69, z], [1.6, 0.09, 0.035], wood, 'wood')
  if (!few) for (const x of [-0.82, 0.82]) p.box([x, 0.22, 0], [0.04, 0.05, 0.6], wood, 'wood')
  const planks = few ? 1 : 6
  for (let i = 0; i < planks; i++) p.box([0.012 * (rnd() - 0.5), top - 0.02 - 0.004 * rnd(), -0.42 + (0.84 / planks) * (i + 0.5)], [1.86, 0.035, 0.84 / planks - (few ? 0 : 0.007)], [0x7a4f2c, 0x86592f, 0x6f4728][i % 3], 'wood', [0, 0, 0], 0.006)
  // A cloth over the front, hanging in soft folds
  p.sheet(few ? 8 : 44, few ? 2 : 7, (u, v) => {
    const x = (u - 0.5) * 1.78, drop = Math.max(0, v - 0.35) / 0.65
    return [x, v < 0.35 ? top + 0.004 : top + 0.002 - 0.4 * drop, v < 0.35 ? 0.16 + v * 0.8 : 0.445 + 0.02 * drop * sin(u * 46 + 2 * sin(u * 9)) + 0.012 * drop]
  }, look.cloth, 'fabric')
  p.sheet(few ? 8 : 44, 1, (u, v) => [(u - 0.5) * 1.78, top - 0.33 - 0.05 * v, 0.449 + 0.012 + 0.017 * sin(u * 46 + 2 * sin(u * 9))], cream, 'fabric')
  // Crates of more fruit below
  for (const [x, turn] of few ? [] : [[-0.45, 0.1], [0.38, -0.16]]) {
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
      const y = 0.05 + i * 0.1, a = [x + s * 0.17 * sin(turn), y, s * 0.17 * cos(turn)] as V
      p.box(a, [0.5, 0.075, 0.014], cane, 'wood', [0, turn, 0], 0.003)
      p.box([x + s * 0.25 * cos(turn), y, -s * 0.25 * sin(turn)], [0.014, 0.075, 0.34], cane, 'wood', [0, turn, 0], 0.003)
    }
    p.box([x, 0.02, 0], [0.5, 0.02, 0.34], wood, 'wood', [0, turn, 0], 0.003)
  }

  // Umbrella: eight panels, sagging between the ribs, with a scalloped edge
  p.rod(pole, [pole[0], high, pole[2]], 0.027, 0.022, 0x9a7442, 'wood', 10)
  p.add(new T.SphereGeometry(0.04, few ? 6 : 12, few ? 4 : 8), 0x9a7442, 'wood', [pole[0], high + 0.03, pole[2]])
  p.add(new T.CylinderGeometry(0.24, 0.27, 0.09, few ? 8 : 20), 0x8b8578, 'cloth', [pole[0], 0.045, pole[2]])
  const canopy = (a: number, v: number, k: number): V => {
    const slack = sin(k * PI), r = R * v * (1 - 0.055 * slack * v)
    return [pole[0] + sin(a) * r, high - 0.5 * v ** 1.45 - 0.05 * slack * v * (1.3 - v) * 2, pole[2] + cos(a) * r]
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, w = TAU / 8, color = i % 2 ? cream : look.roof
    p.sheet(few ? 2 : 9, few ? 2 : 9, (k, v) => canopy(a + k * w, 0.02 + 0.98 * v, k), color, 'cloth')
    p.sheet(few ? 2 : 12, few ? 1 : 3, (k, v) => { const [x, y, z] = canopy(a + k * w, 1, k); return [x + sin(a + k * w) * 0.008 * v, y - v * (0.1 + 0.055 * sin(k * PI) + 0.012 * sin(k * 19 + i)), z + cos(a + k * w) * 0.008 * v] }, i % 2 ? look.roof : cream, 'cloth')
    if (few) continue
    p.tube([0.03, 0.35, 0.7, 1].map((v) => { const [x, y, z] = canopy(a, v, 0); return [x, y - 0.012, z] as V }), 0.007, 0x7a5a34, 'wood', 6, 5)
    const [x, y, z] = canopy(a, 0.52, 0)
    p.rod([pole[0], high - 0.55, pole[2]], [x, y - 0.015, z], 0.006, 0.006, 0x7a5a34, 'wood', 5)
  }

  // Three baskets, each heaped with one kind of fruit
  const pile: T.BufferGeometry[] = [], fruit = shapes(true)
  const heap = (id: (typeof kinds)[number], at: V, turn: V, size: number) => {
    const g = fruit[id].clone().applyMatrix4(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...turn)), new T.Vector3(size, size, size)))
    g.setAttribute('sort', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(sorts.plastic), 1))
    pile.push(g)
  }
  kinds.forEach((_, n) => {
    const id = kinds[(n + kind) % 3], x = -0.58 + n * 0.58, z = 0.03, size = id === 'mango' ? 0.6 : id === 'coconut' ? 0.8 : 0.66, s = size * 0.1
    p.add(new T.LatheGeometry([[0, 0], [0.16, 0], [0.2, 0.045], [0.235, 0.1], [0.225, 0.1], [0.19, 0.05], [0, 0.03]].map(([r, y]) => new T.Vector2(r, y)), few ? 9 : 26), cane, 'wood', [x, top, z])
    if (!few) for (const [r, y] of [[0.178, 0.02], [0.207, 0.05], [0.226, 0.08], [0.238, 0.104]]) p.add(new T.TorusGeometry(r, 0.0085, 5, 26).rotateX(PI / 2), 0x94713f, 'wood', [x, top + y, z])
    const rings = few ? [[1, 0, 0.05], [5, 0.125, 0.02]] : [[8, 0.155, 0.095], [6, 0.1, 0.13], [4, 0.062, 0.175], [1, 0, 0.215]]
    for (const [many, r, y] of rings) for (let i = 0; i < many; i++) {
      const a = (i / many) * TAU + r * 20 + 0.3 * rnd()
      heap(id, [x + sin(a) * r, top + y + (few ? 0.06 : 0) + 0.01 * rnd() + s * 0.25, z + cos(a) * r], id === 'coconut' ? [0.3 * rnd(), a, 0.3 * rnd()] : [1.2 * rnd() + 0.9, TAU * rnd(), rnd()], size * (few ? 1.35 : 1) * (0.92 + 0.14 * rnd()))
    }
  })
  if (!few) for (let i = 0; i < 9; i++) heap(kinds[(kind + 1) % 3], [(i < 5 ? -0.45 : 0.38) + 0.32 * (rnd() - 0.5), 0.19 + 0.08 * rnd(), 0.2 * (rnd() - 0.5)], [rnd() * 3, rnd() * 6, 0], 0.72)
  const g = p.build(new T.MeshBasicMaterial()).children[0] as T.Mesh
  Object.assign(plain, { on: false, dyed: true })
  return rested([g.geometry, ...pile])
}

/** Join parts that stay where they were built, for the material in surface.ts. */
export function rested(list: T.BufferGeometry[]) {
  const g = mergeGeometries(list), p = g.attributes.position, rest = new Float32Array(p.count * 4)
  for (let i = 0; i < p.count; i++) rest.set([p.getX(i), p.getY(i), p.getZ(i), 1], i * 4)
  g.setAttribute('rest', new T.BufferAttribute(rest, 4))
  return g
}
