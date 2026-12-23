// The ground of the Angkor Thom track: the city's south-east corner with its
// moat cut into the plain, sloping banks, laterite causeways and still water
// that mirrors the wall.
import * as T from 'three'
import { instances } from './boxes'
import { city } from './courses'
import { grain } from './ground'
import { weathered } from './rails'
import { random } from './math'

const far = 380
type Edge = [x: number, z: number, slope: number] // slope: metres the bank runs out from this corner to the next
const [n0, s0] = city.south, [w0, e0] = city.moat, b = city.bank, g = city.gate
/** Outlines of the water, clockwise seen from above. Causeway sides stand
 *  upright; the other banks are earth. */
const pools: Edge[][] = [
  [[-far, n0, 3.4], [-b, n0, 0.35], [-b, s0, 4.6], [-far, s0, 0]],
  [[b, n0, 3.4], [w0, n0, 3.4], [w0, g + b, 0.35], [e0, g + b, 4.6], [e0, s0, 4.6], [b, s0, 0.35]],
  [[w0, -far, 0], [e0, -far, 4.6], [e0, g - b, 0.35], [w0, g - b, 3.4]],
]
/** Move each edge of a right-angled outline inwards by its own slope. */
const inset = (p: Edge[], k: number) => p.map(([x, z], i) => {
  const [px, pz, ps] = p[(i + p.length - 1) % p.length], [nx, nz] = p[(i + 1) % p.length], s = p[i][2]
  // Inwards is to the right of travel: clockwise with z down the page.
  const ax = Math.sign(x - px), az = Math.sign(z - pz), bx = Math.sign(nx - x), bz = Math.sign(nz - z)
  return [x + k * (-az * ps - bz * s), z + k * (ax * ps + bx * s)] as const
})
/** True where there is water or bank. */
export const wet = (x: number, z: number, room = 0) =>
  (z > n0 - room && z < s0 + room && x < e0 + room && Math.abs(x) > b - room) ||
  (x > w0 - room && x < e0 + room && z < s0 + room && Math.abs(z - g) > b - room)

/** Ground where nothing may grow: water, gateways and the stone causeways. */
export const built = (x: number, z: number) => wet(x, z, 0.5) || (Math.abs(z) < 7 && Math.abs(x) < 16) || (Math.abs(x - city.east) < 7 && Math.abs(z - g) < 16) ||
  (Math.abs(x) < b + 1 && z > n0 - 1 && z < s0 + 2)

/** The plain with holes where the water is. */
export function plain() {
  const shape = new T.Shape([[-far, -far], [600, -far], [600, 560], [-far, 560]].map(([x, z]) => new T.Vector2(x, -z)))
  for (const p of pools) shape.holes.push(new T.Path(p.map(([x, z]) => new T.Vector2(x, -z))))
  return new T.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, -0.03, 0)
}
/** Sloping earth from the rim down below the water. */
export function banks() {
  const position: number[] = [], index: number[] = [], normal: number[] = [], rnd = random(9)
  for (const p of pools) p.forEach(([x, z, slope], i) => {
    if (slope < 1) return
    const [nx, nz] = p[(i + 1) % p.length], low = inset(p, 1), n = Math.max(1, Math.round(Math.hypot(nx - x, nz - z) / 3)), first = position.length / 3
    const [lx, lz] = low[i], [mx, mz] = low[(i + 1) % p.length]
    const ax = Math.sign(nx - x), az = Math.sign(nz - z)
    for (let k = 0; k <= n; k++) for (let j = 0; j <= 4; j++) {
      const t = k / n, u = j / 4, wander = j && j < 4 && k && k < n ? (rnd() - 0.5) * 0.7 : 0
      const X = x + (nx - x) * t, Z = z + (nz - z) * t, A = lx + (mx - lx) * t, B = lz + (mz - lz) * t
      position.push(X + (A - X) * u - az * wander, -0.03 - 2.5 * u ** 1.35, Z + (B - Z) * u + ax * wander)
      const l = Math.hypot(1, 0.75)
      normal.push((-az * 0.6) / l, 1 / l, (ax * 0.6) / l)
      if (k && j) { const v = first + k * 5 + j; index.push(v - 6, v - 5, v - 1, v - 1, v - 5, v) }
    }
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  geometry.setIndex(index)
  return geometry
}
/** Upright laterite sides of the two causeways, in courses, with a kerb. */
export function abutments() {
  const stone = weathered(0x6e4c3d, 0.65), kerb = weathered(0x9d917c, 0.6)
  const placed = new Map<T.Material, T.Matrix4[]>([[stone, []], [kerb, []]])
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, m: T.Material) => placed.get(m)!.push(new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z))
  for (const s of [-1, 1]) {
    // Each course steps out a little on its way down.
    for (let j = 0; j < 5; j++) {
      box(s * (b - 0.4 + 0.07 * j), -0.25 - 0.45 * j, (n0 + s0) / 2, 1.2, 0.45, s0 - n0 + 1.5, stone)
      box((w0 + e0) / 2, -0.25 - 0.45 * j, g + s * (b - 0.4 + 0.07 * j), e0 - w0 + 1.5, 0.45, 1.2, stone)
    }
    box(s * (b - 0.35), 0.02, (n0 + s0) / 2, 1.25, 0.1, s0 - n0 + 2, kerb)
    box((w0 + e0) / 2, 0.02, g + s * (b - 0.35), e0 - w0 + 2, 0.1, 1.25, kerb)
  }
  return new T.Group().add(...[...placed].map(([m, list]) => instances(new T.BoxGeometry(1, 1, 1), m, list)))
}

/** Dark still water. Rays that bounce off it meet the city wall and the trees
 *  behind it, worked out from their real positions, or else the sky. */
export function moat(sky: { value: T.Texture | null }, time: { value: number }) {
  const water = new T.ShaderMaterial({
    fog: true,
    uniforms: T.UniformsUtils.clone(T.UniformsLib.fog),
    vertexShader: `varying vec3 at;
      #include <fog_pars_vertex>
      void main() { vec4 w = modelMatrix * vec4(position, 1.); at = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D grain, skyMap; uniform float time; varying vec3 at;
      #include <common>
      #include <fog_pars_fragment>
      // What a level ray sees where it crosses an upright line of wall and trees.
      vec4 shoreline(float along, float up, float away, float wall) {
        float crown = 13. + 8. * texture2D(grain, vec2(along * .0061, .37)).g + 9. * texture2D(grain, vec2(along * .031, .71)).g;
        vec3 leaves = vec3(.055, .075, .024) * (.35 + 2.4 * texture2D(grain, vec2(along, up) * .055).g);
        vec3 stone = vec3(.15, .095, .07) * (.35 + 1.7 * texture2D(grain, vec2(along, up) * .16).g);
        vec3 c = mix(leaves, stone, wall * step(up, 7.2));
        float haze = exp(-pow(.0052 * away, 2.));
        return vec4(mix(vec3(.60, .65, .64), c, haze), smoothstep(crown + 1., crown - 1., up));
      }
      void main() {
        vec3 eye = normalize(at - cameraPosition);
        vec2 r = vec2(texture2D(grain, at.xz * .05 + time * .007).g, texture2D(grain, at.zx * .11 - time * .011).g) - .3;
        float d = distance(at, cameraPosition), calm = .055 * smoothstep(140., 10., d) + .012;
        vec3 ray = normalize(reflect(eye, normalize(vec3(r.x * calm, 1., r.y * calm))));
        vec3 heaven = texture2D(skyMap, vec2(atan(ray.x, ray.z) / 6.2832 + .5, .25 + .6 * ray.y)).rgb;
        vec3 mirror = heaven * .9;
        // The nearest of: the south wall, the east wall, the woods outside.
        float best = 1e5; vec4 hit = vec4(0.);
        float t = -at.z / ray.z;
        if (t > 0. && at.x + ray.x * t < ${city.east.toFixed(1)}) { best = t; hit = shoreline(at.x + ray.x * t, at.y + ray.y * t, t, 1.); }
        t = (${city.east.toFixed(1)} - at.x) / ray.x;
        if (t > 0. && t < best && at.z + ray.z * t < 0.) { best = t; hit = shoreline(at.z + ray.z * t, at.y + ray.y * t, t, 1.); }
        t = (${(s0 + 45).toFixed(1)} - at.z) / ray.z;
        if (t > 0. && t < best) { best = t; hit = shoreline(at.x + ray.x * t, at.y + ray.y * t, t, 0.); }
        t = (${(e0 + 45).toFixed(1)} - at.x) / ray.x;
        if (t > 0. && t < best) { best = t; hit = shoreline(at.z + ray.z * t, at.y + ray.y * t, t, 0.); }
        mirror = mix(mirror, hit.rgb, hit.a);
        float graze = .10 + .90 * pow(1. - clamp(-eye.y, 0., 1.), 3.);
        vec3 deep = vec3(.062, .062, .030) * (.7 + 1.1 * texture2D(grain, at.xz * .03).g);
        // Drifts of duckweed gather in patches.
        float weed = smoothstep(.40, .47, texture2D(grain, at.xz * .013 + .2).g + .16 * texture2D(grain, at.xz * .12).g);
        vec3 c = mix(deep, mirror, graze);
        c = mix(c, vec3(.13, .17, .045) * (.5 + 1.6 * texture2D(grain, at.xz * .9).g), weed * .82);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
  Object.assign(water.uniforms, { grain, skyMap: sky, time })
  // Two sheets that meet at the corner. The causeways stand in them.
  const group = new T.Group()
  const sheet = (x0: number, x1: number, z0: number, z1: number) => {
    const m = new T.Mesh(new T.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), water)
    m.position.set((x0 + x1) / 2, city.water, (z0 + z1) / 2)
    group.add(m)
  }
  sheet(-far, e0, n0, s0)
  sheet(w0, e0, -far, n0)
  return group
}
