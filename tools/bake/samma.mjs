// npm run bake:samma: photos/samma.jpg and tools/bake/samma.ts in,
// src/assets/samma.glb out. Needs neither a browser nor the Bayon project.
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../..', import.meta.url)), size = 1932, wide = 2048, high = 1024
const [, me, first, folder] = process.argv, parts = ['picture', 'body', 'head', 'arms']
if (folder) {
  // One share of the work, in a process of its own
  const server = await createServer({ root, logLevel: 'error', server: { middlewareMode: true, watch: null, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' })
  const { samma } = await server.ssrLoadModule('/tools/bake/samma.ts')
  const photo = await sharp(root + 'photos/samma.jpg').resize(size, size).removeAlpha().raw().toBuffer()
  const { map, list, sizes } = await samma(first, photo, size, wide, high)
  if (map) writeFileSync(folder + '/samma.rgba', map)
  else writeFileSync(`${folder}/${first}.json`, JSON.stringify(list))
  if (sizes) console.log(sizes)
  await server.close()
} else {
  const raw = mkdtempSync(tmpdir() + '/remork-samma-')
  try {
    await Promise.all(parts.map((p) => new Promise((done, fail) => spawn(process.execPath, [me, p, raw], { stdio: 'inherit' }).on('exit', (code) => (code ? fail(Error(p + ' failed')) : done())))))
    writeFileSync(raw + '/samma.json', JSON.stringify(parts.slice(1).flatMap((p) => JSON.parse(readFileSync(`${raw}/${p}.json`)))))
    execFileSync(process.execPath, [root + 'tools/bake/pack.mjs', raw, root + 'src/assets', 'samma'], { stdio: 'inherit' })
    // The head's picture, for judging
    if (first) await sharp(readFileSync(raw + '/samma.rgba'), { raw: { width: wide, height: high, channels: 4 } }).removeAlpha().png().toFile(first)
  } finally {
    rmSync(raw, { recursive: true })
  }
}
