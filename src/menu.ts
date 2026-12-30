// The screens over the game: title, start, drivers, pause, results and help. They work with a
// mouse, the keyboard and a gamepad.
export type Screen = 'title' | 'start' | 'drivers' | 'pause' | 'results' | 'help'
export function menu(root: HTMLElement, act: Record<string, () => void>) {
  const screens = [...root.querySelectorAll<HTMLElement>('[data-screen]')]
  const trail: Screen[] = []
  // Of a row to choose from, only the chosen one takes part: left and right change it.
  // Buttons that this device does not show cannot take the focus, so they are left out.
  const buttons = () => [...root.querySelectorAll<HTMLButtonElement>(':scope > [data-screen]:not([hidden]) button:not([aria-checked=false])')].filter((b) => b.getClientRects().length)
  const draw = () => {
    const now = trail.at(-1)
    root.hidden = !now
    document.body.dataset.screen = now ?? ''
    for (const s of screens) s.hidden = s.dataset.screen !== now
    if (now) buttons()[0]?.focus({ preventScroll: true })
    else (document.activeElement as HTMLElement | null)?.blur()
  }
  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button')
    if (b?.dataset.do) act[b.dataset.do]()
  })
  return {
    get now(): Screen | undefined { return trail.at(-1) },
    show(s: Screen) {
      trail.length = 0
      trail.push(s)
      draw()
    },
    /** Open a screen that returns to this one. */
    over(s: Screen) {
      trail.push(s)
      draw()
    },
    back() {
      if (trail.length > 1) trail.pop()
      draw()
    },
    close() {
      trail.length = 0
      draw()
    },
    move(by: number) {
      const list = buttons(), i = list.indexOf(document.activeElement as HTMLButtonElement)
      list[i < 0 ? 0 : (i + by + list.length) % list.length]?.focus()
    },
    press() {
      const b = document.activeElement as HTMLButtonElement
      if (buttons().includes(b)) b.click()
      else buttons()[0]?.focus()
    },
    /** Left and right change the option that has the focus. */
    turn(by: number) {
      const b = document.activeElement as HTMLElement
      if (b?.dataset.turn) act[b.dataset.turn + (by > 0 ? ':next' : ':last')]()
    },
  }
}
