import * as T from 'three'
import { Attract } from './attract'
import { autopilot } from './autopilot'
import { stage } from './band'
import { Banter, insults, type Shout } from './banter'
import { poll, pressed, read, rumble, second, type Seat } from './controls'
import { credits } from './credits'
import { detail, light, touch } from './device'
import { cast, driverKey } from './drivers'
import { effects } from './effects'
import { fleet } from './fleet'
import { kinds, opening, windup } from './fruit'
import { pack, replay, Tape, unpack, type Lap } from './ghost'
import { abs, atan2, clamp, cos, damp, hypot, lerp, lerpAngle, max, min, PI, sin, wrap } from './math'
import { cell, clock, hud, swatch, tint, type Hud } from './hud'
import { between } from './jump'
import { menu } from './menu'
import { juice, orchard } from './orchard'
import { file } from './library'
import { loadTuning, panel, save } from './panel'
import { facing, grid, lapsToRun, ordinal, put, Race, type News, type Racer } from './race'
import { axle, halfTrack, speedOf } from './remork'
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
const auto = query.has('auto') // watch the autopilot drive: ?auto, ?auto=race or ?auto=two
const dt = 1 / 120
// Records belong to a track. The first track keeps the names it always had.
const own = course.id === 'bayon' ? 'remork.' : `remork.${course.id}.`
const lobbyView = course.lobby
const muteKey = 'remork.muted',
  musicKey = 'remork.music',
  levelKey = 'remork.level',
  mateKey = 'remork.driver.two', // the second player's driver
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
let cart: ReturnType<typeof vehicle>, cart2: ReturnType<typeof vehicle> | undefined, spirit: ReturnType<typeof vehicle>, pack5: ReturnType<typeof fleet>, fruit: ReturnType<typeof orchard>
const fx = effects(scene)
/** What one player sees: the whole screen, or half of it. */
interface View {
  n: 0 | 1 // which player
  show: Hud
  camera: T.PerspectiveCamera
  ride: boolean // the passengers' view
  swing: number // where the camera looks
  shake: number
  crowd: number // 0 to 1: how far the camera has risen over someone close behind
  wrongWay: number
  since: number // seconds since this player finished
  glee: number // seconds the passengers go on celebrating a hit
  rested: boolean // boost released since it last sounded
  throttle: number
}
const view = (n: 0 | 1, root: HTMLElement): View => ({
  n, show: hud(root), camera: new T.PerspectiveCamera(62, 1, 0.1, 700),
  ride: false, swing: 0, shake: 0, crowd: 0, wrongWay: 0, since: 0, glee: 0, rested: true, throttle: 0,
})
const half = document.querySelector<HTMLElement>('.hud')!, otherHalf = half.cloneNode(true) as HTMLElement
half.after(otherHalf)
const views = [view(0, half), view(1, otherHalf)] as const
const [main] = views, { camera } = main
let crisp = 1 // lowered on phones that cannot keep up
function resize() {
  renderer.setPixelRatio(min(devicePixelRatio, Math.sqrt((detail.pixels * crisp) / (innerWidth * innerHeight))))
  renderer.setSize(innerWidth, innerHeight, false)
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
  who = 0, // the driver
  mate = 1 // the second player's
try {
  muted = localStorage.getItem(muteKey) === 'true'
  tuneful = localStorage.getItem(musicKey) !== 'false'
  const l = JSON.parse(localStorage.getItem(levelKey) ?? 'null')
  if (l in levels) level = l
  who = max(0, cast.findIndex((d) => d.name === JSON.parse(localStorage.getItem(driverKey) ?? 'null')))
  mate = max(0, cast.findIndex((d) => d.name === JSON.parse(localStorage.getItem(mateKey) ?? 'null')))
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
let race = new Race(tuning, false, level)
// A best lap only counts as a record on the standard handling.
let tuned = JSON.stringify(defaults) !== JSON.stringify(tuning)
let called = 4 // last number called before the start
let shown = false // results
let banter = new Banter(race, cast[who].voice), yell: { shout: Shout; left: number; heard: boolean } | null = null

type Mode = 'race' | 'trial' | 'two'
let mode: Mode = 'race'
/** The views in use, and who each of them follows. */
const watched = () => views.slice(0, race.players.length)
const seated = (v: View) => race.players[v.n]
const seat = (v: View): Seat => (mode === 'two' ? v.n : null)
const everyone = (text: string, seconds?: number) => watched().forEach((v) => v.show.say(text, seconds))
const driverOf = (r: Racer) => cast[r === race.players[1] ? mate : who]

let leaving = 0 // the pause between choosing a driver and the grid
function begin(next: Mode = mode) {
  mode = next
  if (mate === who) mate = (who + 1) % cast.length
  const { skill } = cast[who], solo = mode === 'trial', two = mode === 'two'
  const marks = race.solo && race.me.skill === skill ? race.me.laps.bestMarks : ghost && ghost.time === best ? ghost.marks : null
  demo = null
  race = new Race(tuning, solo, level, solo ? best : null, skill, two ? [cast[mate].skill] : [])
  for (const p of race.players) {
    p.color = driverOf(p).color
    if (two) p.name = driverOf(p).name
  }
  banter = new Banter(race, ...race.players.map((p) => driverOf(p).voice))
  yell = null
  clearTimeout(leaving)
  leaving = 0
  if (solo) race.me.laps.bestMarks = marks
  if (two) {
    // The first remork showed both drivers while they were chosen.
    cart.choose(cast[who])
    mateCart().choose(cast[mate])
  }
  called = 4
  fruit.clear()
  shown = false
  tape.clear()
  fx.clear()
  thumbs.release()
  document.body.dataset.mode = solo ? 'trial' : 'race'
  document.body.toggleAttribute('data-split', two)
  if (two) show(false)
  for (const v of watched()) {
    v.show.reset(race, seated(v), seat(v))
    Object.assign(v, { swing: seated(v).state.heading, shake: 0, crowd: 0, wrongWay: 0, since: 0, glee: 0 })
  }
  screens.close()
  document.body.classList.remove('ready')
  audio.pause(false)
}
/** The second player's remork, built the first time someone asks for it. */
function mateCart() {
  if (!cart2) scene.add((cart2 = vehicle(bayon)).root)
  return cart2
}
function recover(v: View = main) {
  const me = seated(v)
  if (me.finish !== null || !race.running) return
  race.recover(me)
  v.swing = me.state.heading
}

function results() {
  const order = race.order(), placeOf = (r: Racer) => ordinal(order.indexOf(r) + 1)
  if (mode === 'two') {
    const [won, lost] = order.filter((r) => !r.driver)
    $('verdict').textContent = `${won.name} beats ${lost.name}`
    $('tips').textContent = race.players.map((p) => `${p.name} came ${placeOf(p)} and earned $${p.tips.toFixed(2)} in tips.`).join(' ')
  } else {
    $('verdict').textContent = `${placeOf(race.me)} place`
    $('tips').textContent = race.me.state.single ? `${cast[who].name} earned $${race.tips.toFixed(2)} in tips.` : `Your passengers tipped $${race.tips.toFixed(2)}.`
  }
  $('table').replaceChildren(...order.map((r, i) => {
    const time = r.finish === null ? 'Still racing' : i ? `+${(r.finish - order[0].finish!).toFixed(2)}` : clock(r.finish)
    const row = cell('tr', cell('td', String(i + 1)), cell('td', swatch(r.color), r.name), cell('td', time), cell('td', clock(r.laps.times.length ? min(...r.laps.times.slice(0, lapsToRun)) : null)))
    row.classList.toggle('me', !r.driver)
    return row
  }))
}
/** Notes beside the menu buttons. */
function notes() {
  const p = places[level]
  $('race-note').textContent = p ? `Best finish: ${ordinal(p)}` : `${lapsToRun} laps against ${grid - 1} rivals`
  $('level-note').textContent = levels[level].label
  $('trial-note').textContent = best === null ? 'Alone on the track' : `${cast[who].name}’s best ${clock(best)}`
  $('mute-note').textContent = audio.muted ? 'Off' : 'On'
  $('music-note').textContent = audio.music ? 'On' : 'Off'
}
const { map } = main.show // the two halves share one, in the middle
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
  const { laps } = race.me
  const past = race.solo && haunted && ghost && laps.lap ? replay(ghost, laps.time) : null
  for (const r of race.rivals) {
    dot(r.state.x, r.state.z, 7, '#201a14')
    dot(r.state.x, r.state.z, 5.5, tint(r.color))
  }
  if (past) dot(past.x, past.z, 5.5, '#bfe6ff')
  for (const { state, color } of [...race.players].reverse()) {
    dot(state.x, state.z, 9, '#fff6e2')
    dot(state.x, state.z, 6.5, tint(color))
  }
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
  b.addEventListener('click', () => (now ? choose('race') : setTrack(i - all.indexOf(course))))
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
  b.addEventListener('click', (e) => (e.detail && i !== chosen() ? pick(i) : go()))
  return b
})
$('cast').append(...tiles)
if (import.meta.env.DEV) {
  // Portraits made from photographs that are only on this computer, if there are any.
  const own = new Image()
  own.onload = () => tiles.forEach((b) => ((b.firstElementChild as HTMLElement).style.backgroundImage = `url(${own.src})`))
  own.src = '/photos/portraits.webp'
}
let turn: 0 | 1 = 0 // whose driver is being chosen
let turned = 0 // when that last changed
const chosen = () => (turn ? mate : who)
let whirl = 0 // the camera swinging round to the next driver
function pick(i: number, quietly = false) {
  if (leaving) return
  const n = cast.length, by = i - chosen()
  i = (i + n) % n
  // Two players cannot be the same driver.
  if (turn && i === who) {
    if (abs(by) > 1 && by !== n - 1) return
    i = (i + (by < 0 ? -1 : 1) + n) % n
  }
  if (!quietly) {
    whirl = by < 0 ? -1 : 1
    audio.pick(false)
    save(turn ? mateKey : driverKey, cast[i].name)
  }
  if (turn) mate = i
  else {
    who = i
    race.me.color = cast[i].color
  }
  cart.choose(cast[i])
  if (!turn) spirit.choose(cast[i])
  tiles.forEach((b, k) => {
    b.setAttribute('aria-checked', String(k === i))
    b.tabIndex = k === i ? 0 : -1
    b.toggleAttribute('data-taken', !!turn && k === who)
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
  if (!turn) records()
  notes()
  const card = $('card')
  card.style.setProperty('--own', tint(cast[i].color))
  for (const a of card.getAnimations({ subtree: true })) { a.cancel(); a.play() }
  if (!quietly) tiles[i].focus({ preventScroll: true })
}
let next: Mode = 'race' // what comes after choosing
/** Ask the first or the second player for a driver. */
function ask(player: 0 | 1) {
  turn = player
  turned = performance.now()
  $('chooser').textContent = next === 'two' ? `Player ${player + 1}: choose your driver` : 'Choose your driver'
  $('go').textContent = next === 'trial' ? 'Start time trial' : next === 'two' && !player ? 'Next player' : 'Start race'
  if (mate === who) mate = (who + 1) % cast.length
  pick(chosen(), true)
  tiles[chosen()].focus({ preventScroll: true })
}
function choose(what: Mode) {
  fill()
  next = what
  screens.over('drivers')
  ask(0)
}
function go() {
  // One press must not answer for both players.
  if (leaving || screens.now !== 'drivers' || (turn && performance.now() - turned < 350)) return
  fill()
  audio.pick(true)
  if (next === 'two' && !turn) {
    whirl = 1
    return ask(1)
  }
  document.body.classList.add('ready')
  leaving = window.setTimeout(() => begin(next), 1150)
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
  begin('race')
  screens.show('start')
  notes()
}
// The title, with a race that drives itself behind it.
const still = matchMedia('(prefers-reduced-motion: reduce)')
let demo: Attract | null = null
let idle = 0 // seconds since anyone touched the start screen
function welcome() {
  begin('race')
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
  if (screens.now === 'drivers' && turn) return ask(0)
  screens.back()
}
const screens = menu($('menu'), {
  enter, race: () => choose('race'), trial: () => choose('trial'), two: () => choose('two'), go, 'driver:next': () => pick(chosen() + 1), 'driver:last': () => pick(chosen() - 1), again: () => begin(), quit,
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
const throwFruit = (v: View) => {
  const me = seated(v)
  if (race.toss(me) || race.solo || !race.running || race.time < opening || me.finish !== null) return
  if (!me.fruit) v.show.say('No fruit left. Pass a stall', 1.4)
  else if (!race.aim(me)) v.show.say('Nobody close enough', 1)
}
/** The second player's own keys, on a split screen. */
const theirs: Record<string, (v: View) => void> = { [second.KeyF]: throwFruit, [second.KeyC]: (v) => (v.ride = !v.ride), [second.KeyR]: recover }
const driving: Record<string, () => void> = {
  Escape: escape,
  KeyP: pause,
  KeyC: () => (main.ride = !main.ride),
  KeyR: () => recover(),
  KeyF: () => throwFruit(main),
  // On a split screen this key is too close to the second player's hands.
  Backspace: () => mode !== 'two' && begin(),
  KeyG: () => {
    if (!race.solo) return
    haunted = !haunted
    everyone(haunted ? 'Ghost on' : 'Ghost off')
  },
  KeyM: () => {
    mute()
    everyone(audio.muted ? 'Sound off' : 'Sound on')
  },
  KeyN: () => {
    music()
    everyone(audio.music ? 'Music on' : 'Music off')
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
  } else if (!screens.now && mode === 'two' && theirs[code]) theirs[code](views[1])
  else (screens.now ? choosing : driving)[code]?.()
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
  dusty()
  tracks(main)
}
// One fixed physics step
const dust = [0, 0]
function tick() {
  const on = watched(), before = on.map((v) => {
    const { state, finish } = seated(v)
    return { state, jack: state.jack, racing: finish === null }
  })
  const inputs = on.map((v) => (auto ? autopilot(seated(v).state, seated(v).tuning) : read(seat(v))))
  race.tick(inputs, dt)
  if (auto && !race.solo) for (const p of race.players) if (p.since > 5) race.toss(p)
  fruity()
  const shout = banter.watch()
  if (shout) yell = { shout, left: 2.4, heard: false }
  on.forEach((v, i) => {
    const { state } = seated(v)
    // Put back on the road after getting stuck: bring the camera along.
    if (state !== before[i].state) v.swing = state.heading
    v.throttle = before[i].racing ? inputs[i].throttle : 0.4
  })
  if (race.countdown > 0 || called) {
    // "Three, two, one" in Khmer and Western numerals.
    const n = Math.ceil(race.countdown)
    if (!race.solo && n < called && n <= 3) {
      everyone(n ? `${' ១២៣'[n]} · ${n}` : 'Go!', n ? 0.8 : 1)
      audio.count(!n)
    }
    called = n
    if (race.countdown > 0) return
  }
  on.forEach((v, i) => {
    if (before[i].racing) follow(v, before[i].jack)
    tracks(v)
  })
  dusty()
}
/** What just happened to one player, in words, sound and shaking. */
function follow(v: View, wasJack: boolean) {
  const { say } = v.show, me = seated(v), { laps, state: r, lapped: lap } = me
  if (race.solo && (laps.marks.length || lap !== null)) v.show.delta(laps)
  if (lap !== null && !race.solo) {
    if (me.finish !== null) finished(v)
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
  if (r.boosting && v.rested) audio.boost()
  v.rested = !r.boosting
  if (me.before.flight && !r.flight) {
    const a = axle(r)
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? halfTrack(r) : -halfTrack(r)
      fx.puff(a.x + cos(r.tow) * side, a.z - sin(r.tow) * side, dustColor[surfaceAt(r.towSpot)], r.vx, r.vz)
    }
    v.shake = max(v.shake, 0.22)
    rumble(3, seat(v))
    audio.hit(3)
    if (me.landing) {
      const { trick, tip } = me.landing
      say(tip ? `${trick}  +$${tip.toFixed(2)}` : 'Rough landing', 1.4)
      if (tip) {
        v.glee = 1
        audio.restock()
      }
    }
  }
  if (r.jack && !wasJack) say('Jackknife!')
  if (r.impact > 2.5) {
    audio.hit(r.impact)
    rumble(r.impact, seat(v))
    v.shake = min(1, v.shake + r.impact * 0.06)
    for (let i = 0; i < 6; i++) fx.puff(r.x, r.z, 0xcfc4ae, r.vx, r.vz, 0.8, 1.2)
  }

  const p = samples[r.spot.i]
  const backwards = r.vx * p.tx + r.vz * p.tz < -3
  v.wrongWay = backwards ? v.wrongWay + dt : 0
  if (v.wrongWay > 1.2) {
    say('Wrong way')
    v.wrongWay = 0
  }
}
type Ear = (o: { x: number; z: number }, reach: number) => { near: number; side: number }
const earshot = 60
/** An insult: a bubble that follows whoever yelled, for the players close enough. */
function yelling(v: View, ear: Ear, width: number) {
  const bubble = v.show.shout, by = yell?.shout.by, own = by === seated(v)
  const from = by ? ear(by.state, earshot) : null
  const on = !!yell && (mode !== 'two' || own || from!.near > 0.25)
  bubble.classList.toggle('on', on)
  if (!on || !yell || !by || !from) return
  const { line } = yell.shout, { x, z, tow } = by.state
  if (!yell.heard) {
    const [words, meaning] = bubble.children
    words.textContent = insults[line].km
    meaning.textContent = `${by.driver ? by.name : driverOf(by).name}: ${insults[line].en}`
    bubble.style.setProperty('--own', tint(by.color))
  }
  // Over a rival's head, but across the player's own carriage, clear of the road.
  const { single } = by.state, behind = own ? (single ? 0.6 : 2.2) : 0
  spotted.set(x - sin(tow) * behind, by.state.height + (own ? (single ? 1 : 1.5) : single ? 2.3 : 3.1), z - cos(tow) * behind).project(v.camera)
  // Someone behind the camera yells from the edge of the screen, and nobody from under a thumb.
  const seen = spotted.z < 1 && abs(spotted.x) < 1, middle = bubble.offsetWidth / 2 + 12, [left, right] = pad.on ? [0.22, 0.74] : [0, 1]
  const px = seen ? ((spotted.x + 1) / 2) * width : own ? width / 2 : from.side < 0 ? 0 : width, py = seen ? ((1 - spotted.y) / 2) * innerHeight : innerHeight * (pad.on ? 0.97 : 0.6)
  bubble.classList.toggle('off', !seen)
  bubble.classList.toggle('own', own)
  bubble.style.transform = `translate(${clamp(px, width * left + middle, width * right - middle)}px, ${seen ? clamp(py, innerHeight * 0.3, innerHeight * 0.8) : py}px) translate(-50%, ${own ? 0 : -100}%)`
}
/** The voice, once, as the nearest player hears it. */
function voiced(ears: Ear[]) {
  if (!yell || yell.heard) return
  yell.heard = true
  const { by, line } = yell.shout, own = !by.driver
  const from = nearest(ears, by.state, earshot)
  audio.shout(line, banter.voice(by), own ? 0.75 : from.near ** 0.7, own ? 0 : from.side, own ? driverOf(by).pitch : 1)
}
const nearest = (ears: Ear[], o: { x: number; z: number }, reach: number) => ears.map((e) => e(o, reach)).reduce((a, b) => (b.near > a.near ? b : a))
/** Fruit that lands: pulp, juice and a stain. */
function burst(n: News) {
  const on = n.what === 'hit', { vx, vz } = on ? n.at.state : { vx: n.vx * 0.15, vz: n.vz * 0.15 }
  fruit.burst(n.kind, n.x, max(n.y, 0.1), n.z, vx, vz)
  fruit.stain(n.kind, n.x, n.z, on ? 1.3 : 1)
  for (let i = 0; i < (on ? 5 : 2); i++) fx.puff(n.x, n.z, juice[kinds[n.kind]][1], vx * 3, vz * 3, 0.5, 0.8)
}
/** Pictures, sound and words for whatever the fruit just did. */
function fruity() {
  const viewOf = (r: Racer) => watched().find((v) => seated(v) === r)
  for (const n of race.news) {
    const near = clamp(1.15 - min(...race.players.map((p) => hypot(n.x - p.state.x, n.z - p.state.z))) / 45, 0, 1)
    if (n.what === 'throw') audio.toss(near)
    else if (n.what === 'restock') {
      if (!n.by.driver) audio.restock()
    } else {
      audio.splat(near * (n.what === 'hit' ? 1 : 0.55))
      burst(n)
      if (n.what !== 'hit') continue
      const hurt = viewOf(n.at), happy = viewOf(n.by)
      if (hurt) {
        hurt.show.say(`${n.by.name}’s ${names[n.kind]} got you!`, 1.4)
        rumble(7, seat(hurt))
        hurt.shake = min(1, hurt.shake + 0.5)
        hurt.show.splash(n.kind)
      }
      if (happy) {
        happy.show.say(`Got ${n.at.name}! +$0.50`, 1.4)
        happy.glee = 1.3
      }
    }
  }
}
const names = ['mango', 'dragon fruit', 'coconut']
function finished(v: View) {
  const place = race.place(seated(v))
  v.show.say(`${ordinal(place)} place`, 3)
  audio.finish(place)
  if (!auto && !tuned && mode === 'race' && place < (places[level] ?? 9)) {
    places[level] = place
    save(placesKey, places)
  }
}
/** Dust behind the rivals. */
function dusty() {
  for (const { state: o } of race.rivals) {
    const v = speedOf(o), kind = surfaceAt(o.towSpot)
    if (o.height || v < 5 || race.players.every(({ state: r }) => abs(o.x - r.x) + abs(o.z - r.z) > 60) || Math.random() > dt * v * (o.drift ? 2 : kind === 'stone' ? 0.1 : 0.9)) continue
    const a = axle(o), side = Math.random() < 0.5 ? 0.8 : -0.8
    fx.puff(a.x + cos(o.tow) * side, a.z - sin(o.tow) * side, dustColor[kind], o.vx, o.vz, 1.1, 0.8)
  }
}
/** Dust and tyre marks behind a player. */
function tracks({ n }: View) {
  const { state: r } = race.players[n], wheel = n * 3
  if (r.height) {
    for (let i = 0; i < 3; i++) fx.mark(wheel + i, 0, 0, 0, false)
    return
  }
  const v = speedOf(r),
    a = axle(r)
  const slip = v > 4 ? abs(wrap(r.heading - atan2(r.vx, r.vz))) : 0
  const bikeSlides = slip > 0.16,
    towSlides = r.single ? bikeSlides : abs(r.slide) > 3.4
  const lx = cos(r.tow) * halfTrack(r),
    lz = -sin(r.tow) * halfTrack(r)
  fx.mark(wheel, r.x - sin(r.heading) * 0.62, r.z - cos(r.heading) * 0.62, r.heading, bikeSlides && !r.single)
  fx.mark(wheel + 1, a.x + lx, a.z + lz, r.tow, towSlides)
  fx.mark(wheel + 2, a.x - lx, a.z - lz, r.tow, towSlides)
  const kind = surfaceAt(r.towSpot),
    loose = kind !== 'stone'
  dust[n] += dt * ((bikeSlides ? 45 : 0) + (towSlides ? 60 : 0) + (loose ? v * 1.8 : 0) + (r.boosting ? 40 : 0))
  while (dust[n] > 1) {
    dust[n]--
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
  const { me } = race, { state: r, laps } = me, on = watched()
  const poses = race.players.map((p) => posed(p, alpha)), [pose] = poses, film = demo?.film(elapsed, (o) => posed(o, alpha))
  const lobby = screens.now === 'start' || screens.now === 'title' || (screens.now === 'help' && !race.time && !race.solo && mode !== 'two' && race.countdown > 3.5)
  const showroom = screens.now === 'drivers', others = race.rivals.map((o) => posed(o, alpha))
  pack5.group.visible = !race.solo && !showroom
  if (showroom && leaving) pose.salute = !!(pose.thrill = 1)
  const carts = on.map((v) => (v.n ? mateCart() : cart))
  if (cart2) cart2.root.visible = on.length > 1
  on.forEach((v, i) => {
    v.glee = max(0, v.glee - elapsed)
    if (v.glee) poses[i].thrill = 1
    carts[i].update(poses[i], elapsed)
    if (seated(v).finish !== null) v.since += elapsed
    // Fruit still in the hand moves with it.
    if (seated(v).aim) carts[i].root.updateMatrixWorld(true)
  })
  if (others.length) pack5.update(others, elapsed)
  fruit.update(race.fruits, race.racers.filter((o) => o.aim && o.since < windup).map((o) => ({ kind: o.kind, at: o.driver ? pack5.palms[race.rivals.indexOf(o)] : carts[race.players.indexOf(o)].palm(o.side, new T.Vector3()) })), elapsed)
  fx.update(elapsed, canvas.height)
  const past = race.solo && haunted && ghost && laps.lap ? replay(ghost, laps.time + alpha * dt) : null
  if (past) {
    // Fade the ghost out where it would cover the player.
    const gap = Math.min(hypot(past.x - pose.x, past.z - pose.z), hypot(past.x - camera.position.x, past.z - camera.position.z) - 3)
    spirit.fade(0.5 * clamp((gap - 2) / 5, 0, 1) * clamp((ghost!.time - laps.time) * 2, 0, 1))
    spirit.update({ ...past, lean: 0, ahead: past.speed, rough: 0.6 }, elapsed)
  } else spirit.fade(0)

  const ears = on.map(({ camera, swing }): Ear => (o, reach) => {
    const dx = o.x - camera.position.x, dz = o.z - camera.position.z, d = hypot(dx, dz)
    const way = film ? atan2(film.gaze[0] - film.eye[0], film.gaze[2] - film.eye[2]) : swing
    return { near: clamp(1 - d / reach, 0, 1), side: (dz * sin(way) - dx * cos(way)) / max(d, 1) }
  })
  const v = speedOf(r), slip = max(...race.players.map((p) => slipping(p.state))), slide = max(...race.players.map((p) => abs(p.state.slide)))
  const heard = others.map((o, i) => ({ speed: speedOf(race.rivals[i].state), ...nearest(ears, o, 40) })).concat(film ? { speed: v, ...ears[0](pose, 40) } : []).sort((a, b) => b.near - a.near)
  // The second player's engine is as close as the first's, a little to their side.
  if (on.length > 1) heard.unshift({ speed: speedOf(race.players[1].state), near: 0.9, side: 0.6 })
  audio.update({
    others: heard.slice(0, 2),
    band: nearest(ears, stage, 75),
    score: race.solo || lobby || showroom ? undefined : { countdown: race.countdown, last: race.players.some((p) => p.finish === null && p.laps.lap === lapsToRun), over: race.over },
    speed: film ? 0 : v, throttle: film ? 0 : main.throttle, small: r.single, airborne: !!r.flight, boosting: !film && r.boosting, surface: surfaceAt(r.towSpot),
    slip: film ? 0 : clamp((slip - 0.12) * 2.2, 0, 1), slide: film ? 0 : clamp((slide - 2.6) / 6, 0, 1),
    jungle: samples[r.spot.i].surface === 'stone' ? 0.25 : 1,
  })
  if (yell && (yell.left -= elapsed) <= 0) yell = null
  on.forEach((v, i) => shoot(v, { pose: poses[i], poses, others, carts, ear: ears[i], film, lobby, showroom }, elapsed, now))
  voiced(ears)
  if (race.over && !shown && on.every((v) => v.since > 3.4)) {
    shown = true
    screens.show('results')
    results()
  } else if (screens.now === 'results' && Math.floor(now * 4) !== Math.floor((now - elapsed) * 4)) results()
  drawMap()
}
/** How far a bike points away from where it goes. */
const slipping = (r: Racer['state']) => (speedOf(r) > 4 ? abs(wrap(r.heading - atan2(r.vx, r.vz))) : 0)
interface Scene {
  pose: Pose; poses: Pose[]; others: Pose[]
  carts: ReturnType<typeof vehicle>[]
  ear: Ear
  film: ReturnType<Attract['film']> | undefined
  lobby: boolean; showroom: boolean
}
/** Draw what one player sees. */
function shoot(view: View, { pose, poses, others, carts, ear, film, lobby, showroom }: Scene, elapsed: number, now: number) {
  const { n, camera, show } = view, me = seated(view), { state: r, laps } = me, { since } = view
  const split = race.players.length > 1, width = split ? innerWidth / 2 : innerWidth
  // Chase view: aim between where the bike points and where it is going, and
  // look into the corner. Speed pulls the camera back and widens the lens.
  const v = speedOf(r)
  const course = pose.ahead > 3 ? atan2(r.vx, r.vz) : pose.heading
  const swing = view.swing = lerpAngle(view.swing, lerpAngle(pose.heading, course, 0.55), damp(5.2, elapsed))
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
    whirl -= whirl * damp(6.5, elapsed)
    // A stroller is smaller, so the camera comes closer and lower.
    const small = !!cast[chosen()].stroller
    const turn = pose.heading + 0.5 + 0.13 * sin(now * 0.5) + whirl * 1.1, far = (leaving ? 3.5 : 4.4) * (small ? 0.8 : 1)
    showed += (far - showed) * damp(5, elapsed)
    eye.set(pose.x + sin(turn) * showed, small ? 1.3 : 1.5, pose.z + cos(turn) * showed)
    gaze.set(pose.x - sin(pose.heading) * 0.35, small ? 0.84 : 1.12, pose.z - cos(pose.heading) * 0.35)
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
    carts[n].root.updateMatrixWorld(true)
    carts[n].seat.localToWorld(eye.set(0.02, 0.7, 0.1))
    carts[n].seat.localToWorld(gaze.set(r.single ? 0 : 0.75, 0.1, 9))
    gaze.lerp(new T.Vector3(pose.x + sin(swing) * 14, 1, pose.z + cos(swing) * 14), 0.45)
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
  // Name tags over the others close by, gold for the passengers' next target.
  const mark = race.aim(me), rest = race.racers.filter((o) => o !== me)
  show.larder(me.fruit, mark?.name ?? '')
  rest.forEach((racer, i) => {
    const o = racer.driver ? others[race.rivals.indexOf(racer)] : poses[race.players.indexOf(racer)]
    const d = hypot(o.x - camera.position.x, o.z - camera.position.z), t = show.tags[i]
    const { single } = racer.state, mid = single ? 0.45 : 1.5
    spotted.set(o.x - sin(o.tow) * mid, (o.height ?? 0) + (single ? 2.1 : 2.75), o.z - cos(o.tow) * mid).project(camera)
    t.hidden = d > 45 || spotted.z > 1 || abs(spotted.x) > 1.05 || over
    if (t.hidden) return
    t.classList.toggle('aim', racer === mark && me.fruit > 0)
    t.style.transform = `translate(${((spotted.x + 1) / 2) * width}px, ${((1 - spotted.y) / 2) * innerHeight}px) translate(-50%, -100%)`
    t.style.opacity = String(clamp((45 - d) / 12, 0, 1))
  })
  yelling(view, ear, width)
  show.jumpCue(me)
  show.dash(race.solo ? laps.time : me.finish ?? race.time, v, me)
  show.laps(race, me)
  show.board(race, me, now)
  renderer.setScissorTest(split)
  renderer.setViewport(n * width, 0, width, innerHeight)
  renderer.setScissor(n * width, 0, width, innerHeight)
  renderer.render(scene, camera)
}

let last = performance.now(),
  debt = 0
function loop(now: number) {
  const elapsed = clamp((now - last) / 1000, 0, 0.1)
  last = now
  poll(mode === 'two' && !screens.now)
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
      get race() { return race }, views, begin, get state() { return race.me.state }, get laps() { return race.me.laps }, get ghost() { return ghost }, get cart() { return cart }, get fruit() { return fruit },
      renderer, bayon, scene, camera, site, audio, screens, cast, rivals: pack5,
      /** The whole pack together at one place, the player behind. */
      bunch(s: number) {
        if (race.solo || demo) begin('race')
        screens.close()
        race.countdown = 0
        race.racers.forEach((r, i) => {
          r.state = put((s + (i ? 1 + i * 4 : 0)) % length, i % 2 ? 2 : -2, r.state.single)
          r.before = { ...r.state }
          r.laps = new Laps(r.state.spot.s)
        })
        for (const v of views) v.swing = facing(s)
      },
      put(s: number) {
        if (!race.solo || demo) begin('trial')
        race.me.state = put(s, 0, race.me.state.single)
        race.me.before = { ...race.me.state }
        race.me.laps = new Laps(s, best)
        tape.clear()
        for (const v of views) v.swing = facing(s)
      },
      /** Let the autopilot drive the race for a while, without drawing. */
      skip(seconds: number) { for (let t = 0; t < seconds; t += dt) race.tick(race.players.map((p) => autopilot(p.state, p.tuning)), dt) },
    }
  pressed.length = 0
  const watch = query.get('auto')
  if (auto) begin(watch === 'race' || watch === 'two' ? watch : 'trial')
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
