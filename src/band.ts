// A band beside the north gallery, like the ones that play near the temples:
// xylophone, fiddle, drums and cymbals under a thatched shelter. Their hands
// move in the vertex shader, so the whole group is three draws.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { loadCrowd } from './library'
import { atan2, cos, PI, sin } from './math'
import { at, course, point, spacing } from './track'
import { Part, type V } from './workshop'

type Crowd = Awaited<ReturnType<typeof loadCrowd>>
const [s, side] = course.band, here = at(s / spacing)
/** Where they sit: behind the rail, facing the road. */
export const stage = { ...point(s, side * (here.half + here.verge + 2.7)), turn: atan2(-side * here.tz, side * here.tx), radius: 3.1 }

const time = { value: 0 }
/** How a piece moves: about `hinge`, by angles around X and Y. A strike is a
 *  quick dip, a sway is even; `rate` is in beats of the tune. */
interface Move { hinge: V; x?: number; y?: number; phase?: number; rate?: number; strike?: boolean }
function moving(g: T.BufferGeometry, m?: Move) {
  const n = g.attributes.position.count, hinge = new Float32Array(n * 3), move = new Float32Array(n * 4)
  if (m) for (let i = 0; i < n; i++) {
    hinge.set(m.hinge, i * 3)
    move.set([m.x ?? 0, m.y ?? 0, m.phase ?? 0, (m.rate ?? 1) * (m.strike ? -1 : 1)], i * 4)
  }
  g.setAttribute('hinge', new T.BufferAttribute(hinge, 3))
  g.setAttribute('move', new T.BufferAttribute(move, 4))
  return g
}
function lively(m: T.MeshLambertMaterial) {
  m.onBeforeCompile = (s) => {
    s.uniforms.time = time
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float time; attribute vec3 hinge; attribute vec4 move;
        mat3 swing() {
          // About two beats a second, as in the recording.
          float w = sin(time * 6.2 * abs(move.w) + move.z);
          if (move.w < 0.) w = pow(max(w, 0.), 3.);
          float a = move.x * w, b = move.y * w;
          return mat3(cos(b), 0., -sin(b), 0., 1., 0., sin(b), 0., cos(b)) * mat3(1., 0., 0., 0., cos(a), sin(a), 0., -sin(a), cos(a));
        }`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nmat3 turning = swing(); objectNormal = turning * objectNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = hinge + turning * (transformed - hinge);')
  }
  return m
}

const bamboo = 0xb99a5e, straw = 0xa88d58, wood = 0x5d3420, dark = 0x3a2116, gold = 0xd8a03a, hide = 0xd9c7a2, crimson = 0x7a1c19, cream = 0xe9dcc0
/** Everything one player wears, holds and plays. */
function shelter() {
  const pieces: T.BufferGeometry[] = [], kit = new T.MeshBasicMaterial()
  /** Build some parts that share one movement. */
  const make = (fill: (p: Part) => void, m?: Move) => {
    const p = new Part(new T.Group())
    fill(p)
    const g = (p.build(kit).children[0] as T.Mesh).geometry
    g.deleteAttribute('sort')
    pieces.push(moving(g, m))
  }
  make((p) => {
    // Bamboo platform with a woven mat
    for (let i = 0; i < 15; i++) p.rod([-2.3 + i * 0.3286, 0.42, -1.15], [-2.3 + i * 0.3286, 0.42, 0.3], 0.028, 0.028, i % 3 ? bamboo : 0xa98a4f, 'cloth', 6)
    p.box([0, 0.462, -0.42], [4.55, 0.025, 1.4], 0x8f3a2a, 'cloth')
    for (const z of [-1.0, 0.16]) p.box([0, 0.477, z], [4.5, 0.012, 0.09], 0xe0b04a, 'cloth')
    for (const x of [-2.15, -0.7, 0.7, 2.15]) for (const z of [-1.08, 0.2]) p.rod([x, 0, z], [x, 0.4, z], 0.04, 0.04, wood, 'cloth', 7)
    // Shelter: four posts, a ridge and two slopes of thatch in courses
    for (const x of [-2.45, 2.45]) {
      for (const z of [-1.3, 0.75]) p.rod([x, 0, z], [x, 2.45, z], 0.05, 0.042, bamboo, 'cloth', 8)
      p.rod([x, 2.42, -1.55], [x, 2.42, 1.0], 0.035, 0.035, bamboo, 'cloth', 6)
    }
    for (const side of [-1, 1]) for (let k = 0; k < 5; k++) {
      const t = (k + 0.5) / 5, z = -0.275 + side * (0.08 + 1.42 * t), y = 3.12 - 0.75 * t
      p.box([0, y, z], [5.5 - (k % 2) * 0.06, 0.07, 0.42], [straw, 0x9a7f4b, 0xb2965f][k % 3], 'cloth', [side * 0.5, 0, 0])
    }
    p.rod([-2.75, 3.16, -0.275], [2.75, 3.16, -0.275], 0.085, 0.085, 0x8d7443, 'cloth', 8)

    // Roneat: 21 bamboo bars slung over a boat-shaped case
    const rx = -1.65, rz = 0.72
    const hull: V[] = [-1, -0.5, 0, 0.5, 1].map((u) => [rx + u * 0.62, 0.57 + 0.13 * u * u, rz])
    p.tube(hull, 0.085, wood, 'cloth', 16, 8)
    for (const u of [-1, 1]) p.box([rx + u * 0.64, 0.66, rz], [0.035, 0.24, 0.2], gold, 'cloth')
    for (let i = 0; i < 21; i++) {
      const u = (i - 10) / 10
      p.box([rx + u * 0.57, 0.685 + 0.11 * u * u, rz], [0.045, 0.018, 0.34 - 0.006 * i], i % 2 ? 0x7a4a26 : 0x8a5730, 'cloth', [0, 0, 0.36 * u])
    }
    p.rod([rx, 0, rz], [rx, 0.5, rz], 0.15, 0.05, wood, 'cloth', 10)

    // Skor: two barrel drums leaning towards the player
    for (const x of [1.42, 1.9]) {
      p.add(new T.LatheGeometry([[0.13, -0.24], [0.18, -0.12], [0.195, 0], [0.18, 0.12], [0.15, 0.22], [0.15, 0.235]].map(([r, y]) => new T.Vector2(r, y)), 16), crimson, 'cloth', [x, 0.46, 0.74], [-0.3, 0, 0])
      p.add(new T.CylinderGeometry(0.148, 0.148, 0.02, 16), hide, 'cloth', [x, 0.46 + 0.232 * cos(0.3), 0.74 - 0.232 * sin(0.3)], [-0.3, 0, 0])
      p.add(new T.TorusGeometry(0.15, 0.014, 5, 16).rotateX(PI / 2), gold, 'cloth', [x, 0.46 + 0.215 * cos(0.3), 0.74 - 0.215 * sin(0.3)], [-0.3, 0, 0])
      for (const d of [-0.12, 0.12]) p.rod([x + d * 1.3, 0, 0.74 + d], [x - d * 0.6, 0.34, 0.74 - d * 0.4], 0.018, 0.018, dark, 'cloth', 5)
    }
    // A bowl for tips, with flowers beside it
    p.add(new T.CylinderGeometry(0.17, 0.1, 0.12, 14), gold, 'cloth', [0.15, 0.07, 1.15])
    for (let i = 0; i < 7; i++) p.add(new T.SphereGeometry(0.045, 6, 5), [0xe8b83a, 0xd9662c, 0xf0e2c2][i % 3], 'cloth', [0.42 + 0.07 * cos(i * 2.4), 0.1 + 0.03 * (i % 2), 1.12 + 0.07 * sin(i * 2.4)])

    // Tro: a two-stringed fiddle held upright on the knee
    p.rod([-0.38, 0.72, 0.4], [-0.36, 1.52, 0.34], 0.014, 0.011, dark, 'cloth', 7)
    p.add(new T.CylinderGeometry(0.062, 0.05, 0.13, 12).rotateX(PI / 2), 0x6e4526, 'cloth', [-0.38, 0.76, 0.42])
    p.add(new T.CylinderGeometry(0.058, 0.058, 0.008, 12).rotateX(PI / 2), hide, 'cloth', [-0.38, 0.76, 0.488])
    for (const y of [1.36, 1.43]) p.rod([-0.365, y, 0.35], [-0.365, y + 0.02, 0.23], 0.009, 0.013, wood, 'cloth', 5)
    // Checked scarves
    for (const [x, c] of [[-1.65, crimson], [-0.55, 0x2f5a6e], [0.55, crimson], [1.65, 0x4d6b3a]] as const) {
      p.add(new T.TorusGeometry(0.088, 0.027, 6, 14).rotateX(PI / 2 + 0.3), c, 'cloth', [x, 1.055, 0.0])
      p.box([x + 0.06, 0.94, 0.125], [0.065, 0.2, 0.02], c, 'cloth', [-0.12, 0, 0.1])
      p.box([x + 0.06, 0.865, 0.134], [0.067, 0.025, 0.022], cream, 'cloth', [-0.12, 0, 0.1])
    }
  })
  return { pieces, make }
}

/** Take off the passenger's backpack: every face well behind the spine. */
function bare(g: T.BufferGeometry) {
  const z = g.attributes.position, from = g.index!.array, keep: number[] = []
  for (let i = 0; i < from.length; i += 3) if ([0, 1, 2].some((k) => z.getZ(from[i + k]) > -0.15)) keep.push(from[i], from[i + 1], from[i + 2])
  g.setIndex(keep)
}

export function band(crowd: Crowd) {
  const group = new T.Group(), { pieces, make } = shelter(), people: T.BufferGeometry[] = []
  /** Seat a player: `lift` raises each arm from the knees, `play` moves it. */
  const player = (x: number, who: 0 | 1, shirt: number, lift: [V, V], play: [Omit<Move, 'hinge'>, Omit<Move, 'hinge'>]) => {
    const seat = new T.Vector3(x, 0.55, 0), name = `rider${who}`, dye = new T.Color(shirt).multiplyScalar(2.6)
    const place = (id: string, turn: V, m?: Omit<Move, 'hinge'>, color?: T.Color) => {
      const pivot = new T.Vector3(...crowd.pivots[`${name}-${id}-0`]).add(seat)
      const g = crowd.parts[`${name}-${id}-0`].clone()
      if (id === 'body') bare(g)
      g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...turn)).setPosition(pivot))
      if (color) {
        const c = g.attributes.color
        for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * color.r, c.getY(i) * color.g, c.getZ(i) * color.b)
      }
      people.push(moving(g, m && { ...m, hinge: pivot.toArray() as V }))
      return pivot
    }
    place('body', [0, 0, 0], undefined, dye)
    place('head', [0.12, 0, 0], { y: 0.16, x: 0.05, phase: x * 2, rate: 0.25 })
    return lift.map((turn, k) => place(`arm${k}`, turn, play[k]))
  }
  const strike = (x: number, phase: number, rate = 1) => ({ x, phase, rate, strike: true })
  const xylo = player(-1.65, 0, 0xd8c8b0, [[-0.42, 0.1, 0], [-0.42, -0.1, 0]], [strike(-0.16, 0, 2), strike(-0.16, PI, 2)])
  const fiddle = player(-0.55, 1, 0xe4c79c, [[-0.55, 0.16, 0], [-1.05, -0.2, 0]], [{ y: 0.24, rate: 0.5 }, { x: 0.03, rate: 0.5 }])
  const chhing = player(0.55, 0, 0xc9a98a, [[-0.62, 0.42, 0], [-0.62, -0.42, 0]], [strike(-0.12, 0), strike(0.1, 0)])
  const drums = player(1.65, 1, 0xb9c4a8, [[-0.4, 0, 0], [-0.4, 0, 0]], [strike(-0.42, 0), strike(-0.42, PI)])
  // What the hands hold moves with them.
  const hand = (p: T.Vector3, x: number, y: number, z: number): V => [p.x + x, p.y + y, p.z + z]
  xylo.forEach((h, k) => make((p) => {
    p.rod(hand(h, 0, -0.17, 0.5), hand(h, (k ? -1 : 1) * 0.04, -0.23, 0.76), 0.006, 0.005, cream, 'cloth', 5)
    p.add(new T.SphereGeometry(0.02, 7, 5), crimson, 'cloth', hand(h, (k ? -1 : 1) * 0.04, -0.23, 0.77))
  }, { ...strike(-0.16, k * PI, 2), hinge: h.toArray() as V }))
  make((p) => p.rod(hand(fiddle[0], -0.22, -0.12, 0.5), hand(fiddle[0], 0.5, -0.2, 0.46), 0.007, 0.005, wood, 'cloth', 5), { y: 0.24, rate: 0.5, hinge: fiddle[0].toArray() as V })
  chhing.forEach((h, k) => make((p) => p.add(new T.CylinderGeometry(0.012, 0.042, 0.03, 12).rotateX(k ? 0 : PI), gold, 'cloth', hand(h, (k ? -1 : 1) * 0.17, k ? -0.03 : -0.08, 0.49)), { ...strike(k ? 0.1 : -0.12, 0), hinge: h.toArray() as V }))
  drums.forEach((h, k) => make((p) => p.rod(hand(h, 0, -0.17, 0.44), hand(h, 0, -0.17, 0.74), 0.011, 0.008, bamboo, 'cloth', 6), { ...strike(-0.42, k * PI), hinge: h.toArray() as V }))

  const things = new T.Mesh(mergeGeometries(pieces), lively(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })))
  const sheet = crowd.material.map!
  const players = new T.Mesh(mergeGeometries(people), lively(new T.MeshLambertMaterial({ map: sheet, vertexColors: true })))
  for (const m of [things, players]) m.castShadow = m.receiveShadow = true
  group.add(things, players, board())
  group.position.set(stage.x, 0, stage.z)
  group.rotation.y = stage.turn
  return {
    group,
    update(camera: T.Camera, now: number) {
      time.value = now
      group.visible = Math.hypot(camera.position.x - stage.x, camera.position.z - stage.z) < 130
    },
  }
}
/** "Khmer music", on a board under the eave. */
function board() {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 112
  const x = c.getContext('2d')!
  x.fillStyle = '#7c1f1a'
  x.fillRect(0, 0, 512, 112)
  x.strokeStyle = '#e2ad47'
  x.lineWidth = 6
  x.strokeRect(8, 8, 496, 96)
  x.font = '600 58px "Khmer Sangam MN", "Khmer MN", "Leelawadee UI", "Noto Sans Khmer", sans-serif'
  x.textAlign = 'center'
  x.fillStyle = '#f4dfae'
  x.fillText('តន្ត្រីខ្មែរ', 256, 72)
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  const m = new T.Mesh(new T.PlaneGeometry(1.6, 0.35), new T.MeshLambertMaterial({ map: t }))
  m.position.set(0, 2.17, 1.06)
  return m
}
