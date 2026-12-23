// npm run bake:music — two recordings in, src/assets/*.m4a and src/music.json
// out. Cuts each one, makes its loop seamless and evens its level. The encoder
// is afconvert, so this step needs a Mac.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('./music/', import.meta.url)), src = fileURLToPath(new URL('../../src/', import.meta.url))
// Seconds in the original. `loop` ends blend into each other over `blend`; the
// points are where the two rhythms match best. `cue` is the first drum. `drive`
// rounds off sharp peaks, so a quiet recording can play louder.
const songs = {
  boxing: { file: 'boxing.wav', rate: 16000, bits: 48000, start: 1.5, cue: 5.1, loop: [26.99, 57.63], blend: 0.05, low: 0 },
  band: { file: 'band.mp3', rate: 32000, bits: 64000, start: 34.17, loop: [34.57, 139.88], blend: 0.35, low: 110, drive: 2 },
}
const tmp = mkdtempSync(tmpdir() + '/remork-music-'), out = {}

function read(file, rate) {
  execFileSync('afconvert', ['-f', 'WAVE', '-d', `LEI16@${rate}`, '-c', '1', '--mix', file, tmp + '/in.wav'])
  const b = readFileSync(tmp + '/in.wav')
  let at = 12
  while (b.toString('latin1', at, at + 4) !== 'data') at += 8 + b.readUInt32LE(at + 4)
  const n = Math.min(b.readUInt32LE(at + 4), b.length - at - 8) >> 1
  return Float32Array.from({ length: n }, (_, i) => b.readInt16LE(at + 8 + i * 2) / 32768)
}
function write(x, rate, file) {
  const b = Buffer.alloc(44 + x.length * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24)
  b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34)
  b.write('data', 36); b.writeUInt32LE(x.length * 2, 40)
  x.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2))
  writeFileSync(file, b)
}
/** Take wind and handling noise off the bottom: two gentle high-pass passes. */
function highpass(x, f, rate) {
  const k = 1 / (1 + (2 * Math.PI * f) / rate)
  for (let pass = 0; pass < 2; pass++) for (let i = 1, before = x[0], y = 0; i < x.length; i++) {
    y = k * (y + x[i] - before)
    before = x[i]
    x[i] = y
  }
}
for (const [name, s] of Object.entries(songs)) {
  const all = read(here + s.file, s.rate), n = (t) => Math.round(t * s.rate), [from, to] = s.loop
  if (s.low) highpass(all, s.low, s.rate)
  // Leave a little after the loop end, so the player never reads past the file.
  const x = all.slice(n(s.start), n(to + 0.2)), a = n(from) - n(s.start), b = n(to) - n(s.start), f = n(s.blend)
  for (let i = 0; i < f; i++) {
    const t = ((i + 0.5) / f) * (Math.PI / 2)
    x[b - f + i] = Math.cos(t) * x[b - f + i] + Math.sin(t) * x[a - f + i]
  }
  for (let i = 0; i < x.length - b; i++) x[b + i] = x[a + i]
  for (let i = 0; i < n(0.12); i++) x[i] *= i / n(0.12)
  let peak = 0
  for (const v of x) peak = Math.max(peak, Math.abs(v))
  const d = s.drive
  x.forEach((v, i) => (x[i] = 0.89 * (d ? Math.tanh((v / peak) * d) / Math.tanh(d) : v / peak)))
  write(x, s.rate, tmp + '/out.wav')
  execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', String(s.bits), '-q', '127', '-s', '0', tmp + '/out.wav', src + `assets/${name}.m4a`])
  out[name] = { cue: s.cue ? +(s.cue - s.start).toFixed(3) : 0, from: +(a / s.rate).toFixed(4), to: +(b / s.rate).toFixed(4) }
  console.log(name, (x.length / s.rate).toFixed(1) + ' s', Math.round(readFileSync(src + `assets/${name}.m4a`).length / 1000) + ' kB', JSON.stringify(out[name]))
}
writeFileSync(src + 'music.json', JSON.stringify(out, null, 1) + '\n')
rmSync(tmp, { recursive: true })
