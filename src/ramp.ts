import * as T from 'three'
import { Boxes } from './boxes'
import { deck, ramp } from './jump'
import { atan2, random } from './math'
import { at, course, point, spacing } from './track'

/** Painted planks, worn across the grain. Texture rows run towards the lip. */
function boards() {
  const c = document.createElement('canvas'), rnd = random(89)
  c.width = 600
  c.height = 1000
  const x = c.getContext('2d')!
  x.fillStyle = '#78281d'
  x.fillRect(0, 0, 600, 1000)
  for (const side of [0, 504]) {
    x.fillStyle = '#a76b3b'
    x.fillRect(side, 0, 96, 1000)
    x.fillStyle = '#fbc04b'
    for (const off of [0, 84]) x.fillRect(side + off, 0, 12, 1000)
  }
  for (const y of [72, 380, 688]) {
    x.beginPath()
    x.moveTo(130, y)
    x.lineTo(300, y + 133)
    x.lineTo(470, y)
    x.lineWidth = 88
    x.strokeStyle = '#f7b636'
    x.stroke()
    x.lineWidth = 48
    x.strokeStyle = '#ffedb0'
    x.stroke()
  }
  for (let i = 0; i < 6200; i++) {
    x.fillStyle = rnd() > 0.5 ? '#2b120c24' : '#f6ba731c'
    x.fillRect(rnd() * 660 - 60, rnd() * 1000, 4 + rnd() * 96, rnd() * 2)
  }
  for (let y = 0; y < 1000; y += 40) {
    x.fillStyle = rnd() > 0.5 ? '#28170d20' : '#ffc57b12'
    x.fillRect(0, y, 600, 40)
    x.fillStyle = '#352115'
    x.fillRect(0, y, 600, 2)
    for (const px of [48, 552]) {
      x.beginPath()
      x.arc(px, y + 20, 4, 0, 2 * Math.PI)
      x.fill()
    }
    x.fillStyle = '#ffd9a148'
    x.fillRect(0, y + 2, 600, 1)
  }
  const texture = new T.CanvasTexture(c)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export function jumpRamp() {
  const { run, half } = ramp, rows = run / spacing, start = course.jump - run
  const g = new T.PlaneGeometry(half * 2, run, 1, rows), sides = new Boxes()
  for (let i = 0; i <= rows; i++) {
    const s = start + i * spacing, p = at(s / spacing), h = deck(s) + 0.04
    for (const k of [0, 1]) {
      const side = 2 * k - 1, q = point(s, side * half)
      g.attributes.position.setXYZ(i * 2 + k, q.x, h, q.z)
      if (!i) continue
      const edge = point(s, side * (half - 0.11))
      sides.add(edge.x - p.tx * 0.25, 0, edge.z - p.tz * 0.25, 0.22, deck(s - spacing) + 0.02, 0.56, i % 2 ? 0x674027 : 0x75482b, atan2(p.tx, p.tz))
    }
    if (i === rows) sides.add(p.x, 0, p.z, half * 2, h - 0.01, 0.12, 0x89271b, atan2(p.tx, p.tz))
  }
  g.computeVertexNormals()
  const top = new T.Mesh(g, new T.MeshLambertMaterial({ map: boards() }))
  top.castShadow = top.receiveShadow = true
  top.add(sides.mesh())
  return top
}
