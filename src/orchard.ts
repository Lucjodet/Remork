// The fruit as it looks: in the hand, in the air and all over the road.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { kinds, type Fruit } from './fruit'
import { cos, min, PI, random, sin } from './math'

type Kind = (typeof kinds)[number]
/** Skin and flesh, for the splash. */
export const juice: Record<Kind, [number, number]> = { mango: [0xf2a51c, 0xffc233], dragonfruit: [0xd81e66, 0xf6e4ea], coconut: [0x6f9a34, 0xf3efe0] }

const paint = (g: T.BufferGeometry, f: (x: number, y: number, z: number) => T.Color) => {
  const p = g.attributes.position, c = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) f(p.getX(i), p.getY(i), p.getZ(i)).toArray(c, i * 3)
  g.setAttribute('color', new T.BufferAttribute(c, 3))
  g.deleteAttribute('uv')
  return g.index ? g.toNonIndexed() : g
}
/** Drawn about half as big again as life, so they read at speed. `few` is for piles. */
export function shapes(few = false): Record<Kind, T.BufferGeometry> {
  const mix = (a: number, b: number, t: number) => new T.Color(a).lerp(new T.Color(b), T.MathUtils.clamp(t, 0, 1))
  const mango = new T.SphereGeometry(0.1, few ? 9 : 18, few ? 6 : 12)
  const p = mango.attributes.position
  // Longer than wide, with the beak off to one side.
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 0.86 + 1.9 * p.getY(i) ** 2, p.getY(i) * 1.42, p.getZ(i) * 0.78)
  mango.computeVertexNormals()
  const pitaya = new T.SphereGeometry(0.1, few ? 8 : 16, few ? 6 : 12).scale(1, 1.25, 1), scales: T.BufferGeometry[] = []
  const many = few ? 11 : 24
  for (let k = 0; k < many; k++) {
    // Leafy scales wind round the fruit from end to end.
    const v = (k + 0.5) / many, y = 1 - 2 * v, r = Math.sqrt(1 - y * y), a = k * 2.4
    const out = new T.Vector3(cos(a) * r, y, sin(a) * r), leaf = new T.ConeGeometry(0.024, 0.085, 4).scale(1, 1, 0.35).translate(0, 0.036, 0)
    leaf.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), out.clone().add(new T.Vector3(0, 0.9, 0)).normalize()))
    scales.push(paint(leaf.translate(out.x * 0.097, out.y * 0.121, out.z * 0.097), (x, y_, z) => mix(0xc9235f, 0x86a83a, (Math.hypot(x, y_ * 0.8, z) - 0.108) / 0.04)))
  }
  // A young green coconut, topped the way sellers cut them.
  const nut = new T.SphereGeometry(0.102, few ? 10 : 18, few ? 7 : 12), q = nut.attributes.position
  for (let i = 0; i < q.count; i++) q.setY(i, min(q.getY(i) * 1.08, 0.08))
  nut.computeVertexNormals()
  return {
    mango: paint(mango, (x, y, z) => mix(0xf0a71e, 0xc7421c, 0.5 + 5 * x + 2 * z).lerp(new T.Color(0x7f9a2b), T.MathUtils.clamp(5 * y - 0.25, 0, 0.7))),
    dragonfruit: mergeGeometries([paint(pitaya, (_x, y) => mix(0xa8174d, 0xc4366a, 0.5 + 4 * y)), ...scales]).scale(0.88, 0.88, 0.88),
    coconut: paint(nut, (x, y, z) => (y > 0.0785 ? new T.Color(Math.hypot(x, z) < 0.026 ? 0xe9e4d2 : 0xb89f6c) : mix(0x3c5c1a, 0x5f7d2c, 0.5 + 4 * y + 2 * x))),
  }
}

export function orchard(scene: T.Scene, shine: T.Texture) {
  const forms = shapes(), rnd = random(5)
  const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, envMap: shine, envMapIntensity: 0.7 })
  const pool = (g: T.BufferGeometry, m: T.Material, n: number, shadow: boolean) => {
    const mesh = new T.InstancedMesh(g, m, n)
    mesh.castShadow = shadow
    mesh.frustumCulled = false
    mesh.count = 0
    mesh.visible = false
    scene.add(mesh)
    return mesh
  }
  const whole = kinds.map((k) => pool(forms[k], skin, 14, true))
  // Bits that fly off, and the mess they leave.
  const bits = Array.from({ length: 60 }, () => ({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, size: 0, age: 9 }))
  const pulp = pool(new T.IcosahedronGeometry(1, 0).scale(1, 0.6, 0.8), new T.MeshStandardMaterial({ roughness: 0.35, envMap: shine, envMapIntensity: 0.6, flatShading: true }), bits.length, false)
  const blob = new T.CircleGeometry(1, 64).rotateX(-PI / 2), b = blob.attributes.position
  for (let i = 1; i < b.count; i++) {
    // Uneven arms, the same at both ends of the circle.
    const a = ((i - 1) % 64) * (PI / 32), r = 0.62 + 0.13 * sin(3 * a + 1) + 0.12 * sin(5 * a) + 0.1 * sin(8 * a + 2)
    b.setXYZ(i, cos(a) * r, 0, -sin(a) * r)
  }
  const mess = Array.from({ length: 26 }, () => ({ x: 0, z: 0, turn: 0, size: 0, age: 99 }))
  const stain = pool(blob, new T.MeshStandardMaterial({ roughness: 0.25, envMap: shine, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), mess.length, false)
  stain.receiveShadow = true
  const m = new T.Matrix4(), turn = new T.Quaternion(), at = new T.Vector3(), size = new T.Vector3(), tumble = new T.Euler(), tint = new T.Color()
  for (const [mesh, n] of [[pulp, bits.length], [stain, mess.length]] as const) for (let i = 0; i < n; i++) mesh.setColorAt(i, tint.set(0xffffff))
  let bit = 0, spot = 0
  const show = (mesh: T.InstancedMesh, n: number) => {
    mesh.count = n
    mesh.visible = n > 0
    if (n) mesh.instanceMatrix.needsUpdate = true
  }
  return {
    /** Break a fruit open here, moving at `vx, vz`. */
    burst(kind: number, x: number, y: number, z: number, vx: number, vz: number) {
      const colors = juice[kinds[kind]]
      for (let k = 0; k < 13; k++) {
        const a = rnd() * 2 * PI, out = 1.2 + 2.6 * rnd()
        Object.assign(bits[bit], { x, y, z, vx: vx + cos(a) * out, vy: 1 + 2.8 * rnd(), vz: vz + sin(a) * out, spin: 6 + 12 * rnd(), size: 0.018 + 0.036 * rnd(), age: 0 })
        pulp.setColorAt(bit, tint.set(colors[k % 3 ? 1 : 0]))
        bit = (bit + 1) % bits.length
      }
      pulp.instanceColor!.needsUpdate = true
    },
    stain(kind: number, x: number, z: number, big = 1) {
      Object.assign(mess[spot], { x, z, turn: rnd() * 2 * PI, size: (0.3 + 0.2 * rnd()) * big, age: 0 })
      stain.setColorAt(spot, tint.set([0xc98a1c, 0x9c1848, 0xa79c80][kind]))
      stain.instanceColor!.needsUpdate = true
      spot = (spot + 1) % mess.length
    },
    clear() {
      for (const o of [...bits, ...mess]) o.age = 99
    },
    /** `held` are fruits still in a hand. */
    update(flying: Fruit<unknown>[], held: { kind: number; at: T.Vector3 }[], dt: number) {
      const n = kinds.map(() => 0)
      const put = (kind: number, spin: number) => {
        if (n[kind] < 14) whole[kind].setMatrixAt(n[kind]++, m.compose(at, turn.setFromEuler(tumble.set(spin * 1.3, spin * 0.4, spin * 0.7)), size.setScalar(1)))
      }
      for (const f of flying) { at.set(f.x, f.y, f.z); put(f.kind, f.age * 9) }
      for (const h of held) { at.copy(h.at); put(h.kind, 0) }
      whole.forEach((w, k) => show(w, n[k]))
      let some = 0
      bits.forEach((o, i) => {
        o.age += dt
        if (o.age < 1.1) {
          some = bits.length
          o.vy -= 9.81 * dt
          o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt
          if (o.y < 0.05) { o.y = 0.05; o.vy *= -0.2; o.vx *= 0.8; o.vz *= 0.8 }
        }
        const s = o.age < 1.1 ? o.size * min(1, (1.1 - o.age) * 4) : 0
        pulp.setMatrixAt(i, m.compose(at.set(o.x, o.y, o.z), turn.setFromEuler(tumble.set(o.age * o.spin, o.age * 5, 0)), size.setScalar(s)))
      })
      show(pulp, some)
      some = 0
      mess.forEach((o, i) => {
        o.age += dt
        const s = o.age < 24 ? o.size * min(1, 0.4 + o.age * 7) * min(1, (24 - o.age) / 3) : 0
        if (s) some = mess.length
        stain.setMatrixAt(i, m.compose(at.set(o.x, 0.052, o.z), turn.setFromEuler(tumble.set(0, o.turn, 0)), size.set(s, 1, s)))
      })
      show(stain, some)
    },
  }
}
