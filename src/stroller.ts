// A pushchair that nobody pushes: a tube frame on four wheels, a hooded seat on
// springs, a small motor over the back axle and a baby at the bar. Local +Z is
// forward and the front axle is at the origin, as in remork.ts.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Stroller } from './drivers'
import { abs, clamp, cos, damp, max, min, PI, sin } from './math'
import { cloths, throwing } from './people'
import { halfTrack, wheelbase } from './remork'
import { contact, settle } from './surface'
import type { Pose } from './vehicle'
import { Part, plain, wheel, type V } from './workshop'

const frontR = 0.17, backR = 0.23, half = halfTrack({ single: true })
const black = 0x171615, steel = 0xc4c4be
/** Where the whole thing turns in the air. */
const middle = 0.65
/** Where the seat tips, and the baby's hips on it. */
const sprung = 0.55, hips: V = [0, 0.7, -0.5]
/** The hood swings on this axis, at the sides of the seat. */
const hinge = { y: 0.98, z: -0.6, r: 0.5, wide: 0.31 }

/** A baby's pieces: a shape, its colour, what it is made of, and where it goes. */
type Bit = [T.BufferGeometry, number, keyof typeof cloths, V?, V?]
function sewn(bits: Bit[], blush = false) {
  const c = new T.Color(), warm = new T.Color(0xd4705a)
  return mergeGeometries(bits.map(([shape, color, cloth, at = [0, 0, 0], turn = [0, 0, 0]]) => {
    const g = shape.index ? shape.toNonIndexed() : shape
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...turn)).setPosition(...at))
    const p = g.attributes.position, n = p.count, dye = new Float32Array(n * 3), kind = new Float32Array(n * 4), rest = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      c.set(color)
      if (blush && cloth === 'skin') c.lerp(warm, 0.55 * clamp(1 - Math.hypot(abs(x) - 0.085, y + 0.042, z - 0.12) / 0.06, 0, 1))
      c.toArray(dye, i * 3)
      kind.set([cloths[cloth], 0, 235, 0], i * 4)
      rest.set([x, y + 0.8, z + aside], i * 3)
    }
    g.setAttribute('color', new T.BufferAttribute(dye, 3))
    g.setAttribute('_kind', new T.BufferAttribute(kind, 4))
    g.setAttribute('rest', new T.BufferAttribute(rest, 3))
    return g
  }))
}
/** The volume that shades corners holds a remork, so a stroller rests beyond its
 *  end, where everything is open to the sky. */
const aside = 20

export function stroller(kit: T.Material, wear: T.Material, look: Stroller, solid: boolean) {
  const root = new T.Group(), frame = new T.Group(), body = new T.Group()
  root.add(frame)
  frame.add(body)
  const fine = !plain.on, { hood, shell, lining, trim } = look

  const f = new Part(frame)
  for (const s of [-1, 1]) {
    f.tube([[s * 0.25, 0.4, -0.02], [s * 0.27, 0.56, -0.3], [s * 0.29, 0.78, -0.62], [s * 0.28, 1.16, -1.08]], 0.019, look.frame, 'chrome', 20, 10)
    f.tube([[s * 0.28, 0.62, -0.38], [s * 0.3, 0.42, -0.66], [s * 0.29, backR, -wheelbase]], 0.018, look.frame, 'chrome', 14, 10)
    f.rod([s * 0.285, 0.7, -0.5], [s * 0.325, 0.7, -0.5], 0.045, 0.045, shell, 'rubber')
    // The fork over each front wheel
    f.rod([s * 0.25, 0.36, 0], [s * 0.25, 0.44, -0.01], 0.032, 0.032, black, 'rubber')
  }
  f.rod([-half, backR, -wheelbase], [half, backR, -wheelbase], 0.016, 0.016, steel, 'chrome')
  f.rod([-0.25, 0.41, -0.02], [0.25, 0.41, -0.02], 0.015, 0.015, look.frame, 'chrome')
  // The handle, still waiting for someone to push
  f.tube([[-0.28, 1.15, -1.07], [-0.275, 1.21, -1.14], [-0.2, 1.225, -1.16], [0.2, 1.225, -1.16], [0.275, 1.21, -1.14], [0.28, 1.15, -1.07]], 0.02, look.frame, 'chrome', 30, 10)
  f.rod([-0.19, 1.225, -1.16], [0.19, 1.225, -1.16], 0.034, 0.034, black, 'rubber')
  // The basket, with a spare fruit and a bottle in it
  f.box([0, 0.35, -0.36], [0.46, 0.02, 0.5], shell, 'cloth')
  for (const s of [-1, 1]) f.box([s * 0.23, 0.4, -0.36], [0.015, 0.11, 0.5], shell, 'cloth')
  f.box([0, 0.4, -0.11], [0.46, 0.11, 0.015], shell, 'cloth')
  f.add(new T.SphereGeometry(0.055, fine ? 16 : 7, fine ? 12 : 5).scale(1, 0.85, 1.25), 0xe9a02c, 'rubber', [0.1, 0.41, -0.26])
  f.rod([-0.1, 0.4, -0.38], [-0.1, 0.4, -0.22], 0.036, 0.036, 0xf4f1e6, 'rubber')
  f.rod([-0.1, 0.4, -0.22], [-0.1, 0.4, -0.18], 0.03, 0.02, trim, 'rubber')
  // A strimmer's motor, bolted on by someone who should have known better
  f.box([0, 0.36, -0.86], [0.2, 0.15, 0.2], 0x8d8d8a, 'chrome', [0, 0, 0], 0.04)
  f.box([0, 0.49, -0.86], [0.16, 0.1, 0.15], hood, 'paint', [0, 0, 0], 0.04)
  if (fine) for (let i = 0; i < 6; i++) f.box([0, 0.3 + i * 0.022, -0.965], [0.17, 0.008, 0.05], 0x7d7d7a, 'chrome')
  f.add(new T.CylinderGeometry(0.05, 0.05, 0.03, fine ? 20 : 8).rotateZ(PI / 2), black, 'rubber', [-0.11, 0.38, -0.86])
  f.tube([[0.08, 0.36, -0.9], [0.17, 0.34, -0.95], [0.18, 0.37, -1.06], [0.18, 0.4, -1.2]], 0.02, steel, 'chrome', 14, 8)
  f.rod([0.18, 0.385, -1.08], [0.18, 0.405, -1.24], 0.034, 0.038, steel, 'chrome')
  // A pennant on a whip, to be seen over the grass
  f.rod([-0.33, 0.42, -0.72], [-0.38, 1.86, -0.86], 0.007, 0.004, 0xf4f1e6, 'rubber', 6)
  f.sheet(fine ? 12 : 4, 2, (u, v) => [-0.38 + 0.02 * sin(u * 7), 1.84 - 0.09 * u - v * 0.18 * (1 - u), -0.86 - 0.3 * u], trim, 'cloth')
  f.build(kit)

  // The seat: one curved sheet from the knees, down under and up behind the head
  const b = new Part(body, 0, 0, 0)
  const line = new T.CatmullRomCurve3([[0, 0.6, -0.1], [0, 0.62, -0.26], [0, 0.6, -0.48], [0, 0.68, -0.64], [0, 0.92, -0.76], [0, 1.2, -0.86]].map((p) => new T.Vector3(...(p as V))))
  const seat = (grow: number) => (u: number, v: number): V => {
    const p = line.getPoint(v), t = line.getTangent(v), x = 2 * u - 1, up = 0.17 * abs(x) ** 3 * min(1, 0.35 + v * 1.6) - grow
    return [x * (0.27 + grow * 0.6), p.y - t.z * up, p.z + t.y * up]
  }
  b.sheet(fine ? 20 : 8, fine ? 28 : 10, seat(0.022), shell, 'cloth')
  b.sheet(fine ? 20 : 8, fine ? 28 : 10, seat(0), lining, 'cloth')
  for (const u of [0, 1]) b.tube(Array.from({ length: 11 }, (_, i) => seat(0.01)(u, i / 10)), 0.013, trim, 'cloth', fine ? 40 : 12, 7)
  b.tube(Array.from({ length: 9 }, (_, i) => seat(0.01)(i / 8, 0)), 0.013, trim, 'cloth', fine ? 24 : 8, 7)
  // The bar in front, and something to chew on
  b.tube([[-0.28, 0.76, -0.42], [-0.27, 0.86, -0.26], [-0.18, 0.89, -0.15], [0.18, 0.89, -0.15], [0.27, 0.86, -0.26], [0.28, 0.76, -0.42]], 0.022, black, 'rubber', fine ? 36 : 14, 10)
  for (const [i, c] of [0xd8432f, 0xffc93c, 0x2f8f83].entries()) b.add(new T.SphereGeometry(0.036, fine ? 14 : 7, fine ? 10 : 5), c, 'rubber', [(i - 1) * 0.062, 0.89, -0.148])
  // The hood: cloth over three hoops, sagging a little between them
  const { y: hy, z: hz, r: hr, wide } = hinge, from = -1.95, to = 0.5, hoops = [0, 0.36, 0.7, 1]
  const dome = (grow: number) => (u: number, v: number): V => {
    let sag = 0
    for (let i = 0; i < 3; i++) if (v >= hoops[i] && v <= hoops[i + 1]) sag = sin(((v - hoops[i]) / (hoops[i + 1] - hoops[i])) * PI)
    const a = u * PI, turn = from + v * (to - from), r = (hr + grow) * sin(a) ** 0.55 * (1 - 0.035 * sag)
    return [cos(a) * (wide + grow) * (1 + 0.06 * sin(a)), hy + cos(turn) * r, hz + sin(turn) * r]
  }
  b.sheet(fine ? 36 : 12, fine ? 36 : 9, dome(0), hood, 'cloth')
  b.sheet(fine ? 24 : 8, fine ? 18 : 6, dome(-0.012), lining, 'cloth')
  for (const v of hoops) b.tube(Array.from({ length: 21 }, (_, i) => dome(0.003)(0.01 + 0.98 * (i / 20), v)), v === 1 ? 0.015 : 0.008, trim, 'cloth', fine ? 60 : 16, 7)
  for (const s of [-1, 1]) b.add(new T.CylinderGeometry(0.04, 0.04, 0.03, fine ? 20 : 8).rotateZ(PI / 2), trim, 'rubber', [s * wide, hy, hz])
  b.build(kit)

  const wheels: T.Group[] = [], forks: T.Group[] = []
  for (const s of [-1, 1]) {
    const w = new Part(frame, s * half, backR, -wheelbase)
    wheel(w, backR, 0.036, 20, 0xd8d8d2)
    wheels.push(w.build(kit))
    const fork = new Part(frame, s * 0.25, 0.38, 0)
    for (const e of [-1, 1]) fork.rod([e * 0.038, -0.01, 0], [e * 0.038, frontR - 0.38, -0.02], 0.012, 0.012, black, 'rubber')
    fork.build(kit)
    const small = new Part(fork.group, 0, frontR - 0.38, -0.02)
    wheel(small, frontR, 0.032, 14, 0xd8d8d2)
    forks.push(fork.group)
    wheels.push(small.build(kit))
  }
  settle(root, wheels, false)
  root.traverse((o) => {
    const rest = (o as T.Mesh).geometry?.attributes.rest
    if (rest) for (let i = 0; i < rest.count; i++) if (rest.getW(i)) rest.setZ(i, rest.getZ(i) + aside)
  })
  let shadow: T.Mesh | undefined
  if (solid) {
    shadow = new T.Mesh(new T.PlaneGeometry(1.05, 1.6).rotateX(-PI / 2), contact)
    shadow.position.set(0, 0.045, -wheelbase / 2)
    frame.add(shadow)
  }

  // The baby. `place` sits where a passenger's hips would be for their eyes to
  // be level with these.
  const { suit, skin, hair } = look, seg = fine ? 32 : 12
  const ball = (r: number, x = 1, y = 1, z = 1, n = seg) => new T.SphereGeometry(r, n, Math.ceil(n * 0.7)).scale(x, y, z)
  const place = new T.Group()
  place.position.set(0, 0.4, hips[2])
  body.add(place)
  const baby = new T.Group()
  baby.position.y = hips[1] - place.position.y
  place.add(baby)
  const piece = (parent: T.Object3D, at: V, bits: Bit[], blush = false) => {
    const m = new T.Mesh(sewn(bits, blush), wear)
    m.position.set(...at)
    m.castShadow = m.receiveShadow = solid
    parent.add(m)
    return m
  }
  const legs = [-1, 1].flatMap((s): Bit[] => [
    [new T.CapsuleGeometry(0.056, 0.13, 6, seg / 2), suit, 'plain', [s * 0.085, 0.01, 0.12], [PI / 2 - 0.12, 0, s * -0.18]],
    [ball(0.056, 0.95, 1.2, 1), look.trim, 'plain', [s * 0.12, 0.055, 0.25]],
  ])
  piece(baby, [0, 0, 0], [
    [ball(0.135, 1, 1.15, 0.9), suit, 'plain', [0, 0.11, 0]], [ball(0.12, 1.02, 0.8, 0.95), suit, 'plain', [0, 0.02, 0.015]], ...legs,
    [new T.TorusGeometry(0.066, 0.018, 8, seg).rotateX(PI / 2), hood, 'plain', [0, 0.245, 0.012]],
  ])
  const R = 0.142, face = (x: number, y: number, out = 0): V => [x, y, 0.95 * Math.sqrt(max(0, R * R - (x / 1.03) ** 2 - y * y)) + out]
  const head = piece(baby, [0, 0.365, 0.02], [
    [ball(R, 1.03, 1, 0.95), skin, 'skin'],
    ...[-1, 1].flatMap((s): Bit[] => [
      [ball(0.056, 1, 0.9, 0.8), skin, 'skin', [s * 0.064, -0.05, 0.084]], // cheeks
      [ball(0.034, 0.5, 1.1, 0.8, 14), skin, 'skin', [s * 0.146, -0.012, -0.005]], // ears
      [ball(0.029, 1.08, 0.92, 0.45, 18), 0xf3ece2, 'leather', face(s * 0.054, 0.006, -0.004)],
      [ball(0.0225, 1, 1, 0.5, 18), 0x1c0f0a, 'leather', face(s * 0.052, 0.005, 0.005)],
      [ball(0.0065, 1, 1, 0.6, 8), 0xffffff, 'plain', face(s * 0.052 + 0.008, 0.014, 0.016)],
      [new T.TubeGeometry(new T.CatmullRomCurve3([[0.032, 0.062], [0.056, 0.066], [0.078, 0.052]].map(([x, y]) => new T.Vector3(...face(s * x, y, 0.001)))), 8, 0.0042, 5), hair, 'leather'],
    ]),
    [ball(0.017, 1.15, 0.8, 0.8, 14), skin, 'skin', face(0, -0.026, 0.002)],
    // A dummy, which stays in whatever happens
    [ball(0.034, 1.25, 0.85, 0.3, 20), look.trim, 'plain', [0, -0.07, 0.137]],
    [new T.TorusGeometry(0.017, 0.0048, 8, 20), hood, 'plain', [0, -0.076, 0.152], [0.5, 0, 0]],
    // Not much hair yet, and one tuft that will not lie down
    [new T.SphereGeometry(R + 0.004, seg, seg / 2, 0, PI * 2, 0, 1.12).scale(1.03, 1, 0.95), hair, 'leather', [0, 0.002, -0.006], [-0.42, 0, 0]],
    ...[-0.5, 0, 0.5].map((a): Bit => [new T.TubeGeometry(new T.CatmullRomCurve3([[0, 0.13, 0.02], [a * 0.03, 0.172, 0.022], [a * 0.09, 0.186, 0.05]].map((p) => new T.Vector3(...(p as V)))), 8, 0.0075, 6), hair, 'leather']),
  ], true)
  const long = 0.2
  const arms = [-1, 1].map((s) => {
    const m = piece(baby, [s * 0.115, 0.185, 0.02], [
      [new T.CapsuleGeometry(0.043, long - 0.06, 6, seg / 2), suit, 'plain', [0, 0, long / 2 - 0.01], [PI / 2, 0, 0]],
      [ball(0.042, 0.95, 0.9, 1.05, 16), skin, 'skin', [0, 0, long + 0.012]],
    ])
    return m
  })

  const rest = [-1, 1].map((s) => new T.Vector3(s * 0.04, -0.02, 0.2).normalize())
  const up = new T.Vector3(), aim = new T.Vector3(), ahead = new T.Vector3(0, 0, 1)
  let turned = 0, clock = 0, tilt = 0, dip = 0, cheer = 0, glance = 0, pace = 0
  return {
    root, seat: place,
    palm: (side: number, out: T.Vector3) => arms[side > 0 ? 1 : 0].localToWorld(out.set(0, 0.03, long + 0.05)),
    update(view: Pose, dt: number) {
      clock += dt
      turned += view.ahead * dt
      const height = view.height ?? 0, back = wheelbase / 2
      root.position.set(view.x - sin(view.heading) * back, height + middle, view.z - cos(view.heading) * back)
      root.rotation.set(view.pitch ?? 0, view.heading + (view.twist ?? 0), view.bank ?? 0, 'YXZ')
      frame.position.set(0, -middle, back)
      shadow?.scale.setScalar(max(0, 1 - height * 5))
      wheels.forEach((w, i) => (w.rotation.x = turned / (i % 2 ? frontR : backR)))
      for (const w of forks) w.rotation.y = view.steer * 0.42
      // The seat rocks out of a corner on its springs, and back under power.
      const rumble = min(1, abs(view.ahead) / 12) * view.rough
      tilt += (clamp(-view.lean * 0.011, -0.2, 0.2) - tilt) * damp(8, dt)
      dip += (clamp((pace - view.ahead) / max(dt, 0.001) * 0.006, -0.09, 0.09) - dip) * damp(6, dt)
      pace = view.ahead
      body.rotation.set(dip + sin(clock * 21) * 0.008 * rumble, 0, tilt + sin(clock * 31) * 0.008 * rumble)
      body.position.set(sin(tilt) * sprung, abs(sin(clock * 23)) * 0.02 * rumble, -sin(dip) * sprung)
      cheer += ((view.thrill || view.salute ? 1 : 0) - cheer) * damp(8, dt)
      glance += (clamp(view.lean * 0.05, -0.5, 0.5) - glance) * damp(5, dt)
      head.rotation.set(-0.12 * cheer + 0.05 * sin(clock * 17) * rumble, view.steer * 0.3 + glance * 0.4 + 0.12 * sin(clock * 0.8), -tilt * 1.2 + 0.05 * sin(clock * 1.3))
      arms.forEach((m, i) => {
        const s = i ? 1 : -1
        // Both hands on the bar, or in the air.
        aim.copy(rest[i]).lerp(up.set(s * 0.55, 0.8 + 0.16 * sin(clock * 15 + i * 2), 0.35).normalize(), cheer)
        if (view.side === s) {
          const w = throwing(view.since ?? 9, up)
          up.set(s * max(up.x, 0), up.y - 0.45, up.z).normalize()
          aim.lerp(up, w)
        }
        m.quaternion.setFromUnitVectors(ahead, aim.normalize())
      })
    },
  }
}
