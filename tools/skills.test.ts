// Prints what the drivers' ratings are worth: lap times alone, driven tidily and
// driven hard, and races with fruit. `TRACK=angkor npx vitest run --dir tools skills --silent=false`
import { it, vi } from 'vitest'
vi.hoisted(() => Object.assign(globalThis, { remorkTrack: (globalThis as any).process.env.TRACK ?? 'bayon' }))
import { cast } from '../src/drivers'
import { Race } from '../src/race'
import { drive, mind, type Driver, type Level } from '../src/rivals'
import type { Skill } from '../src/skills'
import { course } from '../src/track'
import { defaults } from '../src/tuning'
const dt = 1 / 120
const seat = (hard: boolean, corner: number, boost = 0.4): Driver => ({ name: '', color: 0, corner, pace: 1, react: 0, boost: hard ? boost : 2, guard: 0, wander: 0, slides: hard })
const all: [string, Skill | null][] = [['standard', null], ...cast.map((d) => [d.name, d.skill] as [string, Skill])]
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length
it('laps', () => {
  for (const [name, skill] of all) {
    const out = [false, true].map((hard) => {
      let jacks = 0, hits = 0
      const laps = [0.86, 0.9, 0.94].map((corner) => {
        const race = new Race({ ...defaults }, true, 'fair', null, skill), m = mind(), { me } = race
        for (let i = 0; i < 260 / dt && me.laps.times.length < 3; i++) {
          const was = me.state.jack
          race.tick(drive(seat(hard, corner), me, race.racers, m, me.tuning, 1, race.time, dt), dt)
          if (me.state.jack && !was) jacks++
          if (me.state.impact > 2.5) hits++
        }
        return mean(me.laps.times)
      })
      return `${mean(laps).toFixed(2)} (jack ${jacks}, hits ${hits})`
    })
    console.log(`${course.id} ${name.padEnd(9)} tidy ${out[0]}  hard ${out[1]}`)
  }
}, 100000)
it.each(['fair', 'fierce'] as Level[])('races %s', (level) => {
  for (const [name, skill] of all) {
    const runs = [0.83, 0.845, 0.86, 0.875, 0.89, 0.905, 0.92, 0.935].map((corner, n) => {
      const race = new Race({ ...defaults }, false, level, null, skill), m = mind(), { me } = race
      for (let i = 0; i < 260 / dt && me.finish === null; i++) {
        if (me.since > 5 + (n % 4)) race.toss(me)
        race.tick(race.running ? drive(seat(true, corner, 0.3 + (n % 4) * 0.1), me, race.racers, m, me.tuning, 0.9, race.time, dt) : { steer: 0, throttle: 0, brake: 0, drift: false, boost: false }, dt)
      }
      return { place: race.place(), time: me.finish ?? 260, tips: race.tips }
    })
    console.log(`${course.id} ${level.padEnd(6)} ${name.padEnd(9)} ${mean(runs.map((r) => r.time)).toFixed(1)} s, places ${runs.map((r) => r.place).join(' ')}, tips ${mean(runs.map((r) => r.tips)).toFixed(2)}`)
  }
}, 100000)
