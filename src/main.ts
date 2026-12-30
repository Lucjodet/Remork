import * as T from 'three'
import { Attract } from './attract'
import { autopilot } from './autopilot'
import { stage } from './band'
import { Banter, insults, type Shout } from './banter'
import { driftKey, poll, pressed, read, rumble } from './controls'
import { credits } from './credits'
import { detail, light, touch } from './device'
import { cast, driverKey } from './drivers'
import { effects } from './effects'
import { fleet } from './fleet'
import { basket, kinds, opening, windup } from './fruit'
import { pack, replay, Tape, unpack, type Lap } from './ghost'
import { abs, atan2, clamp, cos, damp, hypot, lerp, lerpAngle, max, min, PI, sin, wrap } from './math'
import { between, canTrick, onRamp } from './jump'
import { menu } from './menu'
import { juice, orchard } from './orchard'
import { file } from './library'
import { loadTuning, panel, save } from './panel'
import { facing, lapsToRun, ordinal, put, Race, type News, type Racer } from './race'
import { axle, speedOf } from './remork'
import { levels, type Level } from './rivals'
import { Laps } from './laps'
import { daylight, look } from './look'
import { scenery } from './scenery'
import { labels, ratings } from './skills'
import { sound } from './sound'
import { city, courses, ruin } from './courses'
import { course, length, outline, point, samples, surfaceAt, trackKey } from './track'
import { pad, show, touchpad } from './touch'
import { defaults } from './tuning'
import { vehicle, type Pose } from './vehicle'

declare global {
  interface Window { remork?: any }
}
const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E
const query = new URLSearchParams(location.search)
const auto = query.has('auto') // watch the autopilot drive: ?auto or ?auto=race
const dt = 1 / 120
// Records belong to a track. The first track keeps the names it always had.
const own = course.id === 'bayon' ? 'remork.' : `remork.${course.id}.`
const lobbyView = course.lobby
const muteKey = 'remork.muted',
  musicKey = 'remork.music',
  levelKey = 'remork.level',
  placesKey = own + 'places' // best finish on each level

/** The bar on the loading screen, 0 to 1. The first part is the download (see index.html). */
const loaded = (part: number) => $('bar').style.setProperty('--part', String(part))
// Choosing another track loads the page again, which should not show the title twice.
const movedKey = 'remork.moved'
let moved = false
try {
  moved = sessionStorage.getItem(movedKey) === '1'
  sessionStorage.removeItem(movedKey)
} catch {
  // No storage: start at the title.
}

// Scene
const canvas = $<HTMLCanvasElement>('view')
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.12
const scene = new T.Scene()
const { sun, toSun } = daylight(scene)
const site = scenery()
scene.add(site.group)
let bayon: Awaited<ReturnType<typeof look>>
let cart: ReturnType<typeof vehicle>, spirit: ReturnType<typeof vehicle>, pack5: ReturnType<typeof fleet>, fruit: ReturnType<typeof orchard>
const fx = effects(scene)
const camera = new T.PerspectiveCamera(62, 1, 0.1, 700)
let crisp = 1 // lowered on phones that cannot keep up
function resize() {
  renderer.setPixelRatio(min(devicePixelRatio, Math.sqrt((detail.pixels * crisp) / (innerWidth * innerHeight))))
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
}
addEventListener('resize', resize)
resize()
/** Phones only: draw fewer pixels while frames come too slowly. */
const pace = { frames: 0, time: 0, was: 0, done: !light }
function keepUp(elapsed: number) {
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

// Run state
const tuning = loadTuning()
let best: number | null = null,
  ghost: Lap | null = null,
  muted = false,
  tuneful = true,
  level: Level = 'fair',
  places: Partial<Record<Level, number>> = {},
  who = 0 // the driver
try {
  muted = localStorage.getItem(muteKey) === 'true'
  tuneful = localStorage.getItem(musicKey) !== 'false'
  const l = JSON.parse(localStorage.getItem(levelKey) ?? 'null')
  if (l in levels) level = l
  who = max(0, cast.findIndex((d) => d.name === JSON.parse(localStorage.getItem(driverKey) ?? 'null')))
  for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(placesKey) ?? '{}'))) if (k in levels && Number(v) >= 1 && Number(v) <= 6) places[k as Level] = Number(v)
} catch {
  // Nothing saved, or no storage: start fresh.
}
// Drivers handle differently, so each has a best lap and a ghost of their own.
const bestKey = () => `${own}best.${cast[who].skill.id}`, ghostKey = () => `${own}ghost.${cast[who].skill.id}`
function records() {
  best = ghost = null
  try {
    best = Number(localStorage.getItem(bestKey())) || null
    ghost = unpack(JSON.parse(localStorage.getItem(ghostKey()) ?? 'null'))
  } catch {
    // No storage, or something else in it: this driver starts fresh.
  }
}
records()
const audio = sound(muted, tuneful)
const tape = new Tape()
let haunted = true // show the ghost
let rested = true // boost released since it last sounded
let race = new Race(tuning, false, level)
// A best lap only counts as a record on the standard handling.
let tuned = JSON.stringify(defaults) !== JSON.stringify(tuning)
let ride = false
let swing = race.me.state.heading
let shake = 0
let wrongWay = 0
let called = 4 // last number called before the start
let since = 0 // seconds since the player finished
let shown = false // results
let glee = 0 // seconds the passengers go on celebrating a hit
let banter = new Banter(race, cast[who].voice), yell: { shout: Shout; left: number; heard: boolean } | null = null

let leaving = 0 // the pause between choosing a driver and the grid
function begin(solo: boolean) {
  const { skill } = cast[who]
  const marks = race.solo && race.me.skill === skill ? race.me.laps.bestMarks : ghost && ghost.time === best ? ghost.marks : null
  demo = null
  race = new Race(tuning, solo, level, solo ? best : null, skill)
  race.me.color = cast[who].color
  banter = new Banter(race, cast[who].voice)
  yell = null
  clearTimeout(leaving)
  leaving = 0
  if (solo) race.me.laps.bestMarks = marks
  swing = race.me.state.heading
  called = 4
  since = shake = wrongWay = glee = 0
  fruit.clear()
  $('juice').replaceChildren()
  shown = false
  tape.clear()
  fx.clear()
  thumbs.release()
  document.body.dataset.mode = solo ? 'trial' : 'race'
  $('rank').textContent = 'Remork'
  $('board').replaceChildren()
  $('delta').textContent = ''
  tags.forEach((t) => (t.hidden = true))
  hud()
  say('')
  screens.close()
  document.body.classList.remove('ready')
  audio.pause(false)
}
function recover() {
  if (race.me.finish !== null || !race.running) return
  race.recover(race.me)
  swing = race.me.state.heading
}

// HUD
const clock = (t: number | null) =>
  t === null ? '–' : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`
let quiet = 0
function say(text: string, seconds = 1.6) {
  const n = $('notice')
  if (text) n.textContent = text
  n.classList.toggle('on', !!text)
  clearTimeout(quiet)
  if (text) quiet = window.setTimeout(() => n.classList.remove('on'), seconds * 1000)
}
function hud() {
  const { laps } = race.me
  $('lap').textContent = race.solo ? (laps.lap ? String(laps.lap) : '–') : `${clamp(laps.lap, 1, lapsToRun)} / ${lapsToRun}`
  $('last').textContent = clock(laps.times.at(-1) ?? null)
  $('best').textContent = clock(laps.best)
}
let stocked = ''
/** The basket: what is left, and who the next one is for. */
function larder(left: number, name: string) {
  if (stocked === left + name) return
  stocked = left + name
  $('fruit').replaceChildren(...Array.from({ length: basket }, (_, i) => {
    const e = document.createElement('i')
    e.classList.toggle('gone', i < basket - left)
    return e
  }))
  $('basket').classList.toggle('empty', !left)
  // The phone's own button shows the same.
  $('pad-fruit').dataset.left = String(left)
  $('pad-fruit').classList.toggle('aim', left > 0 && !!name)
  $('fruit-label').textContent = !left ? 'Empty · pass a stall' : name ? `F to throw at ${name}` : 'Fruit · F to throw'
}
/** Show the controls on approach and keep the remaining airtime in view. */
function jumpCue() {
  const { state: r, finish } = race.me, f = r.flight
  const cue = $('jump'), distance = course.jump - r.spot.s
  const p = samples[r.spot.i]
  const near = distance > 0 && distance < 48 && r.vx * p.tx + r.vz * p.tz > 3
  const ready = f ? canTrick(f) : onRamp(r.spot)
  const button = $('pad-drift'), label = ready ? 'Trick' : 'Drift'
  if (button.textContent !== label) button.textContent = label
  cue.hidden = finish !== null || (!f && !near)
  if (cue.hidden) return
  $('jump-label').textContent = f ? f.trick ?? 'Airborne' : r.queued ?? `Jump · ${Math.ceil(distance)} m`
  const moves = $('jump-moves')
  if (f && !ready) moves.textContent = `${f.time.toFixed(1)} s in the air`
  else if (r.queued) moves.textContent = 'Ready for takeoff'
  else moves.textContent = `${pad.on ? label : driftKey()} ${ready ? 'now' : 'on ramp'} · ← Whip / Backflip / Roll →`
  $('jump-bar').style.transform = `scaleX(${f ? 1 - f.time / f.duration : 1})`
}
function showDelta() {
  const { laps } = race.me
  const d = $('delta')
  d.textContent = laps.delta === null ? '' : (laps.delta < 0 ? '−' : '+') + abs(laps.delta).toFixed(2)
  d.className = 'delta ' + (laps.delta !== null && laps.delta < 0 ? 'good' : 'bad')
}
const tint = (color: number) => '#' + color.toString(16).padStart(6, '0')
const swatch = (color: number) => {
  const i = document.createElement('i')
  i.style.background = tint(color)
  return i
}
const cell = (tag: string, ...inside: (string | Node)[]) => {
  const e = document.createElement(tag)
  e.append(...inside)
  return e
}
/** Positions down the left side, with gaps in metres to the player. */
let boarded = -1
function board(now: number) {
  if (race.solo || now - boarded < 0.2) return
  boarded = now
  const order = race.order(), place = order.indexOf(race.me) + 1
  $('rank').replaceChildren(String(place), cell('sup', ordinal(place).slice(1)), cell('small', `of ${order.length}`))
  $('board').replaceChildren(...order.map((r) => {
    const gap = Math.round(r.distance - race.me.distance)
    const li = cell('li', swatch(r.color), r.name, cell('span', r === race.me ? '' : r.finish !== null ? 'Done' : `${gap < 0 ? '−' : '+'}${abs(gap)} m`))
    li.classList.toggle('me', r === race.me)
    return li
  }))
}
function results() {
  const order = race.order(), place = order.indexOf(race.me) + 1
  $('verdict').textContent = `${ordinal(place)} place`
  $('tips').textContent = `Your passengers tipped $${race.tips.toFixed(2)}.`
  $('table').replaceChildren(...order.map((r, i) => {
    const time = r.finish === null ? 'Still racing' : i ? `+${(r.finish - order[0].finish!).toFixed(2)}` : clock(r.finish)
    const row = cell('tr', cell('td', String(i + 1)), cell('td', swatch(r.color), r.name), cell('td', time), cell('td', clock(r.laps.times.length ? min(...r.laps.times.slice(0, lapsToRun)) : null)))
    row.classList.toggle('me', r === race.me)
    return row
  }))
}
/** Notes beside the menu buttons. */
function notes() {
  const p = places[level]
  $('race-note').textContent = p ? `Best finish: ${ordinal(p)}` : `${lapsToRun} laps against 5 rivals`
  $('level-note').textContent = levels[level].label
  $('trial-note').textContent = best === null ? 'Alone on the track' : `${cast[who].name}’s best ${clock(best)}`
  $('mute-note').textContent = audio.muted ? 'Off' : 'On'
  $('music-note').textContent = audio.music ? 'On' : 'Off'
}
const tags = race.rivals.map((r) => {
  const t = cell('span', r.name)
  t.style.borderColor = tint(r.color)
  t.hidden = true
  $('tags').append(t)
  return t
})

const map = $<HTMLCanvasElement>('map').getContext('2d')!
const [west, east, north, south] = [min(...samples.map((p) => p.x)), max(...samples.map((p) => p.x)), min(...samples.map((p) => p.z)), max(...samples.map((p) => p.z))]
const fit = min(276 / (east - west), 226 / (south - north))
const mapAt = (x: number, z: number) => [150 + (x - (west + east) / 2) * fit, 125 + (z - (north + south) / 2) * fit] as const
const ring = new Path2D()
samples.forEach((p, i) => (i ? ring.lineTo(...mapAt(p.x, p.z)) : ring.moveTo(...mapAt(p.x, p.z))))
ring.closePath()
function drawMap() {
  map.clearRect(0, 0, 300, 250)
  map.lineJoin = 'round'
  const area = (x0: number, z0: number, x1: number, z1: number, color: string) => {
    const [a, b] = mapAt(x0, z0), [c, d] = mapAt(x1, z1)
    map.fillStyle = color
    map.fillRect(a, b, c - a, d - b)
  }
  if (course.id === 'bayon') area(-60, -58, 68, 58, 'rgb(239 207 143 / .3)')
  else if (course.id === 'taprohm') {
    const stone = 'rgb(239 207 143 / .5)'
    for (const b of [ruin.gallery, ruin.hall, ruin.shrine]) area(b.west, b.north, b.east, b.south, stone)
    area(ruin.west - 1.5, north - 14, ruin.west + 1.5, ruin.south + 1.5, stone)
    area(ruin.west - 1.5, ruin.south - 1.5, east + 14, ruin.south + 1.5, stone)
  } else {
    // The moat round the corner of the city, and the wall inside it.
    const water = 'rgb(120 170 190 / .45)', wall = 'rgb(239 207 143 / .6)'
    area(west - 14, city.south[0], city.moat[1], city.south[1], water)
    area(city.moat[0], north - 10, city.moat[1], city.south[0], water)
    area(west - 14, -2, city.east + 2, 2, wall)
    area(city.east - 2, north - 10, city.east + 2, 2, wall)
  }
  map.strokeStyle = 'rgb(32 26 20 / .75)'
  map.lineWidth = 12
  map.stroke(ring)
  map.strokeStyle = '#fff6e2'
  map.lineWidth = 4
  map.stroke(ring)
  const dot = (x: number, z: number, r: number, c: string) => {
    map.fillStyle = c
    map.beginPath()
    map.arc(...mapAt(x, z), r, 0, 7)
    map.fill()
  }
  const ramp = point(course.jump)
  map.save()
  map.translate(...mapAt(ramp.x, ramp.z))
  map.rotate(-facing(course.jump))
  map.beginPath()
  map.moveTo(-8, -6)
  map.lineTo(0, 3)
  map.lineTo(8, -6)
  map.strokeStyle = '#642317'
  map.lineWidth = 10
  map.stroke()
  map.strokeStyle = '#ffd46f'
  map.lineWidth = 5
  map.stroke()
  map.restore()
  dot(samples[0].x, samples[0].z, 5, '#201a14')
  const { state, laps } = race.me
  const past = race.solo && haunted && ghost && laps.lap ? replay(ghost, laps.time) : null
  for (const r of race.rivals) {
    dot(r.state.x, r.state.z, 7, '#201a14')
    dot(r.state.x, r.state.z, 5.5, tint(r.color))
  }
  if (past) dot(past.x, past.z, 5.5, '#bfe6ff')
  dot(state.x, state.z, 9, '#fff6e2')
  dot(state.x, state.z, 6.5, tint(race.me.color))
}
panel($('tune'), tuning, () => (tuned = JSON.stringify(defaults) !== JSON.stringify(tuning)))

const thumbs = touchpad($('touch'), (code) => pressed.push(code))
if (touch) show(true)
/** Phones play lying down, and without the browser's bars where that is allowed. */
const upright = matchMedia('(orientation: portrait) and (max-width: 700px)')
upright.addEventListener('change', () => pad.on && upright.matches && !screens.now && !auto && pause())
function fill() {
  if (!pad.on || document.fullscreenElement) return
  const turn = () => (screen.orientation as ScreenOrientation & { lock?(o: string): Promise<void> }).lock?.('landscape')
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(turn).catch(() => {})
}
const showCredits = credits($('credits'))
const mute = () => {
  save(muteKey, audio.toggle())
  notes()
}
const music = () => {
  save(musicKey, audio.toggleMusic())
  notes()
}
let changing = false
const setTrack = (by: number) => {
  // Each track loads its own scenery, so the page starts again with the other one.
  const all = Object.keys(courses), next = all[(all.indexOf(course.id) + by + all.length) % all.length]
  if (changing) return
  changing = true
  save(trackKey, next)
  try {
    sessionStorage.setItem(movedKey, '1')
  } catch {
    // No storage: the page opens on the title instead.
  }
  $('loading-text').textContent = `To ${courses[next as keyof typeof courses].name}…`
  loaded(0)
  $('loading').classList.remove('away')
  query.set('track', next)
  location.search = query.toString()
}
const setLevel = (by: number) => {
  const all = Object.keys(levels) as Level[]
  level = all[(all.indexOf(level) + by + all.length) % all.length]
  save(levelKey, level)
  notes()
}
// The tracks as tiles, each with its own outline.
const grounds = { bayon: 0x1f7a5c, angkor: 0xc8761c, taprohm: 0x7a4aa8 }
Object.values(courses).forEach((c, i, all) => {
  const b = document.createElement('button'), now = c === course
  b.type = 'button'
  b.setAttribute('role', 'radio')
  b.setAttribute('aria-checked', String(now))
  b.dataset.turn = 'track'
  b.tabIndex = now ? 0 : -1
  b.style.setProperty('--own', tint(grounds[c.id]))
  const { d, box } = outline(c)
  b.innerHTML = `<svg viewBox="${box}" aria-hidden="true"><path d="${d}"/><path d="${d}"/></svg>`
  b.append(cell('span', c.name))
  b.addEventListener('click', () => (now ? choose(false) : setTrack(i - all.indexOf(course))))
  $('tracks').append(b)
})
$('venue').style.setProperty('--own', tint(grounds[course.id]))
$('venue-name').textContent = course.name
$('blurb').textContent = course.blurb
// Choosing a driver: a row of portraits, and the real thing behind them.
const tiles = cast.map((d, i) => {
  const b = document.createElement('button'), face = document.createElement('i')
  b.type = 'button'
  b.setAttribute('role', 'radio')
  b.dataset.turn = 'driver'
  b.style.setProperty('--own', tint(d.color))
  face.style.backgroundImage = `url(${file('drivers.webp')})`
  face.style.backgroundPositionX = `${(i / (cast.length - 1)) * 100}%`
  b.append(face, cell('span', d.name))
  // A click or tap chooses; a second one, or Enter, starts.
  b.addEventListener('click', (e) => (e.detail && i !== who ? pick(i) : go()))
  return b
})
$('cast').append(...tiles)
if (import.meta.env.DEV) {
  // Portraits made from photographs that are only on this computer, if there are any.
  const own = new Image()
  own.onload = () => tiles.forEach((b) => ((b.firstElementChild as HTMLElement).style.backgroundImage = `url(${own.src})`))
  own.src = '/photos/portraits.webp'
}
let whirl = 0 // the camera swinging round to the next driver
function pick(i: number, quietly = false) {
  if (leaving) return
  const n = cast.length, by = i - who
  i = (i + n) % n
  if (!quietly) {
    whirl = by < 0 ? -1 : 1
    audio.pick(false)
    save(driverKey, cast[i].name)
  }
  who = i
  race.me.color = cast[i].color
  cart.choose(cast[i])
  tiles.forEach((b, k) => {
    b.setAttribute('aria-checked', String(k === i))
    b.tabIndex = k === i ? 0 : -1
  })
  $('who').textContent = cast[i].name
  $('about').textContent = cast[i].about
  const { special, does, rated } = cast[i].skill
  $('special').replaceChildren(cell('strong', special), ' ' + does)
  $('rated').replaceChildren(...ratings.map((r) => {
    const li = cell('li', cell('span', labels[r]), ...Array.from({ length: 5 }, (_, k) => {
      const pip = document.createElement('i')
      pip.classList.toggle('on', k < rated[r])
      return pip
    }), cell('em', `${rated[r]} of 5`))
    li.classList.toggle('best', rated[r] === 5)
    li.classList.toggle('worst', rated[r] === min(...Object.values(rated)))
    return li
  }))
  records()
  notes()
  const card = $('card')
  card.style.setProperty('--own', tint(cast[i].color))
  for (const a of card.getAnimations({ subtree: true })) { a.cancel(); a.play() }
  if (!quietly) tiles[i].focus({ preventScroll: true })
}
let alone = false // the time trial comes next, not a race
function choose(solo: boolean) {
  fill()
  alone = solo
  $('go').textContent = solo ? 'Start time trial' : 'Start race'
  screens.over('drivers')
  tiles[who].focus({ preventScroll: true })
}
function go() {
  if (leaving || screens.now !== 'drivers') return
  fill()
  audio.pick(true)
  document.body.classList.add('ready')
  leaving = window.setTimeout(() => begin(alone), 1150)
}
const pause = () => {
  thumbs.release()
  screens.show('pause')
  notes()
  audio.pause(true)
}
const resume = () => {
  screens.close()
  audio.pause(false)
}
const quit = () => {
  begin(false)
  screens.show('start')
  notes()
}
// The title, with a race that drives itself behind it.
const still = matchMedia('(prefers-reduced-motion: reduce)')
let demo: Attract | null = null
let idle = 0 // seconds since anyone touched the start screen
function welcome() {
  begin(false)
  if (!still.matches) {
    demo = new Attract(race)
    // Join the race with everyone up to speed.
    for (let t = 0; t < 7.5; t += dt) race.tick(autopilot(race.me.state, race.me.tuning), dt)
  }
  screens.show('title')
}
function enter() {
  if (screens.now !== 'title') return
  fill()
  quit()
  audio.wake().then(() => audio.pick(true))
  document.body.classList.remove('struck')
  void document.body.offsetWidth // start the flash again
  document.body.classList.add('struck')
}
$('menu').querySelector('[data-screen=title]')!.addEventListener('click', enter)
for (const e of ['pointermove', 'pointerdown', 'keydown']) addEventListener(e, () => (idle = 0), { passive: true })
/** Left alone, the start screen goes back to the title, as arcade machines do. */
function doze(elapsed: number) {
  idle = screens.now === 'start' && $('credits').hidden && !document.hidden && !still.matches && !changing ? idle + elapsed : 0
  if (idle > 45) welcome()
}
const back = () => {
  clearTimeout(leaving)
  leaving = 0
  document.body.classList.remove('ready')
  screens.back()
}
const screens = menu($('menu'), {
  enter, race: () => choose(false), trial: () => choose(true), go, 'driver:next': () => pick(who + 1), 'driver:last': () => pick(who - 1), again: () => begin(race.solo), quit,
  resume: () => { fill(); resume() }, recover: () => { resume(); recover() }, mute, music, back,
  help: () => screens.over('help'), credits: showCredits, 'level:next': () => setLevel(1), 'level:last': () => setLevel(-1),
  'track:next': () => setTrack(1), 'track:last': () => setTrack(-1),
})
const escape = () => {
  if (!$('credits').hidden) showCredits()
  else if (screens.now === 'pause') resume()
  else if (screens.now === 'help' || screens.now === 'drivers') back()
  else if (screens.now === 'start') welcome()
  else if (!screens.now) pause()
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && leaving) back()
  if (document.hidden && !screens.now && !auto) pause()
})
// Keys while driving, and keys while a screen is open.
const driving: Record<string, () => void> = {
  Escape: escape,
  KeyP: pause,
  KeyC: () => (ride = !ride),
  KeyR: recover,
  KeyF: () => {
    if (race.toss(race.me) || race.solo || !race.running || race.time < opening || race.me.finish !== null) return
    if (!race.me.fruit) say('No fruit left. Pass a stall', 1.4)
    else if (!race.mark) say('Nobody close enough', 1)
  },
  Backspace: () => begin(race.solo),
  KeyG: () => {
    if (!race.solo) return
    haunted = !haunted
    say(haunted ? 'Ghost on' : 'Ghost off')
  },
  KeyM: () => {
    mute()
    say(audio.muted ? 'Sound off' : 'Sound on')
  },
  KeyN: () => {
    music()
    say(audio.music ? 'Music on' : 'Music off')
  },
  KeyT: () => ($('tune').hidden = !$('tune').hidden),
  KeyH: () => {
    pause()
    screens.over('help')
  },
}
const choosing: Record<string, () => void> = {
  Escape: escape, PadB: escape, KeyP: () => screens.now === 'pause' && resume(), KeyM: mute, KeyN: music,
  ArrowUp: () => screens.move(-1), PadUp: () => screens.move(-1), ArrowDown: () => screens.move(1), PadDown: () => screens.move(1),
  ArrowLeft: () => screens.turn(-1), PadLeft: () => screens.turn(-1), ArrowRight: () => screens.turn(1), PadRight: () => screens.turn(1),
  Space: () => screens.press(), PadA: () => screens.press(),
}
function command(code: string) {
  audio.wake()
  idle = 0
  if (screens.now === 'title') {
    if (code === 'KeyM') mute()
    else if (code === 'KeyN') music()
    else if (!/^(Shift|Tab|F\d)/.test(code)) enter()
  } else if (!$('credits').hidden) {
    if (['Escape', 'PadA', 'PadB', 'Space'].includes(code)) showCredits()
  } else (screens.now ? choosing : driving)[code]?.()
}

const dustColor = { stone: 0xd8ccb8, dirt: 0xd3a27c, mud: 0x7d5f48, grass: 0xb3a47c }
/** A step of the race behind the title: pictures only, no words or records. */
function perform() {
  if (race.me.finish !== null) {
    race = new Race(tuning, false, level, null, cast[who].skill)
    race.me.color = cast[who].color
    race.countdown = 0
    demo = new Attract(race)
  }
  race.tick(autopilot(race.me.state, race.me.tuning), dt)
  if (race.me.since > 5) race.toss(race.me)
  for (const n of race.news) if (n.what === 'hit' || n.what === 'ground') burst(n)
  dusty(race.me.state)
}
// One fixed physics step
let dust = 0,
  throttle = 0
function tick() {
  const { me } = race, { laps } = me
  const was = me.state, wasJack = was.jack, racing = me.finish === null
  const input = auto ? autopilot(me.state, me.tuning) : read()
  const lap = race.tick(input, dt)
  const r = me.state
  if (auto && !race.solo && me.since > 5) race.toss(me)
  fruity()
  const shout = banter.watch()
  if (shout) yell = { shout, left: 2.4, heard: false }
  // Put back on the road after getting stuck: bring the camera along.
  if (r !== was) swing = r.heading
  throttle = racing ? input.throttle : 0.4
  if (race.countdown > 0 || called) {
    // "Three, two, one" in Khmer and Western numerals.
    const n = Math.ceil(race.countdown)
    if (!race.solo && n < called && n <= 3) {
      say(n ? `${' ១២៣'[n]} · ${n}` : 'Go!', n ? 0.8 : 1)
      audio.count(!n)
    }
    called = n
    if (race.countdown > 0) return
  }
  if (!racing) return dusty(r)
  if (race.solo && (laps.marks.length || lap !== null)) showDelta()
  if (lap !== null && !race.solo) {
    if (me.finish !== null) finished()
    else {
      say(laps.lap === lapsToRun ? 'Final lap' : `Lap ${clock(lap)}`, 2)
      audio.lap(false)
    }
  } else if (lap !== null) {
    const record = best === null || lap < best
    say(record ? `Best lap ${clock(lap)}` : `Lap ${clock(lap)}`, 2.4)
    if (record && !auto && !tuned) {
      best = lap
      save(bestKey(), best)
    } else if (record) best = lap
    // Keep the fastest lap that was recorded from line to line.
    const run = tape.finish(lap, laps.lastMarks)
    if ((!ghost || lap < ghost.time) && unpack(pack(run))) {
      ghost = run
      if (!auto && !tuned) save(ghostKey(), pack(run))
    }
    audio.lap(record)
  }
  if (race.solo && laps.lap) tape.record(laps.time, r)
  if (r.boosting && rested) audio.boost()
  rested = !r.boosting
  if (me.before.flight && !r.flight) {
    const a = axle(r)
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? 0.8 : -0.8
      fx.puff(a.x + cos(r.tow) * side, a.z - sin(r.tow) * side, dustColor[surfaceAt(r.towSpot)], r.vx, r.vz)
    }
    shake = max(shake, 0.22)
    rumble(3)
    audio.hit(3)
    if (race.landing) {
      const { trick, tip } = race.landing
      say(tip ? `${trick}  +$${tip.toFixed(2)}` : 'Rough landing', 1.4)
      if (tip) {
        glee = 1
        audio.restock()
      }
    }
  }
  if (r.jack && !wasJack) say('Jackknife!')
  if (r.impact > 2.5) {
    audio.hit(r.impact)
    rumble(r.impact)
    shake = min(1, shake + r.impact * 0.06)
    for (let i = 0; i < 6; i++) fx.puff(r.x, r.z, 0xcfc4ae, r.vx, r.vz, 0.8, 1.2)
  }
  dusty(r)

  const p = samples[r.spot.i]
  const backwards = r.vx * p.tx + r.vz * p.tz < -3
  wrongWay = backwards ? wrongWay + dt : 0
  if (wrongWay > 1.2) {
    say('Wrong way')
    wrongWay = 0
  }
}
/** An insult: the voice once, and a bubble that follows whoever yelled. */
function yelling(elapsed: number, ear: (o: { x: number; z: number }, reach: number) => { near: number; side: number }) {
  const bubble = $('shout')
  if (yell && (yell.left -= elapsed) <= 0) yell = null
  bubble.classList.toggle('on', !!yell)
  if (!yell) return
  const { by, line } = yell.shout, own = by === race.me, { x, z, tow } = by.state, from = ear({ x, z }, 60)
  if (!yell.heard) {
    yell.heard = true
    const [words, meaning] = bubble.children
    words.textContent = insults[line].km
    meaning.textContent = `${own ? cast[who].name : by.name}: ${insults[line].en}`
    bubble.style.setProperty('--own', tint(by.color))
    audio.shout(line, banter.voice(by), own ? 0.75 : from.near ** 0.7, own ? 0 : from.side)
  }
  // Over a rival's head, but across the player's own carriage, clear of the road.
  spotted.set(x - (own ? sin(tow) * 2.2 : 0), by.state.height + (own ? 1.5 : 3.1), z - (own ? cos(tow) * 2.2 : 0)).project(camera)
  // Someone behind the camera yells from the edge of the screen, and nobody from under a thumb.
  const seen = spotted.z < 1 && abs(spotted.x) < 1, half = bubble.offsetWidth / 2 + 12, [left, right] = pad.on ? [0.22, 0.74] : [0, 1]
  const px = seen ? ((spotted.x + 1) / 2) * innerWidth : own ? innerWidth / 2 : from.side < 0 ? 0 : innerWidth, py = seen ? ((1 - spotted.y) / 2) * innerHeight : innerHeight * (pad.on ? 0.97 : 0.6)
  bubble.classList.toggle('off', !seen)
  bubble.classList.toggle('own', own)
  bubble.style.transform = `translate(${clamp(px, innerWidth * left + half, innerWidth * right - half)}px, ${seen ? clamp(py, innerHeight * 0.3, innerHeight * 0.8) : py}px) translate(-50%, ${own ? 0 : -100}%)`
}
/** Fruit that lands: pulp, juice and a stain. */
function burst(n: News) {
  const on = n.what === 'hit', { vx, vz } = on ? n.at.state : { vx: n.vx * 0.15, vz: n.vz * 0.15 }
  fruit.burst(n.kind, n.x, max(n.y, 0.1), n.z, vx, vz)
  fruit.stain(n.kind, n.x, n.z, on ? 1.3 : 1)
  for (let i = 0; i < (on ? 5 : 2); i++) fx.puff(n.x, n.z, juice[kinds[n.kind]][1], vx * 3, vz * 3, 0.5, 0.8)
}
/** Pictures, sound and words for whatever the fruit just did. */
function fruity() {
  const { me } = race
  for (const n of race.news) {
    const near = clamp(1.15 - hypot(n.x - me.state.x, n.z - me.state.z) / 45, 0, 1)
    if (n.what === 'throw') audio.toss(near)
    else if (n.what === 'restock') {
      if (n.by === me) audio.restock()
    } else {
      audio.splat(near * (n.what === 'hit' ? 1 : 0.55))
      burst(n)
      if (n.what !== 'hit') continue
      if (n.at === me) {
        say(`${n.by.name}’s ${names[n.kind]} got you!`, 1.4)
        rumble(7)
        shake = min(1, shake + 0.5)
        splashed(n.kind)
      } else if (n.by === me) {
        say(`Got ${n.at.name}! +$0.50`, 1.4)
        glee = 1.3
      }
    }
  }
}
const names = ['mango', 'dragon fruit', 'coconut']
/** Juice on the screen: a few blobs near the edges, so the road stays clear. */
function splashed(kind: number) {
  const color = '#' + juice[kinds[kind]][kind === 1 ? 0 : 1].toString(16).padStart(6, '0'), any = Math.random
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
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 100 100')
    svg.style.cssText = `left:${x}%;top:${y}%;width:${(190 + 130 * any()) * clamp(innerHeight / 700, 0.5, 1)}px;animation-delay:${i * 0.03}s`
    svg.innerHTML = `<filter id="run${i}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.1" result="b"/><feColorMatrix in="b" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 19 -8" result="s"/><feGaussianBlur in="s" stdDeviation="1.5" result="h"/><feSpecularLighting in="h" surfaceScale="3" specularConstant=".75" specularExponent="26" lighting-color="#fff" result="l"><feDistantLight azimuth="235" elevation="48"/></feSpecularLighting><feComposite in="l" in2="s" operator="in" result="l"/><feMerge><feMergeNode in="s"/><feMergeNode in="l"/></feMerge></filter><g fill="${color}" filter="url(#run${i})">${drops}</g>`
    svg.addEventListener('animationend', () => svg.remove())
    return svg
  }))
}
function finished() {
  const place = race.place()
  say(`${ordinal(place)} place`, 3)
  audio.finish(place)
  if (!auto && !tuned && place < (places[level] ?? 9)) {
    places[level] = place
    save(placesKey, places)
  }
}
/** Dust and tyre marks: the player's in full, the rivals' more simply. */
function dusty(r: Racer['state']) {
  for (const { state: o } of race.rivals) {
    const v = speedOf(o), kind = surfaceAt(o.towSpot)
    if (o.height || v < 5 || abs(o.x - r.x) + abs(o.z - r.z) > 60 || Math.random() > dt * v * (o.drift ? 2 : kind === 'stone' ? 0.1 : 0.9)) continue
    const a = axle(o), side = Math.random() < 0.5 ? 0.8 : -0.8
    fx.puff(a.x + cos(o.tow) * side, a.z - sin(o.tow) * side, dustColor[kind], o.vx, o.vz, 1.1, 0.8)
  }
  if (r.height) {
    for (let i = 0; i < 3; i++) fx.mark(i, 0, 0, 0, false)
    return
  }
  const v = speedOf(r),
    a = axle(r)
  const slip = v > 4 ? abs(wrap(r.heading - atan2(r.vx, r.vz))) : 0
  const bikeSlides = slip > 0.16,
    towSlides = abs(r.slide) > 3.4
  const lx = cos(r.tow) * 0.8,
    lz = -sin(r.tow) * 0.8
  fx.mark(0, r.x - sin(r.heading) * 0.62, r.z - cos(r.heading) * 0.62, r.heading, bikeSlides)
  fx.mark(1, a.x + lx, a.z + lz, r.tow, towSlides)
  fx.mark(2, a.x - lx, a.z - lz, r.tow, towSlides)
  const kind = surfaceAt(r.towSpot),
    loose = kind !== 'stone'
  dust += dt * ((bikeSlides ? 45 : 0) + (towSlides ? 60 : 0) + (loose ? v * 1.8 : 0) + (r.boosting ? 40 : 0))
  while (dust > 1) {
    dust--
    const side = Math.random() < 0.5 ? 1 : -1
    const color = dustColor[kind]
    if (r.boosting && Math.random() < 0.5) fx.puff(r.x - sin(r.heading), r.z - cos(r.heading), 0xffb066, r.vx, r.vz, 0.6, 0.8)
    else fx.puff(a.x + lx * side, a.z + lz * side, color, r.vx, r.vz, loose ? 1.25 : 0.9, kind === 'mud' ? 0.6 : 1)
  }
}

const eye = new T.Vector3(),
  gaze = new T.Vector3()
/** A racer between two physics steps. */
function posed({ state: r, before, finish, since, side }: Racer, alpha: number): Pose {
  return {
    ...between(before, r, alpha),
    x: lerp(before.x, r.x, alpha),
    z: lerp(before.z, r.z, alpha),
    heading: lerpAngle(before.heading, r.heading, alpha),
    tow: lerpAngle(before.tow, r.tow, alpha),
    steer: r.steer,
    lean: r.lean,
    ahead: r.vx * sin(r.heading) + r.vz * cos(r.heading),
    rough: r.height ? 0 : { stone: 0.6, dirt: 1.3, mud: 1.6, grass: 2 }[surfaceAt(r.towSpot)],
    thrill: r.flight?.trick || r.boosting || (r.drift && r.driftTime > 0.35) || finish !== null ? 1 : 0,
    since: since + alpha * dt, side,
  }
}
const spotted = new T.Vector3()
let showed = 4.4 // metres from the camera to the driver being chosen
function frame(alpha: number, elapsed: number, now: number) {
  const { me } = race, { state: r, laps } = me
  const pose = posed(me, alpha), film = demo?.film(elapsed, (o) => posed(o, alpha)), lobby = screens.now === 'start' || screens.now === 'title' || (screens.now === 'help' && !race.time && !race.solo && race.countdown > 3.5)
  const showroom = screens.now === 'drivers', others = race.rivals.map((o) => posed(o, alpha))
  pack5.group.visible = !race.solo && !showroom
  if (showroom && leaving) pose.salute = !!(pose.thrill = 1)
  glee = max(0, glee - elapsed)
  if (glee) pose.thrill = 1
  cart.update(pose, elapsed)
  if (others.length) pack5.update(others, elapsed)
  // Fruit still in the hand moves with it.
  if (me.aim) cart.root.updateMatrixWorld(true)
  fruit.update(race.fruits, race.racers.filter((o) => o.aim && o.since < windup).map((o) => ({ kind: o.kind, at: o === me ? cart.palm(o.side, new T.Vector3()) : pack5.palms[race.rivals.indexOf(o)] })), elapsed)
  if (me.finish !== null) since += elapsed
  fx.update(elapsed, canvas.height)
  const past = race.solo && haunted && ghost && laps.lap ? replay(ghost, laps.time + alpha * dt) : null
  if (past) {
    // Fade the ghost out where it would cover the player.
    const gap = Math.min(hypot(past.x - pose.x, past.z - pose.z), hypot(past.x - camera.position.x, past.z - camera.position.z) - 3)
    spirit.fade(0.5 * clamp((gap - 2) / 5, 0, 1) * clamp((ghost!.time - laps.time) * 2, 0, 1))
    spirit.update({ ...past, lean: 0, ahead: past.speed, rough: 0.6 }, elapsed)
  } else spirit.fade(0)

  // Chase view: aim between where the bike points and where it is going, and
  // look into the corner. Speed pulls the camera back and widens the lens.
  const v = speedOf(r)
  const slipping = v > 4 ? abs(wrap(r.heading - atan2(r.vx, r.vz))) : 0
  const ear = (o: { x: number; z: number }, reach: number) => {
    const dx = o.x - camera.position.x, dz = o.z - camera.position.z, d = hypot(dx, dz)
    const way = film ? atan2(film.gaze[0] - film.eye[0], film.gaze[2] - film.eye[2]) : swing
    return { near: clamp(1 - d / reach, 0, 1), side: (dz * sin(way) - dx * cos(way)) / max(d, 1) }
  }
  const heard = others.map((o, i) => ({ speed: speedOf(race.rivals[i].state), ...ear(o, 40) })).concat(film ? { speed: v, ...ear(pose, 40) } : []).sort((a, b) => b.near - a.near)
  audio.update({
    others: heard.slice(0, 2),
    band: ear(stage, 75),
    score: race.solo || lobby || showroom ? undefined : { countdown: race.countdown, last: laps.lap === lapsToRun, over: me.finish !== null },
    speed: film ? 0 : v, throttle: film ? 0 : throttle, airborne: !!r.flight, boosting: !film && r.boosting, surface: surfaceAt(r.towSpot),
    slip: film ? 0 : clamp((slipping - 0.12) * 2.2, 0, 1), slide: film ? 0 : clamp((abs(r.slide) - 2.6) / 6, 0, 1),
    jungle: samples[r.spot.i].surface === 'stone' ? 0.25 : 1,
  })
  const course = pose.ahead > 3 ? atan2(r.vx, r.vz) : pose.heading
  swing = lerpAngle(swing, lerpAngle(pose.heading, course, 0.55), damp(5.2, elapsed))
  shake = Math.max(0, shake - elapsed * 2.6)
  const jolt = () => (Math.random() - 0.5) * 0.35 * shake
  const over = me.finish !== null, inside = ride && !r.flight?.trick && !over && !lobby && !showroom
  cart.seat.visible = !inside
  if (film) {
    eye.set(...film.eye)
    gaze.set(...film.gaze)
  } else if (showroom) {
    // Round the front of the player's remork, from the middle of the road, with
    // room for the words on the left and the portraits below.
    whirl -= whirl * damp(6.5, elapsed)
    const turn = pose.heading + 0.5 + 0.13 * sin(now * 0.5) + whirl * 1.1, far = leaving ? 3.5 : 4.4
    showed += (far - showed) * damp(5, elapsed)
    eye.set(pose.x + sin(turn) * showed, 1.5, pose.z + cos(turn) * showed)
    gaze.set(pose.x - sin(pose.heading) * 0.35, 1.12, pose.z - cos(pose.heading) * 0.35)
  } else if (lobby) {
    // The grid from behind, with the player's remork on the right.
    const t = now * 0.09, from = point(length - 39 + 0.8 * sin(t), 0.8 + 0.7 * sin(t * 0.7)), way = facing(length - 23.5) + 0.02 + 0.03 * sin(t)
    if (lobbyView) {
      const [[x, y, z], look] = lobbyView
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
    cart.root.updateMatrixWorld(true)
    cart.seat.localToWorld(eye.set(0.02, 0.7, 0.1))
    cart.seat.localToWorld(gaze.set(0.75, 0.1, 9))
    gaze.lerp(new T.Vector3(pose.x + sin(swing) * 14, 1, pose.z + cos(swing) * 14), 0.45)
  } else {
    const lift = pose.height ?? 0
    const back = 8.3 + v * 0.03 + lift * 0.38,
      into = swing + clamp(r.yaw * 0.1, -0.16, 0.16)
    eye.set(pose.x - sin(swing) * back, 3.15 + v * 0.012 + lift * 0.61, pose.z - cos(swing) * back)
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
  const fov = (inside ? 74 : 58) + clamp(v / 23, 0, 1.4) * 12 + (r.boosting ? 5 : 0)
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

  // Snap the shadow frame to whole texels so edges do not crawl.
  const { size, reach, ahead } = detail.shadow, grid = (2 * reach) / size
  // On film the shade belongs around whoever is in the picture.
  const [mx, mz] = film ? [film.gaze[0], film.gaze[2]] : [pose.x + sin(swing) * ahead, pose.z + cos(swing) * ahead]
  const cx = Math.round(mx / grid) * grid,
    cz = Math.round(mz / grid) * grid
  sun.target.position.set(cx, 0, cz)
  sun.position.copy(toSun).multiplyScalar(86).add(sun.target.position)
  camera.updateMatrixWorld()
  bayon.update(camera, now)
  // Name tags over the rivals close by, gold for the passengers' next target.
  const mark = race.mark
  larder(me.fruit, mark?.name ?? '')
  others.forEach((o, i) => {
    const d = hypot(o.x - camera.position.x, o.z - camera.position.z), t = tags[i]
    spotted.set(o.x - sin(o.tow) * 1.5, (o.height ?? 0) + 2.75, o.z - cos(o.tow) * 1.5).project(camera)
    t.hidden = d > 45 || spotted.z > 1 || abs(spotted.x) > 1.05 || over
    if (t.hidden) return
    t.classList.toggle('aim', race.rivals[i] === mark && me.fruit > 0)
    t.style.transform = `translate(${((spotted.x + 1) / 2) * innerWidth}px, ${((1 - spotted.y) / 2) * innerHeight}px) translate(-50%, -100%)`
    t.style.opacity = String(clamp((45 - d) / 12, 0, 1))
  })
  yelling(elapsed, ear)
  jumpCue()

  $('time').textContent = clock(race.solo ? laps.time : me.finish ?? race.time)
  $('speed').textContent = String(Math.round(v * 3.6))
  $('place').textContent = samples[r.spot.i].name
  const bar = $('meter')
  ;(bar.firstElementChild as HTMLElement).style.transform = `scaleX(${r.meter})`
  bar.classList.toggle('on', r.boosting)
  if (pad.on) $('pad-boost').style.setProperty('--fill', r.meter.toFixed(2))
  hud()
  board(now)
  if (over && !shown && since > 3.4) {
    shown = true
    screens.show('results')
    results()
  } else if (screens.now === 'results' && Math.floor(now * 4) !== Math.floor((now - elapsed) * 4)) results()
  drawMap()
  renderer.render(scene, camera)
}

let last = performance.now(),
  debt = 0
function loop(now: number) {
  const elapsed = clamp((now - last) / 1000, 0, 0.1)
  last = now
  poll()
  for (const code of pressed.splice(0)) command(code)
  // The world stands still behind the menu, but not behind the results.
  const held = screens.now && screens.now !== 'results' && !demo
  debt = held ? 0 : debt + elapsed
  while (debt >= dt) {
    if (demo) perform()
    else tick()
    debt -= dt
  }
  frame(held ? 1 : debt / dt, elapsed, now / 1000)
  if (!held) keepUp(elapsed)
  doze(elapsed)
}
async function start() {
  document.title = `Remork · ${course.name}`
  loaded(0.72)
  bayon = await look(scene, renderer, site)
  cart = vehicle(bayon)
  spirit = vehicle()
  pack5 = fleet(bayon, race.rivals.map((r) => r.color))
  fruit = orchard(scene, bayon.shine)
  scene.add(cart.root, spirit.root, pack5.group)
  pick(who, true)
  loaded(0.9)
  await Promise.all([bayon.warm(camera), audio.prepare()])
  loaded(1)
  if (import.meta.env.DEV)
    window.remork = {
      get race() { return race }, get state() { return race.me.state }, get laps() { return race.me.laps }, get ghost() { return ghost }, get cart() { return cart }, get fruit() { return fruit },
      renderer, bayon, scene, camera, site, audio, screens, cast, rivals: pack5,
      /** The whole pack together at one place, the player behind. */
      bunch(s: number) {
        if (race.solo || demo) begin(false)
        screens.close()
        race.countdown = 0
        race.racers.forEach((r, i) => {
          r.state = put((s + (i ? 1 + i * 4 : 0)) % length, i % 2 ? 2 : -2)
          r.before = { ...r.state }
          r.laps = new Laps(r.state.spot.s)
        })
        swing = facing(s)
      },
      put(s: number) {
        if (!race.solo || demo) begin(true)
        race.me.state = put(s)
        race.me.before = { ...race.me.state }
        race.me.laps = new Laps(s, best)
        tape.clear()
        swing = facing(s)
      },
      /** Let the autopilot drive the race for a while, without drawing. */
      skip(seconds: number) { for (let t = 0; t < seconds; t += dt) race.tick(autopilot(race.me.state, race.me.tuning), dt) },
    }
  pressed.length = 0
  if (auto) begin(query.get('auto') !== 'race')
  else if (moved) {
    quit()
    $('tracks').querySelector<HTMLElement>('[aria-checked=true]')!.focus()
  } else welcome()
  last = performance.now()
  renderer.setAnimationLoop(loop)
  $('loading').classList.add('away')
}
start().catch((e) => {
  console.error(e)
  $('loading-text').textContent = 'The track did not load. Reload the page to try again.'
})
