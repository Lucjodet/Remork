// Runs whole races without a screen and prints how they went.
import { it } from 'vitest'
import { autopilot } from '../src/autopilot'
import { hi, line, lo } from '../src/line'
import { Race } from '../src/race'
import type { Level } from '../src/rivals'
import { defaults } from '../src/tuning'
const dt = 1 / 120
it('prints the racing line', () => {
  let out = ''
  for (let i = 0; i < line.length; i += 30) out += `${i / 2}:${line[i].toFixed(1)}[${lo[i].toFixed(1)},${hi[i].toFixed(1)}] `
  console.log(out)
})
for (const level of ['gentle', 'fair', 'fierce'] as Level[]) it.concurrent(level, async () => {
  const race = new Race({ ...defaults }, false, level)
  const seen = new Map(race.racers.map((r) => [r, { hard: 0, jacks: 0, walls: 0, stuck: 0, slow: 0 }]))
  let swaps = 0, last = ''
  for (let i = 0; i < 260 / dt && race.racers.some((r) => r.finish === null); i++) {
    const jack = race.racers.map((r) => r.state.jack)
    const stuck = race.racers.map((r) => r.stuck)
    race.tick(autopilot(race.me.state, race.me.tuning), dt)
    race.racers.forEach((r, k) => {
      const e = seen.get(r)!
      if (r.state.jack && !jack[k]) e.jacks++
      if (r.state.impact > 2.5 && r.stuck === 0) e.walls++
      if (stuck[k] > 2.4 && r.stuck === 0) e.stuck++
    })
    const now = race.order().map((r) => r.name[0]).join('')
    if (now !== last && i % 60 === 0) { swaps++; last = now }
  }
  console.log(level + '\n' + race.order().map((r) => `${r.name.padEnd(8)} ${r.finish?.toFixed(1) ?? '-'} laps ${r.laps.times.map((t) => t.toFixed(1)).join(' ')} contacts ${r.hits} impacts ${seen.get(r)!.walls} jack ${seen.get(r)!.jacks} stuck ${seen.get(r)!.stuck}`).join('\n') + `\norder changes ${swaps} tips ${race.tips.toFixed(2)}`)
}, 60000)
