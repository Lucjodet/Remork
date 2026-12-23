import { expect, test } from 'vitest'
import { stage } from '../src/band'
import cues from '../src/music.json'
import { Race } from '../src/race'
import { locate, obstacles, samples } from '../src/track'
import { defaults } from '../src/tuning'

test('the drums come in on "Go!"', () => {
  expect(cues.boxing.cue).toBeCloseTo(new Race({ ...defaults }, false, 'fair').countdown, 2)
})
test('the loops are long enough to stay fresh', () => {
  expect(cues.boxing.to - cues.boxing.from).toBeGreaterThan(30)
  expect(cues.band.to - cues.band.from).toBeGreaterThan(90)
})
test('the band sits behind the rail, clear of every obstacle', () => {
  const spot = locate(stage.x, stage.z)
  // The front of the shelter is about 1.3 m ahead of its middle.
  expect(Math.abs(spot.off) - 1.3).toBeGreaterThan(samples[spot.i].half + samples[spot.i].verge + 0.5)
  for (const o of obstacles) expect(Math.hypot(o.x - stage.x, o.z - stage.z)).toBeGreaterThan(stage.radius + o.r)
})
