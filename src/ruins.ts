// Ta Prohm outside the baked stones: the laterite walls, the blocks a falling
// tree brought down, and the giant trees with their roots.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { instances } from './boxes'
import { laterite } from './causeway'
import { ruin } from './courses'
import type { loadShapes, loadTrees } from './library'
import { abs, hypot, max, random, sin, cos, TAU } from './math'
import { weathered } from './rails'

const { gallery: g, hall, shrine, arch, west, south, breach } = ruin
const wings = 14.2, gap = 6.8 // where the gate's low wings stop; half width of the broken place
/** Runs of wall: from, to, on which line, along Z or not, how high. */
const lines: [from: number, to: number, line: number, upright: boolean, high: number][] = [
  [-230, -wings, west, true, ruin.wall], [wings, south + 1.3, west, true, ruin.wall],
  [west, breach - gap, south, false, ruin.wall], [breach + gap, 260, south, false, ruin.wall],
  // The inner wall, from the outer one to the fig and on to the gallery.
  [west + 1.3, arch[0] - 6, arch[1], false, 2.9], [arch[0] + 6, g.west - 0.4, arch[1], false, 2.9],
]
/** True on the stones and walls, where nothing may grow. */
export function stony(x: number, z: number, room = 0.4) {
  for (const b of [g, hall, shrine]) if (x > b.west - 1 - room && x < b.east + 1 + room && z > b.north - 1 - room && z < b.south + 1 + room) {
    if (b === hall) return true
    // The courtyard inside the gallery is open ground.
    if (b === shrine || x < g.west + 7 || x > g.east - 7 || z < g.north + 7 || z > g.south - 7 || hypot(x + 3, z + 2) < 22) return true
  }
  if (abs(x - west) < 7 + room && abs(z) < 15) return true
  return lines.some(([a, b, line, upright]) => (upright ? abs(x - line) < 1.4 + room && z > a && z < b : abs(z - line) < 1.4 + room && x > a && x < b))
}

export function walls() {
  const group = new T.Group(), rnd = random(31)
  for (const high of [ruin.wall, 2.9]) {
    const w = laterite(high, rnd, high < 4 ? 2 : 1.5, 0x5f4a3d, 0.8)
    for (const [a, b, line, upright, h] of lines) if (h === high) w.run(a, b, line, upright)
    group.add(w.group)
  }
  // Each side of the broken place steps down to the ground in loose blocks.
  const blocks: T.Matrix4[] = [], tones: T.Color[] = [], q = new T.Quaternion(), e = new T.Euler()
  const drop = (x: number, y: number, z: number, size: number, tilt: number) => {
    blocks.push(new T.Matrix4().compose(new T.Vector3(x, y, z), q.setFromEuler(e.set((rnd() - 0.5) * tilt, tilt > 0.3 ? rnd() * TAU : (rnd() - 0.5) * 0.1, (rnd() - 0.5) * tilt)).clone(), new T.Vector3(0.95 * size, 0.44 * size, 0.7 * size)))
    tones.push(new T.Color(0x6e4f41).lerp(new T.Color(0x7d7565), rnd() * 0.5).multiplyScalar(0.8 + 0.4 * rnd()))
  }
  for (const s of [-1, 1]) {
    const from = breach + s * gap
    for (let j = 0; j < 11; j++) for (let k = 0; k < 6 - j * 0.55; k++) for (const d of [-0.8, 0, 0.8]) if (k < 5) drop(from - s * (0.2 + k * 0.4) + 0.1 * rnd(), 0.2 + j * 0.42 * (1 - k * 0.12), south + d, 1.05, 0.12)
    for (let k = 0; k < 46; k++) {
      const a = rnd() * TAU, r = 3.4 * rnd() ** 0.8, x = from + s * 1.6 + cos(a) * r, z = south + sin(a) * r * 1.5
      if (abs(x - breach) > 5.4) drop(x, max(0.1, 0.9 - r * 0.26) * rnd(), z, 0.6 + 0.6 * rnd(), 1.1)
    }
  }
  // The inner wall crumbles away before the fig.
  for (const s of [-1, 1]) for (let k = 0; k < 34; k++) {
    const u = rnd(), x = arch[0] + s * (6.3 - 1.1 * u), y = 2.6 * (1 - u) ** 1.4 * rnd()
    drop(x, 0.15 + y, arch[1] + (rnd() - 0.5) * (2.2 + 1.4 * u), 0.7 + 0.4 * rnd(), y > 0.9 ? 0.25 : 0.9)
  }
  // Fallen blocks along the foot of every wall.
  for (const [a, b, line, upright] of lines) for (let k = 0; k < abs(b - a) / 4; k++) {
    const u = a + (b - a) * rnd(), v = line + (rnd() < 0.5 ? -1 : 1) * (1.6 + 1.1 * rnd() ** 2), x = upright ? v : u, z = upright ? u : v
    if (hypot(x - arch[0], z - arch[1]) > 9) drop(x, 0.12, z, 0.5 + 0.5 * rnd(), 0.7)
  }
  group.add(instances(new RoundedBoxGeometry(1, 1, 1, 1, 0.1), weathered(0xffffff, 0.85), blocks, tones))
  return group
}

/** Pale bark drawn out along the trunk, with moss on what lies level. */
function bark() {
  const m = weathered(0xb3a48c, 0.55, 1), before = m.onBeforeCompile
  m.vertexColors = true
  m.customProgramCacheKey = () => 'great bark'
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r)
    s.fragmentShader = s.fragmentShader.replace('diffuseColor.rgb *= .55 + .45 * smoothstep(.0, .35, stoneAt.y);', `
      float side = abs(stoneUp.x) > abs(stoneUp.z) ? stoneAt.z : stoneAt.x;
      float fibre = texture2D(grain, vec2(side * 1.9, stoneAt.y * .16)).g, patches = texture2D(grain, vec2(side * .35, stoneAt.y * .22) + .4).g;
      diffuseColor.rgb *= .62 + 1.15 * fibre;
      // Lichen in pale islands, and damp green towards the ground.
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46, .45, .39) * (.6 + .9 * fibre), .55 * smoothstep(.34, .5, patches));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10, .125, .045) * (.5 + 1.8 * fibre), .5 * smoothstep(3.5, .0, stoneAt.y) * smoothstep(.2, .42, patches + .2 * b));
      diffuseColor.rgb *= .6 + .4 * smoothstep(.0, .3, stoneAt.y);`)
  }
  return m
}

export function giants(parts: Awaited<ReturnType<typeof loadShapes>>, trees: Awaited<ReturnType<typeof loadTrees>>, leaf: { material: T.Material; depth: T.Material }) {
  const group = new T.Group(), wood = bark(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0)
  const all = ruin.giants.map(([model, x, z, turn, size], n) => {
    const m = new T.Matrix4().compose(new T.Vector3(x, 0, z), q.setFromAxisAngle(up, turn).clone(), new T.Vector3(size, size, size))
    // A crown borrowed from the tallest trees, spread wide over the boughs.
    const kind = n % 2, [, top] = trees.sizes[kind], tall = ({ rider: 36, arch: 31, buttress: 33, fallen: 0 }[model] * size) / top, wide = tall * 1.35
    const crown = tall ? new T.Matrix4().compose(new T.Vector3(x, -1, z), q.setFromAxisAngle(up, turn + n).clone(), new T.Vector3(wide, tall, wide)) : null
    return { model, x, z, m, crown, kind, ball: new T.Sphere(new T.Vector3(x, 15 * size, z), 21 * size) }
  })
  const batch = (geometry: T.BufferGeometry, material: T.Material, shadow: boolean, depth?: T.Material) => {
    const o = new T.InstancedMesh(geometry, material, all.length)
    o.count = 0
    o.frustumCulled = false
    o.castShadow = shadow
    o.receiveShadow = shadow && !depth
    if (depth) o.customDepthMaterial = depth
    group.add(o)
    return o
  }
  const models = [...new Set(all.map((o) => o.model))]
  const trunks = Object.fromEntries(models.map((k) => [k, [0, 1].map((l) => batch(parts[`${k}-${l}`], wood, true))]))
  const crowns = [0, 1].map((k) => (['near', 'mid'] as const).map((l) => batch(trees.kinds[k][l].leaves, leaf.material, true, leaf.depth)))
  const every = [...Object.values(trunks), ...crowns].flat(), frustum = new T.Frustum(), clip = new T.Matrix4()
  return {
    group,
    update(camera: T.Camera) {
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      for (const o of every) o.count = 0
      const put = (o: T.InstancedMesh, m: T.Matrix4) => o.setMatrixAt(o.count++, m)
      for (const t of all) {
        const d = hypot(t.x - camera.position.x, t.z - camera.position.z)
        if (d > 40 && !frustum.intersectsSphere(t.ball)) continue
        put(trunks[t.model][d < (t.model === 'buttress' ? 20 : 34) ? 0 : 1], t.m)
        if (t.crown) put(crowns[t.kind][d < 26 ? 0 : 1], t.crown)
      }
      for (const o of every) {
        o.visible = o.count > 0
        o.instanceMatrix.needsUpdate = true
      }
    },
  }
}
