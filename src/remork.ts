// The remork: a motorbike and a single-axle carriage joined by a hitch.
// The bike uses an arcade model. The carriage is a true pendulum: it only
// feels the hitch acceleration and its own tyres, so swing is not scripted.
import { abs, atan2, clamp, cos, damp, hypot, lerp, max, min, sign, sin, sqrt, wrap } from './math'
import { glide, jump, level, onRamp, type Attitude, type Flight, type Trick } from './jump'
import { locate, obstacles, samples, surfaceAt, surfaces, type Spot } from './track'
import { hitchLimit, type Tuning } from './tuning'

export interface Input {
  steer: number // -1 right, 1 left
  throttle: number
  brake: number
  drift: boolean
  boost: boolean
}
export const idle: Input = { steer: 0, throttle: 0, brake: 0, drift: false, boost: false }

export const hitchBack = 0.75 // bike centre to hitch
export const tongue = 2.3 // hitch to carriage axle
export const wheelbase = 0.9 // of the stroller, which has no carriage: front axle to back
const bikeRadius = 0.5,
  carriageRadius = 0.85
const rad = Math.PI / 180
// Fractions of a full boost meter per second. Steering into a drift earns more.
const boostDrain = 0.38, driftCharge = 0.15, cruiseCharge = 0.018
// The nose follows the drift angle like a damped spring.
const driftStiffness = 62, driftDamping = 13 // s⁻² and s⁻¹
const maxDriftRate = 1.9 // rad/s
const fullBend = hitchLimit * rad, recoveryBend = 28 * rad
const jackBrake = 13 // m/s² lost while folded

export interface Remork extends Attitude {
  single: boolean // a stroller: x and z are its front axle, and nothing is towed
  flight: Flight | null
  queued: Trick | null // tapped on the ramp
  x: number
  z: number
  heading: number // 0 faces +Z (south), positive turns left
  vx: number
  vz: number
  yaw: number
  steer: number
  tow: number // carriage heading
  towYaw: number
  hx: number // hitch velocity at the end of the previous step
  hz: number
  drift: number // 0, or the direction of the drift
  driftTime: number
  jack: boolean
  dazed: number // seconds left turning away from a hard hit
  swerve: number // seconds left sliding on fruit: positive to the left, negative to the right
  boosting: boolean
  meter: number // 0..1
  impact: number // strongest contact this step, m/s
  slide: number // carriage axle sideways speed, m/s
  lean: number // sideways acceleration, for the riders
  spot: Spot
  towSpot: Spot
}

export function spawn(x: number, z: number, heading: number, single = false): Remork {
  const long = lengthOf({ single }), ax = x - sin(heading) * long,
    az = z - cos(heading) * long
  return {
    ...level, single, flight: null, queued: null, x, z, heading, vx: 0, vz: 0, yaw: 0, steer: 0, tow: heading, towYaw: 0, hx: 0, hz: 0,
    drift: 0, driftTime: 0, jack: false, dazed: 0, swerve: 0, boosting: false, meter: 0.35, impact: 0, slide: 0, lean: 0,
    spot: locate(x, z), towSpot: locate(ax, az),
  }
}

export const speedOf = (r: Remork) => hypot(r.vx, r.vz)
export const hinge = (r: Remork) => wrap(r.tow - r.heading)
/** From the front of the vehicle to its back axle. */
export const lengthOf = (r: { single: boolean }) => (r.single ? wheelbase : hitchBack + tongue)
/** From the middle of the back axle to either wheel. */
export const halfTrack = (r: { single: boolean }) => (r.single ? 0.33 : 0.8)
export function axle(r: Remork) {
  if (r.single) return { x: r.x - sin(r.heading) * wheelbase, z: r.z - cos(r.heading) * wheelbase }
  return {
    x: r.x - sin(r.heading) * hitchBack - sin(r.tow) * tongue,
    z: r.z - cos(r.heading) * hitchBack - cos(r.tow) * tongue,
  }
}

export function step(r: Remork, input: Input, t: Tuning, dt: number) {
  r.impact = 0
  if (r.swerve) {
    // Juice in the eyes: the bars pull to one side, and only half obey.
    const side = sign(r.swerve)
    input = { steer: clamp(input.steer * 0.25 + side * 0.95, -1, 1), throttle: input.throttle * 0.6, brake: input.brake * 0.3, drift: false, boost: false }
    // It ends once they are off the road, so nobody is driven into the trees.
    const gone = r.spot.off * side > samples[r.spot.i].half + 0.4
    r.swerve = gone ? 0 : side * max(0, abs(r.swerve) - dt)
  }
  const from = r.spot, start = { vx: r.vx, vz: r.vz }
  const before = speedOf(r) * (r.vx * sin(r.heading) + r.vz * cos(r.heading) < 0 ? -1 : 1)
  if (r.flight) glide(r, input, dt)
  else {
    const trick = onRamp(from) && input.drift
    drive(r, trick ? { ...input, steer: 0, drift: false } : input, t, dt)
  }
  collide(r)
  if (r.single) {
    r.tow = r.heading
    r.towYaw = r.yaw
  }
  jump(r, from, input, dt, lengthOf(r))

  const fx = sin(r.heading), fz = cos(r.heading)
  r.hx = r.vx - hitchBack * r.yaw * fz
  r.hz = r.vz + hitchBack * r.yaw * fx
  const felt = ((r.vx - start.vx) * fz - (r.vz - start.vz) * fx) / dt
  r.lean += (clamp(felt, -25, 25) - r.lean) * damp(7, dt)
  if (r.impact > 2.5) r.meter = max(0, r.meter - 0.035 * r.impact)
  return before
}

function drive(r: Remork, input: Input, t: Tuning, dt: number) {
  const under = surfaceAt(r.spot), ground = surfaces[under], drag = ground.drag * (under === 'grass' ? t.grass : 1)
  const towGround = surfaces[surfaceAt(r.towSpot)]
  // Keys are on or off, so ease the bars. They centre faster than they turn.
  const returning = input.steer === 0 || input.steer * r.steer < 0
  r.steer += clamp(input.steer - r.steer, -(returning ? 9 : 5) * dt, (returning ? 9 : 5) * dt)

  let speed = speedOf(r)
  let fx = sin(r.heading),
    fz = cos(r.heading)
  let ahead = r.vx * fx + r.vz * fz

  // Boost and the tip meter
  r.boosting = input.boost && r.meter > 0 && !r.jack && ahead > 2
  if (r.boosting) r.meter = max(0, r.meter - boostDrain * dt)
  const top = r.boosting ? t.boostSpeed : t.topSpeed
  const push = (r.boosting ? t.engine + 9 : t.engine) * (r.boosting ? 1 : input.throttle)

  // Drift state
  if (!r.drift && input.drift && ahead > 8 && abs(r.steer) > 0.25 && !r.jack) {
    r.drift = sign(r.steer)
    r.driftTime = 0
  }
  if (r.drift && (!input.drift || speed < 6 || r.jack)) r.drift = 0

  if (r.drift) {
    r.driftTime += dt
    const into = (r.steer * r.drift + 1) / 2
    const side = lerp(t.driftWide, t.driftTight, into) * ground.grip
    const turning = r.drift * min(side / speed, maxDriftRate)
    const course = atan2(r.vx, r.vz) + turning * dt
    speed += (push * 0.82 * (1 - (speed / top) ** 2) - input.brake * t.brake * 0.6 - 2.6 * into - drag * speed) * dt
    speed = max(0, speed)
    r.vx = sin(course) * speed
    r.vz = cos(course) * speed
    // Point the nose into the corner. Braking tightens the angle, which can
    // be enough to fold the carriage.
    const angle = t.driftAngle * rad * (0.42 + 0.58 * into) + input.brake * 0.75
    const error = wrap(course + r.drift * angle - r.heading)
    r.yaw += (error * driftStiffness - (r.yaw - turning) * driftDamping) * dt
    r.meter = min(1, r.meter + driftCharge * (0.4 + into) * dt)
  } else {
    let a = 0
    if (input.throttle > 0 || r.boosting) a = push * (1 - sign(ahead) * (ahead / top) ** 2)
    if (ahead > t.topSpeed && !r.boosting) a = min(a, -5)
    if (input.brake > 0) a = ahead > 0.5 ? -t.brake * input.brake * sqrt(ground.grip) : ahead > -5 ? -6 * input.brake : 0
    if (input.throttle === 0 && input.brake === 0 && !r.boosting) a = -clamp(ahead * 2, -1.6, 1.6)
    a -= drag * ahead
    r.vx += fx * a * dt
    r.vz += fz * a * dt

    // Heading follows the bars until the front tyre runs out of grip.
    const grip = t.cornerGrip * ground.grip
    const rate = min(abs(ahead) / t.turnRadius, grip / max(abs(ahead), 1))
    r.yaw += (r.steer * rate * sign(ahead) - r.yaw) * damp(11, dt)
    // The carriage straightens the bike under power and shoves it round
    // under braking.
    r.yaw += t.trailerPull * a * sin(hinge(r)) * dt * (ahead > 3 ? 2.4 : 0)

    // Tyres turn the direction of travel towards the heading.
    const left = r.vx * fz - r.vz * fx
    if (ahead > 3 && r.dazed <= 0) {
      const limit = grip * 1.6
      const side = clamp(-left * 8, -limit, limit)
      const now = speedOf(r)
      const course = atan2(r.vx, r.vz) + (side / now) * dt
      const kept = max(0, now - abs(left) * 0.45 * dt)
      r.vx = sin(course) * kept
      r.vz = cos(course) * kept
    } else if (r.dazed <= 0) {
      const k = damp(12, dt)
      r.vx -= fz * left * k
      r.vz += fx * left * k
    }
    if (ahead > 12) r.meter = min(1, r.meter + cruiseCharge * dt)
  }

  if (r.dazed > 0) {
    r.dazed -= dt
    r.yaw *= 1 - damp(14, dt)
    r.heading += wrap(atan2(r.vx, r.vz) - r.heading) * damp(9, dt)
  }
  r.heading = wrap(r.heading + r.yaw * dt)
  r.x += r.vx * dt
  r.z += r.vz * dt
  fx = sin(r.heading)
  fz = cos(r.heading)
  ahead = r.vx * fx + r.vz * fz

  if (r.single) return

  // Carriage
  const hx = r.vx - hitchBack * r.yaw * fz,
    hz = r.vz + hitchBack * r.yaw * fx
  const lx = cos(r.tow),
    lz = -sin(r.tow)
  const shove = ((hx - r.hx) * lx + (hz - r.hz) * lz) / dt
  r.slide = hx * lx + hz * lz - tongue * r.towYaw
  const hold = t.trailerGrip * towGround.grip * (r.drift ? 0.96 : 1)
  // A little extra bite at big angles keeps long drifts from hanging sideways.
  const bite = hold * (1 + 0.025 * abs(r.slide))
  const tyre = clamp(-r.slide * 14, -bite, bite)
  r.towYaw += ((shove - tyre) / tongue) * dt
  let bend = hinge(r)
  const assist = ahead < -0.3 ? 30 : r.drift ? t.straighten * 0.25 : t.straighten
  r.towYaw -= (bend * assist + (r.towYaw - r.yaw) * (ahead < -0.3 ? 9 : 1.1)) * dt
  r.tow = wrap(r.tow + r.towYaw * dt)
  bend = hinge(r)
  if (abs(bend) > fullBend) {
    r.tow = wrap(r.heading + sign(bend) * fullBend)
    r.towYaw = r.yaw
  }

  // Jackknife: the carriage folds, everything scrubs to a crawl, and you go on.
  if (!r.jack && abs(bend) >= t.jackknife * rad && speedOf(r) > 6) {
    r.jack = true
    r.meter = max(0, r.meter - 0.3)
  }
  if (r.jack) {
    const v = speedOf(r)
    const k = max(0, v - jackBrake * dt) / max(v, 0.01)
    r.vx *= k
    r.vz *= k
    r.towYaw -= bend * 26 * dt
    if (abs(bend) < recoveryBend || v < 3) r.jack = false
  }
}

function collide(r: Remork) {
  r.spot = locate(r.x, r.z, r.spot.i)
  let p = samples[r.spot.i]
  const over = abs(r.spot.off) - (p.half + p.verge - bikeRadius)
  if (over > 0) {
    const k = -sign(r.spot.off)
    hitBike(r, p.tz * k, -p.tx * k, over)
  }
  for (const c of obstacles) {
    const dx = r.x - c.x,
      dz = r.z - c.z,
      d = hypot(dx, dz)
    if (d < c.r + bikeRadius) hitBike(r, dx / d, dz / d, c.r + bikeRadius - d)
  }
  let a = axle(r)
  r.towSpot = locate(a.x, a.z, r.towSpot.i)
  p = samples[r.towSpot.i]
  const backRadius = r.single ? bikeRadius : carriageRadius
  const wide = abs(r.towSpot.off) - (p.half + p.verge - backRadius)
  const hitBack = r.single ? hitBike : hitCarriage
  if (wide > 0) {
    const k = -sign(r.towSpot.off)
    hitBack(r, p.tz * k, -p.tx * k, wide)
  }
  for (const c of obstacles) {
    a = axle(r)
    const dx = a.x - c.x,
      dz = a.z - c.z,
      d = hypot(dx, dz)
    if (d < c.r + backRadius) hitBack(r, dx / d, dz / d, c.r + backRadius - d)
  }
}

/** Friction along a surface, in proportion to how hard it was hit. */
function scrape(r: Remork, nx: number, nz: number, loss: number) {
  const along = r.vx * nz - r.vz * nx
  const cut = sign(along) * min(abs(along) * 0.5, loss)
  r.vx -= nz * cut
  r.vz += nx * cut
}

// Glance off: lose the speed into the surface, keep most of the speed along it
// and turn the nose away, so a mistake never stops the run.
function hitBike(r: Remork, nx: number, nz: number, depth: number) {
  r.x += nx * depth
  r.z += nz * depth
  const vn = r.vx * nx + r.vz * nz
  if (vn < 0) {
    const speed = speedOf(r)
    r.vx -= nx * vn * 1.3
    r.vz -= nz * vn * 1.3
    scrape(r, nx, nz, -vn * 0.3)
    if (vn < -4) {
      // Square hits slide off along the surface at no less than 45% speed.
      const along = r.vx * nz - r.vz * nx
      const extra = sign(along || 1) * max(0, speed * 0.45 - abs(along))
      r.vx += nz * extra
      r.vz -= nx * extra
      r.dazed = 0.35
    }
    r.impact = max(r.impact, -vn)
  }
  const facing = sin(r.heading) * nx + cos(r.heading) * nz
  if (facing < 0.05) {
    const turn = sign(nx * cos(r.heading) - nz * sin(r.heading)) || 1
    r.heading = wrap(r.heading + turn * min(0.05, 0.012 - facing * 0.03))
    r.yaw = turn * max(0, r.yaw * turn)
  }
  if (r.impact > 3) r.drift = 0
}

function hitCarriage(r: Remork, nx: number, nz: number, depth: number) {
  const lx = cos(r.tow),
    lz = -sin(r.tow)
  const across = nx * lx + nz * lz
  r.tow = wrap(r.tow - clamp((across * depth) / tongue, -0.2, 0.2))
  const share = 1 - abs(across) * 0.85
  r.x += nx * depth * share
  r.z += nz * depth * share
  const fx = sin(r.heading),
    fz = cos(r.heading)
  const vx = r.vx - hitchBack * r.yaw * fz - tongue * r.towYaw * lx,
    vz = r.vz + hitchBack * r.yaw * fx - tongue * r.towYaw * lz
  const vn = vx * nx + vz * nz
  if (vn < 0) {
    r.towYaw += (vn * 1.2 * across) / tongue
    r.vx -= nx * vn * share * 0.6
    r.vz -= nz * vn * share * 0.6
    scrape(r, nx, nz, -vn * share * 0.15)
    r.impact = max(r.impact, -vn * 0.7)
  }
}

// Two remorks touching. Both are treated as hitting a wall that moves with
// their shared velocity, so neither gains anything from the other.
const parts = (r: Remork) => {
  const a = axle(r), s = sin(r.tow), c = cos(r.tow)
  if (r.single) return [[r.x, r.z, bikeRadius], [a.x, a.z, bikeRadius]]
  return [
    [r.x, r.z, bikeRadius], [r.x - sin(r.heading) * hitchBack, r.z - cos(r.heading) * hitchBack, 0.45], [a.x + s * 1.5, a.z + c * 1.5, 0.5],
    [a.x + s * 0.5, a.z + c * 0.5, carriageRadius], [a.x - s * 0.5, a.z - c * 0.5, carriageRadius],
  ]
}
/** Returns how hard they hit, or -1 when they do not touch. */
export function bump(a: Remork, b: Remork, solid = true): number {
  if (abs(a.height - b.height) > 2.1 || abs(a.x - b.x) + abs(a.z - b.z) > 11) return -1
  let hard = -1
  let pa = parts(a), pb = parts(b)
  for (let i = 0; i < pa.length; i++)
    for (let j = 0; j < pb.length; j++) {
      const p = pa[i], q = pb[j]
      const dx = p[0] - q[0], dz = p[1] - q[1], d = max(hypot(dx, dz), 0.01), deep = p[2] + q[2] - d
      if (deep <= 0) continue
      if (!solid) return 0
      const mx = (a.vx + b.vx) / 2, mz = (a.vz + b.vz) / 2
      for (const [r, k, side] of [[a, i, 1], [b, j, -1]] as const) {
        const nx = (dx / d) * side, nz = (dz / d) * side, was = r.impact
        r.vx -= mx
        r.vz -= mz
        r.impact = 0
        if (k > 2) hitCarriage(r, nx, nz, deep / 2)
        else {
          r.x += (nx * deep) / 2
          r.z += (nz * deep) / 2
          const vn = r.vx * nx + r.vz * nz
          if (vn < 0) {
            r.vx -= nx * vn * 1.2
            r.vz -= nz * vn * 1.2
            r.impact = -vn
          }
        }
        hard = max(hard, r.impact * 2)
        r.impact = max(was, r.impact * 2)
        r.vx += mx
        r.vz += mz
      }
      // Resolving a contact moves both bikes and can turn either carriage.
      pa = parts(a)
      pb = parts(b)
    }
  if (hard >= 0)
    for (const r of [a, b]) {
      // The carriage must not feel the knock a second time through the hitch.
      r.hx = r.vx - hitchBack * r.yaw * cos(r.heading)
      r.hz = r.vz + hitchBack * r.yaw * sin(r.heading)
      if (hard > 2.5) r.meter = max(0, r.meter - 0.02 * hard)
    }
  return hard
}
