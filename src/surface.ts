// One material for everything on a remork. Each vertex says what it is made of
// (`sort`) and where it sits on the resting vehicle (`rest`), so paint fades,
// vinyl creases, steel rusts and red dust settles where it would on a real one.
import * as T from 'three'
import { light } from './device'

/** Finish numbers, as stored in `sort`. Ten more means "in the livery colour". */
export const sorts = { cloth: 0, paint: 1, chrome: 2, glow: 3, vinyl: 4, wood: 5, rubber: 6, fabric: 7, alloy: 8, plastic: 9 } as const
/** A volume that says how open to the sky each point in and round a vehicle is. */
export const space = () => ({ map: { value: null as T.Data3DTexture | null }, low: { value: new T.Vector3() }, size: { value: new T.Vector3(1, 1, 1) } })
export type Room = ReturnType<typeof space>
const volume = space() // every remork's

/** Shared by everything that needs grain: noise, and bumps from a height. */
export const noise = /* glsl */ `
  uniform highp sampler3D shadeMap; uniform vec3 shadeLow, shadeSize;
  float hash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  // Tilt the normal by a height that exists only in this shader.
  vec3 raise(vec3 eye, vec3 n, float h, float facing) {
    vec3 sx = dFdx(eye), sy = dFdy(eye), r1 = cross(sy, n), r2 = cross(n, sx);
    float det = dot(sx, r1) * facing;
    vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
    return normalize(abs(det) * n - g);
  }
`
const shared = /* glsl */ `
  varying float vSort; varying vec4 vRest; varying vec3 vFlat;
  ${noise}
  float kRough, kMetal, kCoat, kHeight, kLamp, kOpen;
  void weather(inout vec3 c, float facing) {
    vec3 p = vRest.xyz, n = normalize(vFlat) * facing;
    bool turning = vRest.w < .5;
    // Fine detail fades out before it can shimmer.
    float px = max(length(dFdx(p)), length(dFdy(p))), fine = 1. - smoothstep(.0015, .006, px), thread = 1. - smoothstep(.0005, .0014, px), mid = 1. - smoothstep(.006, .03, px);
    float broad = noise3(p * 3.1 + 7.), patchy = noise3(p * 11.) * .6 + noise3(p * 27.) * .4, small = mix(.5, noise3(p * 95.), mid);
    kOpen = turning ? .8 : clamp(texture(shadeMap, (p + n * .055 - shadeLow) / shadeSize).r * 1.12, 0., 1.);
    float corner = 1. - smoothstep(.25, .85, kOpen);
    kMetal = 0.; kCoat = 0.; kHeight = 0.; kLamp = 0.; kRough = .8;
    float dusty = 1., s = vSort;
    if (s < .5) {
      // Canvas: sun-bleached on top, water-stained, woven.
      float stain = smoothstep(.42, .75, broad * .6 + patchy * .5);
      c = mix(c, vec3(dot(c, vec3(.3, .55, .15))) * 1.1, .10 + .12 * max(n.y, 0.));
      c *= .82 + .3 * broad - .2 * stain + .12 * (small - .5);
      kRough = .82;
      kHeight = .0005 * thread * (sin(p.x * 1600.) * sin(p.z * 1600.)) + .007 * noise3(p * vec3(9., 9., 5.)) + .0025 * noise3(p * 34.);
    } else if (s < 1.5) {
      // Brushed enamel over steel: faded, scratched, chipped to primer.
      c *= .84 + .3 * broad;
      c = mix(c, vec3(dot(c, vec3(.3, .55, .15))) * .9, .04 + .08 * broad);
      float scratch = smoothstep(.79, .84, noise3(p * vec3(130., 170., 7.))) * mid;
      float worn = noise3(p * 5.3 + 31.);
      float chip = smoothstep(.735, .75, patchy * .45 + noise3(p * 58.) * .33 + .26 * worn + .07 * corner + .05 * exp(-max(p.y - .3, 0.) * 5.)) * mid;
      c = mix(c, c * 1.45 + .02, scratch * .35);
      c = mix(c, mix(vec3(.10, .045, .026), vec3(.17, .155, .14), step(.55, small)), chip * .75);
      kRough = .32 + .2 * patchy + .3 * chip;
      kCoat = .55 * (1. - chip) * (1. - .5 * patchy);
      kHeight = .0011 * noise3(p * vec3(26., 34., 26.)) - .0007 * chip;
    } else if (s < 2.5) {
      float rust = smoothstep(.60, .78, patchy * .7 + .35 * corner + .1 * broad);
      c = mix(c * (.62 + .25 * broad), vec3(.135, .055, .025) * (.6 + small), rust * .85);
      kMetal = 1. - .85 * rust;
      kRough = .2 + .22 * patchy + .45 * rust;
      dusty = .6;
    } else if (s < 3.5) {
      // Moulded plastic lenses with a dull bulb behind them.
      float ribs = .5 + .5 * sin(p.y * 620.);
      c *= mix(.8, .55 + .5 * ribs, fine);
      kLamp = .16; kRough = .16; kCoat = 1.; dusty = .45;
      kHeight = .0009 * ribs * fine;
    } else if (s < 4.5) {
      // Vinyl: leather-grained and creased, rubbed paler where people sit.
      float crease = abs(noise3(p * vec3(17., 13., 21.)) - .5);
      c *= .72 + .3 * broad + .08 * smoothstep(.0, .06, crease);
      c = mix(c, c * 1.3 + .012, smoothstep(.55, .85, patchy) * .5);
      kRough = .44 + .16 * patchy;
      kHeight = -.0009 * smoothstep(.05, .0, crease) + .0007 * small * mid + .009 * noise3(p * 7.);
      dusty = .55;
    } else if (s < 5.5) {
      float rings = noise3(p * vec3(60., 60., 4.) + 3. * broad), pore = noise3(p * vec3(420., 420., 14.));
      c *= .5 + .72 * rings + .2 * mix(0., pore - .5, fine);
      kRough = .42 + .25 * patchy; kCoat = .25; kHeight = .0012 * rings;
      dusty = .8;
    } else if (s > 8.5) {
      // Moulded plastic, finely textured
      c *= .92 + .12 * broad;
      kRough = .46 + .12 * patchy; kHeight = .00018 * noise3(p * 900.) * fine; dusty = .5;
    } else if (s > 7.5) {
      // Anodised aluminium, drawn along its length and scuffed here and there
      float scuff = smoothstep(.74, .82, noise3(p * vec3(70., 90., 60.))) * mid;
      c *= .86 + .16 * broad + .25 * scuff;
      kMetal = 1.; kRough = .3 + .14 * patchy + .15 * scuff; dusty = .7;
    } else if (s > 6.5) {
      // Outdoor polyester: two shades of yarn, pulled into soft wrinkles
      float yarn = noise3(p * vec3(700., 260., 700.)), wrinkle = 1. - abs(2. * noise3(p * vec3(13., 10., 13.) + 2. * broad) - 1.);
      c *= .86 + .16 * broad + .30 * (yarn - .5) * fine + .10 * (small - .5);
      kRough = .86; dusty = .35;
      kHeight = .0035 * wrinkle * wrinkle + .0012 * noise3(p * 38.) + .0002 * (1. - smoothstep(.0002, .0007, px)) * sin((p.x + p.z) * 2100.) * sin((p.y + p.z) * 2100.);
    } else {
      // Tyres know their own axle: lugs round the tread, letters' worth of
      // ridges on the wall.
      float r = length(p.yz), a = atan(p.y, p.z);
      if (turning) {
        float crown = smoothstep(.92, .97, abs(n.y * p.y + n.z * p.z) / max(r, .01));
        float lug = smoothstep(-.2, .2, sin(a * 46. + 9. * sign(p.x) * abs(p.x) * 30.)) * smoothstep(.004, .008, abs(p.x));
        kHeight = .006 * lug * crown * mid + .0012 * sin(r * 420.) * (1. - crown) * fine;
        c *= mix(1., .55 + .6 * lug, crown * mid);
        c = mix(c, vec3(.17, .115, .075), (.16 + .42 * patchy) * (.5 + .5 * crown));
        dusty = 0.;
      }
      kRough = .88;
    }
    // Laterite dust: thrown up from the road, lying on ledges, packed in corners.
    float low = turning ? .32 : exp(-max(p.y - .12, 0.) / .2), ledge = turning ? 0. : smoothstep(.55, .95, n.y) * .2;
    float film = clamp((low * 1.0 + ledge + .34 * corner) * smoothstep(.12, .85, patchy * .8 + .35 * low) * dusty, 0., .82);
    float spatter = smoothstep(.735, .76, noise3(p * 62.) * .75 + .3 * low) * smoothstep(.95, .3, p.y) * mid * step(.01, dusty);
    film = max(film, spatter * (s > 6.5 && s < 7.5 ? .15 : .8)); // it brushes off cloth
    vec3 dust = vec3(.235, .155, .09) * (.7 + .5 * small);
    c = mix(c, dust, film);
    kRough = mix(kRough, .95, film); kMetal *= 1. - film; kCoat *= 1. - film; kLamp *= 1. - film;
    // Hands and rain leave the corners dark.
    c *= 1. - .3 * corner;
  }
`

/** For things that stand apart from any vehicle: this open everywhere. */
export function outdoors(open = 1) {
  const room = space(), t = new T.Data3DTexture(new Uint8Array([255 * open]), 1, 1, 1)
  t.format = T.RedFormat
  t.unpackAlignment = 1
  t.needsUpdate = true
  room.map.value = t
  return room
}

/** Hand a shader the volume that says how open each point is. */
export function openness(s: { uniforms: Record<string, unknown> }, room = volume) {
  s.uniforms.shadeMap = room.map
  s.uniforms.shadeLow = room.low
  s.uniforms.shadeSize = room.size
}
export function surface(shine: T.Texture, map: T.Texture | null = null, room?: Room) {
  const m = new T.MeshPhysicalMaterial({ vertexColors: true, side: T.DoubleSide, envMap: shine, clearcoat: light ? 0 : 1, clearcoatRoughness: 0.16, map })
  m.customProgramCacheKey = () => 'remork'
  m.onBeforeCompile = (s) => {
    openness(s, room)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float sort; attribute vec4 rest; varying float vSort; varying vec4 vRest; varying vec3 vFlat;')
      .replace('#include <color_vertex>', `vSort = mod(sort, 10.); vRest = rest; vFlat = normal; vColor = color;
        #ifdef USE_INSTANCING_COLOR
          // Canvas bleaches in the sun much faster than enamel does.
          vec3 own = mix(vec3(dot(instanceColor, vec3(.3, .55, .15))), instanceColor, sort < 10.5 ? .5 : .78);
          vColor *= mix(vec3(1.), own, step(9.5, sort));
        #endif`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + shared)
      .replace('#include <color_fragment>', '#include <color_fragment>\n float side_ = gl_FrontFacing ? 1. : -1.; weather(diffuseColor.rgb, side_);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = raise(-vViewPosition, normal, kHeight, side_);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * kLamp;')
      .replace('#include <lights_physical_fragment>', light ? '#include <lights_physical_fragment>' : '#include <lights_physical_fragment>\n material.clearcoat = kCoat;')
      .replace('#include <aomap_fragment>', `float shut = .12 + .88 * kOpen;
        reflectedLight.indirectDiffuse *= shut; reflectedLight.indirectSpecular *= shut * shut; ${light ? '' : 'clearcoatSpecularIndirect *= shut * shut;'}
        reflectedLight.directDiffuse *= .6 + .4 * kOpen;`)
  }
  return m
}

/** Give every mesh its resting place, and fill the volume that says how open
 *  each point is to the sky. */
export function settle(root: T.Object3D, wheels: T.Object3D[], measure: boolean, room?: Room, others: Float32Array[] = []) {
  root.updateMatrixWorld(true)
  const back = root.matrixWorld.clone().invert(), m = new T.Matrix4(), v = new T.Vector3(), solid: Float32Array[] = []
  root.traverse((o) => {
    const mesh = o as T.Mesh
    if (!mesh.isMesh || !mesh.geometry.attributes.sort) return
    const p = mesh.geometry.attributes.position, data = new Float32Array(p.count * 4), turning = wheels.includes(mesh.parent!)
    m.multiplyMatrices(back, mesh.matrixWorld)
    const placed = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      if (turning) data.set([v.x, v.y, v.z, 0], i * 4)
      v.applyMatrix4(m).toArray(placed, i * 3)
      if (!turning) data.set([v.x, v.y, v.z, 1], i * 4)
    }
    solid.push(placed)
    mesh.geometry.setAttribute('rest', new T.BufferAttribute(data, 4))
  })
  if (measure) fill([...solid, ...others], room)
}
function fill(solid: Float32Array[], room = volume) {
  // A stroller needs smaller cells, and fewer of them.
  const small = room !== volume, cell = small ? 0.024 : 0.035, low = small ? new T.Vector3(-0.54, -0.05, -1.44) : new T.Vector3(-1.05, -0.05, -4.4), [nx, ny, nz] = small ? [45, 70, 74] : [60, 66, 160]
  const full = new Uint8Array(nx * ny * nz), at = (x: number, y: number, z: number) => x + nx * (y + ny * z)
  const mark = (x: number, y: number, z: number) => {
    const i = Math.floor((x - low.x) / cell), j = Math.floor((y - low.y) / cell), k = Math.floor((z - low.z) / cell)
    if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) full[at(i, j, k)] = 1
  }
  // Every mesh is unindexed: nine numbers to a triangle.
  for (const p of solid) for (let t = 0; t < p.length; t += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = p.subarray(t, t + 9)
    const long = Math.max(Math.hypot(bx - ax, by - ay, bz - az), Math.hypot(cx - ax, cy - ay, cz - az), Math.hypot(cx - bx, cy - by, cz - bz))
    const steps = Math.max(1, Math.ceil(long / (cell * 0.8)))
    for (let i = 0; i <= steps; i++) for (let j = 0; j <= steps - i; j++) {
      const u = i / steps, w = j / steps, q = 1 - u - w
      mark(ax * q + bx * u + cx * w, ay * q + by * u + cy * w, az * q + bz * u + cz * w)
    }
  }
  // Only points near a surface are ever read.
  let close = full
  for (const step of [1, nx, nx * ny]) {
    const wider = new Uint8Array(full.length)
    for (let i = 3 * step; i < full.length - 3 * step; i++) if (close[i] | close[i - step] | close[i + step] | close[i - 2 * step] | close[i + 2 * step] | close[i - 3 * step] | close[i + 3 * step]) wider[i] = 1
    close = wider
  }
  const rays = Array.from({ length: 22 }, (_, i) => {
    const y = 1 - (2 * i + 1) / 22, r = Math.sqrt(1 - y * y), a = i * 2.39996
    return [Math.cos(a) * r, y, Math.sin(a) * r, 0.7 + 0.5 * y]
  })
  const total = rays.reduce((a, r) => a + r[3], 0), reach = [1.3, 2.4, 3.8, 5.6, 8, 11, 15, 20]
  const open = new Uint8Array(nx * ny * nz)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!close[at(i, j, k)]) { open[at(i, j, k)] = 255; continue }
    let seen = 0
    for (const [dx, dy, dz, w] of rays) {
      let free = 1
      for (const s of reach) {
        const x = Math.round(i + dx * s), y = Math.round(j + dy * s), z = Math.round(k + dz * s)
        if (y < 1) { free = 0.45; break } // the road gives some light back
        if (x < 0 || z < 0 || x >= nx || y >= ny || z >= nz) break
        if (full[at(x, y, z)]) { free = Math.min(1, s / 26); break }
      }
      seen += w * free
    }
    // Half the directions are hidden behind any flat wall.
    open[at(i, j, k)] = Math.min(255, 255 * 1.75 * (seen / total))
  }
  const t = new T.Data3DTexture(open, nx, ny, nz)
  t.format = T.RedFormat
  t.minFilter = t.magFilter = T.LinearFilter
  t.unpackAlignment = 1
  t.needsUpdate = true
  room.map.value = t
  room.low.value.copy(low)
  room.size.value.set(nx * cell, ny * cell, nz * cell)
}

/** The dark patch under a vehicle that a sun shadow alone does not give. */
export const contact = new T.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  vertexShader: `varying vec2 at; void main() { at = uv * 2. - 1.; vec4 p = vec4(position, 1.);
    #ifdef USE_INSTANCING
      p = instanceMatrix * p;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * p; }`,
  fragmentShader: `varying vec2 at; void main() { vec2 e = smoothstep(vec2(1.), vec2(.25), abs(at)); gl_FragColor = vec4(.012, .010, .008, .62 * e.x * e.y); }`,
})

/** Say where a rider's piece rests on the vehicle. */
export function placed(g: T.BufferGeometry, x: number, y: number, z: number) {
  const p = g.attributes.position, data = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) data.set([p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z], i * 3)
  g.setAttribute('rest', new T.BufferAttribute(data, 3))
  return g
}
