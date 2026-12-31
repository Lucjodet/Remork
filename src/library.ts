// Loads the baked Bayon assets. Everything is imported as a URL so the
// single-file build can carry it inline.
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { detail } from './device'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import transcoder from 'three/examples/jsm/libs/basis/basis_transcoder.js?url'
import transcoderWasm from 'three/examples/jsm/libs/basis/basis_transcoder.wasm?url'

const files = import.meta.glob<string>('./assets/*.{glb,jpg,webp}', { query: '?url', import: 'default', eager: true })
export const file = (name: string) => files['./assets/' + name]
let loader: GLTFLoader | undefined
function gltf(renderer: T.WebGLRenderer) {
  if (loader) return loader
  const manager = new T.LoadingManager()
  manager.setURLModifier((url) =>
    url.endsWith('basis_transcoder.js') ? transcoder : url.endsWith('basis_transcoder.wasm') ? transcoderWasm : url,
  )
  const ktx = new KTX2Loader(manager).setTranscoderPath('basis/').detectSupport(renderer)
  return (loader = new GLTFLoader(manager).setKTX2Loader(ktx).setMeshoptDecoder(MeshoptDecoder))
}
/** Undo quantisation so that geometry can be instanced with plain matrices. */
function geometry(mesh: T.Mesh) {
  mesh.updateMatrixWorld(true)
  const from = mesh.geometry, g = new T.BufferGeometry()
  for (const [name, a] of Object.entries(from.attributes)) {
    const out = new Float32Array(a.count * a.itemSize)
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k)
    g.setAttribute(name, new T.BufferAttribute(out, a.itemSize))
  }
  g.attributes.position.applyMatrix4(mesh.matrixWorld)
  g.setIndex(from.index)
  if (!g.attributes.normal) g.computeVertexNormals()
  return g
}
const small = new WeakSet<T.Texture>()
/** A mesh's picture, scaled down where the device cannot hold it whole. */
function map(m: T.Object3D) {
  const t = ((m as T.Mesh).material as T.MeshStandardMaterial).map!, from = t.image as { width: number; height: number; close?(): void }
  const by = detail.texture / Math.max(from.width, from.height)
  if (by >= 1 || small.has(t) || (t as T.CompressedTexture).isCompressedTexture) return t
  const c = document.createElement('canvas')
  c.width = Math.round(from.width * by)
  c.height = Math.round(from.height * by)
  const pen = c.getContext('2d', { alpha: false })!
  pen.imageSmoothingQuality = 'high'
  pen.drawImage(from as unknown as CanvasImageSource, 0, 0, c.width, c.height)
  from.close?.()
  small.add(t)
  t.image = c
  t.needsUpdate = true
  return t
}

/** The same for people, whose pictures say in their alpha how wet the skin is.
 *  A canvas would darken the colours by it. */
async function likeness(m: T.Object3D) {
  const t = ((m as T.Mesh).material as T.MeshStandardMaterial).map!, from = t.image as ImageBitmap, by = detail.texture / Math.max(from.width, from.height)
  if (by < 1) {
    t.image = await createImageBitmap(from, { resizeWidth: Math.round(from.width * by), resizeHeight: Math.round(from.height * by), resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
    from.close?.()
    t.needsUpdate = true
  }
  t.anisotropy = 8
  return t
}

/** The temple, the city gates or the ruins, with the sunlight already in their colours. */
export async function loadStone(renderer: T.WebGLRenderer, name: 'temple' | 'gates' | 'taprohm') {
  const { scene } = await gltf(renderer).loadAsync(file(name + '.glb'))
  const group = new T.Group()
  for (const n of scene.children as T.Mesh[]) {
    const lit = map(n)
    lit.anisotropy = 8
    // Colours are stored at half strength to leave room for sunlit stone.
    const m = new T.Mesh(geometry(n), new T.MeshBasicMaterial({ map: lit, color: new T.Color(2, 2, 2) }))
    m.castShadow = true
    group.add(m)
  }
  return group
}
/** Shapes whose colours hold only their own shade: the rows on the causeway, or the
 *  great trees, each at two distances. */
export async function loadShapes(renderer: T.WebGLRenderer, name: 'giants' | 'roots') {
  const { scene } = await gltf(renderer).loadAsync(file(name + '.glb'))
  return Object.fromEntries((scene.children as T.Mesh[]).map((n) => {
    const g = geometry(n), c = g.attributes.color
    for (let i = 0; i < c.array.length; i++) c.array[i] *= 2 // stored at half strength
    return [n.name, g]
  })) as Record<string, T.BufferGeometry>
}
/** Stalls, spectators and riders: one sheet, many small meshes. */
export async function loadCrowd(renderer: T.WebGLRenderer) {
  const { scene } = await gltf(renderer).loadAsync(file('crowd.glb'))
  const nodes = scene.children as T.Mesh[], sheet = map(nodes[0])
  sheet.anisotropy = 4
  return {
    material: new T.MeshLambertMaterial({ map: sheet, vertexColors: true }),
    parts: Object.fromEntries(nodes.map((n) => [n.name, geometry(n)])) as Record<string, T.BufferGeometry>,
    pivots: scene.userData.pivots as Record<string, [number, number, number]>,
  }
}
/** The driver and passengers, in movable pieces at three levels of detail. */
export async function loadRiders(renderer: T.WebGLRenderer) {
  const [{ scene }, { scene: small }, { scene: own }, { scene: others }] = await Promise.all(['riders.glb', 'samma.glb', 'heads.glb', 'party.glb'].map((name) => gltf(renderer).loadAsync(file(name))))
  const nodes = scene.children as T.Mesh[], guests = others.children as T.Mesh[], young = small.children as T.Mesh[], grown = own.children as T.Mesh[]
  const [party, baby, heads] = await Promise.all([guests, young, grown].map(([first]) => likeness(first)))
  type V = [number, number, number]
  const parts = Object.fromEntries([...nodes, ...young, ...grown, ...guests].map((n) => {
    const g = geometry(n), c = g.attributes.color
    if (c) for (let i = 0; i < c.array.length; i++) c.array[i] *= 2 // stored at half strength
    return [n.name, g]
  })) as Record<string, T.BufferGeometry>
  // The rivals and passengers get their heads, under their hats, and skin to match.
  for (const [who, skin] of Object.entries(others.userData.skin as Record<string, V>)) {
    for (const [name, g] of Object.entries(parts)) if (name.startsWith(who + '-') && !name.includes('-face-')) {
      const { color, _kind: kind } = g.attributes
      for (let i = 0; i < kind.count; i++) if (kind.getX(i) < 0.5) color.setXYZ(i, ...skin)
    }
    for (const level of [0, 1, 2]) {
      const hat = parts[`${who}-head-${level}`], face = parts[`${who}-face-${level}`]
      parts[`${who}-head-${level}`] = hat ? mergeGeometries([hat, face]) : face
    }
  }
  return {
    party, // the faces of the rivals and of everyone's passengers
    baby, // the picture that goes round Samma's head
    heads, // and those for the other drivers, one above the other
    /** Loose hairs by driver, and the colour of their skin. */
    hair: { ...own.userData.hair, ...small.userData.hair, ...others.userData.hair } as Record<string, string>,
    skin: own.userData.skin as Record<string, V>,
    parts,
    pivots: { ...scene.userData.pivots, ...small.userData.pivots } as Record<string, V>,
    wrists: { ...scene.userData.wrists, ...small.userData.wrists } as Record<string, [V, V]>,
  }
}
export async function loadTrees(renderer: T.WebGLRenderer) {
  const { scene } = await gltf(renderer).loadAsync(file('trees.glb'))
  const sizes = scene.userData.sizes as [number, number][]
  const part = (id: string) => scene.children.find((c) => c.name === id) as T.Mesh
  return {
    sizes,
    cards: map(part('cards')),
    spray: map(part('0-near-leaves')),
    grain: map(part('0-near-wood')),
    kinds: sizes.map((_, i) => ({
      near: { wood: geometry(part(`${i}-near-wood`)), leaves: geometry(part(`${i}-near-leaves`)) },
      mid: { wood: geometry(part(`${i}-mid-wood`)), leaves: geometry(part(`${i}-mid-leaves`)) },
    })),
  }
}
