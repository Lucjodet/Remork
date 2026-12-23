// npm run compare -- <folder>: shipped trees beside Bayon's originals,
// same camera, same light. "off" is the mean colour difference over the pixels
// either version covers (0-255).
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
import { open } from './server.mjs'
const out = process.argv[2] ?? 'comparison'
mkdirSync(out, { recursive: true })
const W = 800, H = 600
const raw = (png) => sharp(png).removeAlpha().raw().toBuffer()
async function measure(empty, a, b) {
  const [e, p, q] = await Promise.all([empty, a, b].map(raw))
  let sum = 0, n = 0, bias = 0, edge = 0
  for (let i = 0; i < e.length; i += 3) {
    const d = (x) => Math.abs(x[i] - e[i]) + Math.abs(x[i + 1] - e[i + 1]) + Math.abs(x[i + 2] - e[i + 2]) > 24
    const u = d(p), v = d(q)
    if (!u && !v) continue
    n++
    if (u !== v) edge++
    for (let k = 0; k < 3; k++) { sum += Math.abs(p[i + k] - q[i + k]); bias += q[i + k] - p[i + k] }
  }
  return { off: +(sum / n / 3).toFixed(1), brighter: +(bias / n / 3).toFixed(1), outline: +((100 * edge) / n).toFixed(1) + '%' }
}
const sheet = (rows, file) =>
  sharp({ create: { width: W * 2 + 6, height: rows.length * (H + 6), channels: 3, background: '#fff' } })
    .composite(rows.flatMap(([a, b], i) => [{ input: a, left: 0, top: i * (H + 6) }, { input: b, left: W + 6, top: i * (H + 6) }]))
    .jpeg({ quality: 86 }).toFile(`${out}/${file}.jpg`)
async function trees() {
  const { tab, close } = await open('tools/bake/index.html', { width: W, height: H })
  try {
    const n = await tab.evaluate(() => api.plant())
    const rows = []
    for (const [k, d] of [[0, 14], [0, 45], [0, 90], ...Array.from({ length: n - 1 }, (_, i) => [i + 1, [14, 45, 90][i % 3]])]) {
      const shot = async (w) => { const t = await tab.evaluate(([k, w, d]) => api.tree(k, w, d), [k, w, d]); return [await tab.locator('canvas').screenshot(), t] }
      const [[e], [a], [b, tally]] = [await shot('none'), await shot('original'), await shot('game')]
      rows.push([a, b])
      console.log('tree', k, d + ' m', JSON.stringify(tally), JSON.stringify(await measure(e, a, b)))
    }
    await sheet(rows, 'trees')
  } finally { await close() }
}
await trees()
process.exit()
