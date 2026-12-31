// Loads the baked Bayon assets and sets them under Bayon's light.
import * as T from 'three'
import { band } from './band'
import { causeway, vista, wall } from './causeway'
import { detail } from './device'
import { grain } from './ground'
import { jungle } from './jungle'
import { file, loadRiders, loadShapes, loadStone, loadTrees } from './library'
import { abutments, moat } from './moat'
import { roadside } from './roadside'
import { giants as trunks, walls } from './ruins'
import type { scenery } from './scenery'
import { sunlight } from './sun'
import { course } from './track'
import { breeze, undergrowth } from './undergrowth'
import { basins } from './water'

function sky(map: T.Texture) {
  // Bayon's sky strip: wrapped round the horizon, projected flat overhead.
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.MirroredRepeatWrapping
  const dome = new T.Mesh(
    new T.SphereGeometry(600, 48, 24),
    new T.ShaderMaterial({
      uniforms: { skyMap: { value: map } },
      side: T.BackSide,
      toneMapped: false,
      depthWrite: false,
      vertexShader: `varying vec3 direction; varying vec2 strip;
        void main() { direction = position; strip = vec2(1. - uv.x, (uv.y - .443) * 2.19); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform sampler2D skyMap; varying vec3 direction; varying vec2 strip;
        void main() {
          vec3 ray = normalize(direction);
          const float overlap = .16; const float span = 1. - overlap;
          float u = strip.x * span, v = clamp(strip.y, .003, .997);
          vec3 horizon = mix(texture2D(skyMap, vec2(u + overlap, v)).rgb, texture2D(skyMap, vec2(u + overlap - span, v)).rgb, smoothstep(span - overlap, span, u));
          vec2 cap = vec2(-ray.z, ray.x) / (1. + max(ray.y, 0.));
          vec3 overhead = texture2D(skyMap, vec2(.516, .609) + vec2(.23, .69) * cap).rgb;
          vec3 c = mix(horizon, overhead, smoothstep(.54, .78, ray.y));
          c = mix(vec3(.66, .71, .76), c, smoothstep(-.12, .0, ray.y)) * vec3(1., .94, .88);
          float haze = 1. - .32 * smoothstep(.28, 1., ray.y);
          c = mix(c, vec3(dot(c, vec3(.2126, .7152, .0722))), .25 * haze) + vec3(.118, .105, .088) * haze;
          // Meet the fog where the land ends.
          gl_FragColor = vec4(mix(vec3(.687, .745, .737), c, smoothstep(-.01, .13, ray.y)), 1.);
          #include <colorspace_fragment>
        }`,
    }),
  )
  dome.renderOrder = -1
  dome.frustumCulled = false
  return dome
}

/** Reflections for painted metal: the same sky over dark trees. */
function reflections(renderer: T.WebGLRenderer, strip: T.Texture) {
  const pmrem = new T.PMREMGenerator(renderer), small = new T.Scene()
  small.add(sky(strip), new T.Mesh(new T.CylinderGeometry(90, 90, 40, 24, 1, true).translate(0, -4, 0), new T.MeshBasicMaterial({ color: 0x2a3018, side: T.BackSide })), new T.Mesh(new T.CircleGeometry(100, 24).rotateX(-Math.PI / 2).translate(0, -3, 0), new T.MeshBasicMaterial({ color: 0x6e5d47 })))
  const shine = pmrem.fromScene(small, 0.02, 0.1, 700).texture
  pmrem.dispose()
  return shine
}

/** Bayon's 2026 daylight. The buildings already carry it in their colours. */
export function daylight(scene: T.Scene) {
  const sun = new T.DirectionalLight(0xffe7c9, 4.87), ambient = new T.HemisphereLight(0xc9e1ff, 0xffdbb1, 1.44), bounce = new T.DirectionalLight(0xffeed8, 0.46)
  bounce.position.set(-sunlight[0], 10, -sunlight[2])
  sun.castShadow = true
  const { size, reach } = detail.shadow
  sun.shadow.mapSize.set(size, size)
  sun.shadow.normalBias = 0.05
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 190 })
  scene.add(sun, sun.target, ambient, bounce)
  scene.fog = new T.FogExp2(0xd8e0df, 0.0052)
  return { sun, toSun: new T.Vector3(...sunlight).normalize() }
}

export async function look(scene: T.Scene, renderer: T.WebGLRenderer, site: ReturnType<typeof scenery>) {
  const image = (name: string) => new T.TextureLoader().loadAsync(file(name))
  const [stone, wood, strip, leaves, people] = await Promise.all([
    loadStone(renderer, ({ bayon: 'temple', angkor: 'gates', taprohm: 'taprohm' } as const)[course.id]), loadTrees(renderer), image('sky.jpg'), image('leaves.webp'), loadRiders(renderer),
  ])
  const shine = reflections(renderer, strip)
  const dome = sky(strip), trees = jungle(wood, site.trees), plants = undergrowth(leaves), stands = roadside(people, shine, site), players = band(people, shine)
  grain.value = wood.grain
  wood.grain.anisotropy = 8
  scene.add(stone, dome, trees.group, plants.group, stands.group, players.group)
  let giants: { update(camera: T.Camera, now: number): void } | undefined
  if (course.id === 'bayon') scene.add(basins({ value: strip }, breeze))
  else if (course.id === 'angkor') {
    const [parts, bayon] = await Promise.all([loadShapes(renderer, 'giants'), image('vista.webp')]), rows = causeway(parts)
    scene.add(vista(bayon), moat({ value: strip }, breeze), abutments(), wall(), rows.group)
    giants = rows
  } else {
    const great = trunks(await loadShapes(renderer, 'roots'), wood, trees.leaf)
    scene.add(walls(), great.group)
    giants = great
  }
  return {
    people,
    shine,
    tally: trees.tally,
    /** Upload every texture and compile every shader before the first frame. */
    async warm(camera: T.Camera) {
      const seen = new Set<T.Texture>()
      scene.traverse((o) => {
        const m = (o as T.Mesh).material as T.MeshLambertMaterial | undefined
        if (m?.map) seen.add(m.map)
      })
      for (const t of [...seen, wood.grain, people.party, people.baby, people.heads]) renderer.initTexture(t)
      await renderer.compileAsync(scene, camera)
    },
    update(camera: T.Camera, now: number) {
      dome.position.copy(camera.position)
      trees.update(camera, now)
      plants.update(camera, now)
      stands.update(camera)
      players.update(camera, now)
      giants?.update(camera, now)
    },
  }
}
