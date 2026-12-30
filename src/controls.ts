import { abs, max } from './math'
import type { Input } from './remork'
import { pad as thumbs, show } from './touch'

// Physical key codes, so WASD also works as ZQSD on an AZERTY keyboard.
const keys = new Set<string>()
export const pressed: string[] = [] // one-shot commands since the last frame
const game = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Backspace', 'Slash']
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  // Enter is a drift key too. Held down, it must not press the button on a screen that opens.
  if (e.code === 'Enter' && e.repeat) e.preventDefault()
  if ((e.target as HTMLElement).tagName === 'INPUT' && !game.includes(e.code) && !e.code.startsWith('Key')) return
  if (game.includes(e.code)) e.preventDefault()
  if (!e.repeat) pressed.push(e.code)
  keys.add(e.code)
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => keys.clear())

/** Which half of a split screen, or null for the only player. */
export type Seat = 0 | 1 | null
type Keys = Record<'left' | 'right' | 'gas' | 'brake' | 'drift' | 'boost', string[]>
const sets: [Keys, Keys] = [
  { left: ['KeyA'], right: ['KeyD'], gas: ['KeyW'], brake: ['KeyS'], drift: ['Space'], boost: ['ShiftLeft'] },
  // No Shift here: Windows loses track of two Shift keys held at once.
  { left: ['ArrowLeft'], right: ['ArrowRight'], gas: ['ArrowUp'], brake: ['ArrowDown'], drift: ['Enter'], boost: ['Slash'] },
]
const alone: Keys = { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], gas: ['ArrowUp', 'KeyW'], brake: ['ArrowDown', 'KeyS'], drift: ['Space'], boost: ['ShiftLeft', 'ShiftRight'] }
/** One-shot commands of the second player, and the first player's that they stand for. */
export const second = { KeyF: 'Period', KeyC: 'KeyK', KeyR: 'KeyL' }

const pads = () => [...(navigator.getGamepads?.() ?? [])].filter((p): p is Gamepad => !!p?.connected && p.mapping === 'standard')
/** A single gamepad goes to the second player, so the first keeps the keyboard. */
export const seatOf = (pad: number, many: number, split: boolean): Seat => (!split ? null : many === 1 ? 1 : pad === 0 ? 0 : pad === 1 ? 1 : null)
const find = (seat: Seat = null) => {
  const all = pads()
  return seat === null ? all[0] : all.find((_, i) => seatOf(i, all.length, true) === seat)
}
export const driftKey = (seat: Seat = null) => find(seat) ? 'A or RB' : seat === 1 ? 'Enter' : 'Space'
const held: Record<string, boolean> = {}
/** Turn gamepad buttons into commands. Call once per frame, also in menus. */
export function poll(split = false) {
  const all = pads()
  all.forEach((pad, i) => {
    const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0, b = (i: number) => (pad.buttons[i]?.value ?? 0) > 0.5
    if (thumbs.on && (abs(x) > 0.4 || abs(y) > 0.4 || pad.buttons.some((k) => k.pressed))) show(false)
    const now: Record<string, boolean> = {
      PadA: b(0), PadB: b(1), KeyF: b(4), KeyC: b(3), KeyR: b(8), Escape: b(9),
      PadUp: b(12) || y < -0.6, PadDown: b(13) || y > 0.6, PadLeft: b(14) || x < -0.6, PadRight: b(15) || x > 0.6,
    }
    const theirs = seatOf(i, all.length, split) === 1
    for (const [code, down] of Object.entries(now)) {
      const id = pad.index + code
      if (down && !held[id]) pressed.push(theirs && code in second ? second[code as keyof typeof second] : code)
      held[id] = down
    }
  })
}
export function read(seat: Seat = null): Input {
  const use = seat === null ? alone : sets[seat], on = (codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0)
  const input: Input = { steer: on(use.left) - on(use.right), throttle: on(use.gas), brake: on(use.brake), drift: !!on(use.drift), boost: !!on(use.boost) }
  if (thumbs.on && seat === null) {
    // Phones accelerate by themselves: a thumb should not have to hold that.
    const brake = +thumbs.held.has('brake')
    return { steer: thumbs.steer, throttle: 1 - brake, brake, drift: thumbs.held.has('drift'), boost: thumbs.held.has('boost') }
  }
  const pad = find(seat)
  if (pad) {
    const b = (i: number) => pad.buttons[i]?.value ?? 0
    const x = pad.axes[0]
    if (abs(x) > 0.14) input.steer = -Math.sign(x) * ((abs(x) - 0.14) / 0.86) ** 1.4
    else if (b(14) || b(15)) input.steer = b(14) - b(15)
    input.throttle = max(input.throttle, b(7))
    input.brake = max(input.brake, b(6))
    input.drift ||= b(0) > 0.5 || b(5) > 0.5
    input.boost ||= b(2) > 0.5 || b(1) > 0.5
  }
  return input
}
/** Shake the gamepad or the phone after a knock, where it can. */
export function rumble(strength: number, seat: Seat = null) {
  if (thumbs.on) return void navigator.vibrate?.(Math.min(90, 14 * strength))
  const motor = find(seat)?.vibrationActuator as { playEffect?: (kind: string, o: object) => Promise<unknown> } | null | undefined
  motor?.playEffect?.('dual-rumble', { duration: 140, strongMagnitude: Math.min(1, strength / 10), weakMagnitude: 0.3 }).catch(() => {})
}
