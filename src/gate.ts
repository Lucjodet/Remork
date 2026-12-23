// The start gate: timber posts wrapped in cloth, a swept roof beam, a painted
// banner and strings of pennants. The line itself is limewash on the paving.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { instances } from './boxes'
import { atan2, PI, sin } from './math'
import { at, course } from './track'

function banner() {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 128
  const x = c.getContext('2d')!
  x.fillStyle = '#8f231d'
  x.fillRect(0, 0, 1024, 128)
  x.strokeStyle = '#e8b64c'
  x.lineWidth = 5
  x.strokeRect(9, 9, 1006, 110)
  x.lineWidth = 1.5
  x.strokeRect(17, 17, 990, 94)
  x.fillStyle = '#f7dfa2'
  x.textBaseline = 'middle'
  x.textAlign = 'center'
  x.font = '600 56px "Khmer Sangam MN", "Khmer MN", "Leelawadee UI", "Noto Sans Khmer", sans-serif'
  x.fillText(course.khmer, 290, 68)
  x.font = '500 54px "Iowan Old Style", Palatino, Georgia, serif'
  x.fillText(course.name, 740, 68)
  for (const k of [54, 512, 970]) {
    x.save()
    x.translate(k, 64)
    x.rotate(PI / 4)
    x.fillRect(-9, -9, 18, 18)
    x.restore()
  }
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}

export function gate() {
  const p = at(0), group = new T.Group(), half = p.half + 1.25
  group.position.set(p.x, 0, p.z)
  group.rotation.y = atan2(p.tx, p.tz)
  // Parts of one material are joined at the end, so the gate takes few draws.
  const parts = new Map<T.Material, T.BufferGeometry[]>()
  const add = (g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) => {
    if (m !== cloth) g.deleteAttribute('uv')
    parts.set(m, [...(parts.get(m) ?? []), g.translate(x, y, z)])
  }
  const cloth = new T.MeshLambertMaterial({ map: banner() }), base = new T.MeshLambertMaterial({ color: 0x8c8271 })
  const wood = new T.MeshLambertMaterial({ color: 0x6a4028 }), red = new T.MeshLambertMaterial({ color: 0xa3271f }), gold = new T.MeshLambertMaterial({ color: 0xd9a03a })
  for (const s of [-1, 1]) {
    for (const z of [-0.55, 0.55]) {
      add(new T.CylinderGeometry(0.12, 0.15, 6.1, 12), wood, s * half, 3.05, z)
      add(new T.CylinderGeometry(0.145, 0.16, 1.5, 12), red, s * half, 1.35, z)
      for (const y of [0.62, 2.1]) add(new T.CylinderGeometry(0.165, 0.165, 0.09, 12), gold, s * half, y, z)
    }
    for (const y of [2.9, 4.4, 5.7]) add(new T.BoxGeometry(0.1, 0.12, 1.1), wood, s * half, y, 0)
    add(new T.BoxGeometry(0.62, 0.3, 1.7), base, s * half, 0.15, 0)
  }
  // Roof: two concave slopes that sweep up to finials at both ends.
  const position: number[] = [], index: number[] = [], wide = half + 1.05, n = 24, m = 6
  for (const side of [-1, 1]) {
    const base = position.length / 3
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
      const u = (i / n) * 2 - 1, t = j / m
      position.push(u * (wide + 0.35 * (1 - t)), 6.15 + 0.55 * Math.abs(u) ** 3.2 + 1.15 * (1 - t) ** 1.7, side * 1.25 * t)
      if (i && j) {
        const v = base + i * (m + 1) + j
        index.push(v - m - 2, v - 1, v - m - 1, v - m - 1, v - 1, v)
      }
    }
  }
  const slope = new T.BufferGeometry()
  slope.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  slope.setIndex(index)
  slope.computeVertexNormals()
  add(slope, new T.MeshLambertMaterial({ color: 0xa84a26, side: T.DoubleSide }))
  const ridge = new T.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => {
    const u = i / 6 - 1
    return new T.Vector3(u * (wide + 0.38), 7.33 + 0.55 * Math.abs(u) ** 3.2, 0)
  }))
  add(new T.TubeGeometry(ridge, 40, 0.07, 8), gold)
  for (const s of [-1, 1]) {
    const horn = new T.CatmullRomCurve3([[0, 0], [0.42, 0.2], [0.62, 0.68], [0.5, 1.2]].map(([x, y]) => new T.Vector3(s * (wide + 0.33 + x), 7.86 + y, 0)))
    const g = new T.TubeGeometry(horn, 14, 0.075, 8)
    // Taper to a point.
    const q = g.attributes.position
    for (let i = 0; i < q.count; i++) {
      const t = Math.floor(i / 9) / 14, c = horn.getPointAt(t), k = 1 - 0.9 * t
      q.setXYZ(i, c.x + (q.getX(i) - c.x) * k, c.y + (q.getY(i) - c.y) * k, q.getZ(i) * k)
    }
    add(g, gold)
  }
  add(new T.BoxGeometry(2 * half + 0.5, 0.16, 0.16), wood, 0, 5.95, -0.55)
  add(new T.BoxGeometry(2 * half + 0.5, 0.16, 0.16), wood, 0, 5.95, 0.55)
  for (const s of [-1, 1]) add(new T.PlaneGeometry(2 * half - 0.5, (2 * half - 0.5) / 8).rotateY(s < 0 ? PI : 0), cloth, 0, 5.02, s * 0.6)
  // Pennants on strings from the gate down to poles behind the rails.
  const flags: T.Matrix4[] = [], tints: T.Color[] = [], colors = [0x2a4a9b, 0xc2302a, 0xf2ead6, 0xe5ab35, 0x3b8f5c]
  for (const s of [-1, 1]) for (const z of [-1, 1]) {
    const line = new T.CatmullRomCurve3(Array.from({ length: 13 }, (_, k) => {
      const t = k / 12
      return new T.Vector3(s * (half + 2.6 * t), 5.5 - 1.9 * t - 2.6 * t * (1 - t), z * (0.6 + 12.4 * t))
    }))
    add(new T.TubeGeometry(line, 30, 0.012, 4), wood)
    add(new T.CylinderGeometry(0.05, 0.065, 3.7, 8), wood, s * (half + 2.6), 1.85, z * 13)
    for (let k = 0; k < 22; k++) {
      const q = line.getPointAt((k + 0.5) / 22)
      flags.push(new T.Matrix4().makeRotationY(PI / 2 + 0.3 * sin(k * 2.1)).setPosition(q))
      tints.push(new T.Color(colors[k % 5]))
    }
  }
  for (const [m, list] of parts) {
    const o = new T.Mesh(mergeGeometries(list), m)
    o.castShadow = o.receiveShadow = true
    group.add(o)
  }
  const tri = new T.BufferGeometry()
  tri.setAttribute('position', new T.Float32BufferAttribute([-0.19, 0, 0, 0.19, 0, 0, 0, -0.42, 0.03], 3))
  tri.setAttribute('normal', new T.Float32BufferAttribute([0, 0.5, 0.87, 0, 0.5, 0.87, 0, 0.5, 0.87], 3))
  tri.setIndex([0, 2, 1])
  group.add(instances(tri, new T.MeshLambertMaterial({ side: T.DoubleSide }), flags, tints))
  // Limewash squares on the paving, worn thin where wheels pass.
  const squares: T.Matrix4[] = [], paint: T.Color[] = []
  for (let k = 0; k < 14; k++) for (let j = 0; j < 2; j++) {
    const w = (2 * p.half) / 14
    squares.push(new T.Matrix4().makeScale(w, 1, 0.72).setPosition(-p.half + (k + 0.5) * w, 0.042, (j - 0.5) * 0.72))
    paint.push(new T.Color((k + j) % 2 ? 0xd9d0bc : 0x3a322b))
  }
  const chequer = instances(new T.PlaneGeometry().rotateX(-PI / 2), new T.MeshLambertMaterial({ transparent: true, opacity: 0.72, depthWrite: false }), squares, paint)
  chequer.castShadow = false
  group.add(chequer)
  return group
}
