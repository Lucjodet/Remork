// A band beside the north gallery, like the ones that play near the temples:
// xylophone, fiddle, drums and cymbals under a thatched shelter. Their hands
// move in the vertex shader, so the whole group is three draws.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { atan2, cos, PI, random, sin } from './math'
import { clothed, person, still, thrifty, type People } from './people'
import { rested } from './stalls'
import { outdoors, surface } from './surface'
import { at, course, point, spacing } from './track'
import { Part, type V } from './workshop'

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
/** Add that movement to one of the game's materials. */
function lively<M extends T.Material>(m: M) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey() + '-band'
  m.customProgramCacheKey = () => key
  m.onBeforeCompile = (s, renderer) => {
    before.call(m, s, renderer)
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
/** The shelter and the instruments that stay put. */
function shelter() {
  const pieces: T.BufferGeometry[] = [], kit = new T.MeshBasicMaterial(), rnd = random(77)
  /** Build some parts that share one movement. */
  const make = (fill: (p: Part) => void, m?: Move) => {
    const p = new Part(new T.Group())
    fill(p)
    pieces.push(moving((p.build(kit).children[0] as T.Mesh).geometry, m))
  }
  /** A bamboo pole, with its joints. */
  const cane = (p: Part, a: V, b: V, r: number, color = bamboo) => {
    p.rod(a, b, r, r * 0.92, color, 'wood', 10)
    const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    for (let d = 0.2; d < long - 0.05; d += 0.34) {
      const k = d / long, mid = a.map((v, i) => v + (b[i] - v) * k) as V, to = a.map((v, i) => v + (b[i] - v) * (k + 0.012 / long)) as V
      p.rod(mid, to, r * 1.12, r * 1.12, 0x8a6f3c, 'wood', 10)
    }
  }
  make((p) => {
    // Bamboo platform with a woven mat
    for (let i = 0; i < 42; i++) p.rod([-2.3 + i * 0.1122, 0.42, -1.15 - 0.03 * rnd()], [-2.3 + i * 0.1122, 0.42, 0.3 + 0.03 * rnd()], 0.027, 0.025, [bamboo, 0xa98a4f, 0xc2a76c][i % 3], 'wood', 7)
    for (const z of [-1.0, 0.18]) cane(p, [-2.35, 0.37, z], [2.35, 0.37, z], 0.035)
    p.box([0, 0.457, -0.42], [4.55, 0.018, 1.4], 0x8f3a2a, 'fabric')
    for (const z of [-1.0, -0.92, 0.08, 0.16]) p.box([0, 0.4665, z], [4.5, 0.004, 0.035], 0xe0b04a, 'fabric')
    for (const x of [-2.15, -0.7, 0.7, 2.15]) for (const z of [-1.08, 0.2]) p.rod([x, 0, z], [x, 0.36, z], 0.045, 0.04, wood, 'wood', 10)
    // Shelter: four posts, rafters, and two slopes of thatch in ragged courses
    for (const x of [-2.45, 2.45]) {
      for (const z of [-1.3, 0.75]) cane(p, [x, 0, z], [x, 2.45, z], 0.048)
      cane(p, [x, 2.42, -1.55], [x, 2.42, 1.0], 0.035)
    }
    for (const x of [-2.45, -1.2, 0, 1.2, 2.45]) for (const side of [-1, 1]) cane(p, [x, 3.06, -0.275], [x, 2.36, -0.275 + side * 1.42], 0.024)
    for (const side of [-1, 1]) {
      for (const t of [0.3, 0.62, 0.93]) cane(p, [-2.65, 3.07 - 0.72 * t, -0.275 + side * 1.42 * t], [2.65, 3.07 - 0.72 * t, -0.275 + side * 1.42 * t], 0.018)
      p.sheet(1, 1, (u, v) => [(u - 0.5) * 5.4, 3.12 - 0.76 * v, -0.275 + side * 1.5 * v], 0x7d683a, 'wood')
      for (let k = 6; k >= 0; k--) for (let i = 0; i < 130; i++) {
        const x = (i / 129 - 0.5) * 5.42 + 0.03 * (rnd() - 0.5), t0 = k / 7, t1 = (k + 1.35) / 7 + 0.045 * (rnd() - 0.5), w = 0.026 + 0.012 * rnd(), slip = 0.05 * (rnd() - 0.5), up = 0.045 + 0.02 * rnd()
        p.sheet(1, 1, (u, v) => { const t = t0 + (t1 - t0) * v; return [x + (u - 0.5) * 2 * w * (1 - 0.45 * v) + slip * v, 3.12 - 0.76 * t + 0.012 + up * v, -0.275 + side * (1.5 * t + 0.03)] }, [straw, 0x9a7f4b, 0xb2965f, 0x8c7446][Math.floor(rnd() * 4)], 'wood')
      }
    }
    p.rod([-2.75, 3.15, -0.275], [2.75, 3.15, -0.275], 0.085, 0.085, 0x8d7443, 'wood', 12)
    for (let x = -2.6; x < 2.7; x += 0.4) p.add(new T.TorusGeometry(0.088, 0.012, 5, 14).rotateY(PI / 2), 0x5e4a26, 'wood', [x, 3.15, -0.275])

    // Roneat: 21 bamboo bars slung over a boat-shaped case
    const rx = -1.65, rz = 0.72
    p.sheet(28, 12, (u, v) => {
      const k = u * 2 - 1, a = PI * v, lift = 0.13 * k * k
      return [rx + k * 0.63, 0.635 + lift - 0.17 * sin(a) * (1 - 0.35 * k * k), rz + cos(a) * 0.1]
    }, wood, 'wood')
    for (const u of [-1, 1]) {
      p.box([rx + u * 0.64, 0.69, rz], [0.03, 0.27, 0.21], wood, 'wood', [0, 0, -0.12 * u])
      p.box([rx + u * 0.657, 0.69, rz], [0.006, 0.2, 0.15], gold, 'alloy', [0, 0, -0.12 * u])
    }
    for (const d of [-0.09, 0.09]) p.tube([-1, -0.5, 0, 0.5, 1].map((u) => [rx + u * 0.6, 0.675 + 0.11 * u * u, rz + d] as V), 0.004, cream, 'fabric', 20, 5)
    for (let i = 0; i < 21; i++) {
      const u = (i - 10) / 10
      p.box([rx + u * 0.57, 0.685 + 0.11 * u * u, rz], [0.045, 0.018, 0.34 - 0.006 * i], i % 2 ? 0x7a4a26 : 0x8a5730, 'wood', [0, 0, 0.36 * u], 0.007)
    }
    p.add(new T.LatheGeometry([[0.17, 0], [0.17, 0.03], [0.12, 0.06], [0.05, 0.2], [0.05, 0.36], [0.1, 0.48]].map(([r, y]) => new T.Vector2(r, y)), 24), wood, 'wood', [rx, 0, rz])

    // Skor: two barrel drums leaning towards the player
    for (const x of [1.42, 1.9]) {
      const up = (d: number): V => [x, 0.46 + d * cos(0.3), 0.74 - d * sin(0.3)], lean: V = [-0.3, 0, 0]
      p.add(new T.LatheGeometry([[0.13, -0.24], [0.16, -0.18], [0.18, -0.12], [0.192, -0.05], [0.195, 0.01], [0.186, 0.09], [0.168, 0.17], [0.15, 0.235]].map(([r, y]) => new T.Vector2(r, y)), 32), crimson, 'wood', up(0), lean)
      p.add(new T.CylinderGeometry(0.149, 0.152, 0.014, 32), hide, 'plastic', up(0.236), lean)
      p.add(new T.TorusGeometry(0.152, 0.009, 8, 32).rotateX(PI / 2), gold, 'alloy', up(0.212), lean)
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * PI * 2, stud = new T.SphereGeometry(0.0075, 6, 5).translate(sin(a) * 0.161, 0.19, cos(a) * 0.161)
        p.add(stud, gold, 'alloy', up(0), lean)
      }
      for (const d of [-0.12, 0.12]) p.rod([x + d * 1.3, 0, 0.74 + d], [x - d * 0.6, 0.34, 0.74 - d * 0.4], 0.018, 0.018, dark, 'wood', 8)
    }
    // A brass bowl for tips, with marigolds beside it
    p.add(new T.LatheGeometry([[0, 0], [0.09, 0], [0.09, 0.012], [0.13, 0.04], [0.165, 0.09], [0.175, 0.125], [0.168, 0.125], [0.12, 0.045], [0, 0.03]].map(([r, y]) => new T.Vector2(r, y)), 32), gold, 'alloy', [0.15, 0.005, 1.15])
    for (let i = 0; i < 9; i++) {
      const at: V = [0.44 + 0.085 * cos(i * 2.4), 0.03 + 0.03 * (i % 2), 1.12 + 0.085 * sin(i * 2.4)], color = [0xe8a51c, 0xd9662c, 0xf0c23a][i % 3]
      for (let k = 0; k < 13; k++) {
        const y = 1 - k / 13, a = k * 2.4, r = Math.sqrt(1 - y * y)
        p.add(new T.SphereGeometry(0.019, 6, 4).scale(1, 0.55, 1), color, 'fabric', [at[0] + r * cos(a) * 0.03, at[1] + y * 0.024, at[2] + r * sin(a) * 0.03], [r * sin(a), 0, -r * cos(a)])
      }
    }

    // Tro: a two-stringed fiddle held upright on the knee
    p.rod([-0.38, 0.72, 0.4], [-0.36, 1.52, 0.34], 0.014, 0.011, dark, 'wood', 10)
    p.add(new T.CylinderGeometry(0.062, 0.05, 0.13, 20).rotateX(PI / 2), 0x6e4526, 'wood', [-0.38, 0.76, 0.42])
    p.add(new T.CylinderGeometry(0.058, 0.058, 0.008, 20).rotateX(PI / 2), hide, 'plastic', [-0.38, 0.76, 0.488])
    for (const d of [-0.006, 0.006]) p.rod([-0.38 + d, 0.74, 0.496], [-0.362 + d, 1.4, 0.362], 0.0012, 0.0012, 0xd9d4c4, 'alloy', 4)
    for (const y of [1.36, 1.43]) p.rod([-0.365, y, 0.35], [-0.365, y + 0.02, 0.23], 0.009, 0.013, wood, 'wood', 8)
  })
  return { pieces, make }
}

/** Give someone another face from the sheet, as the shader in people.ts does for crowds. */
function another(g: T.BufferGeometry, step: number) {
  const { uv, _kind: kind } = g.attributes
  for (let i = 0; i < uv.count; i++) if (kind.getY(i) > 0) {
    const x = uv.getX(i), y = uv.getY(i), row = Math.floor(y * 6)
    if (row < 4 || (row === 4 && x < 0.5)) uv.setY(i, y + (((row + step) % (x < 0.5 ? 5 : 4)) - row) / 6)
  }
}

export function band(crowd: People, shine: T.Texture) {
  const group = new T.Group(), { pieces, make } = shelter(), near: T.BufferGeometry[] = [], far: T.BufferGeometry[] = [], open = outdoors(0.8)
  const wear = lively(clothed(crowd.party, shine, open)), hand = [new T.Vector3(), new T.Vector3()]
  /** Seat a player with each wrist where it plays, and say how the arms move. */
  const player = (x: number, who: 0 | 1, face: number, shirt: number, wrists: [V, V], play: [Omit<Move, 'hinge'>, Omit<Move, 'hinge'>]) => {
    // Built higher up, so that road dust stays on their feet.
    const p = person(crowd, `rider${who}`, [x, 0.95, 0], 0, wear, 1, who ? 'lady' : 'gent'), dye = new T.Color(shirt)
    p.root.position.y = 0.55
    p.arms.forEach((a, k) => a.reach(new T.Vector3(...wrists[k]).sub(p.root.position)))
    p.root.updateMatrixWorld(true)
    const hinges = p.arms.map((a) => a.pieces[0].getWorldPosition(new T.Vector3()).toArray() as V), palms = p.arms.map((a, k) => a.palm(hand[k]).toArray() as V)
    for (const o of p.root.children as T.Mesh[]) {
      if (!o.geometry.index) continue
      const { near: g, far: coarse } = still(o), arm = p.arms.findIndex((a) => (a.pieces as T.Object3D[]).includes(o)), { color, _kind: kind } = g.attributes
      for (let i = 0; i < color.count; i++) if (kind.getX(i) > 0.5 && kind.getX(i) < 3.5) color.setXYZ(i, color.getX(i) * dye.r, color.getY(i) * dye.g, color.getZ(i) * dye.b)
      if (o === p.head) another(g, face)
      near.push(moving(g, arm >= 0 ? { ...play[arm], hinge: hinges[arm] } : o === p.head ? { y: 0.16, x: 0.05, phase: x * 2, rate: 0.25, hinge: o.getWorldPosition(new T.Vector3()).toArray() as V } : undefined))
      if (coarse) far.push(moving(coarse))
    }
    return { hinges, palms }
  }
  const strike = (x: number, phase: number, rate = 1) => ({ x, phase, rate, strike: true })
  const xylo = player(-1.65, 0, 0, 0xffffff, [[-1.85, 0.83, 0.36], [-1.45, 0.83, 0.36]], [strike(-0.16, 0, 2), strike(-0.16, PI, 2)])
  const fiddle = player(-0.55, 1, 0, 0xf0d6b0, [[-0.68, 0.9, 0.4], [-0.33, 1.2, 0.27]], [{ y: 0.2, rate: 0.5 }, { x: 0.03, rate: 0.5 }])
  const chhing = player(0.55, 0, 2, 0xd9b48a, [[0.44, 0.87, 0.34], [0.66, 0.84, 0.34]], [strike(-0.12, 0), strike(0.1, 0)])
  const drums = player(1.65, 1, 2, 0xb9c4a8, [[1.47, 0.86, 0.36], [1.83, 0.86, 0.36]], [strike(-0.42, 0), strike(-0.42, PI)])
  // What the hands hold moves with them.
  const back = (a: V, b: V, d: number): V => { const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); return a.map((v, i) => v - ((b[i] - v) * d) / l) as V }
  xylo.palms.forEach((h, k) => make((p) => {
    const tip: V = [h[0] + (k ? -0.05 : 0.05), 0.725, 0.72]
    p.rod(back(h, tip, 0.05), tip, 0.006, 0.005, cream, 'wood', 7)
    p.add(new T.SphereGeometry(0.02, 12, 9), crimson, 'fabric', tip)
  }, { ...strike(-0.16, k * PI, 2), hinge: xylo.hinges[k] }))
  make((p) => {
    // The bow, across the strings, with its hair a little below the stick
    const [x, y, z] = fiddle.palms[0], end: V = [0.12, y + 0.01, 0.49]
    p.tube([[x - 0.08, y, z - 0.01], [(x + end[0]) / 2, y + 0.035, (z + end[2]) / 2], end], 0.006, wood, 'wood', 14, 6)
    p.rod([x - 0.05, y - 0.012, z], end, 0.0025, 0.0025, cream, 'fabric', 5)
  }, { y: 0.2, rate: 0.5, hinge: fiddle.hinges[0] })
  chhing.palms.forEach((h, k) => make((p) => {
    const at: V = [0.55, 0.862 + (k ? 0 : 0.022), Math.max(h[2], 0.42)]
    p.add(new T.LatheGeometry([[0.004, 0.032], [0.014, 0.03], [0.022, 0.018], [0.03, 0.008], [0.044, 0]].map(([r, y]) => new T.Vector2(r, y)), 24), gold, 'alloy', at, [k ? PI : 0, 0, 0])
    p.rod([at[0], at[1] + (k ? -0.03 : 0.03), at[2]], h, 0.003, 0.003, crimson, 'fabric', 5)
  }, { ...strike(k ? 0.1 : -0.12, 0), hinge: chhing.hinges[k] }))
  drums.palms.forEach((h, k) => make((p) => {
    const tip: V = [k ? 1.88 : 1.44, 0.7, 0.68]
    p.rod(back(h, tip, 0.06), tip, 0.011, 0.008, bamboo, 'wood', 9)
  }, { ...strike(-0.42, k * PI), hinge: drums.hinges[k] }))

  const things = new T.Mesh(rested(pieces), lively(surface(shine, null, open))), players = new T.Mesh(mergeGeometries(near), wear)
  things.castShadow = things.receiveShadow = players.receiveShadow = true
  thrifty(players as T.Mesh, mergeGeometries(far))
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
