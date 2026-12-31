// The carriage cannot turn any further, even with a steady driver.
export const hitchLimit = 82 // degrees
// The in-game panel (T) edits these handling values.
export const defaults = {
  engine: 9.5, // m/s2 from standstill
  topSpeed: 23, // m/s, about 83 km/h
  boostSpeed: 30,
  brake: 17,
  turnRadius: 6, // tightest circle at walking pace, m
  cornerGrip: 13.5, // m/s2 sideways before it runs wide
  driftWide: 4, // sideways m/s2 while steering out of a drift
  driftTight: 17, // sideways m/s2 while steering into it
  driftAngle: 34, // degrees at full lock
  trailerGrip: 19, // m/s2 before the carriage swings out
  trailerPull: 0.22, // how strongly the carriage pushes the bike around
  straighten: 5, // assistance that brings the carriage back in line
  jackknife: 60, // degrees at the hitch
  grass: 1, // how much the grass slows you
}
export type Tuning = typeof defaults
export const ranges: Record<keyof Tuning, [min: number, max: number, step: number, label: string]> = {
  engine: [4, 18, 0.5, 'Engine'],
  topSpeed: [14, 36, 1, 'Top speed'],
  boostSpeed: [18, 45, 1, 'Boost speed'],
  brake: [6, 30, 1, 'Brakes'],
  turnRadius: [3, 12, 0.5, 'Turning circle'],
  cornerGrip: [6, 24, 0.5, 'Corner grip'],
  driftWide: [0, 10, 0.5, 'Drift, steering out'],
  driftTight: [8, 28, 0.5, 'Drift, steering in'],
  driftAngle: [15, 55, 1, 'Drift angle'],
  trailerGrip: [8, 34, 0.5, 'Carriage grip'],
  trailerPull: [0, 0.8, 0.02, 'Carriage push'],
  straighten: [0, 16, 0.5, 'Carriage assist'],
  jackknife: [45, hitchLimit, 1, 'Jackknife angle'],
  grass: [0, 2, 0.1, 'Grass drag'],
}
