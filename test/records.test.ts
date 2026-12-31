import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { loadTuning } from '../src/panel'
import { changedTrack, changeTrack, finishes, personalBests, preferences } from '../src/records'
import { defaults, hitchLimit } from '../src/tuning'

function storage() {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  }
}
beforeEach(() => {
  vi.stubGlobal('localStorage', storage())
  vi.stubGlobal('sessionStorage', storage())
})
afterEach(() => { vi.unstubAllGlobals() })

const lap = (time: number) => ({ time, marks: [], data: new Array(time * 20 * 9).fill(0) })

it('keeps the original Bayon keys and separates each driver’s time and ghost', () => {
  const first = personalBests('oldhand')
  expect(first.finish(lap(3), true)).toBe(true)
  expect(first.finish(lap(4), true)).toBe(false)
  expect(localStorage.getItem('remork.best.oldhand')).toBe('3')
  expect(personalBests('oldhand').ghost).toEqual(lap(3))
  expect(personalBests('favourite').best).toBeNull()
  expect(first.finish(lap(2), false)).toBe(true)
  expect(first.ghost?.time).toBe(2)
  expect(personalBests('oldhand').best).toBe(3)
  expect(personalBests('oldhand').ghost?.time).toBe(3)
})

it('keeps the last complete ghost when the fastest run is missing frames', () => {
  const driver = personalBests('oldhand')
  driver.finish(lap(2), true)
  driver.finish({ ...lap(1), data: [] }, true)
  const loaded = personalBests('oldhand')
  expect(loaded.best).toBe(1)
  expect(loaded.ghost?.time).toBe(2)
})

it('keeps the best finish at each difficulty', () => {
  const table = finishes()
  table.record('gentle', 1)
  table.record('fair', 3)
  table.record('fair', 4)
  expect(finishes().best('gentle')).toBe(1)
  expect(finishes().best('fair')).toBe(3)
  expect(finishes().best('fierce')).toBeUndefined()
})

it('loads other preferences even when one is corrupt and bounds older settings', () => {
  localStorage.setItem('remork.level', '{')
  localStorage.setItem('remork.driver', '"Sotheara"')
  localStorage.setItem('remork.music', 'false')
  localStorage.setItem('remork.tuning', '{"jackknife":85,"engine":11,"brake":"bad"}')
  expect(preferences()).toMatchObject({ level: 'fair', who: 1, tuneful: false })
  expect(loadTuning()).toEqual({ ...defaults, engine: 11, jackknife: hitchLimit })
})

it('skips the title only on the first load after changing track', () => {
  changeTrack('taprohm')
  expect(localStorage.getItem('remork.track')).toBe('"taprohm"')
  expect(changedTrack()).toBe(true)
  expect(changedTrack()).toBe(false)
})

it('keeps records in memory when storage refuses reads and writes', () => {
  const blocked = () => { throw new Error('storage blocked') }
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
  const driver = personalBests('oldhand')
  driver.finish(lap(3), true)
  expect(driver.best).toBe(3)
  expect(driver.ghost?.time).toBe(3)
})
