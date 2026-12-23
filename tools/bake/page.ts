import * as T from 'three'
import { lightScene } from '@bayon/src/landscape'
import { crowd } from './crowd'
import { bakeTemple } from './temple'
import { cityGate, openSky } from './citygate'
import { giants } from './giants'
import { casters, roots } from './roots'
import { near, taProhm } from './taprohm'
import { at, course, locate } from '../../src/track'
import { riders } from './riders'
import { city } from '../../src/courses'
import { chosen, trees } from './trees'
import { loadTrees } from '../../src/library'
import { jungle } from '../../src/jungle'
import { forest } from '@bayon/src/forest'
import { bayonMaps } from './models'

const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
renderer.setSize(innerWidth, innerHeight)
document.body.append(renderer.domElement)

// Bayon's own daylight, for judging and for the game to copy.
const stage = new T.Scene()
stage.background = new T.Color(0xcfd6d6)
const lights = lightScene(renderer, stage)
lights.setEra(false)
const floor = new T.Mesh(new T.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x8a8061 }))
floor.receiveShadow = true
stage.add(floor)

/** Both gates of the Angkor Thom track, standing where the game has them. */
async function cityGates() {
  const maps = await bayonMaps(), group = new T.Group()
  for (const [at, look] of [
    [{ x: 0, z: 0, q: 0 }, { seed: 3, faces: [50, 49, 44], ruin: 0 }],
    [{ x: city.east, z: city.gate, q: 1 }, { seed: 8, faces: [40, 47, 46], ruin: 0.3 }],
  ] as [{ x: number; z: number; q: number }, Parameters<typeof cityGate>[2]][]) {
    const g = cityGate(maps, at, look)
    openSky(g, at.x, at.z)
    group.add(...g.children)
  }
  group.updateMatrixWorld(true)
  return group
}
let plants: { original: T.Object3D; game: ReturnType<typeof jungle>; top: number }[] = []
let shown: T.Group | undefined, study: T.Scene | undefined
const api = {
  trees: () => trees(renderer),
  crowd: () => crowd(renderer),
  temple: (o?: any) => bakeTemple(renderer, o),
  gates: () => bakeTemple(renderer, { atlases: 1, size: 4096, fine: 1 }, {
    name: 'gates', build: cityGates, origin: 0, floor: 0, middle: [city.east / 2, city.gate / 2],
    aim(x, z) {
      const near = [[0, 0], [city.east, city.gate]].map(([a, b]) => ({ a, b, d: Math.hypot(a - x, b - z) })).sort((p, q) => p.d - q.d)[0]
      return near.d < 200 ? [near.a, near.b] : undefined
    },
  }),
  taprohm: () => bakeTemple(renderer, { atlases: 2, size: 4096, fine: 1 }, {
    name: 'taprohm', close: true, build: async () => taProhm(await bayonMaps(), await casters()), origin: 0, floor: 0, middle: [0, 0],
    aim(x, z) {
      // Along the road: walls stand on both sides of it.
      const p = at(locate(x, z).i + 8)
      return near(x, z) < 75 ? [p.x + p.tx * 6, p.z + p.tz * 6] : undefined
    },
  }),
  giants: () => giants(),
  roots: () => roots(),
  riders: () => riders(),
  /** Bayon from far to the south, cut out, for the end of the avenue. */
  async vista() {
    const { loadStone } = await import('../../src/library')
    const pen = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
    pen.setPixelRatio(1)
    pen.setSize(1024, 512)
    const scene = new T.Scene().add(await loadStone(pen, 'temple')), cam = new T.PerspectiveCamera((2 * Math.atan(40 / 420) * 180) / Math.PI, 2, 10, 2000)
    cam.position.set(0, 27, 420)
    cam.lookAt(0, 27, 0)
    pen.render(scene, cam)
    pen.render(scene, cam)
    const blob = await new Promise<Blob>((done) => pen.domElement.toBlob((b) => done(b!), 'image/webp', 0.86))
    await fetch('/save/vista.webp', { method: 'POST', body: blob })
    return blob.size
  },
  /** The gates as built, under the track's sun, for judging. */
  async show(eye: number[], look: number[]) {
    const { sunlight } = await import('../../src/sun')
    if (!shown) {
      shown = course.id === 'taprohm' ? await taProhm(await bayonMaps(), await casters(true), true) : await cityGates()
      const scene = (study = new T.Scene())
      scene.background = new T.Color(0x9fb6cc)
      const sun = new T.DirectionalLight(0xffe7c9, 4.87)
      sun.position.set(...sunlight).multiplyScalar(4)
      sun.castShadow = true
      sun.shadow.mapSize.set(4096, 4096)
      Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 360 })
      sun.shadow.normalBias = 0.03
      renderer.shadowMap.enabled = true
      renderer.toneMapping = T.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.12
      scene.add(shown, sun, new T.HemisphereLight(0xc9e1ff, 0xffdbb1, 1.44), new T.Mesh(new T.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ color: 0x8a7a5a })))
    }
    const cam = new T.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 600)
    cam.position.set(...(eye as [number, number, number]))
    cam.lookAt(...(look as [number, number, number]))
    renderer.setRenderTarget(null)
    renderer.render(study!, cam)
    let n = 0
    shown.traverse((o: any) => { if (o.isMesh) n += o.geometry.index.count / 3 })
    return n
  },
  /** One tree of each kind, original and game version. */
  async plant() {
    const { stand } = forest(await bayonMaps()), game = await loadTrees(renderer)
    plants = chosen.map((type, k) => {
      const top = game.sizes[k][1], original = new T.Group().add(...stand.children[type].children.map((c) => c.clone()))
      original.position.y = 9
      return { original, game: jungle({ ...game }, [{ x: 0, z: 0, height: top, turn: 0 }], k), top }
    })
    return plants.length
  },
  tree(k: number, which: 'none' | 'original' | 'game', distance: number) {
    const p = plants[k]
    for (const x of plants) stage.remove(x.original, x.game.group)
    if (which === 'original') stage.add(p.original)
    if (which === 'game') stage.add(p.game.group)
    floor.position.y = 0
    lights.follow(0, 6, 0, false)
    const cam = new T.PerspectiveCamera(2 * Math.atan((p.top * 0.56) / distance) * 57.3, innerWidth / innerHeight, 0.1, 500)
    cam.position.set(Math.sin(0.5) * distance, 2, Math.cos(0.5) * distance)
    cam.lookAt(0, p.top / 2, 0)
    cam.updateMatrixWorld()
    p.game.update(cam, 0)
    renderer.setRenderTarget(null)
    renderer.render(stage, cam)
    return { ...p.game.tally }
  },
}
Object.assign(window, { api, ready: true })
