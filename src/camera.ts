// Each half of the screen keeps its own camera, including the motion between frames.
import * as T from 'three'
import type { View as Film } from './attract'
import { abs, atan2, clamp, cos, damp, lerp, lerpAngle, PI, sin } from './math'
import { facing, type Racer } from './race'
import { speedOf } from './remork'
import { course, length, point } from './track'
import type { Pose, vehicle } from './vehicle'

export type CameraView = ReturnType<typeof cameraView>
export const cameraView = (n: 0 | 1) => ({
  n, camera: new T.PerspectiveCamera(62, 1, 0.1, 700),
  ride: false, // passenger view
  swing: 0, shake: 0,
  crowd: 0, // 0 to 1 as the camera rises over someone close behind
  since: 0, // seconds since this player finished
  whirl: 0, // swinging round to the next driver
  showroomDistance: 4.4, // metres from the driver being chosen
})

export interface Shot {
  poses: Pose[]
  others: Pose[]
  carts: ReturnType<typeof vehicle>[]
  film: Film | undefined
  lobby: boolean
  showroom: { small: boolean; leaving: boolean } | null
}

const eye = new T.Vector3(), gaze = new T.Vector3(), ahead = new T.Vector3()
export function moveCamera(view: CameraView, me: Racer, { poses, others, carts, film, lobby, showroom }: Shot, elapsed: number, now: number) {
  const { n, camera, since } = view, { state: r } = me, pose = poses[n]
  const split = poses.length > 1, width = split ? innerWidth / 2 : innerWidth
  // Chase view: aim between where the bike points and where it is going, and
  // look into the corner. Speed pulls the camera back and widens the lens.
  const v = speedOf(r)
  const direction = pose.ahead > 3 ? atan2(r.vx, r.vz) : pose.heading
  const swing = view.swing = lerpAngle(view.swing, lerpAngle(pose.heading, direction, 0.55), damp(5.2, elapsed))
  view.shake = Math.max(0, view.shake - elapsed * 2.6)
  const jolt = () => (Math.random() - 0.5) * 0.35 * view.shake
  const over = me.finish !== null, inside = view.ride && !r.flight?.trick && !over && !lobby && !showroom
  // Only the passenger whose place this is gets out of the way.
  carts.forEach((c, i) => (c.seat.visible = !(inside && i === n)))
  if (film) {
    eye.set(...film.eye)
    gaze.set(...film.gaze)
  } else if (showroom) {
    // Round the front of the player's remork, from the middle of the road, with
    // room for the words on the left and the portraits below.
    view.whirl -= view.whirl * damp(6.5, elapsed)
    // A stroller is smaller, so the camera comes closer and lower.
    const { small, leaving } = showroom
    const turn = pose.heading + 0.5 + 0.13 * sin(now * 0.5) + view.whirl * 1.1, far = (leaving ? 3.5 : 4.4) * (small ? 0.8 : 1)
    view.showroomDistance += (far - view.showroomDistance) * damp(5, elapsed)
    eye.set(pose.x + sin(turn) * view.showroomDistance, small ? 1.3 : 1.5, pose.z + cos(turn) * view.showroomDistance)
    gaze.set(pose.x - sin(pose.heading) * 0.35, small ? 0.84 : 1.12, pose.z - cos(pose.heading) * 0.35)
  } else if (lobby) {
    // The grid from behind, with the player's remork on the right.
    const t = now * 0.09, from = point(length - 39 + 0.8 * sin(t), 0.8 + 0.7 * sin(t * 0.7)), way = facing(length - 23.5) + 0.02 + 0.03 * sin(t)
    if (course.lobby) {
      const [[x, y, z], look] = course.lobby
      eye.set(x + 0.7 * sin(t), y + 0.3 * sin(t * 1.3), z)
      gaze.set(...look)
    } else {
      eye.set(from.x, 1.9 + 0.3 * sin(t * 1.3), from.z)
      gaze.set(from.x + sin(way) * 10, 1.75, from.z + cos(way) * 10)
    }
  } else if (over) {
    const turn = swing + PI + since * 0.32, far = 8.3
    eye.set(pose.x + sin(turn) * far, lerp(3.15, 3.7, clamp(since / 3, 0, 1)), pose.z + cos(turn) * far)
    gaze.set(pose.x - sin(pose.heading) * 1.4, 1.1, pose.z - cos(pose.heading) * 1.4)
  } else if (inside) {
    carts[n].root.updateMatrixWorld(true)
    carts[n].seat.localToWorld(eye.set(0.02, 0.7, 0.1))
    carts[n].seat.localToWorld(gaze.set(r.single ? 0 : 0.75, 0.1, 9))
    gaze.lerp(ahead.set(pose.x + sin(swing) * 14, 1, pose.z + cos(swing) * 14), 0.45)
  } else {
    const lift = pose.height ?? 0
    const back = (r.single ? 6.4 : 8.3) + v * 0.03 + lift * 0.38,
      into = swing + clamp(r.yaw * 0.1, -0.16, 0.16)
    // No carriage keeps others out of the picture behind a stroller, so look over them.
    const close = r.single && [...poses, ...others].some((o) => {
      const dx = pose.x - o.x, dz = pose.z - o.z, behind = dx * sin(swing) + dz * cos(swing)
      return o !== pose && behind > 0.5 && behind < back + 1 && abs(dx * cos(swing) - dz * sin(swing)) < 2.2
    })
    view.crowd += (+close - view.crowd) * damp(3, elapsed)
    eye.set(pose.x - sin(swing) * back, (r.single ? 2.75 + 1.5 * view.crowd : 3.15) + v * 0.012 + lift * 0.61, pose.z - cos(swing) * back)
    gaze.set(pose.x + sin(into) * 6, 1.25 + lift * 0.7, pose.z + cos(into) * 6)
  }
  camera.position.set(eye.x + jolt(), eye.y + jolt(), eye.z + jolt())
  camera.lookAt(gaze)
  if (import.meta.env.DEV && window.remork?.free) {
    // Tools can hold the camera anywhere: [x, y, z, look x, y, z].
    const [x, y, z, a, b, c] = window.remork.free
    camera.position.set(x, y, z)
    camera.lookAt(a, b, c)
  }
  // Half a screen is narrow, so it gets a taller view.
  const fov = (inside ? 74 : 58) + (split ? 8 : 0) + clamp(v / 23, 0, 1.4) * 12 + (r.boosting ? 5 : 0)
  camera.aspect = width / innerHeight
  if (showroom) {
    const w = innerWidth, h = innerHeight
    camera.fov = 40
    camera.setViewOffset(w, h, -0.13 * w, 0.1 * h, w, h)
  } else if (film) {
    // The road and the remorks keep to the lower part, under the title.
    camera.fov = film.fov
    camera.setViewOffset(innerWidth, innerHeight, 0, -0.13 * innerHeight, innerWidth, innerHeight)
  } else {
    if (camera.view?.enabled) {
      camera.clearViewOffset()
      camera.fov = fov
    }
    camera.fov += (fov - camera.fov) * damp(5, elapsed)
  }
  camera.updateProjectionMatrix()
  return { width, split, over, speed: v }
}
