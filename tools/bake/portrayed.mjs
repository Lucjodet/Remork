// The people whose faces come from generated portraits; needs no browser.
// npm run bake:samma: photos/samma.jpg and samma.ts in, src/assets/samma.glb out.
// npm run bake:heads: Bayon's portraits and heads.ts in, src/assets/heads.glb out.
// npm run bake:party: the same for the rivals and passengers, src/assets/party.glb out.
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../..', import.meta.url)), bayon = process.env.BAYON ?? homedir() + '/Code/Bayon/outputs/Bayon'
const [, me, job, first, folder] = process.argv, size = 1932, [wide, high] = job === 'party' ? [1024, 408] : [1536, 680] // of a head's picture
if (!['samma', 'heads', 'party'].includes(job)) throw Error('Say samma, heads or party.')
const parts = job === 'samma' ? ['picture', 'body', 'head', 'arms'] : job === 'heads' ? ['Kosal', 'Sotheara', 'Sophak', 'Oddom', 'Visoth'] : ['man0', 'man1', 'man2', 'man3', 'man4', 'woman0', 'woman1', 'woman2', 'woman3', 'monk0', 'monk1', 'driver', 'rider0', 'rider1', 'gent', 'lady', 'monk']
if (folder) {
  // One share of the work, in a process of its own
  const server = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true, watch: null, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  const module = await server.ssrLoadModule(`/tools/bake/${job === 'samma' ? job : 'heads'}.ts`)
  let made
  if (job === 'samma') made = await module.samma(first, await sharp(root + 'photos/samma.jpg').resize(size, size).removeAlpha().raw().toBuffer(), size, 2048, 1024)
  else {
    const cell = 418, cells = {}
    for (const id of [0, 1, 2, 3, 4, 5, 6, 7, 8]) cells[id] = await sharp(bayon + '/assets/portraits.png').extract({ left: (id % 3) * cell, top: Math.floor(id / 3) * cell, width: cell, height: cell }).resize(cell * 3, cell * 3, { kernel: 'lanczos3' }).sharpen({ sigma: 1.6, m1: 0.5, m2: 1.6 }).removeAlpha().raw().toBuffer()
    const { width: d } = await sharp(bayon + '/assets/dermis.png').metadata(), lobe = await sharp(bayon + '/assets/dermis.png').extract({ left: Math.round(d * 0.004), top: Math.round(d * 0.504), width: Math.round(d * 0.492), height: Math.round(d * 0.492) }).resize(512, 512).removeAlpha().raw().toBuffer()
    if (parts.join() !== module[job === 'heads' ? 'names' : 'guests'].join()) throw Error('heads.ts has other names')
    made = await module.head(first, cells, lobe, 512, wide, high)
  }
  const { map, ears, sizes, ...rest } = made
  if (ears) writeFileSync(`${folder}/${first}.ears`, ears)
  if (map) writeFileSync(`${folder}/${first}.rgba`, map)
  writeFileSync(`${folder}/${first}.json`, JSON.stringify(rest))
  if (sizes) console.log(sizes)
  await server.close()
} else {
  const raw = mkdtempSync(tmpdir() + '/remork-portrayed-')
  /** Men on the left, women on the right, an ear for each of them, and the monks. */
  const sheet = () => {
    const all = Buffer.alloc(wide * 2 * high * 6 * 4, 90)
    const put = (name, left, top, width) => { const from = readFileSync(`${raw}/${name}`); for (let y = 0; y < high; y++) from.copy(all, ((top + y) * wide * 2 + left) * 4, y * width * 4, (y + 1) * width * 4) }
    for (let i = 0; i < 9; i++) put(parts[i] + '.rgba', i < 5 ? 0 : wide, (i % 5) * high, wide)
    for (const i of [0, 1]) put(`monk${i}.rgba`, i * wide, high * 5, wide)
    put('rider0.ears', wide, high * 4, wide / 2)
    put('rider1.ears', wide * 1.5, high * 4, wide / 2)
    return all
  }
  try {
    const left = [...parts].reverse() // heads take longer than pictures
    const work = async () => { for (let p; (p = left.shift()); ) await new Promise((done, fail) => spawn(process.execPath, [me, job, p, raw], { stdio: 'inherit' }).on('exit', (code) => (code ? fail(Error(p + ' failed')) : done()))) }
    await Promise.all(Array.from({ length: 6 }, work))
    const made = parts.map((p) => JSON.parse(readFileSync(`${raw}/${p}.json`))), named = (key) => Object.fromEntries(made.flatMap((m, i) => (m[key] ? [[job === 'samma' ? 'Samma' : parts[i], m[key]]] : [])))
    let picture = job === 'party' ? sheet() : Buffer.concat((job === 'samma' ? ['picture'] : parts).map((p) => readFileSync(`${raw}/${p}.rgba`)))
    if (job === 'heads') {
      // Under the heads, their ears side by side
      const ear = Math.round(wide * 0.18), row = Buffer.alloc(wide * high * 4, 90)
      parts.forEach((p, i) => { const from = readFileSync(`${raw}/${p}.ears`); for (let y = 0; y < high; y++) from.copy(row, (y * wide + Math.round(i * 0.18 * wide)) * 4, y * ear * 4, (y + 1) * ear * 4) })
      picture = Buffer.concat([picture, row])
    }
    writeFileSync(`${raw}/${job}.rgba`, picture)
    writeFileSync(`${raw}/${job}.json`, JSON.stringify(made.flatMap((m) => m.list ?? [])))
    writeFileSync(`${raw}/${job}.more.json`, JSON.stringify({ hair: named('hair'), skin: named('skin') }))
    execFileSync(process.execPath, [root + 'tools/bake/pack.mjs', raw, root + 'src/assets', job], { stdio: 'inherit' })
    // The picture that goes round the head, for judging
    const [width, height] = { samma: [2048, 1024], heads: [wide, high * 6], party: [wide * 2, high * 6] }[job]
    if (first) await sharp(picture, { raw: { width, height, channels: 4 } }).removeAlpha().png().toFile(first)
  } finally {
    rmSync(raw, { recursive: true })
  }
}
