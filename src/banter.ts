// Who yells what at whom. It only watches the race, and never changes it.
// The words are in src/insults.json, and tools/bake/shouts makes their voices.
import insults from './insults.json'
import { hypot, random } from './math'
import type { Race, Racer } from './race'
import clips from './shouts.json'

export interface Shout { by: Racer; at: Racer; line: number }
export { insults }

const earshot = 40, breath = 6 // metres from a player; seconds between any two shouts
const again = 13 // seconds before the same driver yells once more
const wait = 0.35 // to draw breath
const odds = { pass: 0.55, bump: 0.8, fruit: 0.85 }
type Reason = keyof typeof odds

export class Banter {
  private readonly chance = random(97)
  private readonly ahead = new Map<Racer, Set<Racer>>()
  private readonly last = new Map<Racer, number>()
  private readonly said = new Map<Reason, number>()
  private next = 4 // the start is too crowded to mean anything
  private due: { shout: Shout; at: number } | null = null

  private readonly mine: number[]

  /** `mine` are the voices of the players' drivers. */
  constructor(private readonly race: Race, ...mine: number[]) { this.mine = mine }

  /** Call after each step of the race. */
  watch(): Shout | null {
    const { race } = this
    if (race.solo || !race.running) return null
    for (const [a, b] of race.bumps) {
      // Whoever was hit from behind does the yelling.
      const [front, back] = a.distance > b.distance ? [a, b] : [b, a]
      this.provoke('bump', front, back)
    }
    for (const n of race.news) if (n.what === 'hit') this.provoke('fruit', n.at, n.by)
    this.passes()
    if (!this.due || race.time < this.due.at) return null
    const { shout } = this.due
    this.due = null
    return shout
  }

  voice(of: Racer): number { return of.driver?.voice ?? this.mine[this.race.players.indexOf(of)] }

  private passes() {
    const { racers } = this.race
    for (const r of racers) {
      const led = this.ahead.get(r) ?? new Set<Racer>()
      this.ahead.set(r, led)
      for (const o of racers) {
        const gap = r.distance - o.distance
        // A little slack, so two side by side do not keep passing each other.
        if (o === r || (gap > -1.5 && gap < 1.5)) continue
        if (gap < 0) led.delete(o)
        else if (!led.has(o)) {
          led.add(o)
          if (gap < 8) this.provoke('pass', r, o)
        }
      }
    }
  }

  private provoke(why: Reason, by: Racer, at: Racer) {
    const { race } = this, now = race.time
    if (now < this.next || this.due || race.over || by.finish !== null || at.finish !== null) return
    if (now - (this.last.get(by) ?? -Infinity) < again || race.players.every((p) => hypot(by.state.x - p.state.x, by.state.z - p.state.z) > earshot)) return
    if (this.chance() > odds[why]) return
    const fits = insults.flatMap((l, i) => (l.when === why && clips[this.voice(by)][i] ? [i] : []))
    // Not the same one twice in a row, unless this voice has no other.
    const fresh = fits.filter((i) => i !== this.said.get(why)), from = fresh.length ? fresh : fits
    if (!from.length) return
    const line = from[Math.floor(this.chance() * from.length)]
    this.said.set(why, line)
    this.last.set(by, now)
    this.next = now + breath
    this.due = { shout: { by, at, line }, at: now + wait }
  }
}
