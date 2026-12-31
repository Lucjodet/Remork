import { readSaved, save } from './storage'
import { defaults, ranges, type Tuning } from './tuning'

const store = 'remork.tuning'
export function loadTuning(): Tuning {
  const t = { ...defaults }
  const saved = readSaved(store)
  if (!saved || typeof saved !== 'object') return t
  for (const k of Object.keys(t) as (keyof Tuning)[]) {
    const [min, max] = ranges[k], value = (saved as Partial<Tuning>)[k]
    if (typeof value === 'number' && Number.isFinite(value)) t[k] = Math.min(max, Math.max(min, value))
  }
  return t
}

/** Sliders for every handling value. Changes apply at once. */
export function panel(root: HTMLElement, t: Tuning, changed: () => void) {
  const rows = root.querySelector('.rows')!
  const sync: (() => void)[] = []
  for (const k of Object.keys(ranges) as (keyof Tuning)[]) {
    const [min, max, stepBy, label] = ranges[k]
    const row = document.createElement('label')
    const name = document.createElement('span'),
      input = document.createElement('input'),
      out = document.createElement('output')
    name.textContent = label
    Object.assign(input, { type: 'range', min: String(min), max: String(max), step: String(stepBy) })
    const show = () => {
      input.value = String(t[k])
      out.textContent = String(t[k])
      row.classList.toggle('changed', t[k] !== defaults[k])
    }
    input.oninput = () => {
      t[k] = Number(input.value)
      show()
      save(store, t)
      changed()
    }
    input.onchange = () => input.blur()
    row.append(name, input, out)
    rows.append(row)
    sync.push(show)
    show()
  }
  const button = (id: string) => root.querySelector<HTMLButtonElement>(id)!
  button('#tune-reset').onclick = (e) => {
    Object.assign(t, defaults)
    sync.forEach((f) => f())
    save(store, t)
    changed()
    ;(e.currentTarget as HTMLElement).blur()
  }
  const copy = button('#tune-copy')
  copy.onclick = async () => {
    copy.blur()
    try {
      await navigator.clipboard.writeText(JSON.stringify(t, null, 2))
      copy.textContent = 'Copied'
    } catch {
      copy.textContent = 'Copy blocked'
    }
    setTimeout(() => (copy.textContent = 'Copy values'), 1400)
  }
}
