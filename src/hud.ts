// The words and gauges over the picture. A split screen has one of these for
// each player, so everything is looked up inside its own part of the page.
import { driftKey, type Seat } from './controls'
import { basket, kinds } from './fruit'
import { canTrick, onRamp } from './jump'
import type { Laps } from './laps'
import { abs, clamp, cos, PI, sin } from './math'
import { juice } from './orchard'
import { grid, lapsToRun, ordinal, type Race, type Racer } from './race'
import { pad } from './touch'
import { course, samples } from './track'

export const clock = (t: number | null) =>
  t === null ? '–' : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`
export const tint = (color: number) => '#' + color.toString(16).padStart(6, '0')
export const swatch = (color: number) => {
  const i = document.createElement('i')
  i.style.background = tint(color)
  return i
}
export const cell = (tag: string, ...inside: (string | Node)[]) => {
  const e = document.createElement(tag)
  e.append(...inside)
  return e
}

export type Hud = ReturnType<typeof hud>
export function hud(root: HTMLElement) {
  const $ = <E extends HTMLElement = HTMLElement>(name: string) => root.querySelector<E>('.' + name)!
  // The thumb buttons belong to a player alone at the screen.
  const thumb = (id: string) => document.getElementById(id)!
  const tags = Array.from({ length: grid - 1 }, () => {
    const t = document.createElement('span')
    t.hidden = true
    $('tags').append(t)
    return t
  })
  let seat: Seat = null, quiet = 0, stocked = '', boarded = -1
  const say = (text: string, seconds = 1.6) => {
    const n = $('notice')
    if (text) n.textContent = text
    n.classList.toggle('on', !!text)
    clearTimeout(quiet)
    if (text) quiet = window.setTimeout(() => n.classList.remove('on'), seconds * 1000)
  }
  const laps = (race: Race, { laps }: Racer) => {
    $('lap').textContent = race.solo ? (laps.lap ? String(laps.lap) : '–') : `${clamp(laps.lap, 1, lapsToRun)} / ${lapsToRun}`
    $('last').textContent = clock(laps.times.at(-1) ?? null)
    $('best').textContent = clock(laps.best)
  }
  return {
    root, tags, say, laps,
    shout: $('shout'),
    map: $<HTMLCanvasElement>('map').getContext('2d')!,
    /** Everything back to the start of a race. */
    reset(race: Race, me: Racer, at: Seat) {
      seat = at
      stocked = ''
      boarded = -1
      $('rank').textContent = 'Remork'
      $('board').replaceChildren()
      $('juice').replaceChildren()
      $('delta').textContent = ''
      $('meter-label').textContent = `Tips · ${['Left Shift', '[ / ]'][seat ?? -1] ?? 'Shift'} to boost`
      const others = race.racers.filter((r) => r !== me)
      tags.forEach((t, i) => {
        t.hidden = true
        if (!others[i]) return
        t.textContent = others[i].name
        t.style.borderColor = tint(others[i].color)
      })
      laps(race, me)
      say('')
    },
    /** The basket: what is left, and who the next one is for. */
    larder(left: number, name: string) {
      if (stocked === left + name) return
      stocked = left + name
      $('fruit').replaceChildren(...Array.from({ length: basket }, (_, i) => {
        const e = document.createElement('i')
        e.classList.toggle('gone', i < basket - left)
        return e
      }))
      $('basket').classList.toggle('empty', !left)
      const key = seat === 1 ? '[ . ]' : 'F'
      $('fruit-label').textContent = !left ? 'Empty · pass a stall' : name ? `${key} to throw at ${name}` : `Fruit · ${key} to throw`
      if (seat !== null) return
      // The phone's own button shows the same.
      thumb('pad-fruit').dataset.left = String(left)
      thumb('pad-fruit').classList.toggle('aim', left > 0 && !!name)
    },
    /** Show the controls on approach and keep the remaining airtime in view. */
    jumpCue({ state: r, finish }: Racer) {
      const f = r.flight, cue = $('jump'), distance = course.jump - r.spot.s
      const p = samples[r.spot.i]
      const near = distance > 0 && distance < 48 && r.vx * p.tx + r.vz * p.tz > 3
      const ready = f ? canTrick(f) : onRamp(r.spot), label = ready ? 'Trick' : 'Drift'
      if (seat === null && thumb('pad-drift').textContent !== label) thumb('pad-drift').textContent = label
      cue.hidden = finish !== null || (!f && !near)
      if (cue.hidden) return
      $('jump-label').textContent = f ? f.trick ?? 'Airborne' : r.queued ?? `Jump · ${Math.ceil(distance)} m`
      const moves = $('jump-moves')
      if (f && !ready) moves.textContent = `${f.time.toFixed(1)} s in the air`
      else if (r.queued) moves.textContent = 'Ready for takeoff'
      else moves.textContent = `${pad.on ? label : driftKey(seat)} ${ready ? 'now' : 'on ramp'} · ← Whip / Backflip / Roll →`
      $('jump-bar').style.transform = `scaleX(${f ? 1 - f.time / f.duration : 1})`
    },
    delta(laps: Laps) {
      const d = $('delta')
      d.textContent = laps.delta === null ? '' : (laps.delta < 0 ? '−' : '+') + abs(laps.delta).toFixed(2)
      d.className = 'delta ' + (laps.delta !== null && laps.delta < 0 ? 'good' : 'bad')
    },
    /** Positions down the left side, with gaps in metres to the player. */
    board(race: Race, me: Racer, now: number) {
      if (race.solo || (now - boarded < 0.2 && now > boarded)) return
      boarded = now
      const order = race.order(), place = order.indexOf(me) + 1
      $('rank').replaceChildren(String(place), cell('sup', ordinal(place).slice(1)), cell('small', `of ${order.length}`))
      // Half a screen has no room for the list.
      if (seat !== null) return
      $('board').replaceChildren(...order.map((r) => {
        const gap = Math.round(r.distance - me.distance)
        const li = cell('li', swatch(r.color), r.name, cell('span', r === me ? '' : r.finish !== null ? 'Done' : `${gap < 0 ? '−' : '+'}${abs(gap)} m`))
        li.classList.toggle('me', r === me)
        return li
      }))
    },
    /** Time, speed, place on the track and boost. */
    dash(time: number | null, speed: number, { state: r }: Racer) {
      $('time').textContent = clock(time)
      $('speed').textContent = String(Math.round(speed * 3.6))
      $('place').textContent = samples[r.spot.i].name
      const bar = $('meter')
      ;(bar.firstElementChild as HTMLElement).style.transform = `scaleX(${r.meter})`
      bar.classList.toggle('on', r.boosting)
      if (pad.on) thumb('pad-boost').style.setProperty('--fill', r.meter.toFixed(2))
    },
    /** Juice on the screen: a few blobs near the edges, so the road stays clear. */
    splash(kind: number) {
      const color = tint(juice[kinds[kind]][kind === 1 ? 0 : 1]), any = Math.random
      $('juice').replaceChildren(...[[4, 10], [74, 4], [82, 50], [-4, 56], [36, -12]].map(([x, y], i) => {
        // Round drops run together: blurred, then cut off sharply again.
        const drop = (cx: number, cy: number, r: number) => `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}"/>`
        let drops = drop(50, 46, 17)
        for (let k = 0; k < 15; k++) {
          const a = any() * 2 * PI, far = 14 + 26 * any() ** 1.5
          drops += drop(50 + far * cos(a), 46 + far * sin(a), 8.5 - far * 0.16 + 2 * any())
        }
        for (let k = 0; k < 3; k++) {
          const at = 38 + 12 * k + 4 * any(), long = 14 + 20 * any()
          drops += `<rect x="${at - 1.6}" y="46" width="3.2" height="${long}" rx="1.6"/>` + drop(at, 46 + long, 2.9)
        }
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), run = `run${seat ?? 0}${i}`
        svg.setAttribute('viewBox', '0 0 100 100')
        svg.style.cssText = `left:${x}%;top:${y}%;width:${(190 + 130 * any()) * clamp(innerHeight / 700, 0.5, 1) * (seat === null ? 1 : 0.7)}px;animation-delay:${i * 0.03}s`
        svg.innerHTML = `<filter id="${run}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.1" result="b"/><feColorMatrix in="b" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 19 -8" result="s"/><feGaussianBlur in="s" stdDeviation="1.5" result="h"/><feSpecularLighting in="h" surfaceScale="3" specularConstant=".75" specularExponent="26" lighting-color="#fff" result="l"><feDistantLight azimuth="235" elevation="48"/></feSpecularLighting><feComposite in="l" in2="s" operator="in" result="l"/><feMerge><feMergeNode in="s"/><feMergeNode in="l"/></feMerge></filter><g fill="${color}" filter="url(#${run})">${drops}</g>`
        svg.addEventListener('animationend', () => svg.remove())
        return svg
      }))
    },
  }
}
