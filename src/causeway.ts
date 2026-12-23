// Angkor Thom's stonework outside the gates themselves: the rows of gods and
// demons with their serpents, and the laterite city wall.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { instances } from './boxes'
import { city } from './courses'
import { abs, max, PI, random, sin, TAU } from './math'
import { hood, weathered } from './rails'
import type { loadShapes } from './library'

export const rows = { x: 6.35, from: 25, to: 97, count: 54 } // half width, z range, giants on each side
const step = (rows.to - rows.from) / (rows.count - 1)

/** Stone with crease shading from the sculpting step and joints between blocks. */
function carved(color: number) {
  const m = weathered(color, 0.4, 0.9), before = m.onBeforeCompile
  m.vertexColors = true
  m.customProgramCacheKey = () => 'carved'
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r)
    s.fragmentShader = s.fragmentShader.replace('diffuseColor.rgb *= .55 + .45 * smoothstep(.0, .35, stoneAt.y);', `
      float bed = min(abs(stoneAt.y - .86), abs(stoneAt.y - 1.38));
      diffuseColor.rgb *= mix(.45, 1., smoothstep(.004, .016, bed));
      diffuseColor.rgb *= .6 + .4 * smoothstep(.25, .7, stoneAt.y);`)
  }
  return m
}

export function causeway(parts: Awaited<ReturnType<typeof loadShapes>>) {
  const group = new T.Group(), rnd = random(54), stone = carved(0xa2947f)
  const up = new T.Vector3(0, 1, 0), q = new T.Quaternion(), e = new T.Euler()
  interface One { x: number; z: number; body: T.Matrix4; head: T.Matrix4 | null; kind: number; tone: T.Color; face: T.Color }
  const all: One[] = []
  for (const side of [-1, 1]) for (let k = 0; k < rows.count; k++) {
    // Gods on the left as you arrive, demons on the right.
    const end = k === 0 || k === rows.count - 1, size = (end ? 1.42 : 1.26) * (0.97 + 0.06 * rnd())
    const x = side * (rows.x + 0.12), z = rows.from + k * step, turn = -side * (PI / 2) + (rnd() - 0.5) * 0.1
    const body = new T.Matrix4().compose(new T.Vector3(x, 0.24, z), q.setFromAxisAngle(up, turn).clone(), new T.Vector3(size, size, size))
    // Time has taken some heads, and some have been replaced in paler stone.
    const fate = rnd(), lost = !end && fate < 0.13, fresh = fate > 0.8
    const head = new T.Matrix4().compose(new T.Vector3(0, 1.66, 0.0), q.setFromEuler(e.set((rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.24, (rnd() - 0.5) * 0.06)).clone(), new T.Vector3(1.12, 1.12, 1.12))
    const shade = 0.72 + 0.4 * rnd()
    all.push({
      x, z, body, head: lost ? null : head.premultiply(body), kind: (side < 0 ? 0 : 2) + (rnd() < 0.5 ? 0 : 1),
      tone: new T.Color(shade, shade * (0.97 + 0.04 * rnd()), shade * (0.94 + 0.06 * rnd())), face: fresh ? new T.Color(1.32, 1.3, 1.26) : new T.Color(shade, shade * 0.98, shade * 0.95),
    })
  }
  const names = ['deva-0', 'deva-1', 'asura-0', 'asura-1']
  const batches = ['body', ...names].map((name) => [0, 1].map((level) => {
    const m = new T.InstancedMesh(parts[`${name}-${level}`], stone, rows.count * 2)
    m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(rows.count * 6), 3)
    m.castShadow = m.receiveShadow = !level
    m.frustumCulled = false
    group.add(m)
    return m
  }))

  // The serpents: one long body on each side, its hood of heads at the south end.
  const scales = weathered(0x9a8d78, 0.45)
  for (const side of [-1, 1]) {
    const x = side * (rows.x - 0.55), path = new T.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => new T.Vector3(x + 0.03 * sin(i * 1.7), 1.53 + 0.025 * sin(i * 2.3), rows.from - 1.2 + (i * (rows.to - rows.from + 2.6)) / 39)))
    const body = new T.Mesh(new T.TubeGeometry(path, 150, 0.2, 9), scales)
    body.castShadow = body.receiveShadow = true
    group.add(body)
    const plinth = new T.Mesh(new T.BoxGeometry(1.5, 0.28, rows.to - rows.from + 4), scales)
    plinth.position.set(side * (rows.x + 0.05), 0.12, (rows.from + rows.to) / 2)
    plinth.receiveShadow = true
    group.add(plinth)
  }
  const fan = hood(7)
  const hoods = [-1, 1].flatMap((side) => [
    new T.Matrix4().makeScale(1.5, 1.75, 1.9).setPosition(side * (rows.x + 0.45), 0.1, rows.to + 1.5),
    // Small hoods at both ends of the plain eastern causeway.
    ...[city.moat[0] + 1, city.moat[1] - 1].map((x, k) => new T.Matrix4().makeRotationY(k ? PI / 2 : -PI / 2).scale(new T.Vector3(1.05, 1.05, 1.05)).setPosition(x, 0, city.gate + side * 7)),
  ])
  group.add(instances(fan, scales, hoods))

  // The eastern causeway lost its giants: only stumps and tumbled blocks remain.
  const stumps: T.Matrix4[] = [], tones: T.Color[] = []
  for (const side of [-1, 1]) for (let k = 0; k < 26; k++) {
    if (rnd() < 0.2) continue
    const h = 0.4 + 0.65 * rnd() ** 2, x = city.moat[0] + 3.4 + k * 1.72
    stumps.push(new T.Matrix4().compose(new T.Vector3(x, h / 2 - 0.02, city.gate + side * (6.1 + 0.25 * rnd())), q.setFromEuler(e.set((rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.2)).clone(), new T.Vector3(0.9 + 0.5 * rnd(), h, 0.75)))
    tones.push(new T.Color(0x8d7f69).multiplyScalar(0.7 + 0.45 * rnd()))
  }
  group.add(instances(new RoundedBoxGeometry(1, 1, 1, 2, 0.13), weathered(0xffffff, 0.8), stumps, tones))

  const frustum = new T.Frustum(), clip = new T.Matrix4(), ball = new T.Sphere(new T.Vector3(), 2.2)
  return {
    group,
    tally: { near: 0, mid: 0 },
    update(camera: T.Camera) {
      group.visible = true
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      const n = batches.map(() => [0, 0])
      this.tally.near = this.tally.mid = 0
      for (const o of all) {
        const d = Math.hypot(o.x - camera.position.x, o.z - camera.position.z)
        ball.center.set(o.x, 1.4, o.z)
        if (d > 230 || (d > 12 && !frustum.intersectsSphere(ball))) continue
        const level = d < 24 ? 0 : 1
        const put = (b: number, m: T.Matrix4, c: T.Color) => {
          const i = n[b][level]++
          batches[b][level].setMatrixAt(i, m)
          batches[b][level].setColorAt(i, c)
        }
        put(0, o.body, o.tone)
        if (o.head) put(1 + o.kind, o.head, o.face)
        this.tally[level ? 'mid' : 'near']++
      }
      batches.forEach((pair, b) => pair.forEach((m, l) => {
        m.count = n[b][l]
        m.visible = m.count > 0
        m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true
      }))
    },
  }
}

/** Bayon far off at the end of the avenue: a photograph of the model, pale with
 *  the morning haze. */
export function vista(map: T.Texture) {
  map.colorSpace = T.SRGBColorSpace
  const m = new T.MeshBasicMaterial({ map, transparent: true, fog: false, depthWrite: false })
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.50, .54, .55), .52 + .4 * smoothstep(.42, .1, vMapUv.y));')
  }
  const o = new T.Mesh(new T.PlaneGeometry(180, 90).translate(0, 32, 0), m)
  o.position.set(0, 0, -400)
  o.renderOrder = -0.5
  return o
}

/** Laterite in courses, its top broken here and there. */
export function laterite(h: number, rnd: () => number, rough = 1, color = 0x64463a, moss = 0) {
  const group = new T.Group()
  const m = weathered(color, 0.6, 1), before = m.onBeforeCompile
  m.customProgramCacheKey = () => 'wall' + moss
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r)
    s.fragmentShader = s.fragmentShader.replace('diffuseColor.rgb *= .55 + .45 * smoothstep(.0, .35, stoneAt.y);', `
      // Courses of big pitted blocks, streaked where rain runs down.
      float along = abs(stoneUp.x) > .5 ? stoneAt.z : stoneAt.x;
      float course = floor(stoneAt.y / .44), shift = fract(sin(course * 12.9) * 43.7);
      vec2 cell = vec2(fract(along / .92 + shift), fract(stoneAt.y / .44)), px = fwidth(vec2(along / .92, stoneAt.y / .44));
      vec2 rim = min(cell, 1. - cell) * vec2(.92, .44);
      float seen = 1. - smoothstep(.12, .5, max(px.x, px.y));
      float tone = fract(sin(dot(vec2(floor(along / .92 + shift), course), vec2(12.99, 78.2))) * 4375.5);
      diffuseColor.rgb *= mix(1., (.8 + .4 * tone) * mix(.5, 1., smoothstep(.008, .035, min(rim.x, rim.y))), seen);
      float streak = texture2D(grain, vec2(along * .33, stoneAt.y * .035)).g;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.052, .047, .037), smoothstep(.17, .42, streak + .12 * smoothstep(3., 8., stoneAt.y)) * .82);
      ${moss ? `float damp = texture2D(grain, vec2(along * .07, stoneAt.y * .11) + .3).g + .25 * streak;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.105, .125, .055) * (.4 + 1.9 * a.g), ${moss.toFixed(2)} * smoothstep(.2, .5, damp + .3 * smoothstep(2., .0, stoneAt.y)));` : ''}
      diffuseColor.rgb *= .5 + .5 * smoothstep(.0, 1.2, stoneAt.y);`)
  }
  /** A run of wall from a to b along X, or along Z when upright. */
  const run = (a: number, b: number, line: number, upright: boolean) => {
    const n = Math.ceil(abs(b - a) / 2.4), len = (b - a) / n, position: number[] = [], index: number[] = [], normal: number[] = []
    let top = h
    const quad = (p: number[][], nx: number, ny: number, nz: number) => {
      const v = position.length / 3
      for (const [u, y, w] of p) { position.push(...(upright ? [w, y, u] : [u, y, w])); normal.push(...(upright ? [nz, ny, nx] : [nx, ny, nz])) }
      index.push(v, v + 1, v + 2, v, v + 2, v + 3)
    }
    let last = top
    for (let i = 0; i < n; i++) {
      if (rnd() < 0.35 * rough) top = h - (rnd() < 0.3 * rough ? 0.44 * Math.ceil(4 * rough * rnd()) : 0.44 * Math.round(rnd()))
      const u = a + i * len, v = u + len
      for (const s of [-1, 1]) quad([[u, -0.3, line + s * 1.35], [v, -0.3, line + s * 1.35], [v, top, line + s * 1.15], [u, top, line + s * 1.15]], 0, 0.02, s)
      quad([[u, top, line - 1.15], [v, top, line - 1.15], [v, top, line + 1.15], [u, top, line + 1.15]], 0, 1, 0)
      if (last !== top) quad([[u, max(last, top), line - 1.15], [u, max(last, top), line + 1.15], [u, Math.min(last, top), line + 1.15], [u, Math.min(last, top), line - 1.15]], last > top ? 1 : -1, 0, 0)
      last = top
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
    g.setIndex(index)
    const o = new T.Mesh(g, m)
    o.castShadow = o.receiveShadow = true
    group.add(o)
  }
  m.side = T.DoubleSide
  return { group, run }
}
/** Eight metres high round the city. It stops at the wings of the two gates. */
export function wall() {
  const rnd = random(12), { group, run } = laterite(city.wall, rnd)
  const ends = 14.2 // where the gate's own low wings stop
  run(-380, -ends, 0, false)
  run(ends, city.east + 1.3, 0, false)
  run(-380, city.gate - ends, city.east, true)
  run(city.gate + ends, 1.3, city.east, true)
  // Fallen blocks at the foot of the wall beside the gates.
  const blocks: T.Matrix4[] = [], q = new T.Quaternion(), e = new T.Euler()
  for (let k = 0; k < 90; k++) {
    const south = rnd() < 0.55, s = rnd() < 0.5 ? -1 : 1, along = s * (12 + 60 * rnd() ** 1.6), out = (rnd() < 0.6 ? 1 : -1) * (2.2 + 3.2 * rnd() ** 2)
    const x = south ? along : city.east + out, z = south ? out : city.gate + along, k2 = 0.5 + 0.5 * rnd()
    blocks.push(new T.Matrix4().compose(new T.Vector3(x, 0.12 * k2, z), q.setFromEuler(e.set(rnd() * 0.5, rnd() * TAU, rnd() * 0.5)).clone(), new T.Vector3(1.05 * k2, 0.5 * k2, 0.62 * k2)))
  }
  group.add(instances(new RoundedBoxGeometry(1, 1, 1, 2, 0.1), weathered(0x6e4f41, 0.8), blocks))
  return group
}
