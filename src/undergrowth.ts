// Grass, ferns and broad leaves beside the road, in chunks the camera can skip.
import * as T from 'three'
import { stage } from './band'
import { detail } from './device'
import { cos, random, sin, TAU } from './math'
import { built } from './moat'
import { stony } from './ruins'
import { at, count, course, locate, obstacles, samples } from './track'

const time = { value: 0 }
function sway(m: T.MeshLambertMaterial, amount: number, reach: number) {
  m.onBeforeCompile = (s) => {
    s.uniforms.time = time
    s.vertexShader = 'uniform float time;\n' + s.vertexShader.replace('#include <project_vertex>', `
      vec4 w = instanceMatrix * vec4(transformed, 1.);
      float gust = sin(dot(w.xz, vec2(.67, .42)) + time * 1.9) + .4 * sin(time * 4.3 + w.x * 2.);
      w.xz += vec2(.8, .5) * gust * ${amount.toFixed(3)} * position.y;
      // Shrink into the ground with distance instead of popping.
      float d = distance((modelMatrix * instanceMatrix[3]).xz, cameraPosition.xz);
      w.y = mix(w.y, instanceMatrix[3].y - .3, smoothstep(${(reach * 0.7).toFixed(1)}, ${reach.toFixed(1)}, d));
      vec4 mvPosition = modelViewMatrix * w;
      gl_Position = projectionMatrix * mvPosition;`)
    // Light both sides alike: thin leaves glow when lit from behind.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
  }
  return m
}
function tuft() {
  const rnd = random(5), position: number[] = [], color: number[] = [], normal: number[] = []
  for (let k = 0; k < 11; k++) {
    const a = rnd() * TAU, r = 0.13 * rnd(), h = 0.2 + 0.24 * rnd(), bend = 0.06 + 0.16 * rnd(), w = 0.013 + 0.01 * rnd()
    const x = cos(a) * r, z = sin(a) * r, dx = -sin(a) * w, dz = cos(a) * w
    const mid = [x + cos(a) * bend * 0.35, h * 0.62, z + sin(a) * bend * 0.35], tip = [x + cos(a) * bend, h, z + sin(a) * bend]
    const L = [x - dx, 0, z - dz], R = [x + dx, 0, z + dz], l = [mid[0] - dx * 0.8, mid[1], mid[2] - dz * 0.8], q = [mid[0] + dx * 0.8, mid[1], mid[2] + dz * 0.8]
    position.push(...L, ...R, ...l, ...l, ...R, ...q, ...l, ...q, ...tip)
    const dry = rnd() > 0.72, low = dry ? [0.16, 0.12, 0.04] : [0.05, 0.075, 0.018], high = dry ? [0.5, 0.42, 0.17] : [0.22, 0.31, 0.075]
    for (const y of [0, 0, 1, 1, 0, 1, 1, 1, 2]) color.push(...low.map((v, i) => v + (high[i] - v) * (y / 2)))
    for (let i = 0; i < 9; i++) normal.push(cos(a) * 0.35, 0.93, sin(a) * 0.35)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  return g
}
/** Arching leaves cut from one column of the leaf sheet. */
function plant(column: number, leaves: number, len: number, wide: number, rise: number) {
  const rnd = random(20 + column), position: number[] = [], uv: number[] = [], normal: number[] = [], index: number[] = []
  const u = [[0.02, 0.235], [0.265, 0.445], [0.45, 0.76], [0.765, 0.995]][column]
  for (let k = 0; k < leaves; k++) {
    const a = (k / leaves) * TAU + rnd() * 0.7, L = len * (0.7 + 0.45 * rnd()), up = rise * (0.75 + 0.5 * rnd())
    const base = position.length / 3
    for (let j = 0; j <= 4; j++) {
      const t = j / 4, out = L * t * (0.75 + 0.2 * t), y = L * (up * t - (up * 0.62 + 0.18) * t * t)
      for (const s of [-1, 1]) {
        position.push(cos(a) * out - sin(a) * s * wide * L, y + 0.02, sin(a) * out + cos(a) * s * wide * L)
        uv.push(s < 0 ? u[0] : u[1], 0.19 + 0.64 * t)
        normal.push(cos(a) * 0.3, 0.95, sin(a) * 0.3)
      }
      if (j) index.push(base + j * 2 - 2, base + j * 2 - 1, base + j * 2, base + j * 2, base + j * 2 - 1, base + j * 2 + 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  g.setIndex(index)
  return g
}

export function undergrowth(leaves: T.Texture) {
  const { grass: tufts, plants } = detail
  leaves.colorSpace = T.SRGBColorSpace
  const group = new T.Group(), rnd = random(404)
  const grass = sway(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 0.13, tufts.reach)
  const leafy = sway(new T.MeshLambertMaterial({ map: leaves, alphaTest: 0.4, side: T.DoubleSide, color: 0xd8e0b8 }), 0.05, plants.reach)
  const kinds: [T.BufferGeometry, T.Material][] = [
    [tuft(), grass], [plant(0, 9, 0.95, 0.17, 1.15), leafy], [plant(1, 8, 0.8, 0.12, 1.5), leafy], [plant(2, 7, 0.62, 0.24, 1.25), leafy],
  ]
  const step = 54, chunks = Math.ceil(count / step)
  for (let c = 0; c < chunks; c++) {
    const lists: T.Matrix4[][] = kinds.map(() => [])
    const mid = at(c * step + step / 2), jungle = mid.surface !== 'stone'
    const add = (kind: number, i: number, off: number, size: number) => {
      const p = at(i), x = p.x + p.tz * off - mid.x, z = p.z - p.tx * off - mid.z
      const spot = locate(x + mid.x, z + mid.z)
      if (Math.abs(spot.off) < samples[spot.i].half + (kind ? samples[spot.i].verge + 0.7 : 0.25)) return // never on the road
      if (obstacles.some((o) => o.kind === 'stall' && Math.hypot(o.x - x - mid.x, o.z - z - mid.z) < 1.7)) return
      if ((course.id === 'angkor' && built(x + mid.x, z + mid.z)) || (course.id === 'taprohm' && stony(x + mid.x, z + mid.z))) return
      const placed = new T.Matrix4().makeRotationY(rnd() * TAU).scale(new T.Vector3(size, size * (0.8 + 0.5 * rnd()), size)).setPosition(x, 0, z)
      if (Math.hypot(stage.x - x - mid.x, stage.z - z - mid.z) > stage.radius) lists[kind].push(placed)
    }
    for (let n = 0; n < (jungle ? 495 : 405) * tufts.share; n++) {
      const i = c * step + rnd() * step, side = rnd() < 0.5 ? -1 : 1, near = rnd() < 0.6
      const { half, verge } = at(i), off = half + (near ? 0.3 + verge * rnd() : verge + 0.4 + 9 * rnd() ** 1.5)
      add(0, i, side * off, near ? 0.55 + 0.5 * rnd() : 0.8 + 1 * rnd())
    }
    for (let n = 0; n < (jungle ? 126 : 39) * plants.share; n++) {
      const i = c * step + rnd() * step, side = rnd() < 0.5 ? -1 : 1
      const off = at(i).half + at(i).verge + 0.8 + (jungle ? 12 : 16) * rnd() ** 1.4
      add(1 + Math.floor(rnd() * 3), i, side * off, 0.8 + 1.1 * rnd())
    }
    lists.forEach((list, k) => {
      if (!list.length) return
      const m = new T.InstancedMesh(kinds[k][0], kinds[k][1], list.length)
      list.forEach((q, i) => m.setMatrixAt(i, q))
      m.position.set(mid.x, 0.02, mid.z)
      m.receiveShadow = true
      m.computeBoundingSphere()
      m.userData.reach = k ? plants.reach : tufts.reach
      group.add(m)
    })
  }
  return {
    group,
    update(camera: T.Camera, now: number) {
      time.value = now
      for (const m of group.children as T.InstancedMesh[]) m.visible = Math.hypot(m.position.x - camera.position.x, m.position.z - camera.position.z) < m.userData.reach + m.boundingSphere!.radius
    },
  }
}
export { time as breeze }
