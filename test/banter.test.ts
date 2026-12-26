import { describe, expect, it } from 'vitest'
import { autopilot } from '../src/autopilot'
import { Banter, insults, type Shout } from '../src/banter'
import { cast } from '../src/drivers'
import { Race } from '../src/race'
import { drivers } from '../src/rivals'
import cues from '../src/shouts.json'
import { defaults } from '../src/tuning'

const run = (solo: boolean, listen: boolean, seconds = 100) => {
  const race = new Race({ ...defaults }, solo, 'fair'), banter = new Banter(race, cast[0].voice), heard: (Shout & { t: number; far: number })[] = []
  for (let i = 0; i < seconds * 120; i++) {
    race.tick(autopilot(race.me.state, race.me.tuning), 1 / 120)
    if (i % 600 === 0) race.toss(race.me)
    const s = listen ? banter.watch() : null
    if (s) heard.push({ ...s, t: race.time, far: Math.hypot(s.by.state.x - race.me.state.x, s.by.state.z - race.me.state.z) })
  }
  return { race, heard }
}
describe('insults', () => {
  const { race, heard } = run(false, true)
  it('come up in a race, but not all the time', () => {
    console.log(heard.map((s) => `${s.t.toFixed(1)} ${s.by.name} > ${s.at.name}: ${insults[s.line].en}`).join('\n'))
    expect(heard.length).toBeGreaterThan(2)
    heard.slice(1).forEach((s, i) => expect(s.t - heard[i].t).toBeGreaterThan(5.9))
  })
  it('are yelled at someone else, by someone close enough to hear', () => {
    for (const s of heard) {
      expect(s.by).not.toBe(s.at)
      expect(s.far).toBeLessThan(50)
    }
  })
  it('leave the race itself alone', () => {
    const { race: quiet } = run(false, false)
    expect(race.racers.map((r) => r.distance)).toEqual(quiet.racers.map((r) => r.distance))
  })
  it('are not heard alone on the track', () => expect(run(true, true, 20).heard).toEqual([]))
  it('are only yelled in a voice that has the clip', () => {
    for (const s of heard) expect(cues[(s.by.driver ?? cast[0]).voice!][s.line]).toBeTruthy()
  })
  it('have clips in order, and something to say on every occasion in every voice', () => {
    const flat = cues.flatMap((row) => row.filter((c) => c !== null))
    for (const row of cues) expect(row.length).toBe(insults.length)
    flat.slice(1).forEach(([from], i) => expect(from).toBeGreaterThan(flat[i][0] + flat[i][1]))
    for (const row of cues) for (const why of ['pass', 'bump', 'fruit']) expect(insults.some((l, i) => l.when === why && row[i])).toBe(true)
    for (const d of [...cast, ...drivers]) expect(cues[d.voice!]).toBeDefined()
  })
})
