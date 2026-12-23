// Gathers every photograph behind Bayon's textures into src/credits.json.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'

export function credits(bayon, out) {
  const photos = new Map()
  for (const d of readdirSync(bayon).sort()) {
    const file = `${bayon}/${d}/sources.json`
    if (!existsSync(file)) continue
    for (const p of Object.values(JSON.parse(readFileSync(file)).images)) {
      if (!p.author || !p.page || !p.license) throw Error(`a photograph in ${file} lacks its credit`)
      photos.set(p.page, p)
    }
  }
  const people = {}
  for (const { title, author, page, license, terms } of photos.values()) (people[author] ??= []).push({ title: title.replace(/\.jpe?g$/i, ''), page, license, terms })
  const list = Object.entries(people).sort(([a], [b]) => a.localeCompare(b)).map(([author, works]) => ({ author, works }))
  writeFileSync(out, JSON.stringify(list, null, 1) + '\n')
  return `${photos.size} photographs by ${list.length} people`
}
