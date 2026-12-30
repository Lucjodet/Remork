// Steering and buttons for thumbs. The left thumb slides anywhere on the left
// of the screen; the right thumb has four buttons it can roll between.
export const pad = {
  /** In use: false once a key or a gamepad takes over, until the next touch. */
  on: false,
  steer: 0, // 1 left, -1 right
  held: new Set<string>(),
}
export function show(on: boolean) {
  pad.on = on
  document.body.toggleAttribute('data-touch', on)
}
const span = 54 // pixels of thumb travel from straight ahead to full lock
export function touchpad(root: HTMLElement, send: (code: string) => void) {
  const stick = root.querySelector<HTMLElement>('#stick')!, knob = stick.firstElementChild as HTMLElement
  const buttons = [...root.querySelectorAll<HTMLElement>('[data-pad]')]
  /** What each finger is doing: the stick, or a button, or nothing yet. */
  const fingers = new Map<number, string>()
  let origin = 0
  const draw = () => {
    pad.held = new Set(fingers.values())
    for (const b of buttons) b.classList.toggle('on', pad.held.has(b.dataset.pad!))
    stick.classList.toggle('on', pad.held.has('stick'))
  }
  const steer = (x: number) => {
    // Past full lock the middle follows the thumb, so turning back is instant.
    origin = Math.min(Math.max(origin, x - span), x + span)
    const d = (x - origin) / span, far = Math.max(0, (Math.abs(d) - 0.07) / 0.93)
    pad.steer = -Math.sign(d) * far ** 1.3
    knob.style.transform = `translateX(${(d * span * 0.62).toFixed(1)}px)`
  }
  const under = (e: PointerEvent) => (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-pad]')?.dataset.pad
  const release = () => {
    fingers.clear()
    pad.steer = 0
    knob.style.transform = stick.style.translate = ''
    draw()
  }
  root.addEventListener('pointerdown', (e) => {
    const b = under(e)
    if (b) {
      fingers.set(e.pointerId, b)
      if (/^[A-Z]/.test(b)) send(b)
    } else if (e.clientX < innerWidth / 2 && !pad.held.has('stick')) {
      fingers.set(e.pointerId, 'stick')
      origin = e.clientX
      // The ring comes to the thumb.
      const { left, top, width, height } = stick.getBoundingClientRect()
      stick.style.translate = `${e.clientX - left - width / 2}px ${e.clientY - top - height / 2}px`
      steer(e.clientX)
    }
    draw()
  })
  addEventListener('pointermove', (e) => {
    const was = fingers.get(e.pointerId)
    if (was === undefined) return
    if (was === 'stick') return steer(e.clientX)
    // Roll from one held button to the next. One-shot buttons need a new tap.
    const b = under(e)
    if (b && b !== was && !/^[A-Z]/.test(b)) {
      fingers.set(e.pointerId, b)
      draw()
    }
  })
  const lift = (e: PointerEvent) => {
    const was = fingers.get(e.pointerId)
    if (was === undefined) return
    fingers.delete(e.pointerId)
    if (was === 'stick') {
      pad.steer = 0
      knob.style.transform = stick.style.translate = ''
    }
    draw()
  }
  addEventListener('pointerup', lift)
  addEventListener('pointercancel', lift)
  addEventListener('blur', release)
  document.addEventListener('visibilitychange', release)
  // No scrolling, zooming or long-press menus while driving.
  root.addEventListener('touchstart', (e) => e.cancelable && e.preventDefault(), { passive: false })
  root.addEventListener('contextmenu', (e) => e.preventDefault())
  addEventListener('pointerdown', (e) => e.pointerType === 'touch' && !pad.on && !('split' in document.body.dataset) && show(true), true)
  addEventListener('keydown', () => pad.on && show(false))
  return { release }
}
