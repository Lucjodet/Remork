// npm run preview:photos: portraits made from the photographs in photos/, for
// this computer only. Neither the photographs nor the result are in Git, and the
// built game never holds them. Needs a Mac.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = fileURLToPath(new URL('../..', import.meta.url)), W = 800, H = 660, raw = mkdtempSync(tmpdir() + '/remork-photos-')
// The middle of each head, its top and the chin, in pixels of the photograph.
const print = false // give plain photographs the look of a comic; drawn ones have their own
const heads = { kosal: [882, 410, 664], sotheara: [768, 342, 603], sophak: [562, 107, 503], oddom: [637, 138, 508], visoth: [1045, 275, 500], samma: [1039, 285, 1360] }
const plain = ['samma'] // still a plain photograph: gets the coarse pixels the others came with
const names = Object.keys(heads), photo = (n) => `${root}photos/${n}.jpg`, mask = (n) => `${raw}/${n}.png`
execFileSync('swift', [root + 'tools/bake/cutout.swift', ...names.flatMap((n) => [photo(n), mask(n)])], { stdio: 'inherit' })
const tiles = await Promise.all(names.map(async (n, i) => {
  const [x, top, chin] = heads[n], h = (chin - top) / 0.6, w = (h * W) / H
  // Crop with a margin of empty space where the photograph ends.
  const box = { left: Math.round(x - w / 2), top: Math.round(top - h * 0.13), width: Math.round(w), height: Math.round(h) }, pad = Math.ceil(h)
  const cut = async (file, background) => {
    const wide = await sharp(file).extend({ top: pad, bottom: pad, left: pad, right: pad, background }).png().toBuffer()
    return sharp(wide).extract({ ...box, left: box.left + pad, top: box.top + pad }).resize(W, H, { kernel: 'lanczos3', fit: 'fill' })
  }
  let picture = await cut(photo(n), '#000')
  if (plain.includes(n)) {
    const small = await sharp(await picture.removeAlpha().png().toBuffer()).resize(W / 4, H / 4, { fit: 'fill' }).sharpen({ sigma: 0.9 }).modulate({ saturation: 1.25 }).linear(1.08, -8).png({ palette: true, colours: 48, dither: 0.4 }).toBuffer()
    picture = sharp(await sharp(small).resize(W, H, { kernel: 'nearest', fit: 'fill' }).png().toBuffer())
  }
  const color = await (print ? picture.clone().removeAlpha().median(5).sharpen({ sigma: 2.2 }).modulate({ saturation: 1.05 }).linear(1.14, -12) : picture.clone().removeAlpha()).raw().toBuffer()
  const solid = await (await cut(mask(n), '#000')).removeAlpha().toColourspace('b-w').blur(1.6).raw().toBuffer()
  const near = await sharp(solid, { raw: { width: W, height: H, channels: 1 } }).blur(7).toColourspace('b-w').raw().toBuffer()
  const out = Buffer.alloc(W * H * 4)
  for (let k = 0; k < W * H; k++) {
    const px = k % W, py = (k / W) | 0, a = Math.min(1, Math.max(0, (solid[k] / 255 - 0.42) / 0.3)), rim = Math.min(1, Math.max(0, (near[k] / 255 - 0.1) / 0.12))
    let [r, g, b] = color.subarray(k * 3, k * 3 + 3)
    const light = (0.3 * r + 0.59 * g + 0.11 * b) / 255
    // A light print: fewer steps of brightness, and small dots in the shadows.
    const step = (Math.round(light * 9) / 9) * 0.4 + light * 0.6, gain = print ? step / Math.max(light, 0.02) : 1
    const u = ((px + py) % 10) - 4.5, v = ((px - py + 1000) % 10) - 4.5, dot = print && Math.hypot(u, v) < 5.2 * Math.max(0, 0.62 - light) ? 0.84 : 1
    const ink = [24, 14, 26], alpha = Math.max(a, rim)
    ;[r, g, b].forEach((c, q) => (out[k * 4 + q] = Math.min(255, c * gain * dot) * a + ink[q] * (1 - a)))
    out[k * 4 + 3] = 255 * alpha
  }
  return { input: out, raw: { width: W, height: H, channels: 4 }, left: i * W, top: 0 }
}))
await sharp({ create: { width: W * names.length, height: H, channels: 4, background: '#0000' } }).composite(tiles).webp({ quality: 88 }).toFile(root + 'photos/portraits.webp')
rmSync(raw, { recursive: true })
console.log('photos/portraits.webp is ready; it shows in npm run dev only')
