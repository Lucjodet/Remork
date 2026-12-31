// The people whose faces come from generated portraits; needs no browser.
// npm run bake:samma: photos/samma.jpg and samma.ts in, src/assets/samma.glb out.
// npm run bake:heads: Bayon's portraits and heads.ts in, src/assets/heads.glb out.
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../..', import.meta.url)), bayon = process.env.BAYON ?? homedir() + '/Code/Bayon/outputs/Bayon'
const [, me, job, first, folder] = process.argv, size = 1932, wide = 1536, high = 680 // of a head's picture
if (!['samma', 'heads'].includes(job)) throw Error('Say samma or heads.')
const parts = job === 'samma' ? ['picture', 'body', 'head', 'arms'] : ['Kosal', 'Sotheara', 'Sophak', 'Oddom', 'Visoth']
if (folder) {
  // One share of the work, in a process of its own
  const server = await createServer({ root, configFile: false, logLevel: 'error', server: { middlewareMode: true, watch: null, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  const module = await server.ssrLoadModule(`/tools/bake/${job}.ts`)
  let made
  if (job === 'samma') made = await module.samma(first, await sharp(root + 'photos/samma.jpg').resize(size, size).removeAlpha().raw().toBuffer(), size, 2048, 1024)
  else {
    const cell = 418, cells = {}
    for (const id of [2, 5, 7, 8]) cells[id] = await sharp(bayon + '/assets/portraits.png').extract({ left: (id % 3) * cell, top: Math.floor(id / 3) * cell, width: cell, height: cell }).resize(cell * 3, cell * 3, { kernel: 'lanczos3' }).sharpen({ sigma: 1.6, m1: 0.5, m2: 1.6 }).removeAlpha().raw().toBuffer()
    const { width: d } = await sharp(bayon + '/assets/dermis.png').metadata(), lobe = await sharp(bayon + '/assets/dermis.png').extract({ left: Math.round(d * 0.004), top: Math.round(d * 0.504), width: Math.round(d * 0.492), height: Math.round(d * 0.492) }).resize(512, 512).removeAlpha().raw().toBuffer()
    if (parts.join() !== module.names.join()) throw Error('heads.ts has other names')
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
  try {
    await Promise.all(parts.map((p) => new Promise((done, fail) => spawn(process.execPath, [me, job, p, raw], { stdio: 'inherit' }).on('exit', (code) => (code ? fail(Error(p + ' failed')) : done())))))
    const made = parts.map((p) => JSON.parse(readFileSync(`${raw}/${p}.json`))), named = (key) => Object.fromEntries(made.flatMap((m, i) => (m[key] ? [[job === 'samma' ? 'Samma' : parts[i], m[key]]] : [])))
    let picture = Buffer.concat((job === 'samma' ? ['picture'] : parts).map((p) => readFileSync(`${raw}/${p}.rgba`)))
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
    const [width, height] = job === 'samma' ? [2048, 1024] : [wide, high * 6]
    if (first) await sharp(picture, { raw: { width, height, channels: 4 } }).removeAlpha().png().toFile(first)
  } finally {
    rmSync(raw, { recursive: true })
  }
}
