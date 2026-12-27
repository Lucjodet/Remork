import { abs, max } from './math'
import type { Input } from './remork'
import { pad as thumbs, show } from './touch'

// Physical key codes, so WASD also works as ZQSD on an AZERTY keyboard.
const keys = new Set<string>()
export const pressed: string[] = [] // one-shot commands since the last frame
const game = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Backspace']
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if ((e.target as HTMLElement).tagName === 'INPUT' && !game.includes(e.code) && !e.code.startsWith('Key')) return
  if (game.includes(e.code)) e.preventDefault()
  if (!e.repeat) pressed.push(e.code)
  keys.add(e.code)
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => keys.clear())

const find = () => navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard')
export const driftKey = () => find() ? 'A or RB' : 'Space'
const held: Record<string, boolean> = {}
/** Turn gamepad buttons into commands. Call once per frame, also in menus. */
export function poll() {
  const pad = find()
  if (!pad) return
  const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0, b = (i: number) => (pad.buttons[i]?.value ?? 0) > 0.5
  if (thumbs.on && (abs(x) > 0.4 || abs(y) > 0.4 || pad.buttons.some((k) => k.pressed))) show(false)
  const now: Record<string, boolean> = {
    PadA: b(0), PadB: b(1), KeyF: b(4), KeyC: b(3), KeyR: b(8), Escape: b(9),
    PadUp: b(12) || y < -0.6, PadDown: b(13) || y > 0.6, PadLeft: b(14) || x < -0.6, PadRight: b(15) || x > 0.6,
  }
  for (const [code, down] of Object.entries(now)) {
    if (down && !held[code]) pressed.push(code)
    held[code] = down
  }
}
export function read(): Input {
  const on = (...codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0)
  const input: Input = {
    steer: on('ArrowLeft', 'KeyA') - on('ArrowRight', 'KeyD'),
    throttle: on('ArrowUp', 'KeyW'),
    brake: on('ArrowDown', 'KeyS'),
    drift: !!on('Space'),
    boost: !!on('ShiftLeft', 'ShiftRight'),
  }
  if (thumbs.on) {
    // Phones accelerate by themselves: a thumb should not have to hold that.
    const brake = +thumbs.held.has('brake')
    return { steer: thumbs.steer, throttle: 1 - brake, brake, drift: thumbs.held.has('drift'), boost: thumbs.held.has('boost') }
  }
  const pad = find()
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
export function rumble(strength: number) {
  if (thumbs.on) return void navigator.vibrate?.(Math.min(90, 14 * strength))
  const motor = find()?.vibrationActuator as { playEffect?: (kind: string, o: object) => Promise<unknown> } | null | undefined
  motor?.playEffect?.('dual-rumble', { duration: 140, strongMagnitude: Math.min(1, strength / 10), weakMagnitude: 0.3 }).catch(() => {})
}
