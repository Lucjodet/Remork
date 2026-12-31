import type { WebGLRenderer } from 'three'
import { detail, light } from './device'
import { clamp, min } from './math'

export const dt = 1 / 120

interface Game {
  /** Process commands first. Return true to hold the world still behind a menu. */
  input(): boolean
  step(): void
  frame(alpha: number, elapsed: number, now: number): void
  keepUp(elapsed: number): void
  doze(elapsed: number): void
  fail(error: unknown): void
}

/** Fixed steps for the race, then one interpolated frame. Browser timestamps are in ms. */
export function gameLoop(game: Game, start = performance.now()) {
  let last = start, debt = 0, stopped = false
  return (now: number) => {
    if (stopped) return
    try {
      const elapsed = clamp((now - last) / 1000, 0, 0.1)
      last = now
      const held = game.input()
      debt = held ? 0 : debt + elapsed
      while (debt >= dt) {
        game.step()
        debt -= dt
      }
      game.frame(held ? 1 : debt / dt, elapsed, now / 1000)
      if (!held) game.keepUp(elapsed)
      game.doze(elapsed)
    } catch (error) {
      stopped = true
      game.fail(error)
    }
  }
}

export function resolution(renderer: WebGLRenderer) {
  let crisp = 1 // lowered on phones that cannot keep up
  function resize() {
    renderer.setPixelRatio(min(devicePixelRatio, Math.sqrt((detail.pixels * crisp) / (innerWidth * innerHeight))))
    renderer.setSize(innerWidth, innerHeight, false)
  }
  addEventListener('resize', resize)
  resize()
  /** Phones only: draw fewer pixels while frames come too slowly. */
  const pace = { frames: 0, time: 0, was: 0, done: !light }
  return function keepUp(elapsed: number) {
    if (pace.done || document.hidden) return
    pace.time += elapsed
    if (++pace.frames < 90) return
    const each = pace.time / pace.frames
    pace.frames = pace.time = 0
    if (pace.was && each > pace.was * 0.93) {
      // Fewer pixels did not help (a battery saver, say), so take the last cut back.
      crisp /= 0.75
      pace.done = true
    } else if (each > 1 / 48 && crisp > 0.45) {
      crisp *= 0.75
      pace.was = each
    } else {
      pace.was = 0
      return
    }
    resize()
  }
}
