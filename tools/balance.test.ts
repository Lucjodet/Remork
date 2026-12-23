// Prints how much the fruit is worth: the same races with and without the
// player's passengers throwing. Run with --silent=false.
import { it } from 'vitest'
import { autopilot } from '../src/autopilot'
import { Race } from '../src/race'
import type { Level } from '../src/rivals'
import { defaults } from '../src/tuning'
const dt = 1 / 120
it.each(['gentle', 'fair', 'fierce'] as Level[])('%s', (level) => {
  for (const often of [0, 12, 5, 0.1]) {
    const race = new Race({ ...defaults }, false, level)
    let thrown = 0, got = 0, taken = 0
    for (let i = 0; i < 200 / dt && race.me.finish === null; i++) {
      if (often && race.me.since > often && race.toss(race.me)) thrown++
      race.tick(autopilot(race.me.state, race.me.tuning), dt)
      for (const n of race.news) if (n.what === 'hit') { if (n.by === race.me) got++; if (n.at === race.me) taken++ }
    }
    console.log(`${level.padEnd(7)} throws every ${String(often || 'never').padEnd(5)} s: place ${race.place()}, ${race.me.finish?.toFixed(1)} s, thrown ${thrown}, hit ${got}, taken ${taken}, first ${race.order()[0].finish?.toFixed(1)}`)
  }
}, 60000)
