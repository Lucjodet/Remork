// npm run bake: Bayon project in, src/assets/*.glb out.
import { mkdtempSync, rmSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { spawn } from 'node:child_process'
import sharp from 'sharp'
import { credits } from './credits.mjs'
import { bayon, open, root } from './server.mjs'

const raw = mkdtempSync(tmpdir() + '/remork-bake-')
const only = process.argv.slice(2)
const jobs = ['temple', 'crowd', 'trees', 'gates', 'giants', 'taprohm', 'roots', 'riders', 'vista'].filter((j) => !only.length || only.includes(j))
const pack = (job) =>
  new Promise((done, fail) =>
    spawn(process.execPath, [root + 'tools/bake/pack.mjs', raw, root + 'src/assets', job, bayon], { stdio: 'inherit' })
      .on('exit', (code) => (code ? fail(Error(job + ' failed to pack')) : done())),
  )
await Promise.all(
  jobs.map(async (job) => {
    const { tab, close } = await open('tools/bake/index.html' + ({ gates: '?track=angkor', taprohm: '?track=taprohm' }[job] ?? ''), { width: 640, height: 400 }, raw)
    try {
      console.log(job, await tab.evaluate((j) => api[j](), job))
    } finally {
      await close()
    }
    // The picture is ready as it is. It shows the packed temple, so run it alone
    // after a change to that.
    if (job === 'vista') copyFileSync(raw + '/vista.webp', root + 'src/assets/vista.webp')
    else await pack(job)
  }),
)
copyFileSync(bayon + '/assets/sky.jpg', root + 'src/assets/sky.jpg')
await sharp(bayon + '/assets/understory.png').resize(768, 512).webp({ quality: 82, alphaQuality: 90 }).toFile(root + 'src/assets/leaves.webp')
console.log(credits(bayon, root + 'src/credits.json'))
rmSync(raw, { recursive: true })
