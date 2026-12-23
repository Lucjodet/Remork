import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { homedir } from 'node:os'
import { createWriteStream, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('../..', import.meta.url))
export const bayon = process.env.BAYON ?? homedir() + '/Code/Bayon/outputs/Bayon'
/** Serve a tools page with Bayon's source mounted read-only, open it in Chrome. */
export async function open(page, size = { width: 1440, height: 900 }, saveTo = null) {
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    cacheDir: root + 'node_modules/.vite-bake',
    server: { port: 0, fs: { allow: [root, bayon] }, watch: null, hmr: false },
    optimizeDeps: { include: ['three', 'three/examples/jsm/utils/BufferGeometryUtils.js'], noDiscovery: false },
    resolve: { alias: { '@bayon': bayon }, dedupe: ['three'] },
  })
  if (saveTo)
    server.middlewares.stack.unshift({
      route: '/save',
      handle: (req, res) => {
        const file = createWriteStream(saveTo + '/' + basename(req.url))
        req.pipe(file).on('finish', () => res.end('ok'))
      },
    })
  // Sky visibility that Bayon's own build stored in its finished page.
  server.middlewares.stack.unshift({
    route: '/bakes',
    handle: (req, res) => {
      const page = readFileSync(bayon + '/../Bayon.html', 'latin1')
      const start = page.indexOf('"./bakes":(module)=>{module.exports=') + 36
      res.end(page.slice(start, page.indexOf(']]', start) + 2))
    },
  })
  await server.listen()
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
  const tab = await browser.newPage({ viewport: size })
  tab.on('pageerror', (e) => console.error('page:', e.message))
  tab.on('console', (m) => ['error', 'log'].includes(m.type()) && console.log('  ' + m.text().slice(0, 600)))
  await tab.goto(server.resolvedUrls.local[0] + page)
  await tab.waitForFunction(() => window.ready, null, { timeout: 50000 })
  return { tab, close: () => Promise.all([browser.close(), server.close()]) }
}
