// Photographs of the Angkor Thom gates as built, before baking:
// node tools/bake/look.mjs <folder>
import { open } from './server.mjs'
const { tab, close } = await open('tools/bake/index.html?track=angkor', { width: 1000, height: 900 })
const shots = { front: [[0, 2.2, 34], [0, 11, 0]], near: [[-7, 2, 15], [2, 8, 0]], side: [[24, 9, 22], [0, 9, 0]], back: [[3, 2.5, -26], [0, 10, 0]], face: [[0, 11, 18], [0, 16, 0]], east: [[182, 3, -124], [150, 10, -130]] }
for (const [name, [eye, at]] of Object.entries(shots)) {
  const n = await tab.evaluate(([e, a]) => api.show(e, a), [eye, at])
  await tab.screenshot({ path: `${process.argv[2]}/gate-${name}.png` })
  if (name === 'front') console.log(n, 'triangles')
}
await close()
