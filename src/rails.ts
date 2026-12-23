// Roadside edges. Stone sections get a naga balustrade: a rounded serpent
// body on short posts, rising to a hooded fan of heads where it ends. In the
// jungle it is a low line of tumbled laterite blocks.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { instances } from './boxes'
import { grain } from './ground'
import { abs, atan2, cos, hypot, max, min, PI, random, sin } from './math'
import { at, count, course } from './track'

/** Weathered stone from the grain texture, projected from three sides. */
export function weathered(color: number, moss = 0.5, strength = 1) {
  const m = new T.MeshLambertMaterial({ color })
  m.customProgramCacheKey = () => `stone ${moss} ${strength}`
  m.onBeforeCompile = (s) => {
    s.uniforms.grain = grain
    s.vertexShader = 'varying vec3 stoneAt; varying vec3 stoneUp;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        stoneAt = (instanceMatrix * vec4(position, 1.)).xyz; stoneUp = mat3(instanceMatrix) * normal;
      #else
        stoneAt = (modelMatrix * vec4(position, 1.)).xyz; stoneUp = mat3(modelMatrix) * normal;
      #endif`)
    s.fragmentShader = 'uniform sampler2D grain; varying vec3 stoneAt; varying vec3 stoneUp;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 w = pow(abs(normalize(stoneUp)), vec3(4.)); w /= w.x + w.y + w.z;
      vec3 q = stoneAt * .62;
      vec3 a = texture2D(grain, q.zy).rgb * w.x + texture2D(grain, q.xz).rgb * w.y + texture2D(grain, q.xy).rgb * w.z;
      float b = texture2D(grain, stoneAt.xz * .09 + stoneAt.y * .2).g;
      diffuseColor.rgb *= mix(1., .3 + 1.6 * a.g + .9 * b, ${strength.toFixed(2)});
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .145, .05) * (.5 + 1.8 * a.r), ${moss.toFixed(2)} * smoothstep(.2, .55, b + .3 * a.g) * smoothstep(-.1, .9, normalize(stoneUp).y));
      diffuseColor.rgb *= .55 + .45 * smoothstep(.0, .35, stoneAt.y);`)
  }
  return m
}

/** Broad paved roads have the serpent; the narrow court at Ta Prohm has lost its own. */
const paved = (i: number) => at(i).surface === 'stone' && at(i).verge > 0.9 && (course.id !== 'taprohm' || at(i).half > 5)
/** Causeways and gates bring their own edges, except where the road closes in
 *  from the one to the other. */
const bare = (i: number) => {
  const p = at(i)
  return p.verge < 0.7 && (p.half + p.verge > 5.15 || min(...course.gates.map(([x, z]) => hypot(p.x - x, p.z - z))) < 6.6)
}
const edge = (i: number, side: number, extra = 0) => {
  const p = at(i), off = side * (p.half + p.verge + 0.22 + extra)
  return { x: p.x + p.tz * off, z: p.z - p.tx * off, turn: atan2(p.tx, p.tz), squeeze: max(0.45, 1 - p.bend * off) }
}

export function rails() {
  const group = new T.Group(), rnd = random(77)
  const position: number[] = [], normal: number[] = [], index: number[] = []
  const posts: T.Matrix4[] = [], blocks: T.Matrix4[] = [], tones: T.Color[] = [], ends: T.Matrix4[] = []
  const q = new T.Quaternion(), e = new T.Euler()
  const put = (x: number, y: number, z: number, rx: number, ry: number, rz: number, w: number, h: number, d: number) =>
    new T.Matrix4().compose(new T.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')).clone(), new T.Vector3(w, h, d))
  const ring = 10
  for (const side of [-1, 1]) {
    let last = -1
    for (let i = 0; i <= count; i++) {
      const here = paved(i), e0 = edge(i, side)
      if (here && i % 2 === 0) {
        // Each block of the body is about 1.5 m long, with a fine nick between.
        const nick = i % 6 === 0 ? 0.93 : 1, sag = 0.012 * sin(i * 0.7)
        const first = position.length / 3
        for (let k = 0; k <= ring; k++) {
          const a = (k / ring) * PI * 2
          const across = sin(a) * 0.185 * nick, up = 0.66 + sag + cos(a) * 0.165 * nick
          position.push(e0.x + cos(e0.turn) * across, up, e0.z - sin(e0.turn) * across)
          normal.push(cos(e0.turn) * sin(a), cos(a), -sin(e0.turn) * sin(a))
        }
        if (last >= 0) for (let k = 0; k < ring; k++) index.push(last + k, first + k, last + k + 1, last + k + 1, first + k, first + k + 1)
        last = first
      }
      if (!here) last = -1
      if (here && i % 5 === 0) posts.push(put(e0.x, 0.24, e0.z, 0, e0.turn, 0, 0.36, 0.56, 0.42))
      if (here !== paved(i + 1)) ends.push(put(e0.x, 0, e0.z, 0, e0.turn + (here ? 0 : PI), 0, 1, 1, 1))
      if (!here && !bare(i) && i % 3 === 0 && rnd() > 0.13) {
        const h = 0.34 + 0.22 * rnd()
        blocks.push(put(e0.x + (rnd() - 0.5) * 0.16, h * 0.42, e0.z + (rnd() - 0.5) * 0.16, (rnd() - 0.5) * 0.14, e0.turn + (rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.2, 0.5, h, 1.42 * e0.squeeze * (0.82 + 0.16 * rnd())))
        tones.push(new T.Color(0x8d5a41).lerp(new T.Color(0x7f7768), rnd() * 0.75).multiplyScalar(0.85 + 0.35 * rnd()))
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  g.setIndex(index)
  const stone = weathered(0xb0a48e, 0.45)
  stone.side = T.DoubleSide
  const body = new T.Mesh(g, stone)
  body.castShadow = body.receiveShadow = true
  group.add(body)
  group.add(instances(new RoundedBoxGeometry(1, 1, 1, 1, 0.09), stone, posts))
  group.add(instances(new RoundedBoxGeometry(1, 1, 1, 1, 0.12), weathered(0xffffff, 0.8), blocks, tones))
  group.add(instances(hood(), stone, ends))
  return group
}

/** A fan of heads under one hood, facing along the road. */
export function hood(heads = 5) {
  const shape = new T.Shape()
  shape.moveTo(-0.24, 0)
  shape.bezierCurveTo(-0.3, 0.45, -0.62, 0.6, -0.6, 0.98)
  for (let k = 0; k < heads; k++) {
    // Lobes along an arch, tallest in the middle.
    const a0 = PI * (1 - k / heads), a1 = PI * (1 - (k + 1) / heads), a = (a0 + a1) / 2
    const r = (t: number, out: number): [number, number] => [cos(t) * (0.6 + out), 0.98 + sin(t) * (0.62 + out)]
    shape.quadraticCurveTo(...r(a0, 0.1), ...r(a + 0.09, 0.2))
    shape.lineTo(...r(a, 0.27))
    shape.lineTo(...r(a - 0.09, 0.2))
    shape.quadraticCurveTo(...r(a1, 0.1), ...r(a1, 0))
  }
  shape.bezierCurveTo(0.62, 0.6, 0.3, 0.45, 0.24, 0)
  const g = new T.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.07, bevelSegments: 2, curveSegments: 5 })
  // Curl the hood forwards at the top.
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), x = p.getX(i)
    p.setZ(i, p.getZ(i) + 0.1 * y * y - 0.35 * x * x + 0.05 * abs(sin(x * 9)))
  }
  g.computeVertexNormals()
  return g
}
