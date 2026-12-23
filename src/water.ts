// The two eastern basins: still brown-green water with lotus pads and reeds.
import * as T from 'three'
import { instances } from './boxes'
import { grain } from './ground'
import { cos, PI, random, sin, TAU } from './math'

const ponds = [[110.5, -37, 42.6, 18.8], [109.5, 37, 42.1, 20.2]]
export function basins(sky: { value: T.Texture | null }, time: { value: number }) {
  const group = new T.Group(), rnd = random(72)
  const water = new T.ShaderMaterial({
    transparent: true,
    fog: true,
    uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), size: { value: new T.Vector2() } },
    vertexShader: `varying vec3 at; varying vec2 across;
      #include <fog_pars_vertex>
      void main() { across = uv * 2. - 1.; vec4 w = modelMatrix * vec4(position, 1.); at = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D grain, skyMap; uniform float time; varying vec3 at; varying vec2 across;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        // Silt and grass break up the old rectangle.
        float n = texture2D(grain, at.xz * .06).g + .5 * texture2D(grain, at.xz * .21).g;
        vec2 e = (1. - abs(across)) * vec2(21., 9.5);
        float shore = min(e.x, e.y) - 3.4 * n - .35 * (1. - min(1., abs(e.x - e.y) * .3));
        float wet = smoothstep(.0, .28, shore), bank = smoothstep(-2.2, .0, shore) * smoothstep(.0, 1.1, min(e.x, e.y));
        vec3 eye = normalize(at - cameraPosition);
        vec2 r = vec2(texture2D(grain, at.xz * .09 + time * .011).g, texture2D(grain, at.zx * .13 - time * .013).g) - .3;
        vec3 ray = normalize(reflect(eye, normalize(vec3(r.x * .16, 1., r.y * .16))));
        // Trees stand all round, so low reflections are leaves, high ones sky.
        float height = ray.y + .10 * texture2D(grain, vec2(atan(ray.x, ray.z) * 1.3, .3)).g;
        vec3 heaven = texture2D(skyMap, vec2(atan(ray.x, ray.z) / 6.2832 + .5, .25 + .6 * ray.y)).rgb;
        vec3 mirror = mix(vec3(.035, .055, .022), heaven * .85, smoothstep(.075, .20, height));
        float graze = .06 + .94 * pow(1. - clamp(-eye.y, 0., 1.), 3.6);
        vec3 deep = mix(vec3(.075, .068, .03), vec3(.05, .058, .028), smoothstep(0., 4., shore));
        vec3 mud = vec3(.17, .11, .065) * (.45 + 1.7 * texture2D(grain, at.xz * .5).g);
        gl_FragColor = vec4(mix(mud, mix(deep, mirror, graze), wet), bank);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  })
  Object.assign(water.uniforms, { grain, skyMap: sky, time })
  const pads: T.Matrix4[] = [], greens: T.Color[] = [], reeds: T.Matrix4[] = [], stems: T.Color[] = [], blooms: T.Matrix4[] = []
  for (const [x, z, w, d] of ponds) {
    const m = new T.Mesh(new T.PlaneGeometry(w + 4, d + 4).rotateX(-PI / 2), water)
    m.position.set(x, 0.045, z)
    group.add(m)
    for (let c = 0; c < 9; c++) {
      const cx = x + (rnd() - 0.5) * w * 0.74, cz = z + (rnd() - 0.5) * d * 0.5
      for (let k = 0; k < 26; k++) {
        const a = rnd() * TAU, r = 3.1 * Math.sqrt(rnd()), s = 0.2 + 0.24 * rnd()
        pads.push(new T.Matrix4().makeRotationY(rnd() * TAU).scale(new T.Vector3(s, 1, s)).setPosition(cx + cos(a) * r, 0.065 + 0.012 * rnd(), cz + sin(a) * r * 0.7))
        greens.push(new T.Color().setHSL(0.27 + 0.07 * rnd(), 0.42, 0.17 + 0.12 * rnd()))
        if (rnd() > 0.92) blooms.push(new T.Matrix4().makeRotationY(rnd() * TAU).setPosition(cx + cos(a) * r, 0.2 + 0.18 * rnd(), cz + sin(a) * r * 0.7))
      }
    }
    for (let k = 0; k < 620; k++) {
      const onX = rnd() < w / (w + d), s = rnd() < 0.5 ? -1 : 1, inset = 1.9 + 1.9 * rnd()
      const px = onX ? x + (rnd() - 0.5) * (w - 3) : x + s * (w / 2 - inset + 1), pz = onX ? z + s * (d / 2 - inset + 1) : z + (rnd() - 0.5) * (d - 3)
      if (sin(px * 0.5) + cos(pz * 0.7 + px * 0.2) < 0.1) continue
      const h = 0.6 + 1 * rnd()
      reeds.push(new T.Matrix4().compose(new T.Vector3(px, 0, pz), new T.Quaternion().setFromEuler(new T.Euler((rnd() - 0.5) * 0.35, rnd() * TAU, (rnd() - 0.5) * 0.35)), new T.Vector3(1, h, 1)))
      stems.push(new T.Color().setHSL(0.2 + 0.07 * rnd(), 0.42, 0.2 + 0.14 * rnd()))
    }
  }
  const pad = new T.CircleGeometry(1, 14, 0.2, TAU - 0.4).rotateX(-PI / 2)
  const blade = new T.ConeGeometry(0.028, 1, 3, 1).translate(0, 0.5, 0)
  const petal = new T.SphereGeometry(0.13, 7, 5).scale(1, 1.25, 1)
  for (const [g, list, c, color] of [[pad, pads, greens, 0xffffff], [blade, reeds, stems, 0xffffff], [petal, blooms, undefined, 0xf2b8cc]] as const) {
    const m = instances(g, new T.MeshLambertMaterial({ color, side: T.DoubleSide }), list, c as T.Color[] | undefined)
    m.castShadow = false
    group.add(m)
  }
  return group
}
