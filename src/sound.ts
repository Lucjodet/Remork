// Everything is synthesised except two recordings, Khmer boxing music for the
// race and a band heard at the roadside, and the drivers' shouts. The graph is built on any audio
// context, which lets the tests render it offline.
import bandFile from './assets/band.m4a?url'
import boxingFile from './assets/boxing.m4a?url'
import { clamp, lerp, max, min, PI, random } from './math'
import cues from './music.json'
import shoutFile from './assets/shouts.m4a?url'
import calls from './shouts.json'
import type { Surface } from './track'

export interface Heard {
  speed: number // m/s
  throttle: number
  boosting: boolean
  small?: boolean // a strimmer's motor instead of a motorbike's
  airborne?: boolean
  slip: number // 0..1, bike tyres
  slide: number // 0..1, carriage tyres
  surface: Surface
  jungle: number // 0..1
  /** The nearest rivals: how loud (0..1) and on which side (-1 left, 1 right). */
  others?: { speed: number; near: number; side: number }[]
  /** The roadside band, in the same terms. */
  band?: { near: number; side: number }
  /** Set in a race, which has music; `countdown` is in seconds. */
  score?: { countdown: number; last: boolean; over: boolean }
}
export interface Songs { boxing?: AudioBuffer; band?: AudioBuffer; shouts?: AudioBuffer }
export async function recordings(ctx: Pick<BaseAudioContext, 'decodeAudioData'>): Promise<Songs> {
  // A missing file or unsupported recording should only silence that part of the mix.
  const decode = async (name: string, file: string) => {
    try {
      const response = await fetch(file)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return await ctx.decodeAudioData(await response.arrayBuffer())
    } catch (error) {
      console.warn(`Could not load ${name}.`, error)
      return undefined
    }
  }
  const [boxing, band, shouts] = await Promise.all([
    decode('race music', boxingFile), decode('roadside band', bandFile), decode('driver voices', shoutFile),
  ])
  return { boxing, band, shouts }
}
// Speeds where the four-speed gearbox changes up, m/s.
const gears = [0, 6, 11.5, 17.5, 40]
export function revs(speed: number) {
  const g = clamp(gears.findIndex((v) => speed < v) - 1, 0, 3)
  const low = gears[g], high = g === 3 ? 25 : gears[g + 1]
  return { gear: g + 1, rpm: 1700 + clamp((speed - low) / (high - low), 0, 1.25) * 5200 + (g ? 1500 * (1 - clamp((speed - low) / (high - low), 0, 1)) : 0) }
}

export function mix(ctx: BaseAudioContext) {
  const rate = ctx.sampleRate, rnd = random(7)
  const buffer = (seconds: number, fill: (t: number, i: number, d: Float32Array) => number) => {
    const b = ctx.createBuffer(1, Math.floor(rate * seconds), rate), d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = fill(i / rate, i, d)
    return b
  }
  const out = ctx.createGain(), limiter = ctx.createDynamicsCompressor()
  out.gain.value = 0.8
  limiter.threshold.value = -14
  limiter.ratio.value = 8
  limiter.attack.value = 0.004
  out.connect(limiter).connect(ctx.destination)
  const gain = (v = 0, to: AudioNode = out) => {
    const g = ctx.createGain()
    g.gain.value = v
    g.connect(to)
    return g
  }
  const filter = (type: BiquadFilterType, f: number, q: number, to: AudioNode) => {
    const n = ctx.createBiquadFilter()
    n.type = type
    n.frequency.value = f
    n.Q.value = q
    n.connect(to)
    return n
  }
  const loop = (b: AudioBuffer, to: AudioNode, speed = 1) => {
    const s = ctx.createBufferSource()
    s.buffer = b
    s.loop = true
    s.playbackRate.value = speed
    s.connect(to)
    s.start()
    return s
  }

  // Engine: eight firings of a small single, each a thump through a short
  // exhaust pipe, all slightly uneven. Played back faster as revs rise.
  const fire = 36, beats = 8
  const strength = Array.from({ length: beats }, () => 0.86 + 0.28 * rnd()), late = Array.from({ length: beats }, () => 0.02 * rnd())
  const engine = buffer(beats / fire, (t) => {
    let v = 0
    for (let k = -2; k < beats; k++) {
      const j = (k + beats) % beats, s = t - (k + late[j]) / fire
      if (s < 0 || s > 0.075) continue
      v += strength[j] * Math.exp(-s * 62) * (Math.sin(2 * PI * 92 * s) + 0.62 * Math.sin(2 * PI * 187 * s + 0.6) * Math.exp(-s * 30) + 0.4 * Math.sin(2 * PI * 415 * s) * Math.exp(-s * 90) + 0.35 * (rnd() * 2 - 1) * Math.exp(-s * 160))
    }
    return Math.tanh(v * 1.25) * 0.6
  })
  const engineGain = gain(0), muffler = filter('lowpass', 700, 0.8, engineGain), motor = loop(engine, muffler)
  const raspGain = gain(0), rasp = filter('bandpass', 1500, 0.9, raspGain)
  motor.connect(rasp)

  // Two more engines for whoever is closest, slightly detuned.
  const others = [0.93, 1.08].map((tone) => {
    const pan = ctx.createStereoPanner(), g = gain(0, pan)
    pan.connect(out)
    return { tone, pan, gain: g, motor: loop(engine, filter('lowpass', 1100, 0.7, g)) }
  })

  const white = buffer(2.3, () => rnd() * 2 - 1)
  let brown = 0
  const rumble = buffer(2.9, () => (brown = (brown + 0.03 * (rnd() * 2 - 1)) * 0.985) * 6)
  const windGain = gain(0), wind = filter('lowpass', 400, 0.3, windGain)
  loop(white, wind, 0.7)
  const roadGain = gain(0), road = filter('lowpass', 260, 0.7, roadGain)
  loop(rumble, road)
  const gritGain = gain(0), grit = filter('bandpass', 1900, 0.6, gritGain)
  loop(white, grit, 0.86)
  // Tyres on stone chirp around one pitch; on dirt they only hiss.
  const skidGain = gain(0), skid = filter('bandpass', 880, 6, skidGain), skidHigh = filter('bandpass', 1640, 9, skidGain)
  const skidding = loop(white, skid)
  skidding.connect(skidHigh)

  // Forest: cicadas in slow swells, with birds on top.
  const cicada = buffer(4, (t) => {
    const pulse = 0.5 + 0.5 * Math.sin(2 * PI * 41 * t), swell = 0.6 + 0.4 * Math.sin(2 * PI * 0.25 * t)
    return (Math.sin(2 * PI * 4350 * t) * 0.5 + Math.sin(2 * PI * 4725 * t) * 0.32 + (rnd() * 2 - 1) * 0.22) * pulse ** 2 * swell
  })
  const forest = gain(0), cicadas = filter('bandpass', 4500, 1.2, forest)
  loop(cicada, cicadas)
  const birds = gain(0.1)

  const ramp = (p: AudioParam, v: number, time = 0.05) => p.setTargetAtTime(v, ctx.currentTime, time)
  const note = (type: OscillatorType, f: number, at: number, len: number, level: number, to: AudioNode, end = f) => {
    const o = ctx.createOscillator(), g = gain(0, to)
    o.type = type
    o.frequency.setValueAtTime(f, at)
    if (end !== f) o.frequency.exponentialRampToValueAtTime(end, at + len)
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(level, at + min(0.012, len / 4))
    g.gain.exponentialRampToValueAtTime(0.0001, at + len)
    o.connect(g)
    o.start(at)
    o.stop(at + len + 0.02)
    o.onended = () => g.disconnect()
  }
  const burst = (at: number, len: number, f: number, q: number, level: number) => {
    const s = ctx.createBufferSource(), g = gain(0), n = filter('bandpass', f, q, g)
    s.buffer = white
    g.gain.setValueAtTime(level, at)
    g.gain.exponentialRampToValueAtTime(0.0001, at + len)
    s.connect(n)
    s.start(at, rnd() * 1.5, len + 0.02)
    s.onended = () => g.disconnect()
  }
  /** A struck bronze bell, with the partials of the one in the Bayon model. */
  const bell = (f: number, at: number, level: number) => {
    for (const [k, l, len] of [[1, 1, 3.2], [2.02, 0.5, 2.1], [2.98, 0.32, 1.3], [4.13, 0.2, 0.8]]) note('sine', f * k, at, len, level * l, out)
  }
  /** Roneat: a bamboo xylophone. A short, dry bar with one high partial. */
  const roneat = (f: number, at: number, level: number) => {
    note('triangle', f, at, 0.42, level, out)
    note('sine', f * 3.9, at, 0.09, level * 0.4, out)
  }
  let nextBird = 0.6, nextKnock = 0, yelled = 0

  // Music. The boxing piece opens with an oboe, and its drums come in on "Go!".
  const music = gain(1), score = gain(0, music), bandPan = ctx.createStereoPanner(), bandGain = gain(0, bandPan)
  bandPan.connect(music)
  let songs: Songs | undefined, piece: { source: AudioBufferSourceNode; fade: GainNode } | undefined, counted = 0
  const play = (b: AudioBuffer, cue: { from: number; to: number }, at: number, to: AudioNode) => {
    const source = ctx.createBufferSource()
    source.buffer = b
    source.loop = true
    source.loopStart = cue.from
    source.loopEnd = cue.to
    source.connect(to)
    source.start(0, at)
    return source
  }
  const hush = (seconds: number) => {
    if (!piece) return
    const { source, fade } = piece
    ramp(fade.gain, 0, seconds / 4)
    source.stop(ctx.currentTime + seconds * 1.5)
    source.onended = () => fade.disconnect()
    piece = undefined
  }
  const perform = ({ score: s, band }: Heard) => {
    if (!songs) return
    if (!s || s.over || s.countdown > counted + 0.05) hush(s?.over ? 1.6 : 0.2)
    counted = s?.countdown ?? 0
    if (songs.boxing && s && !s.over) {
      if (!piece) {
        const fade = gain(1, score), { cue, from } = cues.boxing
        piece = { source: play(songs.boxing, cues.boxing, s.countdown > 0 ? max(0, cue - s.countdown) : from, fade), fade }
      }
      // The last lap plays a little faster.
      ramp(piece.source.playbackRate, s.last ? 1.06 : 1, 0.6)
    }
    const near = songs.band && band ? band.near : 0
    // One music gives way to the other.
    ramp(score.gain, 0.45 * (1 - 0.85 * min(1, near * 1.6)) * (ctx.currentTime < yelled ? 0.55 : 1), ctx.currentTime < yelled ? 0.06 : 0.25)
    ramp(bandGain.gain, 1.1 * near ** 1.5, 0.12)
    if (band) ramp(bandPan.pan, band.side * 0.8, 0.1)
  }

  return {
    out,
    load(s: Songs) {
      songs = s
      if (s.band) play(s.band, cues.band, 0, bandGain)
    },
    music(on: boolean) { ramp(music.gain, on ? 1 : 0, 0.08) },
    update(h: Heard) {
      perform(h)
      const { rpm } = revs(h.speed), load = h.boosting ? 1 : h.throttle
      ramp(motor.playbackRate, ((rpm + (h.boosting ? 900 : 0)) / 120 / fire) * (h.small ? 1.7 : 1), 0.06)
      ramp(muffler.frequency, (420 + 900 * load + rpm * 0.16) * (h.small ? 1.6 : 1))
      ramp(engineGain.gain, (0.2 + 0.17 * load) * (h.small ? 0.6 : 1))
      ramp(raspGain.gain, (0.02 + 0.07 * load + (h.boosting ? 0.08 : 0)) * clamp(rpm / 6000, 0, 1.2))
      others.forEach((o, i) => {
        const r = h.others?.[i]
        ramp(o.gain.gain, r ? 0.26 * r.near ** 1.5 : 0, 0.12)
        if (!r) return
        ramp(o.motor.playbackRate, (o.tone * revs(r.speed).rpm) / 120 / fire, 0.08)
        ramp(o.pan.pan, r.side * 0.8, 0.1)
      })
      const v = clamp(h.speed / 24, 0, 1.3), stone = h.surface === 'stone'
      ramp(windGain.gain, 0.085 * v * v)
      ramp(wind.frequency, 300 + 900 * v)
      const rolling = h.airborne ? 0 : v
      ramp(roadGain.gain, rolling * { stone: 0.13, dirt: 0.2, mud: 0.23, grass: 0.2 }[h.surface])
      ramp(gritGain.gain, rolling * { stone: 0.006, dirt: 0.05, mud: 0.035, grass: 0.045 }[h.surface] + (stone ? 0 : 0.11 * (h.slip + h.slide) * min(1, rolling * 2)))
      const squeal = clamp(0.7 * h.slip + 0.6 * h.slide, 0, 1) * min(1, rolling * 3)
      ramp(skidGain.gain, stone ? 0.42 * squeal : 0.03 * squeal, 0.04)
      ramp(skid.frequency, 760 + 260 * h.slip + 180 * v)
      ramp(skidHigh.frequency, 1500 + 420 * h.slip + 260 * v)
      ramp(forest.gain, lerp(0.012, 0.05, h.jungle), 0.6)
      const now = ctx.currentTime
      if (now > nextBird) {
        nextBird = now + lerp(2.6, 0.9, h.jungle) * (0.4 + 1.2 * rnd())
        const f = 1900 + 1900 * rnd(), n = 1 + Math.floor(4 * rnd()), up = rnd() < 0.5 ? 1.35 : 0.72
        for (let k = 0; k < n; k++) note('sine', f * (1 + 0.05 * k), now + 0.03 + k * 0.13, 0.09, 0.3 + 0.4 * rnd(), birds, f * up)
      }
      // Loose carriage fittings knock on rough ground.
      if (!h.airborne && h.speed > 3 && now > nextKnock) {
        nextKnock = now + (stone ? 0.5 : 0.17) * (0.5 + rnd()) / clamp(v + 0.3, 0.3, 1.2)
        burst(now + 0.01, 0.05, 700 + 1400 * rnd(), 5, 0.12 + 0.1 * rnd())
      }
    },
    hit(strength: number) {
      const k = clamp(strength / 12, 0.15, 1), at = ctx.currentTime + 0.005
      note('sine', 130, at, 0.22, 0.75 * k, out, 46)
      burst(at, 0.16, 420, 0.9, 0.9 * k)
      burst(at, 0.07, 2300, 1.2, 0.35 * k)
    },
    /** Crossing the line: the temple bell, and a phrase for a best lap. */
    lap(best: boolean) {
      const at = ctx.currentTime + 0.02
      bell(220, at, 0.2)
      if (best) [0, 2, 3, 5, 3, 5, 6].forEach((s, i) => {
        // Seven even steps to the octave, close to Khmer tuning.
        const f = 523 * 2 ** (s / 7)
        for (const d of [0, 0.06]) roneat(f * (d ? 2 : 1), at + 0.25 + i * 0.13 + d, 0.17)
      })
    },
    /** Three wooden knocks, then the bell for the start. */
    count(go: boolean) {
      const at = ctx.currentTime + 0.01
      if (go) {
        bell(330, at, 0.22)
        roneat(1046, at, 0.2)
      } else for (const d of [0, 0.05]) roneat(523, at + d, 0.22)
    },
    /** A phrase that climbs for a podium and settles for the rest. */
    finish(place: number) {
      const at = ctx.currentTime + 0.05
      bell(place === 1 ? 262 : 196, at, 0.24)
      const tune = place <= 3 ? [0, 2, 4, 2, 4, 6, 7, 9, 7] : [4, 3, 2, 3, 1, 0]
      tune.forEach((n, i) => {
        const f = 523 * 2 ** (n / 7)
        for (const d of [0, 0.06]) roneat(f * (d ? 2 : 1), at + 0.3 + i * 0.16 + d, 0.17)
      })
    },
    /** An arm swinging a fruit; `near` is 0 to 1. */
    toss(near: number) {
      const at = ctx.currentTime + 0.005
      burst(at, 0.1, 900, 0.8, 0.16 * near)
      burst(at + 0.05, 0.13, 1700, 0.9, 0.12 * near)
    },
    /** Ripe fruit bursting. */
    splat(near: number) {
      const at = ctx.currentTime + 0.005
      note('sine', 210, at, 0.12, 0.5 * near, out, 60)
      burst(at, 0.09, 650, 0.8, 0.85 * near)
      for (let k = 0; k < 4; k++) burst(at + 0.04 + 0.035 * k + 0.02 * rnd(), 0.05, 1100 + 900 * rnd(), 3, 0.32 * near)
    },
    /** A driver yelling one of the insults, with the temple walls answering. */
    shout(line: number, voice: number, near: number, side: number, pitch = 1) {
      const clip = calls[voice][line]
      if (!songs?.shouts || !clip) return
      const [from, long] = clip, at = ctx.currentTime + 0.01, pan = ctx.createStereoPanner(), source = ctx.createBufferSource()
      const direct = gain(1.7 * near, pan), echo = gain(0.25 * near, pan), delay = ctx.createDelay(0.5)
      pan.pan.value = side * 0.7
      pan.connect(out)
      delay.delayTime.value = 0.17
      delay.connect(filter('lowpass', 1800, 0.5, echo))
      source.buffer = songs.shouts
      source.playbackRate.value = pitch
      source.connect(direct)
      source.connect(delay)
      source.start(at, max(0, from - 0.04), long + 0.12)
      source.onended = () => setTimeout(() => pan.disconnect(), 400)
      yelled = at + long / pitch
    },
    /** A fruit dropped into the basket. */
    restock() {
      const at = ctx.currentTime + 0.01
      note('triangle', 196, at, 0.12, 0.3, out, 130)
      roneat(784, at + 0.05, 0.13)
    },
    /** Moving along the row of drivers, and settling on one. */
    pick(sure: boolean) {
      const at = ctx.currentTime + 0.01
      if (!sure) return roneat(784, at, 0.16)
      bell(330, at, 0.2)
      ;[0, 2, 4, 7].forEach((s, i) => { for (const d of [0, 0.03]) roneat(523 * 2 ** (s / 7) * (d ? 2 : 1), at + i * 0.075 + d, 0.18) })
    },
    boost() {
      const at = ctx.currentTime + 0.01
      for (let k = 0; k < 3; k++) note('sine', 1760 * (1 + 0.26 * k), at + k * 0.045, 0.32, 0.07, out)
    },
  }
}

/** Live sound. Browsers only allow it after a key, click or tap. */
export function sound(muted: boolean, tuneful = true) {
  let still = false // paused
  let hasMusic = true
  let ctx: AudioContext | undefined, live: ReturnType<typeof mix> | undefined
  const listeners = new AbortController(), { signal } = listeners
  const stop = () => {
    listeners.abort()
    if (ctx && ctx.state !== 'closed') ctx.close().catch((error) => console.warn('Could not close audio.', error))
  }
  const level = () => live && ctx && live.out.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.04)
  /** Build everything while the game loads, so the first key press is instant. */
  const build = async () => {
    ctx = new AudioContext()
    const made = live = mix(ctx)
    level()
    made.music(tuneful)
    const songs = await recordings(ctx)
    hasMusic = !!(songs.boxing || songs.band)
    if (!signal.aborted) made.load(songs)
  }
  let ready: Promise<void> | undefined
  const prepare = () => ready ??= build().catch((error) => {
    console.warn('Sound is unavailable.', error)
    stop()
  })
  const wake = () => {
    if (signal.aborted) return Promise.resolve()
    if (!ctx) prepare()
    // Resolves once sound can be heard; the first key press has to wait for that.
    return ctx && ctx.state !== 'running' && !document.hidden && !still ? ctx.resume() : Promise.resolve()
  }
  // Phones only let a finished tap start the sound.
  for (const e of ['keydown', 'pointerdown', 'pointerup', 'touchend', 'click']) addEventListener(e, wake, { signal })
  document.addEventListener('visibilitychange', () => (document.hidden || still ? ctx?.suspend() : ctx?.resume()), { signal })
  return {
    get available() { return !signal.aborted },
    get musicAvailable() { return !signal.aborted && hasMusic },
    get muted() { return muted },
    get state() { return ctx?.state },
    prepare,
    wake,
    stop,
    toggle() { muted = !muted; level(); return muted },
    get music() { return tuneful },
    toggleMusic() { tuneful = !tuneful; live?.music(tuneful); return tuneful },
    update: (h: Heard) => { if (ctx?.state === 'running') live!.update(h) },
    hit: (v: number) => { if (ctx?.state === 'running') live!.hit(v) },
    lap: (best: boolean) => { if (ctx?.state === 'running') live!.lap(best) },
    count: (go: boolean) => { if (ctx?.state === 'running') live!.count(go) },
    finish: (place: number) => { if (ctx?.state === 'running') live!.finish(place) },
    pause(on: boolean) {
      if (signal.aborted) return
      still = on
      if (on) ctx?.suspend()
      else if (!document.hidden) ctx?.resume()
    },
    toss: (near: number) => { if (ctx?.state === 'running' && near > 0.02) live!.toss(near) },
    splat: (near: number) => { if (ctx?.state === 'running' && near > 0.02) live!.splat(near) },
    shout: (line: number, voice: number, near: number, side: number, pitch = 1) => { if (ctx?.state === 'running' && near > 0.02) live!.shout(line, voice, near, side, pitch) },
    restock: () => { if (ctx?.state === 'running') live!.restock() },
    pick: (sure: boolean) => { if (ctx?.state === 'running') live!.pick(sure) },
    boost: () => { if (ctx?.state === 'running') live!.boost() },
  }
}
