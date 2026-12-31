// The driver and the passengers: what they are made of and how they move.
// Their shapes come from tools/bake/riders.ts.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { swing, windup } from './fruit'
import type { Rider } from './drivers'
import type { loadRiders } from './library'
import { acos, clamp, cos, sin } from './math'
import { noise, openness, placed, type Room } from './surface'

/** What the riders wear, by number, as stored in their `kind` attribute. */
export const cloths = { skin: 0, shirt: 1, polo: 2, blouse: 3, twill: 4, print: 5, krama: 6, straw: 7, hair: 8, leather: 9, plain: 10, plaid: 11, stripe: 12, jersey: 13, webbing: 14, robe: 15 } as const

/** Sculpted people, by the name of their pieces in riders.glb. */
export type Who = 'driver' | 'rider0' | 'rider1' | 'ace0' | 'ace1' | 'samma' | Bystander
/** Those beside the road, in crowd.glb. */
export type Bystander = `stand${0 | 1 | 2 | 3 | 4}` | `seller${0 | 1}`
export type People = Awaited<ReturnType<typeof loadRiders>>
type V = [number, number, number]

/** Skin, cloth, straw and hair in one material. Folds and weave are heights
 *  worked out per pixel; the only pictures are the faces. */
export function clothed(faces: T.Texture, shine: T.Texture, room?: Room) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, envMap: shine, envMapIntensity: 0.6 })
  m.customProgramCacheKey = () => 'people'
  const own = m.userData.own = { brim: { value: 9 } } // hair above this is inside a cap
  m.onBeforeCompile = (s) => {
    openness(s, room)
    s.uniforms.faces = { value: faces }
    Object.assign(s.uniforms, own)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 rest; attribute vec4 _kind;
        #ifdef USE_INSTANCING
          attribute float who;
          // Faces are above each other on the sheet, five men and four women, with the
          // ears in the space left and two monks below. A step is a new person.
          vec2 another(vec2 at, float step) {
            float row = floor(at.y * 6.);
            if (row > 4.5) return vec2(fract(at.x + .5 * mod(step, 2.)), at.y);
            if (at.x > .5 && row > 3.5) return at;
            return vec2(at.x, at.y + (mod(row + step, at.x < .5 ? 5. : 4.) - row) / 6.);
          }
        #endif
        varying vec3 vRest, vOut; varying vec2 vCloth; varying float vKind, vPicture, vSky;`)
      .replace('#include <color_vertex>', `vKind = _kind.x; vPicture = _kind.y / 255.; vSky = _kind.z / 255.; vRest = rest; vOut = normal; vCloth = uv; vColor = color;
        #ifdef USE_INSTANCING
          if (_kind.y > 0.) vCloth = another(uv, who);
          // Each rival's party has its own shirts and its own depth of tan.
          #ifdef USE_INSTANCING_COLOR
            if ((_kind.x > .5 && _kind.x < 3.5) || _kind.x > 14.5) vColor *= instanceColor;
          #endif
          if (_kind.x > 4.5 && _kind.x < 5.5) vColor = mix(vColor, vColor.gbr, fract(who * .37) );
        #endif`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D faces; uniform float brim; varying vec3 vRest, vOut; varying vec2 vCloth; varying float vKind, vPicture, vSky;
        ${noise}
        float cRough, cHeight, cSheen;
        float ridge(vec3 p) { float r = 1. - abs(2. * noise3(p) - 1.); return r * r; }
        float stripe(float x, float w, float blur) { return smoothstep(w + blur, w - blur, abs(fract(x) - .5)); }
        void wear(inout vec3 c) {
          vec3 p = vRest; vec2 q = vCloth;
          float px = max(length(dFdx(p)), length(dFdy(p))), near = 1. - smoothstep(.0007, .003, px), thread = 1. - smoothstep(.00025, .0007, px);
          float k = floor(vKind + .5), soft = noise3(p * 9.);
          cRough = .88; cHeight = 0.; cSheen = 0.;
          if (k < .5) {
            // Skin: mottled, finely pored, a little oily where the face is.
            float mottle = noise3(p * 30.) * .5 + noise3(p * 85.) * .5, pore = noise3(p * 900.);
            c = mix(c, vec3(dot(c, vec3(.35, .5, .15))), .13);
            c *= vec3(.80, .78, .78) + vec3(.22, .25, .27) * mottle + .10 * (pore - .5) * thread;
            vec4 f = texture2D(faces, vCloth);
            c = mix(c, f.rgb, vPicture);
            cRough = mix(.56 + .1 * mottle, mix(.62, .22, smoothstep(.35, .95, f.a)), vPicture);
            cHeight = .00022 * pore * thread + .0006 * mottle * near;
          } else if (k < 6.5) {
            // Folds hang from above and gather, thread by thread closer up.
            float folds = ridge(p * vec3(15., 6., 15.) + 1.7 * soft) * .0055 + ridge(p * vec3(21., 31., 21.) + 3. * soft) * .0022 + noise3(p * 60.) * .0007 * near;
            float weave = sin(p.x * 5200. + p.z * 2100.) * sin(p.y * 5200.) * thread, blur = px * 34. + .02;
            cHeight = folds;
            if (k < 1.5) {
              // Cotton shirt: fine check, placket and buttons down the front.
              float check = stripe(q.x * 62., .1, blur * 2.) + stripe(q.y * 62., .1, blur * 2.);
              c *= 1. + .13 * check * near;
              c *= .93 + .1 * soft;
              float edge = smoothstep(.0016, .0006, abs(abs(q.x) - .017)) * step(-.055, q.y) * step(q.y, .40);
              cHeight += .0016 * smoothstep(.018, .016, abs(q.x)) * near; c *= 1. - .3 * edge * near;
              float button = length(vec2(q.x, mod(q.y + .02, .082) - .041));
              c = mix(c, vec3(.62, .58, .5), smoothstep(.0062, .0052, button) * step(q.y, .39) * step(0., vOut.z));
              cHeight += .0016 * smoothstep(.0062, .0045, button);
            } else if (k < 2.5) {
              // Polo: broad stripes, faded by many washes.
              float band = fract(q.y * 9.5 + .1), b2 = px * 9.5 + .012;
              vec3 teal = vec3(.036, .115, .125), grey = vec3(.30, .31, .30), cream = vec3(.60, .57, .50);
              vec3 dyed = mix(teal, cream, smoothstep(.46 - b2, .46 + b2, band) - smoothstep(1. - b2, 1., band));
              dyed = mix(dyed, grey, smoothstep(.60 - b2, .60 + b2, band) * smoothstep(.86 + b2, .86 - b2, band));
              c *= dyed * (.88 + .2 * soft);
              cHeight += .0002 * weave;
            } else if (k < 3.5) {
              // Blouse: small printed sprigs on pale cotton.
              vec2 g = q * 34., id = floor(g), o = fract(g) - .5 - .28 * (vec2(hash3(vec3(id, 1.)), hash3(vec3(id, 2.))) - .5);
              float petal = length(o) - .17 - .025 * sin(5. * atan(o.y, o.x) + 6. * hash3(vec3(id, 3.)));
              c = mix(c * (.93 + .1 * soft), mix(vec3(.30, .07, .07), vec3(.10, .17, .09), step(.55, hash3(vec3(id, 4.)))), smoothstep(.05 + blur, -.05 - blur, petal) * .8);
            } else if (k < 4.5) {
              // Twill: diagonal ribs, paler where it rubs.
              float worn = smoothstep(.45, .95, ridge(p * vec3(15., 6., 15.) + 1.7 * soft));
              c *= .84 + .2 * soft + .22 * worn;
              cHeight += .00016 * sin((p.x + p.y + p.z) * 4200.) * thread;
              cRough = .92;
            } else if (k < 5.5) {
              // Market trousers: rows of diamonds and dots between borders.
              float row = q.y * 27., r = fract(row), odd = mod(floor(row), 3.), b = px * 27. + .02;
              vec2 g = vec2(fract(q.x * 36.) - .5, r - .5);
              float gem = abs(abs(g.x) * .9 + abs(g.y) - .3) - .055, dot_ = abs(length(g) - .2) - .05, wave = abs(g.y - .2 * sin(q.x * 226.)) - .05;
              float mark = odd < .5 ? gem : odd < 1.5 ? dot_ : wave;
              vec3 pale = vec3(.44, .40, .32);
              c = mix(c * (.8 + .35 * soft), pale, smoothstep(b, -b, mark) * .85);
              c = mix(c, pale * .8, smoothstep(.035 + b, .035 - b, min(r, 1. - r)) * .7);
              cRough = .8;
            } else {
              // Krama: the red and white check everyone owns.
              vec2 g = fract(q * 52.); float b = px * 52. + .03;
              float a1 = smoothstep(.5 - b, .5 + b, g.x) * smoothstep(1., 1. - b, g.x), a2 = smoothstep(.5 - b, .5 + b, g.y) * smoothstep(1., 1. - b, g.y);
              c = mix(vec3(.62, .57, .50), vec3(.36, .025, .03), .5 * (a1 + a2)) * (.84 + .25 * soft);
              cHeight += .0003 * weave;
            }
            cHeight += .00012 * weave;
            c *= 1. + .07 * weave;
            cSheen = .5;
          } else if (k < 7.5) {
            // Plaited palm: over two, under two.
            vec2 g = vec2(q.x * 260., q.y * 330.); float over = step(1., mod(floor(g.x) + floor(g.y), 2.));
            vec2 f = fract(g) - .5; float strand = over > .5 ? 1. - 4. * f.y * f.y : 1. - 4. * f.x * f.x;
            c *= (.8 + .3 * noise3(vec3(floor(g) * .37, 2.))) * mix(.86, .62 + .5 * strand, near) * (.86 + .26 * soft);
            cHeight = .0007 * strand * near; cRough = .74;
          } else if (k < 8.5) {
            float lock_ = noise3(vec3(q.x * 420., q.y * 14., 3.)), fine_ = noise3(vec3(q.x * 1900., q.y * 30., 5.));
            if (vRest.y > brim) discard; // inside a cap
            float comb = noise3(vec3(q.x * 130., q.y * 9., 9.)); c = c * (.35 + .9 * lock_ + .6 * fine_ * near + .5 * comb) + .012 * smoothstep(.55, .9, comb) * lock_;
            cHeight = .0011 * lock_ * near; cRough = .62 + .2 * lock_;
          } else if (k < 9.5) {
            c *= .75 + .45 * noise3(p * 40.); cRough = .58; cHeight = .0006 * noise3(p * 160.);
          } else if (k > 14.5) {
            // A monk's robe: one length of thin cotton, soft with washing
            float drape = ridge(p * vec3(19., 5., 19.) + 2.2 * soft);
            c *= .74 + .2 * soft + .3 * drape + .04 * sin(p.x * 5200. + p.z * 2100.) * sin(p.y * 5200.) * thread;
            cHeight = drape * .005 + noise3(p * 60.) * .0007 * near; cRough = .9; cSheen = .6;
          } else if (k > 13.5) {
            // Webbing: a tight herringbone, a little shiny
            float bone = sin((q.y + abs(fract(q.x * 90.) - .5) * .02) * 2600.);
            c *= .9 + .12 * soft + .16 * bone * thread; cRough = .62; cHeight = .00012 * bone * thread; cSheen = .2;
          } else if (k > 12.5) {
            // Jersey: soft folds, fine ribs along it and a little fluff
            float rib = sin(q.x * 3400.), fluff = noise3(p * 420.);
            cHeight = ridge(p * vec3(24., 13., 24.) + 1.9 * soft) * .0024 + ridge(p * vec3(41., 58., 41.) + 3. * soft) * .0008 + .00009 * rib * thread + .00025 * fluff * near;
            c *= .9 + .12 * soft + .07 * (fluff - .5) * near + .06 * rib * thread;
            cRough = .95; cSheen = .8;
          } else if (k > 11.5) {
            // Pinstriped twill
            float pin = stripe(q.x * 95., .09, px * 95. + .03);
            c = mix(c * (.84 + .24 * soft), c * 2.1 + .02, pin * .55 * near);
            cHeight = ridge(p * vec3(15., 6., 15.) + 1.7 * soft) * .0055 + noise3(p * 60.) * .0007 * near; cRough = .92; cSheen = .5;
          } else if (k > 10.5) {
            // Plaid: broad brown and white checks with a fine dark line
            float b = px * 30. + .02; vec2 g = q * 30.;
            float over = stripe(g.x, .27, b) + stripe(g.y, .27, b), fineLine = max(stripe(g.x + .5, .035, b), stripe(g.y + .5, .035, b));
            c = mix(vec3(.66, .61, .53), vec3(.13, .06, .03), over * .46) * (.86 + .24 * soft);
            c = mix(c, vec3(.03, .04, .07), fineLine * .7);
            cHeight = noise3(p * 60.) * .0009 * near; cSheen = .5;
          } else {
            c *= .88 + .2 * soft; cRough = .85; cHeight = .0002 * sin(p.y * 2600.) * thread;
          }
          // Road dust on feet and hems
          float dust = exp(-max(p.y - .47, 0.) / .09) * (.3 + .5 * noise3(p * 23.));
          c = mix(c, vec3(.235, .155, .09), clamp(dust, 0., .6));
        }`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n float side_ = gl_FrontFacing ? 1. : -1.; wear(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = raise(-vViewPosition, normal, cHeight, side_);')
      .replace('#include <aomap_fragment>', `
        float open_ = clamp(texture(shadeMap, (vRest + normalize(vOut) * side_ * .07 - shadeLow) / shadeSize).r * 1.15, 0., 1.);
        float sky_ = vSky * (.35 + .65 * open_);
        // Light that gets into skin comes back red.
        vec3 bounce = vKind < .5 ? pow(vec3(sky_), vec3(.62, 1., 1.12)) : vec3(sky_);
        reflectedLight.indirectDiffuse *= .1 + .9 * bounce; reflectedLight.indirectSpecular *= sky_ * sky_;
        reflectedLight.directDiffuse *= .55 + .45 * vSky;
        float rim_ = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
        reflectedLight.indirectDiffuse *= 1. + cSheen * rim_;`)
  }
  return m
}

export type Side = 0 | 1
/** Where the hands can go, from the middle of the hips; x is towards the outside. */
export const places = {
  rail: [0.3, 0.225, 0.2], hat: [0.17, 0.665, 0.06], cheer: [0.36, 0.93, 0.14],
} satisfies Record<string, V>

/** Where a throwing wrist is, from the middle of the hips with x outwards, and
 *  how much of the arm the throw has taken over. `since` is seconds from its start. */
export function throwing(since: number, out: T.Vector3): number {
  const path: [number, V][] = [[0, [0.26, 0.5, 0.2]], [windup * 0.62, [0.33, 0.8, -0.12]], [windup, [0.41, 0.82, 0.3]], [windup + 0.12, [0.26, 0.42, 0.46]], [swing, [0.24, 0.3, 0.32]]]
  const i = clamp(path.findIndex(([t]) => since < t), 1, path.length - 1), [t0, a] = path[i - 1], [t1, b] = path[i]
  const k = clamp((since - t0) / (t1 - t0), 0, 1), e = k * k * (3 - 2 * k)
  out.set(...a).lerp(new T.Vector3(...b), e)
  return since < swing ? clamp(since / 0.07, 0, 1) * clamp((swing - since) / 0.16, 0, 1) : 0
}

/** One person: a still body, a head that turns and arms that bend. Used live
 *  by the player's remork and frozen by the rivals'. */
export function person(people: People, name: Who, at: V, back: number, wear: T.Material, level: 0 | 1 | 2 = 0, face?: string) {
  const root = new T.Group()
  root.position.set(...at)
  const pivot = (id: string) => new T.Vector3(...people.pivots[`${name}-${id}-0`])
  const piece = (id: string) => {
    // The drivers to choose from get a head from `crowned`.
    const p = pivot(id), from = id === 'head' && face ? face : name, g = people.parts[`${from}-${id}-${level}`]?.clone()
    if (!g) { const none = new T.Mesh(new T.BufferGeometry(), wear); none.position.copy(p); root.add(none); return none }
    const mesh = new T.Mesh(placed(g, at[0] + p.x, at[1] + p.y, at[2] + p.z + back), wear)
    mesh.position.copy(p)
    thrifty(mesh, people.parts[`${from}-${id}-2`])
    mesh.receiveShadow = true
    root.add(mesh)
    return mesh
  }
  const body = piece('body'), head = piece('head')
  const arms = ([0, 1] as Side[]).map((k) => {
    const upper = piece('upper' + k), fore = piece('fore' + k), S = pivot('upper' + k), E = pivot('fore' + k), W = new T.Vector3(...people.wrists[name][k])
    const u0 = E.clone().sub(S), f0 = W.clone().sub(E), a = u0.length(), b = f0.length()
    u0.normalize(); f0.normalize()
    const to = new T.Vector3(), side = new T.Vector3(), v = new T.Vector3()
    // The rest pose says which way this elbow likes to bend.
    const pole = E.clone().sub(S.clone().add(W).multiplyScalar(0.5)).normalize()
    const palm = W.clone().sub(E).addScaledVector(f0, 0.085)
    return {
      wrist: W,
      pieces: [upper, fore],
      /** What this hand is holding is here, in the world. */
      palm: (out: T.Vector3) => fore.localToWorld(out.copy(palm)),
      /** Put the wrist here; the elbow follows. */
      reach(target: T.Vector3) {
        to.copy(target).sub(S)
        const l = clamp(to.length(), 0.1, (a + b) * 0.998)
        to.normalize()
        side.copy(pole).addScaledVector(to, -pole.dot(to)).normalize()
        const bent = acos(clamp((l * l + a * a - b * b) / (2 * l * a), -1, 1))
        v.copy(to).multiplyScalar(cos(bent)).addScaledVector(side, sin(bent))
        upper.quaternion.setFromUnitVectors(u0, v)
        fore.position.copy(S).addScaledVector(v, a)
        v.copy(S).addScaledVector(to, l).sub(fore.position).normalize()
        fore.quaternion.setFromUnitVectors(f0, v)
      },
    }
  })
  return { root, body, head: head as T.Mesh, arms, y: at[1] }
}

/** One piece of a person as it sits in the world, and its coarse copy. */
export function still(o: T.Mesh) {
  const g = o.geometry.clone(), all = g.index!, { count } = g.drawRange
  const cut = (from: number, to: number) => { const c = g.clone(); c.setIndex(new T.BufferAttribute((all.array as Uint32Array).slice(from, to), 1)); return c.applyMatrix4(o.matrixWorld) }
  return { near: cut(0, Math.min(count, all.count)), far: all.count > count ? cut(count, all.count) : undefined }
}
/** Someone standing at the origin, as a single shape at each of two distances. */
export function standing(people: People, name: Bystander, wear: T.Material) {
  const up = 0.47 // where a remork's floor is, so that dust gathers at the feet
  // The coarse copy that `person` adds for shadows has no colours, so the far shape is made in full.
  const [near, far] = ([1, 2] as const).map((level) => {
    const p = person(people, name, [0, up, 0], 0, wear, level)
    p.root.updateMatrixWorld(true)
    return mergeGeometries((p.root.children as T.Mesh[]).map((o) => still(o).near)).translate(0, -up, 0)
  })
  const mesh = new T.Mesh(near)
  thrifty(mesh, far)
  return { near: mesh.geometry, far }
}

/** Loose hair, from the lines that tools/bake/kit.ts writes: six points to a
 *  hair, made into ribbons that get thinner. They turn their edges up a little, so
 *  each one catches the light as a round hair would. */
export function combed(lines: string, tint: number, at: V, share: number, wide: number) {
  const bytes = Uint8Array.from(atob(lines), (c) => c.charCodeAt(0)), all = new Int16Array(bytes.buffer), each = 18, every = Math.round(1 / share), many = Math.floor(all.length / each / every)
  const n = many * 12, position = new Float32Array(n * 3), normal = new Float32Array(n * 3), color = new Float32Array(n * 3), uv = new Float32Array(n * 2), kind = new Float32Array(n * 4), index = new Uint32Array(many * 30)
  const p = new T.Vector3(), q = new T.Vector3(), out = new T.Vector3(), side = new T.Vector3(), way = new T.Vector3(), c = new T.Color(tint), gleam = c.g > 0.03 ? 1 : 3.2, get = (h: number, i: number, v: T.Vector3) => v.fromArray(all, h * every * each + i * 3).multiplyScalar(1e-4)
  for (let h = 0; h < many; h++) {
    const luck = (h * 0.618034) % 1, fair = 0.8 + gleam * luck * luck, width = wide * (0.7 + 0.6 * ((h * 0.7548777) % 1)) * clamp(get(h, 5, p).distanceTo(get(h, 0, q)) / 0.016, 0.35, 1)
    for (let i = 0; i < 6; i++) {
      get(h, i, p)
      way.copy(get(h, Math.min(i + 1, 5), q)).sub(get(h, Math.max(i - 1, 0), side))
      out.set(p.x, p.y - 0.02, p.z + 0.015).normalize()
      side.crossVectors(out, way).normalize()
      const half = width * (0.5 * (1 - i / 5) ** 0.6 + 0.08)
      for (const e of [0, 1]) {
        const v = h * 12 + i * 2 + e, s = e * 2 - 1
        q.copy(p).addScaledVector(side, s * half).toArray(position, v * 3)
        q.copy(out).addScaledVector(side, s * 0.6).normalize().toArray(normal, v * 3)
        color.set([c.r * fair, c.g * fair, c.b * fair], v * 3)
        uv.set([luck * 9 + s * 0.0006, i * 0.01], v * 2)
        kind.set([cloths.hair, 0, 255, 0], v * 4)
      }
      if (i) { const v = h * 12 + i * 2; index.set([v - 2, v - 1, v, v, v - 1, v + 1], (h * 5 + i - 1) * 6) }
    }
  }
  const g = new T.BufferGeometry()
  for (const [name, data, size] of [['position', position, 3], ['normal', normal, 3], ['color', color, 3], ['uv', uv, 2], ['_kind', kind, 4]] as const) g.setAttribute(name, new T.BufferAttribute(data, size))
  g.setIndex(new T.BufferAttribute(index, 1))
  return placed(g, ...at)
}
/** Give a driver's body their own head, and take off the one it had. */
export function crowned(who: ReturnType<typeof person>, people: People, look: Rider, wear: T.Material, back: V, level: 0 | 1) {
  const at = who.head.position, rest: V = [at.x + back[0], at.y + back[1], at.z + back[2]]
  const head = new T.Mesh(placed(people.parts[`${look.name}-head-${level}`].clone(), ...rest), wear)
  head.position.copy(at)
  thrifty(head, people.parts[`${look.name}-head-2`])
  head.receiveShadow = true
  const hair = new T.Mesh(combed(people.hair[look.name], look.hair, rest, level ? 0.34 : 1, level ? 0.0019 : 0.0009), wear)
  hair.receiveShadow = true
  head.add(hair)
  return head
}

/** Dress one of the drivers a player can choose. The bodies come undyed; what
 *  each point is made of says which of the driver's colours it takes. */
export function dress(who: ReturnType<typeof person>, wear: T.Material, look: Rider, skin: V) {
  const c = new T.Color(), { own } = wear.userData
  own.brim.value = look.cap ? who.root.position.y + who.head.position.y + 0.052 : 9
  const dyes: Record<number, [number | V, number]> = {
    [cloths.skin]: [skin, cloths.skin],
    [cloths.shirt]: [look.shirt, cloths.shirt], [cloths.plaid]: [look.shirt, look.cuffs ? cloths.plaid : cloths.shirt],
    [cloths.twill]: [look.trousers, look.stripes ? cloths.stripe : cloths.twill], [cloths.leather]: [look.shoes, cloths.leather],
  }
  who.root.traverse((o) => {
    const g = (o as T.Mesh).geometry, kind = g?.attributes._kind as T.BufferAttribute | undefined
    if (!kind || o === who.head || o.parent === who.head) return
    const { color } = g.attributes, was: Float32Array = g.userData.was ??= Float32Array.from({ length: kind.count }, (_, i) => kind.getX(i))
    was.forEach((k, i) => {
      const dye = dyes[Math.round(k)]
      if (!dye) return
      if (typeof dye[0] === 'number') c.set(dye[0])
      else c.setRGB(...dye[0])
      c.toArray(color.array, i * 3)
      kind.setX(i, dye[1])
    })
    color.needsUpdate = kind.needsUpdate = true
  })
}

/** Draw a coarse copy of a mesh into the shadow map: its triangles sit after
 *  the real ones, and only the shadow pass is sent there. */
export function thrifty(mesh: T.Mesh, coarse?: T.BufferGeometry) {
  const g = mesh.geometry, count = g.index!.count, extra = coarse?.index?.count ?? 0
  mesh.castShadow = extra > 0
  if (!extra) return
  const base = g.attributes.position.count, index = new Uint32Array(count + extra)
  index.set(g.index!.array)
  for (let i = 0; i < extra; i++) index[count + i] = coarse!.index!.getX(i) + base
  for (const [k, a] of Object.entries(g.attributes) as [string, T.BufferAttribute][]) {
    const long = new Float32Array((base + coarse!.attributes.position.count) * a.itemSize)
    long.set(a.array)
    if (k === 'position' || k === 'normal') long.set(coarse!.attributes[k].array, base * a.itemSize)
    g.setAttribute(k, new T.BufferAttribute(long, a.itemSize))
  }
  g.setIndex(new T.BufferAttribute(index, 1))
  g.setDrawRange(0, count)
  mesh.onBeforeShadow = () => g.setDrawRange(count, extra)
  mesh.onAfterShadow = () => g.setDrawRange(0, count)
}
