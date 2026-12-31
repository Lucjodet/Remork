import { cast, driverKey } from './drivers'
import { pack, unpack, type Lap } from './ghost'
import { grid } from './race'
import { levels, type Level } from './rivals'
import { readSaved, save } from './storage'
import { course, trackKey } from './track'

export const keys = {
  muted: 'remork.muted', music: 'remork.music', level: 'remork.level',
  driver: driverKey, mate: 'remork.driver.two',
}
const movedKey = 'remork.moved'
const isLevel = (v: unknown): v is Level => typeof v === 'string' && Object.hasOwn(levels, v)
export function preferences() {
  const saved = readSaved(keys.level)
  const level: Level = isLevel(saved) ? saved : 'fair'
  const driver = (name: unknown) => Math.max(0, cast.findIndex((d) => d.name === name))
  return {
    muted: readSaved(keys.muted) === true, tuneful: readSaved(keys.music) !== false,
    level,
    who: driver(readSaved(keys.driver)), mate: driver(readSaved(keys.mate)),
  }
}

// Changing tracks reloads the page. Skip the title just once on arrival.
export function changeTrack(id: typeof course.id) {
  save(trackKey, id)
  try {
    sessionStorage.setItem(movedKey, '1')
  } catch {
    // The new track will open on the title instead.
  }
}
export function changedTrack() {
  try {
    const moved = sessionStorage.getItem(movedKey) === '1'
    sessionStorage.removeItem(movedKey)
    return moved
  } catch {
    return false
  }
}

// Bayon keeps the original keys. Best finishes are shared between drivers.
const own = course.id === 'bayon' ? 'remork.' : `remork.${course.id}.`
export function finishes() {
  const key = own + 'places', places: Partial<Record<Level, number>> = {}
  const saved = readSaved(key)
  if (saved && typeof saved === 'object') {
    for (const [k, v] of Object.entries(saved)) {
      if (isLevel(k) && Number.isInteger(v) && v >= 1 && v <= grid) places[k] = v
    }
  }
  return {
    best: (level: Level) => places[level],
    record(level: Level, place: number) {
      if (place >= (places[level] ?? Infinity)) return
      places[level] = place
      save(key, places)
    },
  }
}

/** Each driver has a best time and the fastest complete recording of their own. */
export function personalBests(id: string) {
  const bestKey = own + 'best.' + id, ghostKey = own + 'ghost.' + id
  const saved = readSaved(bestKey)
  let best = typeof saved === 'number' && Number.isFinite(saved) && saved > 0 ? saved : null
  let ghost = unpack(readSaved(ghostKey))
  return {
    get best() { return best },
    get ghost() { return ghost },
    // Autopilot and tuned runs can compete with themselves for this session only.
    finish(run: Lap, persist: boolean) {
      const record = best === null || run.time < best
      if (record) {
        best = run.time
        if (persist) save(bestKey, best)
      }
      if (!ghost || run.time < ghost.time) {
        const packed = pack(run)
        if (unpack(packed)) {
          ghost = run
          if (persist) save(ghostKey, packed)
        }
      }
      return record
    },
  }
}
