// Everything underfoot: grass, worn paving, laterite dirt and mud with
// puddles. One shader draws the road and its edges from the track data, so
// the grass beside the road and the open ground are the same grass.
import * as T from 'three'
import { PI } from './math'
import { banks, plain } from './moat'
import { at, count, course, spacing } from './track'

export const grain = { value: null as T.Texture | null }

const shared = /* glsl */ `
  uniform sampler2D grain;
  varying vec3 ground;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec3 meadow(vec2 p, out float bare) {
    float fine = texture2D(grain, p * .31).g, broad = texture2D(grain, p * vec2(.047, .053) + .3).g;
    float blades = texture2D(grain, p * vec2(1.9, 1.3)).r;
    float far = texture2D(grain, p * .011 + .6).g;
    vec3 grass = mix(vec3(.105, .125, .034), vec3(.235, .235, .075), clamp(broad * 1.9 + far - .35, 0., 1.));
    grass *= .35 + 1.3 * fine + 1.2 * blades;
    bare = smoothstep(.30, .50, broad + .55 * far - .18 * blades);
    vec3 earth = vec3(.30, .195, .115) * (.35 + 1.5 * fine + .7 * blades);
    return mix(grass, earth, .72 * bare);
  }
`

function patch(m: T.MeshLambertMaterial, vertex: string, declare: string, color: string, light = '') {
  // Three.js would otherwise share one compiled shader between all of these.
  m.customProgramCacheKey = () => vertex + color
  m.onBeforeCompile = (s) => {
    s.uniforms.grain = grain
    s.vertexShader = 'varying vec3 ground;\n' + declare + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n ground = (modelMatrix * vec4(position, 1.)).xyz;\n ${vertex}`)
    s.fragmentShader = shared + (declare ? 'float puddle;\n' : '') + declare.replace(/attribute[^;]+;/g, '') + s.fragmentShader
      .replace('#include <color_fragment>', color)
      .replace('#include <opaque_fragment>', light + '\n#include <opaque_fragment>')
  }
  return m
}

const roadColor = /* glsl */ `
  vec2 p = ground.xz;
  float off = lane.x, half_ = lane.y, s = lane.z;
  float bare;
  vec3 c = meadow(p, bare);
  float n1 = texture2D(grain, p * .13).g, n2 = texture2D(grain, p * .52 + .4).g, n3 = texture2D(grain, p * 1.45).r, big = texture2D(grain, p * .031 + .2).g;

  // Sandstone slabs in running courses, polished by traffic, sand in the joints.
  float row = floor(s / 1.18), shift = hash(vec2(row, 3.));
  float across = off / (1.05 + .5 * hash(vec2(row, 9.))) + shift;
  vec2 id = vec2(floor(across), row), cell = vec2(fract(across), fract(s / 1.18));
  vec2 edge = min(cell, 1. - cell) * vec2(1.3, 1.18), px = fwidth(vec2(off, s)) * 1.2;
  float gap = min(edge.x, edge.y), joint = 1. - smoothstep(.012, .05 + max(px.x, px.y), gap + .05 * (n2 - .3));
  float tone = hash(id + 7.), lost = step(.93, hash(id + 31.)) * smoothstep(.35, .75, abs(off) / half_);
  vec3 slab = mix(vec3(.36, .315, .25), vec3(.50, .45, .37), tone) * (.42 + 1.1 * n1 + .75 * n2 + .3 * n3);
  slab = mix(slab, slab * vec3(1.13, .93, .74), hash(id + 13.) * .7);
  float wear = exp(-pow(abs(abs(off) - 1.15) / .75, 2.));
  slab *= 1. + .13 * wear;
  vec3 sand = vec3(.47, .33, .205) * (.45 + 1.2 * n2 + .7 * n3);
  float drift = smoothstep(.34, .62, big + .35 * n1 + .42 * smoothstep(.55, 1., abs(off) / half_));
  vec3 stone = mix(slab, sand * .82, max(joint * .75, max(lost, drift * .82)));

  // Laterite: red dust, two ruts, a grassy crown and leaves at the edges.
  float rut = exp(-pow((abs(off + .5 * (big - .3)) - .95) / .36, 2.));
  vec3 dirt = mix(vec3(.38, .175, .085), vec3(.52, .27, .145), clamp(n1 * 1.6 + .3 * n2, 0., 1.)) * (.5 + 1.1 * n2 + .5 * n3);
  dirt *= 1. - .3 * rut;
  float crown = smoothstep(.62, .2, abs(off)) * smoothstep(.36, .5, big + .3 * n2);
  dirt = mix(dirt, c, .7 * crown);
  float leaf = step(.86, hash(floor(p * 9.))) * step(.45, n1 + .5 * smoothstep(.35, 1., abs(off) / half_));
  dirt = mix(dirt, mix(vec3(.25, .13, .05), vec3(.42, .27, .09), hash(floor(p * 9.) + 5.)), leaf * .6 * (1. - smoothstep(.02, .1, max(px.x, px.y))));

  // Mud: dark, with standing water in the ruts and hollows.
  float hollow = texture2D(grain, p * .045 + .1).g + .16 * rut + .1 * n1;
  float wet = smoothstep(.20, .42, hollow);
  vec3 mud = mix(vec3(.17, .115, .08), vec3(.27, .185, .125), n1) * (.55 + 1. * n2 + .4 * n3) * (1. - .45 * wet);
  puddle = kind.z * smoothstep(.295, .33, hollow) * smoothstep(half_, half_ - 1.2, abs(off));
  mud = mix(mud, vec3(.045, .036, .025), puddle);

  vec3 road = stone * kind.x + dirt * kind.y + mud * kind.z;
  float reach = half_ - abs(off) + (n1 - .3) * 2.1 + (n2 - .3) * .7;
  float onRoad = smoothstep(-.28, .34, reach);
  puddle *= onRoad;
  c = mix(c, road, onRoad);
  // Damp shade under the rails.
  c *= 1. - .45 * smoothstep(.55, 0., abs(abs(off) - half_ - lane.w - .22));
  diffuseColor.rgb = c;`

// Puddles borrow a plain sky colour. A real reflection would redraw the scene.
const puddleLight = /* glsl */ `
  float graze = pow(1. - clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0., 1.), 3.);
  float ripple = texture2D(grain, ground.xz * .35).g;
  outgoingLight = mix(outgoingLight, mix(vec3(.10, .115, .09), vec3(.62, .60, .58), smoothstep(.15, .5, ripple + .25 * graze)), puddle * (.22 + .62 * graze));`

export function ground() {
  const group = new T.Group()
  const field = new T.Mesh(
    course.id === 'angkor' ? plain() : new T.CircleGeometry(620, 48).rotateX(-PI / 2).translate(40, -0.03, 0),
    patch(new T.MeshLambertMaterial(), '', '', 'float bare; diffuseColor.rgb = meadow(ground.xz, bare);'),
  )
  field.receiveShadow = true
  if (course.id === 'angkor') {
    // Bare red earth on the banks, green towards the top.
    const slope = new T.Mesh(banks(), patch(new T.MeshLambertMaterial({ side: T.DoubleSide }), '', '', `float bare; vec3 c = meadow(ground.xz, bare);
      float clods = texture2D(grain, ground.xz * .7).g, low = smoothstep(-.1, -1.3, ground.y + .5 * clods);
      c = mix(c, vec3(.31, .155, .085) * (.4 + 1.5 * clods), .25 + .6 * low);
      diffuseColor.rgb = c * (1. - .55 * smoothstep(-1.15, -1.45, ground.y));`))
    slope.receiveShadow = true
    group.add(slope)
  }

  const position: number[] = [], lane: number[] = [], kind: number[] = [], index: number[] = []
  const across = 12
  for (let i = 0; i <= count; i += 2) {
    const p = at(i)
    const mix = [0, 0, 0]
    for (let k = -12; k <= 12; k += 2) mix[{ stone: 0, dirt: 1, mud: 2, grass: 1 }[at(i + k).surface]] += 1 / 13
    for (let j = 0; j <= across; j++) {
      const off = ((j / across) * 2 - 1) * (p.half + p.verge + 1.2)
      position.push(p.x + p.tz * off, 0.03, p.z - p.tx * off)
      lane.push(off, p.half, i * spacing, p.verge)
      kind.push(...mix)
      const v = (i / 2) * (across + 1) + j
      if (i && j) index.push(v - across - 2, v - 1, v - across - 1, v - across - 1, v - 1, v)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('aLane', new T.Float32BufferAttribute(lane, 4))
  g.setAttribute('aKind', new T.Float32BufferAttribute(kind, 3))
  g.setIndex(index)
  const road = new T.Mesh(
    g,
    patch(
      new T.MeshLambertMaterial({ side: T.DoubleSide }),
      'lane = aLane; kind = aKind;',
      'attribute vec4 aLane; attribute vec3 aKind; varying vec4 lane; varying vec3 kind;\n',
      roadColor,
      puddleLight,
    ),
  )
  road.receiveShadow = true
  group.add(field, road)
  return group
}
