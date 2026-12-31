// Compresses raw bakes into GLB files: quantised, meshopt-packed geometry and
// KTX2 or WebP textures.
import { readFileSync, writeFileSync } from 'node:fs'
import { Document, NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization, KHRTextureBasisu } from '@gltf-transform/extensions'
import { MeshoptEncoder } from 'meshoptimizer/encoder'
import { encodeToKTX2 } from 'ktx2-encoder'

const [, , raw, out, job] = process.argv
// The small ETC1S format turned Bayon's browns green, so stone uses UASTC.
async function texture(doc, name, data, width, height, { srgb = false, quality = 200, fine = false, rdo = 1 } = {}) {
  const bytes = await encodeToKTX2(new Uint8Array(1), {
    ...(fine
      ? { isUASTC: true, uastcLDRQualityLevel: 1, needSupercompression: true, enableRDO: true, rdoQualityLevel: rdo }
      : { isUASTC: false, qualityLevel: quality, compressionLevel: 2 }),
    generateMipmap: true,
    isPerceptual: srgb,
    isSetKTX2SRGBTransferFunc: srgb,
    imageDecoder: async () => ({ width, height, data }),
  })
  console.log(`  ${name} ${width}x${height}: ${(bytes.length / 1024).toFixed(0)} KB`)
  return doc.createTexture(name).setImage(bytes).setMimeType('image/ktx2')
}
/** WebP unpacks to plain pixels on the graphics card: eight times smaller to
 *  download than KTX2 at this quality, for four times the memory. */
async function photo(doc, name, data, width, height, quality, alpha = false) {
  const { default: sharp } = await import('sharp')
  const picture = sharp(data, { raw: { width, height, channels: 4 } })
  const bytes = await (alpha ? picture : picture.removeAlpha()).webp({ quality, effort: 5 }).toBuffer()
  console.log(`  ${name} ${width}x${height}: ${(bytes.length / 1024).toFixed(0)} KB`)
  return doc.createTexture(name).setImage(new Uint8Array(bytes)).setMimeType('image/webp')
}
function mesh(doc, buffer, name, g, material) {
  const n = g.position.length / 3
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
  g.position.forEach((v, i) => { min[i % 3] = Math.min(min[i % 3], v); max[i % 3] = Math.max(max[i % 3], v) })
  const span = Math.max(...max.map((v, i) => v - min[i]))
  // Reorder for the vertex cache, then for vertex fetch, before packing.
  const index = new Uint32Array(g.index)
  const [remap, unique] = MeshoptEncoder.reorderMesh(index, true, true)
  const acc = (type, width, make) => {
    const data = make(unique * width)
    return { data, type, width }
  }
  const put = (src, width, to, type, make, normalized) => {
    const { data } = acc(type, width, make)
    for (let i = 0; i < n; i++) if (remap[i] !== 0xffffffff) for (let k = 0; k < width; k++) data[remap[i] * width + k] = k < src.length / n ? to(src[(i * src.length) / n + k], k) : 0
    return doc.createAccessor().setType(type).setArray(data).setNormalized(normalized).setBuffer(buffer)
  }
  const prim = doc.createPrimitive().setMaterial(material)
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(unique < 65536 ? new Uint16Array(index) : index).setBuffer(buffer))
    .setAttribute('POSITION', put(g.position, 3, (v, k) => Math.round(((v - min[k]) / span) * 65535), 'VEC3', (l) => new Uint16Array(l), true))
    .setAttribute('TEXCOORD_0', g.normal && (!g.pivot || g.loose)
      ? put(g.uv, 2, (v) => v, 'VEC2', (l) => new Float32Array(l), false)
      : put(g.uv, 2, (v) => Math.round(v * 65535), 'VEC2', (l) => new Uint16Array(l), true))
  if (g.normal) prim.setAttribute('NORMAL', put(g.normal, 3, (v) => Math.round(v * 127), 'VEC3', (l) => new Int8Array(l), true))
  if (g.color) prim.setAttribute('COLOR_0', put(g.color, 3, (v) => Math.round(Math.min(1, v / 2) * 65535), 'VEC3', (l) => new Uint16Array(l), true))
  if (g.kind) prim.setAttribute('_KIND', put(g.kind, 4, (v) => v, 'VEC4', (l) => new Uint8Array(l), false))
  return doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)).setTranslation(min).setScale([span, span, span])
}
await MeshoptEncoder.ready
const doc = new Document()
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
doc.createExtension(KHRMeshQuantization).setRequired(true)
if (!['giants', 'roots', 'riders'].includes(job)) doc.createExtension(job === 'trees' ? KHRTextureBasisu : EXTTextureWebP).setRequired(true)
const buffer = doc.createBuffer(), scene = doc.createScene()
if (job === 'trees') {
  const { default: sharp } = await import('sharp')
  const bayon = process.argv[5]
  const pick = async (file, size) => new Uint8Array(await sharp(bayon + '/assets/' + file).resize(size, size).ensureAlpha().flip().raw().toBuffer())
  const list = JSON.parse(readFileSync(raw + '/trees.json'))
  const [cards, spray, grain] = await Promise.all([
    texture(doc, 'cards', readFileSync(raw + '/trees.cards.rgba'), 2048, 1280, { srgb: true }),
    pick('spray.png', 512).then((d) => texture(doc, 'spray', d, 512, 512, { srgb: true })),
    pick('stone.jpg', 512).then((d) => texture(doc, 'grain', d, 512, 512, { srgb: true })),
  ])
  const mat = (name, t) => doc.createMaterial(name).setBaseColorTexture(t)
  const bark = mat('bark', grain), leaf = mat('leaves', spray)
  scene.addChild(doc.createNode('cards').setMesh(doc.createMesh().addPrimitive(doc.createPrimitive().setMaterial(mat('cards', cards)).setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(9)).setBuffer(buffer)).setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(6)).setBuffer(buffer)))))
  for (const [i, t] of list.entries())
    for (const level of ['near', 'mid'])
      for (const [part, m] of [['wood', bark], ['leaves', leaf]]) scene.addChild(mesh(doc, buffer, `${i}-${level}-${part}`, t[level][part], m))
  scene.setExtras({ sizes: list.map((t) => [t.wide, t.top]) })
} else if (['temple', 'gates', 'taprohm'].includes(job)) {
  const list = JSON.parse(readFileSync(`${raw}/${job}.json`)), size = 4096
  const pages = [...new Set(list.map((g) => g.atlas))]
  const stone = await Promise.all(pages.map(async (i) => doc.createMaterial('stone-' + i).setBaseColorTexture(await photo(doc, job + '-' + i, readFileSync(`${raw}/${job}.${i}.rgba`), size, size, 84))))
  list.forEach((g, i) => scene.addChild(mesh(doc, buffer, job + '-' + i, g, stone[pages.indexOf(g.atlas)])))
} else if (job === 'giants' || job === 'roots') {
  const plain = doc.createMaterial('stone')
  for (const g of JSON.parse(readFileSync(`${raw}/${job}.json`))) scene.addChild(mesh(doc, buffer, g.name, g, plain))
} else if (['riders', 'samma', 'heads', 'party'].includes(job)) {
  const people = doc.createMaterial(job)
  if (job !== 'riders') people.setBaseColorTexture(await photo(doc, 'faces', readFileSync(`${raw}/${job}.rgba`), ...{ samma: [2048, 1024], heads: [1536, 4080], party: [2048, 2040] }[job], 90, true))
  const list = JSON.parse(readFileSync(`${raw}/${job}.json`))
  // A bare head is only a place: the head itself is in another file.
  for (const g of list) if (g.index.length) scene.addChild(mesh(doc, buffer, g.name, g, people))
  const wrists = {}
  for (const g of list) if (g.wrist) (wrists[g.name.split('-')[0]] ??= [])[+g.name.at(-3)] = g.wrist
  scene.setExtras({ pivots: Object.fromEntries(list.map((g) => [g.name, g.pivot])), wrists, ...(job === 'riders' ? {} : JSON.parse(readFileSync(`${raw}/${job}.more.json`))) })
} else if (job === 'crowd') {
  const sheet = doc.createMaterial('crowd').setBaseColorTexture(await photo(doc, 'crowd', readFileSync(raw + '/crowd.rgba'), 4096, 2048, 86))
  const list = JSON.parse(readFileSync(raw + '/crowd.json'))
  list.forEach((g) => scene.addChild(mesh(doc, buffer, g.name, g, sheet)))
  scene.setExtras({ pivots: Object.fromEntries(list.map((g) => [g.name, g.pivot])) })
}
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization, KHRTextureBasisu]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
const glb = await io.writeBinary(doc)
writeFileSync(`${out}/${job}.glb`, glb)
console.log(`${job}.glb: ${(glb.length / 1024).toFixed(0)} KB`)
