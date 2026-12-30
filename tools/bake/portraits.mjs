// npm run bake:portraits: the drivers' portraits for the choosing screen, taken
// in the game itself. Run it after a change to a driver.
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../..', import.meta.url)), W = 400, H = 330
const server = await createServer({ root, logLevel: 'error', cacheDir: root + 'node_modules/.vite-bake', server: { port: 0, watch: null, hmr: false }, optimizeDeps: { entries: ['index.html'] } })
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const tab = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })
tab.on('pageerror', (e) => console.error('page:', e.message))
await tab.goto(server.resolvedUrls.local[0] + '?full')
await tab.waitForSelector('#loading.away', { state: 'attached', timeout: 50000 })
await tab.evaluate(() => {
  const { scene, cart, state, camera, renderer } = remork
  for (const o of scene.children) if (o.type === 'Group' || o.isMesh || o.isPoints) o.visible = o === cart.root
  cart.root.children[0].children[1].visible = false // the carriage
  scene.fog.density = 0
  renderer.setAnimationLoop(null)
  document.body.querySelectorAll(':scope > :not(canvas)').forEach((e) => (e.style.display = 'none'))
  window.shoot = (i, back) => {
    cart.choose(remork.cast[i])
    // Facing a little to the side of the sun, whatever the track.
    const sun = scene.children.find((o) => o.isDirectionalLight && o.castShadow), h = Math.atan2(sun.position.x - sun.target.position.x, sun.position.z - sun.target.position.z) - 0.5
    cart.update({ x: state.x, z: state.z, heading: h, tow: h, steer: 0, lean: 0, ahead: 0, rough: 0 }, 1 / 60)
    const at = (a, y, r) => [state.x + Math.sin(h) * a + Math.cos(h) * r, y, state.z + Math.cos(h) * a - Math.sin(h) * r]
    camera.position.set(...at(1.35, 1.6, 0.62))
    camera.lookAt(...at(-0.16, 1.435, 0))
    camera.fov = 17.5
    camera.aspect = innerWidth / innerHeight
    camera.clearViewOffset()
    camera.updateProjectionMatrix()
    renderer.setClearColor(back, 1)
    renderer.render(scene, camera)
    return renderer.domElement.toDataURL('image/png')
  }
})
const raw = async (i, back) => sharp(Buffer.from((await tab.evaluate(([i, b]) => shoot(i, b), [i, back])).split(',')[1], 'base64')).resize(W, H).removeAlpha().raw().toBuffer()
const n = await tab.evaluate(() => remork.cast.length), tiles = []
for (let i = 0; i < n; i++) {
  // The same picture over black and over white tells how solid each point is.
  const [dark, pale] = [await raw(i, 0x000000), await raw(i, 0xffffff)], out = Buffer.alloc(W * H * 4)
  for (let k = 0; k < W * H; k++) {
    const a = 1 - Math.max(0, pale[k * 3 + 1] - dark[k * 3 + 1]) / 255
    for (let c = 0; c < 3; c++) out[k * 4 + c] = a > 0.02 ? Math.min(255, dark[k * 3 + c] / a) : 0
    out[k * 4 + 3] = Math.round(255 * a)
  }
  tiles.push({ input: out, raw: { width: W, height: H, channels: 4 }, left: i * W, top: 0 })
}
await Promise.all([browser.close(), server.close()])
const { size } = await sharp({ create: { width: W * n, height: H, channels: 4, background: '#0000' } }).composite(tiles).webp({ quality: 84, alphaQuality: 90 }).toFile(root + 'src/assets/drivers.webp')
console.log(`drivers.webp: ${(size / 1024).toFixed(0)} KB`)
