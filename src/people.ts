// The driver and the passengers: what they are made of and how they move.
// Their shapes come from tools/bake/riders.ts.
import * as T from 'three'
import { swing, windup } from './fruit'
import type { loadRiders } from './library'
import { acos, clamp, cos, sin } from './math'
import { noise, openness, placed } from './surface'

/** What the riders wear, by number, as stored in their `kind` attribute. */
export const cloths = { skin: 0, shirt: 1, polo: 2, blouse: 3, twill: 4, print: 5, krama: 6, straw: 7, hair: 8, leather: 9, plain: 10 } as const

export type People = Awaited<ReturnType<typeof loadRiders>>
type V = [number, number, number]

/** Skin, cloth, straw and hair in one material. Folds and weave are heights
 *  worked out per pixel; the only pictures are the faces. */
export function clothed(faces: T.Texture, shine: T.Texture) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, envMap: shine, envMapIntensity: 0.6 })
  m.customProgramCacheKey = () => 'people'
  m.onBeforeCompile = (s) => {
    openness(s)
    s.uniforms.faces = { value: faces }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 rest; attribute vec4 _kind;
        #ifdef USE_INSTANCING
          attribute float who;
        #endif
        varying vec3 vRest, vOut; varying vec2 vCloth; varying float vKind, vPicture, vSky, vWho;`)
      .replace('#include <color_vertex>', `vKind = _kind.x; vPicture = _kind.y / 255.; vSky = _kind.z / 255.; vRest = rest; vOut = normal; vCloth = uv; vColor = color; vWho = 0.;
        #ifdef USE_INSTANCING
          vWho = who;
          // Each rival's party has its own shirts and its own depth of tan.
          #ifdef USE_INSTANCING_COLOR
            if (_kind.x > .5 && _kind.x < 3.5) vColor *= instanceColor;
          #endif
          if (_kind.x > 4.5 && _kind.x < 5.5) vColor = mix(vColor, vColor.gbr, fract(who * .37) );
        #endif`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D faces; varying vec3 vRest, vOut; varying vec2 vCloth; varying float vKind, vPicture, vSky, vWho;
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
            // Faces stand in a row on the sheet, so a step sideways is a new person.
            vec4 f = texture2D(faces, vCloth + vec2(vPicture > 0. && vCloth.x < .75 ? .25 * vWho : 0., 0.));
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
            c *= .55 + .9 * lock_ + .6 * fine_ * near;
            cHeight = .0016 * lock_ + .0004 * fine_ * near; cRough = .42 + .2 * lock_;
          } else if (k < 9.5) {
            c *= .75 + .45 * noise3(p * 40.); cRough = .58; cHeight = .0006 * noise3(p * 160.);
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
export function person(people: People, name: 'driver' | 'rider0' | 'rider1', at: V, back: number, wear: T.Material, level: 0 | 1 = 0) {
  const root = new T.Group()
  root.position.set(...at)
  const pivot = (id: string) => new T.Vector3(...people.pivots[`${name}-${id}-0`])
  const piece = (id: string) => {
    const p = pivot(id), g = people.parts[`${name}-${id}-${level}`].clone(), mesh = new T.Mesh(placed(g, at[0] + p.x, at[1] + p.y, at[2] + p.z + back), wear)
    mesh.position.copy(p)
    thrifty(mesh, people.parts[`${name}-${id}-2`])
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
  return { root, body, head, arms, y: at[1] }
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
