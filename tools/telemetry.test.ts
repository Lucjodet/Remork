import { it } from 'vitest'
import { autopilot } from '../src/autopilot'
import { abs, atan2, PI, wrap } from '../src/math'
import { hinge, idle, spawn, speedOf, step, type Input, type Remork } from '../src/remork'
import { Laps } from '../src/laps'
import { at, length, point, samples, spacing } from '../src/track'
import { defaults } from '../src/tuning'
const dt = 1 / 120, D = 180 / PI
const place = (s: number) => { const p = point(s), q = at(s / spacing); return spawn(p.x, p.z, atan2(q.tx, q.tz)) }
function trace(name: string, r: Remork, secs: number, f: (t: number, r: Remork) => Partial<Input>) {
  console.log('\n' + name + '\n   t   v    slip hinge yaw/s  off slide jack hit')
  for (let i = 0; i <= secs / dt; i++) {
    step(r, { ...idle, throttle: 1, ...f(i * dt, r) }, defaults, dt)
    if (i % 18 === 0) console.log([(i * dt).toFixed(2), speedOf(r).toFixed(1), (wrap(r.heading - atan2(r.vx, r.vz)) * D).toFixed(0), (hinge(r) * D).toFixed(0), (r.yaw * D).toFixed(0), r.spot.off.toFixed(1), r.slide.toFixed(1), r.jack ? 'J' : '-', r.impact.toFixed(1)].map((x) => x.padStart(5)).join(' '))
  }
}
const run = () => { const r = place(205); for (let i = 0; i < 260; i++) step(r, { ...idle, throttle: 1 }, defaults, dt); return r }
it('prints', () => {
  const tight = samples.map((p, i) => [i * spacing, 1 / Math.max(abs(p.bend), 1e-6), p.name] as const)
  let out = ''
  for (let s = 0; s < length; s += 20) { const w = tight.slice(s / spacing, s / spacing + 40); const m = w.reduce((a, b) => (b[1] < a[1] ? b : a)); out += `${s}:${m[1] > 200 ? '-' : m[1].toFixed(0)} ` }
  console.log('length', length, 'min radius per 20 m:', out)
  trace('grip turn full left', run(), 1.2, () => ({ steer: 1 }))
  trace('short drift 0.6s, release', run(), 1.5, (t) => (t < 0.6 ? { steer: 1, drift: true } : { steer: 0 }))
  trace('drift left 1.2s, release (hits wall)', run(), 2.4, (t) => (t < 1.2 ? { steer: 1, drift: true } : { steer: 0 }))
  trace('drift left then flick right', run(), 2.2, (t) => (t < 0.6 ? { steer: 1, drift: true } : { steer: -1, drift: t > 0.75 }))
  trace('drift + brake', run(), 1.8, (t) => ({ steer: 1, drift: true, brake: t > 0.35 ? 1 : 0 }))
})

// A drifting driver, to check that sliding is worth it and does not fold the carriage.
it('compares driving styles', () => {
  for (const style of ['grip', 'grip + boost', 'drift', 'drift + boost']) {
    const r = place(length - 14), laps = new Laps(r.spot.s)
    let jacks = 0, hits = 0, sliding = 0
    for (let i = 0; i < 400 / dt && laps.times.length < 4; i++) {
      const was = r.jack, input = autopilot(r, defaults, style.startsWith('drift') ? 1.05 : 0.95)
      const v = speedOf(r), aim = point(r.spot.s + 4 + v * 0.5)
      let bend = 0
      for (let d = 2; d < 14; d += 2) bend += at((r.spot.s + d) / spacing).bend / 6
      if (style.startsWith('drift')) {
        const off = wrap(atan2(aim.x - r.x, aim.z - r.z) - atan2(r.vx, r.vz))
        if (r.drift) { input.drift = abs(bend) > 0.028 && bend * r.drift > 0; input.steer = Math.max(-1, Math.min(1, off * 5 - r.drift * 0.35)); input.brake = 0; input.throttle = 1 }
        else if (abs(bend) > 0.05 && v > 11) { input.drift = true; input.steer = Math.sign(bend) }
      }
      if (style.includes('boost')) input.boost = abs(bend) < 0.012 && r.meter > 0.15 && !r.drift
      step(r, input, defaults, dt)
      laps.update(r.spot.s, dt)
      if (r.jack && !was) jacks++
      if (r.impact > 2.5) hits++
      if (r.drift) sliding += dt
    }
    console.log(style.padEnd(14), laps.times.map((t) => t.toFixed(1)).join(' '), 'jackknifes', jacks, 'hits', hits, 'sliding', sliding.toFixed(0) + 's', 'meter', r.meter.toFixed(2))
  }
})
